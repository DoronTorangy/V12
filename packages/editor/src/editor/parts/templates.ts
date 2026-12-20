import { type GameMap, cloneMap, mapText, parseMap } from '@v12-engine/engine'
import type { EditorClient } from '#editor/editor/EditorClient'

/**
 * What the templates part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type TemplatesHost = Pick<EditorClient, 'changes' | 'files' | 'map' | 'mayDiscard' | 'open' | 'say'>

/**
 * The folder of the game's files the templates are kept in, each `<name>.vgmap.json`
 *
 * @beta
 */
export const TEMPLATES_FOLDER = 'templates'

/** What ends a template's file: a map file's */
const TEMPLATE_FILE = '.vgmap.json'

/** A template's name: letters, numbers, dashes and underscores, as a map's file is called */
const TEMPLATE_NAME = /^[a-z0-9][a-z0-9_-]*$/i

/**
 * Where a template is kept among the game's files (`templates/<name>.vgmap.json`). Throws for a name that is not
 * letters, numbers and dashes
 *
 * @beta
 */
export function templatePath(name: string): string {
	if (!TEMPLATE_NAME.test(name)) throw new Error(`"${name}" is no name for a template: letters, numbers and dashes`)
	return `${TEMPLATES_FOLDER}/${name}${TEMPLATE_FILE}`
}

/**
 * A map as a template keeps it (campaign plan EQ12): its size, ground, cliffs and water, players and forces, look,
 * markers, cameras and settings, without what stands on it (objects, camps, doodads) or is painted on it (the tiles,
 * the game's layers of cells), nor the editor's own of it (groups, selections kept: of things that are gone), nor
 * where a generator made it. A copy: the map is not changed
 *
 * @beta
 */
export function mapTemplate(map: GameMap, name = map.name): GameMap {
	const copy = cloneMap(map)
	copy.name = name
	copy.objects = []
	copy.camps = []
	copy.doodads = []
	copy.tiles = new Uint8Array(copy.tiles.length)
	delete copy.cells
	delete copy.editor
	delete copy.generated
	return copy
}

/**
 * Maps to start from (campaign plan EQ12): the map open now kept without what stands or is painted on it
 * (`mapTemplate`), as a file of the game's (`templates/<name>.vgmap.json`: the project's folder of the game, or this
 * browser without one), and a new map made of one (File › New). What File › Save as template and New from template do,
 * in code
 *
 * A part of the editor, as it gives it (`editor.templates`)
 *
 * @beta
 */
export class EditorTemplates {
	/** The templates by name, as last listed: what the File menu shows at once */
	private known: string[] = []
	private listed = false

	/** @internal */
	constructor(private readonly host: TemplatesHost) {}

	/** The templates as last listed (`list`), by name: listed the first time it is asked */
	names(): string[] {
		if (!this.listed) void this.list()
		return this.known
	}

	/** The game's templates, by name, from where its files are kept */
	async list(): Promise<string[]> {
		this.listed = true
		const files = await this.host.files.list(TEMPLATES_FOLDER).catch(() => [])
		const names = files
			.filter(
				(path) => path.startsWith(`${TEMPLATES_FOLDER}/`) && path.endsWith(TEMPLATE_FILE) && !path.slice(TEMPLATES_FOLDER.length + 1).includes('/')
			)
			.map((path) => path.slice(TEMPLATES_FOLDER.length + 1, -TEMPLATE_FILE.length))
			.sort()
		if (names.join('\n') !== this.known.join('\n')) {
			this.known = names
			this.host.changes.mark('files')
		}
		return names
	}

	/** Keeps the map open now as a template under a name, at once (over one of that name). Gives back its path */
	async save(name: string): Promise<string> {
		const path = templatePath(name)
		await this.host.files.write(path, mapText(mapTemplate(this.host.map, name)), { now: true })
		await this.list()
		this.host.say(`Kept as the template ${name}`)
		return path
	}

	/** A template, read: none for one that is not there */
	async read(name: string): Promise<GameMap | undefined> {
		const text = await this.host.files.read(templatePath(name))
		return text === undefined ? undefined : parseMap(JSON.parse(text))
	}

	/**
	 * A new map made of a template, opened as a map not saved yet (as New map is), once the map open now may be let go
	 * of. False where there is no such template, or the map is kept
	 */
	async open(name: string): Promise<boolean> {
		const map = await this.read(name)
		if (!map) {
			this.host.say(`There is no template ${name}`)
			return false
		}
		if (!(await this.host.mayDiscard())) return false
		return this.host.open(map, undefined)
	}

	/** Takes a template away, at once */
	async remove(name: string): Promise<void> {
		await this.host.files.remove(templatePath(name), { now: true })
		await this.list()
	}
}
