import { createSignal } from 'solid-js'
import { matchWords, wordsOf } from '@v12-engine/client/kit'
import type { EditorClient } from '#editor/editor/EditorClient'
import { done, type EditorResult, refused } from '#editor/editor/result'
import type { CodeDefinition, CodeFile, ScaffoldKind } from '#editor/editor/project'

/**
 * What the code reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type CodeHost = Pick<EditorClient, 'campaign' | 'data' | 'game' | 'panels' | 'project' | 'say'>

/**
 * A line of a file that a search found
 *
 * @beta
 */
export interface CodeHit {
	/** Counted from 1 */
	line: number
	/** The text of the line */
	text: string
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error))

/**
 * The game's code, shown and not edited (E2E plan EDF6, decision 3): the files of the game's folder with the definitions
 * found in them, one file read, searched, and opened in the code editor (VS Code stays the editor of code). What the
 * Code panel shows, in code
 *
 * A part of the editor, as it gives it (`editor.code`)
 *
 * @beta
 */
export class EditorCode {
	private readonly filesRead = createSignal<readonly CodeFile[]>([])
	private readonly loadedYet = createSignal(false)
	private readonly shownPath = createSignal<string | undefined>(undefined)
	private readonly shownText = createSignal<string | undefined>(undefined)
	private readonly shownLine = createSignal<number | undefined>(undefined)
	private readonly queryText = createSignal('')
	private readonly stubFolders = createSignal<readonly string[]>([])
	private asked = 0

	/** @internal */
	constructor(private readonly host: CodeHost) {}

	/** The files of the game, as `load` last read them. A signal */
	files(): readonly CodeFile[] {
		return this.filesRead[0]()
	}

	/** Whether `load` has answered once. A signal */
	loaded(): boolean {
		return this.loadedYet[0]()
	}

	/** The file shown, by its path from the game's folder. A signal */
	path(): string | undefined {
		return this.shownPath[0]()
	}

	/** The text of the file shown: none until it is read. A signal */
	text(): string | undefined {
		return this.shownText[0]()
	}

	/** The line to scroll to and mark in the file shown, from 1. A signal */
	line(): number | undefined {
		return this.shownLine[0]()
	}

	/** The definitions found in the file shown */
	definitions(): readonly CodeDefinition[] {
		return this.files().find((file) => file.path === this.path())?.definitions ?? []
	}

	/** The search words. A signal */
	query(): string {
		return this.queryText[0]()
	}

	/** Searches: the files list narrows to those whose path or definitions say every word, and `hits` finds the lines of the file shown */
	search(query: string): void {
		this.queryText[1](query)
	}

	/** The files that match the search (every one with none): by their path, or a definition in them */
	matching(): readonly CodeFile[] {
		const query = this.query().trim()
		if (!query) return this.files()
		return this.files().filter((file) => matchWords(query, [file.path, ...file.definitions.map((definition) => definition.name)].join(' ')))
	}

	/** The lines of the file shown that have every word of the search (not case sensitive; the kit's `matchWords`): none for no search */
	hits(): CodeHit[] {
		const words = wordsOf(this.query())
		const text = this.text()
		if (!words.length || text === undefined) return []
		const out: CodeHit[] = []
		text.split('\n').forEach((line, index) => matchWords(words, line) && out.push({ line: index + 1, text: line.trim() }))
		return out
	}

	/** Reads the list of the game's files again. What cannot be read is said */
	async load(): Promise<void> {
		const asked = ++this.asked
		const { project, game } = this.host
		const files = project.has() ? await project.codeFiles(game).catch((error: unknown) => (this.host.say(message(error)), [])) : []
		if (asked !== this.asked) return
		this.filesRead[1](files)
		this.loadedYet[1](true)
		await this.loadScaffolds()
		// the file shown is read again, if it is still there
		const path = this.path()
		if (path !== undefined) {
			if (files.some((file) => file.path === path)) await this.show(path, this.line())
			else this.clear()
		}
	}

	private clear(): void {
		this.shownPath[1](undefined)
		this.shownText[1](undefined)
		this.shownLine[1](undefined)
	}

