import type { CampaignChapter, CampaignFile, CampaignFileMission } from '@v12-engine/client'
import { CAMPAIGN_FILE, campaignFileText, readCampaignFile } from '@v12-engine/client/common'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the campaign part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type CampaignHost = Pick<EditorClient, 'changes' | 'file' | 'files' | 'game' | 'history' | 'mapFiles' | 'project' | 'say' | 'tabs'>

/** An id as a campaign's missions and chapters have them: letters, numbers, dashes and underscores */
const ID = /^[a-z0-9][a-z0-9_-]*$/i

/** A change to a mission of the campaign's file: its fields over what it has (`undefined` takes one out) */
type MissionChange = Partial<CampaignFileMission>

/**
 * The game's campaign (campaign plan EQ8), as its `campaign.json` says it (`CAMPAIGN_FILE`, read by the client's
 * `defineCampaign({ file })`): its chapters, and its missions with their maps, pictures, briefing, loading screen,
 * debrief and difficulty. Found among the game's files (at the top of its folder, or in a folder of it), read and
 * checked, each change a step of the history written into it (a change until the map is saved, Ctrl+S); a mission's
 * map opened in a tab of its own. What the Campaign panel does, in code
 *
 * A part of the editor, as it gives it (`editor.campaign`)
 *
 * @beta
 */
export class EditorCampaign {
	/** The file as it was read, or last written: none until `load`, or where the game has none */
	private read?: CampaignFile
	/** Where it is among the game's files */
	private where: string = CAMPAIGN_FILE
	/** What was wrong with the file as it was last read */
	private wrong?: string
	private loading?: Promise<CampaignFile | undefined>

	/** @internal */
	constructor(private readonly host: CampaignHost) {}

	/** Where the campaign's file is among the game's files: as found by `load`, else where a new one goes (`campaign.json`) */
	path(): string {
		return this.where
	}

	/** The campaign as its file says it: none until `load`, or for a game with no `campaign.json` yet (`create`) */
	file(): CampaignFile | undefined {
		return this.read
	}

	/** What is wrong with the campaign's file, where it could not be read: none when it reads */
	error(): string | undefined {
		return this.wrong
	}

	/** A mission of the file, by its id */
	mission(id: string): CampaignFileMission | undefined {
		return this.read?.missions.find((mission) => mission.id === id)
	}

	/** The chapter a mission is in, by the mission's id: none where no chapter names it */
	chapterOf(id: string): CampaignChapter | undefined {
		return this.read?.chapters?.find((chapter) => chapter.missions.includes(id))
	}

	/**
	 * Finds the game's `campaign.json` (the one at the top of its folder, else the first in a folder of it) and reads it,
	 * or reads it again (`text`, after it changed on disk, as `files.watch` tells it). A file that does not read is left as
	 * it was, and what is wrong kept (`error`). None where the game has none
	 */
	load(text?: string): Promise<CampaignFile | undefined> {
		const reading = (async () => {
			if (text === undefined) {
				const found = await this.host.files.list().catch(() => [])
				const files = found.filter((path) => path === CAMPAIGN_FILE || path.endsWith(`/${CAMPAIGN_FILE}`))
				this.where =
					files.find((path) => path === CAMPAIGN_FILE) ?? files.sort((a, b) => a.split('/').length - b.split('/').length)[0] ?? CAMPAIGN_FILE
			}
			const kept = text ?? (await this.host.files.read(this.where).catch(() => undefined))
			try {
				this.read = kept ? readCampaignFile(JSON.parse(kept)) : undefined
				this.wrong = undefined
			} catch (problem) {
				this.wrong = problem instanceof Error ? problem.message : String(problem)
			}
			this.host.changes.mark('files')
			return this.read
		})()
		this.loading = reading
		return reading
	}

	/** Makes the game's campaign file, where it has none: by the game's id, no missions yet. A step of the history */
	async create(name = 'The campaign'): Promise<CampaignFile> {
		await (this.loading ?? this.load())
		if (this.read) return this.read
		const made: CampaignFile = { id: this.host.game, name, missions: [] }
		this.step('Make the campaign', undefined, made)
		return made
	}

