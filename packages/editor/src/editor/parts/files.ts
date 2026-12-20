import { type GameMap, parseMap, serializeMap, mapFileStem } from '@v12-engine/engine'
import { errorFields } from '@v12-engine/engine'
import { clientLog } from '@v12-engine/client/common'
import { MapChanged } from '#editor/editor/project'
import { exportMap, importMap, saveMap, storedMap } from '@v12-engine/client/common'
import { archiveName, isArchive, mapArchive, readMapArchive } from '#editor/editor/archive'
import type { Draft } from '@v12-engine/client'
import { clearDraft, loadDrafts, saveDraft } from '@v12-engine/client/common'
import { loadPack, savePack } from '@v12-engine/client/common'
import type { MapPack } from '@v12-engine/client'
import { isMapFilePath } from '#editor/editor/testPoints'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { MapHistory } from '#editor/editor/history'

/** How big a map's picture in the list of maps is, a side */
export const LIST_PICTURE = 48

/**
 * Where a map stands as for saving, kept (`EditorMapFiles.mark`) while another map is open in its place
 *
 * @beta
 */
export interface FilesMark {
	/** Where the history stood at the last save */
	readonly savedAt: number
	/** Where it stood at the last change told */
	readonly seen: number
	/** A change since the save that no step records */
	readonly unrecorded: boolean
	/** Which map it is for its drafts (`draftKey`), where it has neither a file nor a place in the browser */
	readonly fresh: string
	/** The key its last draft was kept under, to forget as it is saved */
	readonly draftKept?: string
}