	/** Shows a file of the game, at a line. Whether it could be read (a path out of the game's folder is refused by the dev server) */
	async show(path: string, line?: number): Promise<boolean> {
		try {
			const read = await this.host.project.readCode(this.host.game, path)
			this.shownPath[1](read.path)
			this.shownText[1](read.text)
			this.shownLine[1](line)
			return true
		} catch (error) {
			this.host.say(message(error))
			return false
		}
	}

	/** Opens the file shown, or `path`, in the code editor (at a line): the game's folder first. Where there is a project */
	async openInEditor(path = this.path(), line = this.line()): Promise<void> {
		if (path === undefined) return
		const { project, game } = this.host
		await project.openInEditor(`${project.folder(game)}/${path}`, line)
	}

	/** The folders the project lets new code be written into (`editorFiles({ scaffold })`), as last read: none by default. A signal */
	scaffoldFolders(): readonly string[] {
		return this.stubFolders[0]()
	}

	/** Reads which folders those are */
	async loadScaffolds(): Promise<void> {
		const { project, game } = this.host
		const folders = project.has()
			? await project.scaffolds(game).then(
					(answer) => answer.folders,
					() => []
				)
			: []
		this.stubFolders[1](folders)
	}

	/**
	 * New with code: a stub from the editor's templates written into a folder the project lists (never over a file) and
	 * opened in the code editor, and the data side made at once: a unit type or an ability is a new definition of the
	 * game's data (`editor.data.make`, kept by Keep; a game that lets nothing of that kind be changed has the code alone),
	 * a mission a mission of the game's campaign file where it has one. An order, a system and a panel are code alone.
	 * Done with the file from the project's root, or refused saying why, with nothing made
	 */
	async newWithCode(kind: ScaffoldKind, id: string, name?: string, folder?: string): Promise<EditorResult<string>> {
		const { project, game, data, campaign } = this.host
		const trimmed = id.trim()
		if (!project.has()) return refused('There is no project to write code in: run the editor from the dev server')
		const dataKind = kind === 'unit' ? 'units' : kind === 'ability' ? 'abilities' : undefined
		if (dataKind && data.value(dataKind, trimmed, 'id') !== undefined) return refused(`There is already a ${kind} "${trimmed}"`)
		const missions = kind === 'mission' ? await campaign.load().catch(() => undefined) : undefined
		if (missions?.missions.some((mission) => mission.id === trimmed)) return refused(`The campaign has a mission ${trimmed} already`)
		const made = dataKind ? data.make(dataKind, trimmed, name) : undefined
		let written: { file: string; line: number }
		try {
			written = await project.scaffoldStub(game, { kind, id: trimmed, name, folder })
		} catch (error) {
			// nothing of it stays
			if (dataKind && made?.ok) data.remove(dataKind, trimmed)
			return refused(message(error))
		}
		if (missions)
			await campaign.addMission({ id: trimmed, ...(name?.trim() && { name: name.trim() }) }).catch((error: unknown) => this.host.say(message(error)))
		await project.openInEditor(written.file, written.line).catch((error: unknown) => this.host.say(message(error)))
		const inFolder = `${project.folder(game)}/`
		await this.load()
		if (written.file.startsWith(inFolder)) await this.show(written.file.slice(inFolder.length), written.line)
		const side = made?.ok
			? `, and ${trimmed} is in the Data panel: keep it to have it in data.json`
			: missions
				? ', and it is a mission of the campaign'
				: ''
		this.host.say(`${written.file} is written${side}`)
		return done(written.file)
	}

	/** Shows where something of the game is defined (`id: 'x'`) in this panel, opened: the first definition of that name. Whether one was found */
	async showDefinition(name: string): Promise<boolean> {
		if (!this.loaded()) await this.load()
		const found = this.files()
			.flatMap((file) => file.definitions.map((definition) => ({ file, definition })))
			.find(({ definition }) => definition.name === name)
		if (!found) {
			this.host.say(`Nothing in the game's code defines ${name}`)
			return false
		}
		this.host.panels.open('code')
		return this.show(found.file.path, found.definition.line)
	}
}