	/** Sets the campaign's own fields: its id, name, menu words, difficulties. A step of the history */
	set(change: Partial<Omit<CampaignFile, 'missions' | 'chapters'>>, merge?: string): Promise<void> {
		return this.change('Set the campaign', (file) => ({ ...file, ...change }), merge && `campaign:${merge}`)
	}

	/**
	 * Adds a mission, at the end (and in a chapter, by its id): of a new id (`mission-2`), on the map open now where it has
	 * a file of the project's, else the first. Gives back its id
	 */
	async addMission(mission: Partial<CampaignFileMission> = {}, chapter?: string): Promise<string> {
		const file = await this.ready()
		let id = mission.id
		if (!id) for (let n = file.missions.length + 1; !id || file.missions.some((each) => each.id === id); n++) id = `mission-${n}`
		const map = mission.map ?? this.host.file ?? (await this.maps())[0] ?? ''
		const added: CampaignFileMission = { name: `Mission ${file.missions.length + 1}`, ...mission, id, map }
		await this.change(`Add the mission ${added.name}`, (was) => ({
			...was,
			missions: [...was.missions, added],
			...(chapter && { chapters: (was.chapters ?? []).map((each) => (each.id === chapter ? { ...each, missions: [...each.missions, id] } : each)) })
		}))
		return id
	}

	/**
	 * Sets a mission's fields, by its id: over what it has (`undefined` takes one out). A new id is the chapters' too.
	 * Changes with the same `merge` key one after another are one step
	 */
	setMission(id: string, change: MissionChange, merge?: string): Promise<void> {
		if (change.id !== undefined && change.id !== id && !ID.test(change.id))
			return Promise.reject(new Error(`"${change.id}" is no id for a mission: letters, numbers and dashes`))
		return this.change(
			`Set the mission ${this.mission(id)?.name ?? id}`,
			(file) => {
				if (change.id && change.id !== id && file.missions.some((mission) => mission.id === change.id))
					throw new Error(`The campaign has a mission ${change.id} already`)
				const renamed = change.id ?? id
				return {
					...file,
					missions: file.missions.map((mission) => (mission.id === id ? dropped({ ...mission, ...change, id: renamed }) : mission)),
					...(file.chapters && {
						chapters: file.chapters.map((chapter) => ({ ...chapter, missions: chapter.missions.map((each) => (each === id ? renamed : each)) }))
					})
				}
			},
			merge && `mission:${id}:${merge}`
		)
	}

	/** Takes a mission away, by its id, from its chapter too */
	removeMission(id: string): Promise<void> {
		return this.change(`Take the mission ${this.mission(id)?.name ?? id} away`, (file) => ({
			...file,
			missions: file.missions.filter((mission) => mission.id !== id),
			...(file.chapters && { chapters: file.chapters.map((chapter) => ({ ...chapter, missions: chapter.missions.filter((each) => each !== id) })) })
		}))
	}

	/** Moves a mission to another place in the order they are played in, by their places */
	moveMission(from: number, to: number): Promise<void> {
		return this.change('Move a mission', (file) => {
			const missions = [...file.missions]
			const [moved] = missions.splice(from, 1)
			if (!moved) return file
			missions.splice(Math.max(0, Math.min(to, missions.length)), 0, moved)
			// a chapter lists its missions in the order they are played in
			const order = (ids: readonly string[]) => missions.map((mission) => mission.id).filter((each) => ids.includes(each))
			return {
				...file,
				missions,
				...(file.chapters && { chapters: file.chapters.map((chapter) => ({ ...chapter, missions: order(chapter.missions) })) })
			}
		})
	}

	/** Adds a chapter, at the end: of a new id (`chapter-2`). Gives back its id */
	async addChapter(chapter: Partial<CampaignChapter> = {}): Promise<string> {
		const file = await this.ready()
		const chapters = file.chapters ?? []
		let id = chapter.id
		if (!id) for (let n = chapters.length + 1; !id || chapters.some((each) => each.id === id); n++) id = `chapter-${n}`
		const added: CampaignChapter = { name: `Chapter ${chapters.length + 1}`, missions: [], ...chapter, id }
		await this.change(`Add the chapter ${added.name}`, (was) => ({ ...was, chapters: [...(was.chapters ?? []), added] }))
		return id
	}