/** A key of its own for a map of neither a file nor a place in the browser (not `crypto.randomUUID`: a page served over http has none) */
const freshKey = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`

/**
 * What the map’s files part reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type MapFilesHost = Pick<
	EditorClient,
	| 'project'
	| 'assets'
	| 'bus'
	| 'camera'
	| 'changes'
	| 'clipboard'
	| 'disposed'
	| 'drafts'
	| 'drawing'
	| 'doc'
	| 'file'
	| 'game'
	| 'map'
	| 'mapId'
	| 'options'
	| 'pack'
	| 'pictureOf'
	| 'plays'
	| 'prefabEditing'
	| 'prefs'
	| 'runtime'
	| 'said'
	| 'say'
	| 'selection'
	| 'setTool'
	| 'shell'
	| 'startFile'
	| 'tabs'
>

/**
 * Where the map is kept: saving it to the project or the browser, opening another, importing and exporting, the files
 * it brings, and the drafts kept while it is edited.
 *
 * A part of the editor, as it gives it (`editor.mapFiles`)
 *
 * @beta
 */
export class EditorMapFiles {
	/** Keeps drafts while the editor is open, every so often as its settings say (`EditorPrefs.draftEvery`) */
	private draftTimer?: ReturnType<typeof setInterval>
	/** Whether the editor opened: drafts are kept from then */
	private started = false
	/** A draft being taken up: the map it opens is not offered its own drafts again */
	private taking = false
	/** Where the history stood as the map was last saved, or opened: undone or redone back there, the map is as saved */
	private savedAt = 0
	/** Where the history stood at the last change told (`changed`) */
	private seen = 0
	/** A change since the save that no step of the history records: the files the map brings, a draft taken up */
	private unrecorded = false
	/** Which map of neither a file nor a place in the browser this is, for its drafts (`Draft.key`): one each map opened */
	private fresh = freshKey()
	/** The key the last draft was kept under: forgotten as the map is saved, under whatever key it has by then */
	private draftKept?: string

	constructor(private readonly host: MapFilesHost) {}

	/**
	 * Whether the map has changes that are not saved: the history is not where it stood at the last save (a step made
	 * since, or one undone past it), or something changed that no step records. Undone back to the save, it has none
	 */
	get dirty(): boolean {
		return this.unrecorded || this.host.doc.history.position !== this.savedAt
	}

	/**
	 * After the map changed (`editor.changed()`): a step made, undone or redone moves the history, which says so by
	 * itself; a change that moved nothing is one no step records, and stays a change until the map is saved, unless
	 * it was told (`settled`) to be the end of an operation, which left no step because it changed nothing
	 */
	changed(settled = false): void {
		const { history } = this.host.doc
		// a step being made: it is one once it is made
		if (history.open) return
		// an operation that ended with no step: nothing was changed
		if (history.position === this.seen && !settled) this.unrecorded = true
		this.seen = history.position
	}

	/** Something changed that no step of the history records (the prefab stage's chances): a change until the map is saved */
	changedUnrecorded(): void {
		this.unrecorded = true
	}

	/** The map is as saved: no changes from here, until a step or another change */
	saved(): void {
		this.savedAt = this.seen = this.host.doc.history.position
		this.unrecorded = false
	}

	/**
	 * Another map was opened in this one's place, with a history of its own: changed or not, as said (back from a prefab's
	 * stage, the map has the changes it had before)
	 */
	opened(changed: boolean): void {
		this.saved()
		this.unrecorded = changed
		this.fresh = freshKey()
		this.draftKept = undefined
	}

	/** Which map this is, for its drafts (`Draft.key`): its project file, its place in the browser, or a map of neither */
	get draftKey(): string {
		return this.host.file ? `file:${this.host.file}` : this.host.mapId ? `kept:${this.host.mapId}` : `new:${this.fresh}`
	}

	/** Where the map stands as for saving, to put back with `restore` when the map comes back after another was open */
	mark(): FilesMark {
		return { savedAt: this.savedAt, seen: this.seen, unrecorded: this.unrecorded, fresh: this.fresh, draftKept: this.draftKept }
	}

	/** Puts back what `mark` kept, for the map's own history taken up again: undone back to the save, it has no changes */
	restore(mark: FilesMark): void {
		this.savedAt = mark.savedAt
		this.seen = mark.seen
		this.unrecorded = mark.unrecorded
		this.fresh = mark.fresh
		this.draftKept = mark.draftKept
	}

	/** As the editor opens: a draft from before is offered again, and drafts are kept from now on */
	start(): void {
		this.openStartFile()
		this.offerDrafts()
		this.started = true
		this.keepDrafts()
	}

	/**
	 * The drafts from before, newer than what was saved of their map, offered again (`drafts`, the bar over the scene):
	 * every map's as the editor opens, the open map's alone (`key`) as a map is opened; the open map's only where it is
	 * not the same
	 */
	private offerDrafts(key?: string): void {
		const opened = this.host.map
		void loadDrafts(this.host.game, this.host.runtime.storage).then((drafts) => {
			// left while they were read, or another map opened
			if (this.host.disposed || (key !== undefined && (this.host.map !== opened || this.draftKey !== key))) return
			const offered = drafts.filter((draft) => {
				if (key !== undefined && draft.key !== key) return false
				if (this.host.drafts.some((other) => other.key === draft.key && other.at === draft.at)) return false
				const saved = draft.mapId ? (storedMap(draft.mapId, this.host.runtime.storage)?.saved ?? 0) : 0
				if (draft.at <= saved) return false
				return draft.key !== this.draftKey || JSON.stringify(draft.map) !== JSON.stringify(serializeMap(this.host.map))
			})
			if (!offered.length) return
			this.host.drafts = [...offered, ...this.host.drafts]
			this.host.changes.mark('map')
		})
	}

	/**
	 * Keeps drafts every so often from now on, as the editor's settings say (`EditorPrefs.draftEvery`: none for 0):
	 * asked again as they change
	 */
	keepDrafts(): void {
		clearInterval(this.draftTimer)
		this.draftTimer = undefined
		const every = this.host.prefs.draftEvery
		if (this.started && every > 0 && !this.host.disposed) this.draftTimer = setInterval(() => this.keepDraft(), every * 1000)
	}

	/** Stops the autosave timer that keeps drafts of the map */
	dispose(): void {
		clearInterval(this.draftTimer)
	}

	/**
	 * The game's map file to start on (`startFile`), where nothing was kept and the project has it: opened as File ›
	 * Open opens it, unless something was done on the start map while it was read. A project without the file yet (a
	 * map made in code, not saved) starts on the game's map, and is not asked for a file it does not have
	 */
	private openStartFile(): void {
		const { host } = this
		const name = host.startFile
		if (!name || host.mapId || host.file || !this.host.project.has()) return
		const before = host.doc.map
		const still = () => !host.disposed && host.doc.map === before && !this.dirty && !host.mapId && !host.file
		void (async () => {
			if (!(await this.host.project.listMaps(host.game)).some((map) => map.name === name)) return
			await this.openFile(name, still)
		})().catch((error: unknown) => {
			clientLog.warn('editor', `the map file "${name}" to start on could not be read: started on the game's map`, { error: errorFields(error) })
		})
	}

	/**
	 * Opens a map file of the project by name, as File › Open does: read with its version, so Save writes it back. False
	 * when it was not opened (`still` said no once it was read, the map is not the game's); rejects when it cannot be read
	 */
	async openFile(name: string, still: () => boolean = () => true): Promise<boolean> {
		const map = await this.host.project.loadMap(this.host.game, name)
		return still() && this.open(map, undefined, name)
	}

	/**
	 * Why a map cannot be opened here, or nothing when it can: one made for another game is that game's to edit.
	 * A map that does not say (they did not, once) becomes this game's
	 */
	refusal(map: GameMap): string | undefined {
		const { rules: game } = this.host.options
		if (map.game !== undefined && map.game !== game.id) return `"${map.name}" is a map for the game "${map.game}": open it in that game's editor`
		map.game = game.id
		return undefined
	}

	/** What to say about a map that holds types the game does not have, or nothing */
	strangersNote(): string {
		const { types, objects, camps } = this.host.doc.info.strangers()
		const { strangeTiles } = this.host.doc
		const notes: string[] = []
		if (types.length) {
			const where = [objects.length && `${objects.length} objects`, camps.length && `${camps.length} camps`].filter(Boolean).join(' and ')
			notes.push(`${where} are of types this game does not have (${types.join(', ')}). They are kept in the map, and shown as boxes`)
		}
		if (strangeTiles.length)
			notes.push(`The ground is painted with tiles this game does not have (${strangeTiles.join(', ')}). They are kept in the map`)
		return notes.join('. ')
	}

	/**
	 * Takes up a draft from before (one of `drafts`) in the place of the map open, or throws it away. Either way it is
	 * no longer kept, and the others are still offered
	 */
	takeDraft(draft: Draft, take: boolean): void {
		this.host.drafts = this.host.drafts.filter((other) => other !== draft)
		void clearDraft(this.host.game, draft.key, this.host.runtime.storage)
		if (take) {
			// with its files as they were: a ground of a picture drawn with its picture, not only its colour
			this.taking = true
			try {
				if (this.open(parseMap(draft.map), draft.mapId, draft.file, draft.pack)) {
					this.changedUnrecorded()
					this.host.say('The draft is back: save it to keep it')
				}
			} finally {
				this.taking = false
			}
		}
		this.host.changes.mark('map')
	}

	/** The map's version as its last draft was kept */
	private draftOf = ''

	/** Keeps a draft of the map as it is, when it has changes: offered again if the page goes before they are saved */
	keepDraft(): void {
		// (a prefab's stage is the prefab's to save: no draft of a map; nor halfway through a drag, a stroke: at the next)
		if (!this.dirty || this.host.plays.paused || this.host.prefabEditing || this.host.doc.history.open) return
		// (nothing changed since the last draft: the map is not written again, OD2)
		const version = `${this.host.doc.version}|${Object.keys(this.host.pack).length}`
		if (version === this.draftOf) return
		this.draftOf = version
		const pack = Object.keys(this.host.pack).length ? this.host.pack : undefined
		const draft = {
			key: this.draftKey,
			name: this.host.map.name,
			map: serializeMap(this.host.map),
			mapId: this.host.mapId,
			file: this.host.file,
			pack
		}
		this.draftKept = draft.key
		void saveDraft(this.host.game, { ...draft, at: Date.now() }, this.host.runtime.storage).catch(() => undefined)
	}

	/** After a save: the map's draft forgotten, under the key it was kept under and the one it has now (a first save gives it a file) */
	private clearDrafts(): void {
		for (const key of new Set([this.draftKept, this.draftKey])) if (key) void clearDraft(this.host.game, key, this.host.runtime.storage)
		this.draftKept = undefined
	}

	/** Saves the map to the project file when there is a project, else in the browser; gives back whether it was saved */
	async save(options: { force?: boolean } = {}): Promise<boolean> {
		// a prefab's stage: the prefab is what is saved
		if (this.host.prefabEditing) return this.host.said(await this.host.clipboard.savePrefabStage()).ok
		if (!this.host.project.has()) return this.keep()
		// a map that has no file yet gets one called as the map is, unless that is another map's
		const name = this.host.file ?? mapFileStem(this.host.map.name)
		try {
			if (!this.host.file && (await this.host.project.listMaps(this.host.game)).some((map) => map.name === name)) {
				this.host.say(`The project has a map file "${name}" already: give this map another name, or open that one`)
				return false
			}
			const { file } = await this.host.project.saveMap(this.host.game, name, this.host.map, options)
			// the map has its file now: if the files it brings fail below, the next save is of this file, not of a new one
			this.host.file = name
			// the files it brings (a ground made of a picture), beside it: the project's map has them when it is opened again
			await this.host.project.saveMapFiles(this.host.game, name, this.host.pack)
			this.saved()
			this.clearDrafts()
			this.host.say(`Saved ${file}`)
			this.host.bus.emit('file.saved', { file: name, id: this.host.mapId })
			return true
		} catch (error) {
			if (error instanceof MapChanged) return this.conflict(name)
			clientLog.error('editor', 'the map could not be saved', { error: errorFields(error) })
			this.host.say(error instanceof Error ? error.message : String(error))
			return false
		}
	}

	/** The file changed on disk since it was opened: as the person says, theirs, mine, or this one as another file */
	private async conflict(name: string): Promise<boolean> {
		const chosen = await this.host.shell.resolveConflict(name)
		if (chosen === 'mine') return this.save({ force: true })
		if (chosen === 'theirs') {
			const theirs = await this.host.project.loadMap(this.host.game, name)
			this.open(theirs, undefined, name)
			this.host.say(`Loaded ${name} as it is on disk`)
			return false
		}
		if (chosen === 'copy') {
			const taken = new Set((await this.host.project.listMaps(this.host.game)).map((map) => map.name))
			let copy = `${name}-2`
			for (let n = 3; taken.has(copy); n++) copy = `${name}-${n}`
			this.host.file = copy
			return this.save()
		}
		this.host.say(`${name} changed on disk since it was opened: not saved`)
		return false
	}

	/**
	 * Whether the map's file changed on disk since it was opened or saved here (asked as the window gets the focus):
	 * loaded as it is, where nothing here is unsaved; said, where something is, for the save to ask
	 */
	async checkFile(): Promise<void> {
		const name = this.host.file
		if (!name || !this.host.project.has()) return
		const had = this.host.project.mapVersion(this.host.game, name)
		if (had === undefined) return
		let now: string | null
		try {
			now = await this.host.project.currentMapVersion(this.host.game, name)
		} catch {
			// the dev server gone for a moment: asked again as the editor gets the focus back
			return
		}
		if (now === had || name !== this.host.file) return
		if (now === null) return this.host.say(`${name} is no longer on disk: saving makes it again`)
		if (this.dirty) return this.host.say(`${name} changed on disk: saving asks what to keep`)
		this.open(await this.host.project.loadMap(this.host.game, name), undefined, name)
		this.host.say(`${name} changed on disk, and was loaded again`)
	}

	/**
	 * Keeps the map in the browser, with its files: where a built editor saves, and what a game started from the editor
	 * plays. False when there was no room
	 */
	private async keep(): Promise<boolean> {
		try {
			this.host.mapId = await saveMap(
				this.host.map,
				this.host.mapId,
				this.host.file,
				this.host.pictureOf(this.host.map, LIST_PICTURE),
				this.host.runtime.storage
			)
			await savePack(this.host.mapId, this.host.pack, this.host.runtime.storage)
			if (!this.host.project.has()) {
				this.saved()
				this.clearDrafts()
				this.host.say(`Saved ${this.host.map.name}`)
				this.host.bus.emit('file.saved', { file: this.host.file, id: this.host.mapId })
			}
			return true
		} catch (error) {
			clientLog.error('editor', 'the map could not be kept in the browser', { error: errorFields(error) })
			this.host.say('The browser has no room left for the map. Export it to a file instead')
			return false
		}
	}

	/** Before a game is started on the map: what is in the project is brought up to date, and the browser has what the game will play */
	async ready(): Promise<boolean> {
		if (this.host.file && this.dirty && !(await this.save())) return false
		return this.keep()
	}

	/** Hands the map to the browser to download: as a map file, or a `.vgmap` with the files it brings when it has any */
	exportFile(): void {
		if (!Object.keys(this.host.pack).length) exportMap(this.host.map)
		else {
			const url = URL.createObjectURL(new Blob([mapArchive(this.host.map, this.host.pack) as BlobPart], { type: 'application/zip' }))
			const link = document.createElement('a')
			link.href = url
			link.download = archiveName(this.host.map)
			link.click()
			setTimeout(() => URL.revokeObjectURL(url), 1000)
		}
		this.host.say(
			`Exported ${this.host.map.name}${Object.keys(this.host.pack).length ? `, with ${Object.keys(this.host.pack).length} files of its own` : ''}`
		)
	}

	/** Opens a map from a file: a map file, or a `.vgmap` with the files the map brings */
	async importFile(file: File): Promise<void> {
		try {
			const bytes = new Uint8Array(await file.arrayBuffer())
			const { map, pack } = isArchive(bytes) ? await readMapArchive(bytes) : { map: await importMap(file), pack: {} }
			if (this.open(map, undefined, undefined, pack)) this.host.say(this.strangersNote() || `Imported ${map.name}`)
		} catch (error) {
			this.host.say(error instanceof Error ? error.message : String(error))
		}
	}

	/** The map brings these files with it from now on (`MapPack`), the game's assets looked up after them */
	private usePack(pack: MapPack): void {
		this.host.pack = pack
		this.host.assets.setPack(pack)
		// what is drawn or heard with them is again
		this.host.drawing.invalidate('things', 'sounds', 'look')
		this.host.drawing.terrainView.setLooks(this.host.drawing.groundLooks())
		this.host.changes.mark('map')
	}

	/** Puts a file in the files the map brings, at a path where its kind goes (`sounds/falls.mp3`), or a test point (`tests/2m05s.save.json`) */
	addToPack(path: string, data: Uint8Array): void {
		if (!isMapFilePath(path))
			throw new Error(`${path} is not a file a map can bring: a model, a sound, a picture, where its kind goes, or a test point in tests/`)
		this.usePack({ ...this.host.pack, [path]: data })
		this.changedUnrecorded()
	}

	/**
	 * Keeps a working file of the map's (a replay of Play here) among its files and writes them where they are kept
	 * (the project's `<map>.files/`, the browser's pack of the map) at once, without the map counting as changed and
	 * without saving it: a map that is kept nowhere yet has it in its pack until it is saved. Whether it was written
	 */
	async keepFile(path: string, data: Uint8Array): Promise<boolean> {
		if (!isMapFilePath(path)) throw new Error(`${path} is not a file a map can bring`)
		this.usePack({ ...this.host.pack, [path]: data })
		try {
			if (this.host.project.has()) {
				if (!this.host.file) return false
				await this.host.project.saveMapFiles(this.host.game, this.host.file, this.host.pack)
				return true
			}
			if (!this.host.mapId) return false
			await savePack(this.host.mapId, this.host.pack, this.host.runtime.storage)
			return true
		} catch (error) {
			clientLog.error('editor', 'a file of the map could not be written', { error: errorFields(error), path })
			return false
		}
	}

	/** Takes a file out of the files the map brings */
	removeFromPack(path: string): void {
		const { [path]: _, ...rest } = this.host.pack
		this.usePack(rest)
		this.changedUnrecorded()
	}

	/**
	 * Opens a map in the place of the one open. A `history` given is the map's own from before (see `editPrefab`), its
	 * steps kept; otherwise the history starts again
	 */
	open(
		map: GameMap,
		id: string | undefined,
		file: string | undefined = id ? storedMap(id, this.host.runtime.storage)?.file : undefined,
		pack?: MapPack,
		history?: MapHistory
	): boolean {
		const refusal = this.refusal(map)
		if (refusal) {
			this.host.say(refusal)
			return false
		}
		// a map pinned as a tab is kept as it is, for its tab
		this.host.tabs.leaving()
		this.host.mapId = id
		this.host.file = file
		this.host.selection.clear()
		// (with what a tool picked does: the strip lights the select tool, a brush's overlay goes)
		this.host.setTool({ kind: 'select' })
		// in the place of the map open: the very map editor and terrain everything holds on to stay, with the symmetry and
		// the history's length, and what follows a change is told as before
		this.host.doc.open(map, history)
		// a map of no file and no place in the browser is one to save; one opened from either is as saved
		this.opened(!id && !file)
		// its files, those it came with, first: the ground is drawn with its pictures from the start (and with those the
		// browser keeps with it once they are read). That draws the map's own tiles too, which the game may not have
		this.usePack(pack ?? {})
		if (!pack && id) this.loadPackOf(id)
		else if (!pack && file && this.host.project.has()) this.loadFilesOf(file)
		this.host.drawing.invalidate('ground')
		this.host.camera.lookAt({ x: map.width / 2, z: map.depth / 2 })
		this.host.drawing.refresh()
		this.host.say(this.strangersNote())
		// a map of a file or the browser's that has a draft newer than it saved: offered (not one taken up, nor a tab's)
		if (this.started && !this.taking && !history && (id || file)) this.offerDrafts(this.draftKey)
		this.host.bus.emit('file.opened', { file, id })
		return true
	}

	/** The files a map of the project brings, kept beside its file, once they are read, if it is still the map open */
	private loadFilesOf(file: string): void {
		void this.host.project.loadMapFiles(this.host.game, file).then(
			(pack) => {
				if (!this.host.disposed && this.host.file === file && Object.keys(pack).length) this.usePack(pack)
			},
			(error: Error) => clientLog.warn('editor', `the files of ${file} could not be read`, { error: errorFields(error) })
		)
	}

	/** The files the browser keeps with a map, once they are read, if it is still the map open */
	loadPackOf(id: string): void {
		void loadPack(id, this.host.runtime.storage).then((pack) => {
			if (!this.host.disposed && this.host.mapId === id && Object.keys(pack).length) this.usePack(pack)
		})
	}
}