	/** Sets a chapter's name or picture, by its id. Changes with the same `merge` key one after another are one step */
	setChapter(id: string, change: Partial<Omit<CampaignChapter, 'id' | 'missions'>>, merge?: string): Promise<void> {
		return this.change(
			'Set a chapter',
			(file) => ({ ...file, chapters: (file.chapters ?? []).map((chapter) => (chapter.id === id ? dropped({ ...chapter, ...change }) : chapter)) }),
			merge && `chapter:${id}:${merge}`
		)
	}

	/** Takes a chapter away, by its id: its missions stay, in none */
	removeChapter(id: string): Promise<void> {
		return this.change('Take a chapter away', (file) => ({ ...file, chapters: (file.chapters ?? []).filter((chapter) => chapter.id !== id) }))
	}

	/** Puts a mission in a chapter, by their ids (none: in none), in the order the missions are played in */
	putInChapter(mission: string, chapter: string | undefined): Promise<void> {
		return this.change('Put a mission in a chapter', (file) => {
			const order = file.missions.map((each) => each.id)
			return {
				...file,
				chapters: (file.chapters ?? []).map((each) => {
					const missions = each.missions.filter((id) => id !== mission)
					if (each.id === chapter) missions.push(mission)
					return { ...each, missions: missions.sort((a, b) => order.indexOf(a) - order.indexOf(b)) }
				})
			}
		})
	}

	/** The maps a mission can be played on: the game's map files in the project, by name. None without a project */
	async maps(): Promise<string[]> {
		if (!this.host.project.has()) return []
		const maps = await this.host.project.listMaps(this.host.game).catch(() => [])
		return maps.map((map) => map.name).sort()
	}

	/**
	 * Opens a mission's map, by the mission's id, in a tab of its own: the map open now pinned as a tab first, so it is
	 * kept as it is (changes and all). Whether it was opened (it is, already, where it is the map open)
	 */
	async openMap(id: string): Promise<boolean> {
		const name = this.mission(id)?.map
		if (!name) {
			this.host.say(`The campaign has no mission ${id}, or it names no map`)
			return false
		}
		if (this.host.file === name) return true
		this.host.tabs.pin()
		try {
			const opened = await this.host.mapFiles.openFile(name)
			if (opened) this.host.tabs.pin()
			return opened
		} catch (error) {
			this.host.say(`The map ${name} could not be opened: ${error instanceof Error ? error.message : String(error)}`)
			return false
		}
	}

	/** The file, read: made where the game has none yet */
	private async ready(): Promise<CampaignFile> {
		await (this.loading ?? this.load())
		return this.read ?? (await this.create())
	}

	/** A change of the file, as a step of the history: nothing where it changes nothing. Settles once it is written */
	private async change(name: string, edit: (file: CampaignFile) => CampaignFile, merge?: string): Promise<void> {
		const before = await this.ready()
		const after = readCampaignFile(JSON.parse(campaignFileText(edit(before))))
		if (campaignFileText(after) === campaignFileText(before)) return
		this.step(name, before, after, merge)
	}

	private step(name: string, before: CampaignFile | undefined, after: CampaignFile, merge?: string): void {
		this.host.history.step({
			name,
			do: () => this.write(after),
			undo: () => this.write(before),
			merge
		})
	}

	/** The file as it is now, written into the game's files (taken away, undone to none) */
	private write(file: CampaignFile | undefined): void {
		this.read = file
		this.wrong = undefined
		this.host.changes.mark('files')
		void (file ? this.host.files.write(this.where, campaignFileText(file)) : this.host.files.remove(this.where).catch(() => undefined))
	}
}

/** An object without its fields set to `undefined`: what a change took out */
const dropped = <T extends object>(value: T): T => Object.fromEntries(Object.entries(value).filter(([, each]) => each !== undefined)) as T
