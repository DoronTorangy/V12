/**
 * The map editor's way to the files of the project, while developing: a plugin of the dev server that lists, reads
 * and writes the maps of a game, in `src/games/<game>/maps`. A map is a file of the repository, next to the code that
 * reads it (`import road from './maps/road.vgmap.json'`), not something kept in a browser.
 *
 * The asset files of a game go through here too (see `assetFiles.ts`).
 *
 * Only in `vite dev`, never in a build. It writes map files and the names file next to each, in a `maps` folder of a
 * game that exists, and nothing else anywhere: what it is sent is read as a map and written out again by the reader
 * here, so nothing that is not a map gets onto the disk. New code goes one way alone: a stub from the templates of
 * `scaffold/`, into a folder the project lists (`scaffoldFiles.ts`).
 */
import { createHash } from 'node:crypto'
import { mkdir, readdir, readFile, rm, stat } from 'node:fs/promises'
import { dirname, join, resolve, sep } from 'node:path'
import type { Plugin } from 'vite'
import type { GameIdSources, GameMap } from '@v12-engine/engine'
import { announceFileChanges, ASSET_EVENTS_MODULE, assetEventsScript } from './gameFileEvents.ts'
import { isWriting, oneAtATime, writeWhole } from './diskWrites.ts'
import { type AssetFile, answerAssets, isAssetRequest, writable } from './assetFiles.ts'
// a type only: the client's plugin is not loaded from here, so that this file runs in Node as it is written, wherever
// the client's package is (its built files or its source)
import type { PackageFiles } from '@v12-engine/client/vite'
import { type EditorFilesOptions, layoutOf, type ProjectLayout } from './projectLayout.ts'
import { exists, projectFacts, relative, sources } from './projectFacts.ts'
import { listCode, readCode } from './codeFiles.ts'
import { SCAFFOLD_KINDS, scaffoldFolders, writeStub } from './scaffoldFiles.ts'
import { answerFbx, isFbxRequest } from './fbxFiles.ts'
import { isRunRequest, refusedRun, RUN_EVENT, ScriptRunner } from './runScripts.ts'

export type { EditorFilesOptions, ProjectLayout } from './projectLayout.ts'
export type { ScaffoldKind } from './scaffoldFiles.ts'
export { layoutOf } from './projectLayout.ts'

/**
 * The name the client's plugin of the shared art goes by (`assetsPackage`, `ASSETS_PLUGIN` of `@v12-engine/client/vite`)
 *
 * @internal
 */
export const ASSETS_PLUGIN = 'v12-assets'

/**
 * What the engine says a map file is: how to read one, and how to write it and its names. Handed in, not imported:
 * the config of the dev server loads this file, and the engine is loaded by the dev server once it runs
 *
 * @beta
 */
export interface MapFiles {
	/** Reads a map from the parsed JSON of a map file; throws when the data is not a map */
	parseMap(data: unknown): GameMap
	/** Writes a map as the text of its file */
	mapText(map: GameMap): string
	/** The source of the generated names file for the map file `stem`, made from the map's objects */
	mapNamesSource(stem: string, map: GameMap): string
	/** What the engine writes of a game's ids from its files (`gameIdsSource`): without it, `<game>.ids.ts` is not written */
	gameIdsSource?(game: string, sources: GameIdSources): string
	/** What the client says a `looks.json` is (`packages/client/src/client/looksFile.ts`): without them, the looks are not answered */
	readLooksFile?(data: unknown): Record<string, unknown>
	/** Checks and reads one entry of a `looks.json` from its parsed data; `what` names it in the error */
	readLooksEntry?(data: unknown, what?: string): unknown
	/** Writes a looks file as the text of `looks.json` */
	looksText?(file: Record<string, unknown>): string
	/** What the engine says a scenario file is (`readScenario`): without it, scenarios are not written */
	readScenario?(data: unknown): { name: string; game: string }
	/** The kinds of definition the engine keeps data of (`DATA_KINDS`): what the game's data is written of, and nothing else */
	DATA_KINDS: readonly string[]
}

/**
 * Where the editor asks, under the address of the dev server
 *
 * @internal
 */
export const EDITOR_FILES = '/__editor/'
/** Games and maps are called by letters, numbers and dashes: nothing that could lead out of their folder */
const NAME = /^[a-z0-9][a-z0-9_-]*$/i
const MAP_FILE = '.vgmap.json'
/** A selection saved under a name, to put down again (see `Clip`) */
const PREFAB_FILE = '.prefab.json'
/** What unit types look like as data, next to a game's code (see `layLooks`) */
const LOOKS_FILE = 'looks.json'
const NAMES_FILE = '.names.ts'
/** The ids of a game from its files, beside them: `td.ids.ts` (CG1) */
const IDS_FILE = '.ids.ts'
/** The folder beside a map's file with the files it brings: `road.files/` */
const MAP_FILES = '.files'
/** A test point of a map, in its files: a game saved from the editor's Play here, to play from again (the editor's `isTestPointPath`) */
const TEST_POINT = /^tests\/[a-z0-9_][a-z0-9_.-]*\.save\.json$/i
/** A replay of a map, in its files: a game played over the editor, recorded (the editor's `isReplayPath`) */
const REPLAY = /^replays\/[a-z0-9_][a-z0-9_.-]*\.json$/i

/** Every file in a folder and down, by its path from it with `/` between: none for a folder that is not there */
async function filesUnder(folder: string, under = ''): Promise<string[]> {
	if (!(await exists(join(folder, under)))) return []
	const out: string[] = []
	for (const entry of await readdir(join(folder, under), { withFileTypes: true })) {
		const path = under ? `${under}/${entry.name}` : entry.name
		if (entry.isDirectory()) out.push(...(await filesUnder(folder, path)))
		else out.push(path)
	}
	return out
}
/**
 * What unit types look like and the game's data: the editor writes them, and a page that is open must not load again
 * for it. (A map or a prefab is the editor's only where it wrote it, `writtenFiles`: one a teammate's `git pull` brings
 * loads the page again)
 */
const WRITTEN = /[\\/]games[\\/][^\\/]+[\\/](looks|tuning|tracks|data|fx|quality)\.json$/
/**
 * The files the editor wrote (a map, its names, a prefab, a game's own file of `game-files`), until the dev server
 * hears of them: a page that imports one (`import waves from './waves.json'`) is not loaded again for it, with the
 * editor open in it. One it did not write is somebody else's, and loads the page
 */
const writtenFiles = new Set<string>()

/** Writes a file the editor makes, marked as its own until the dev server hears of it; one that would not change is left, and not marked (no change to hear of) */
async function writeOwn(file: string, text: string): Promise<void> {
	if ((await exists(file)) && (await readFile(file, 'utf8')) === text) return
	writtenFiles.add(resolve(file))
	await writeWhole(file, text)
}
/** Of those, what a game's modules take while it runs where they say so (hot reload): its data and its looks */
const TAKEN_HOT = /[\\/]games[\\/][^\\/]+[\\/](looks|data|fx|quality)\.json$/
/** The values of a game's definitions changed in the editor (see `layData`) */
const DATA_FILE = 'data.json'

/** Values of a definition as its fields nest them, and `null` for a field taken out; a list of things (an ability's effects) whole */
interface DataEntry {
	[field: string]: DataLeaf | DataLeaf[] | DataEntry | (DataLeaf | DataEntry)[]
}
type DataLeaf = number | string | boolean | null

/** What is sent as values of a definition, checked: numbers, words, yes or no, lists of them and of things, nested a few deep */
function dataEntry(data: unknown, depth: number): DataEntry {
	if (typeof data !== 'object' || data === null || Array.isArray(data) || depth > 5) throw new Error('That is not values of a definition')
	const leaf = (value: unknown) =>
		value === null ||
		typeof value === 'boolean' ||
		(typeof value === 'string' && value.length <= 200) ||
		(typeof value === 'number' && Number.isFinite(value))
	return Object.fromEntries(
		Object.entries(data).map(([key, value]) => {
			if (!/^[\w$]+$/.test(key)) throw new Error(`"${key}" is no field`)
			if (leaf(value)) return [key, value as DataLeaf]
			if (Array.isArray(value) && value.every(leaf)) return [key, value as DataLeaf[]]
			// a list of things, or of words and things (a computer's build order: `['farm', { type: 'grunt', count: 2 }]`)
			if (Array.isArray(value) && value.length <= 64)
				return [key, value.map((each) => (leaf(each) ? (each as DataLeaf) : dataEntry(each, depth + 1)))]
			return [key, dataEntry(value, depth + 1)]
		})
	)
}

/**
 * What `b` says over what `a` has, at any depth; a `null` takes a field out, and what is left empty goes too. Places
 * said over a list of things the file has whole (`{ 0: { amount: 50 } }` over an ability's effects) go into it
 */
function mergeEntry(a: DataEntry, b: DataEntry): DataEntry {
	const out: DataEntry = { ...a }
	for (const [key, value] of Object.entries(b)) {
		const before = out[key]
		const isEntry = (each: unknown): each is DataEntry => typeof each === 'object' && each !== null && !Array.isArray(each)
		if (value === null) delete out[key]
		else if (isEntry(value) && Array.isArray(before) && Object.keys(value).every((place) => /^\d+$/.test(place))) {
			const list = [...before] as unknown[]
			for (const [place, each] of Object.entries(value)) {
				const there = list[Number(place)]
				list[Number(place)] = isEntry(each) && isEntry(there) ? mergeEntry(there, each) : each
			}
			out[key] = list as DataEntry[]
		} else if (typeof value === 'object' && !Array.isArray(value)) {
			const inner = mergeEntry(typeof before === 'object' && before !== null && !Array.isArray(before) ? before : {}, value)
			if (Object.keys(inner).length) out[key] = inner
			else delete out[key]
		} else out[key] = value
	}
	return out
}

const sortedKeys = <T>(record: Record<string, T>): Record<string, T> =>
	Object.fromEntries(
		Object.keys(record)
			.sort()
			.map((key) => [key, record[key]])
	)

/** A map of 512 by 512 with many thousands of objects is a few megabytes */
const MAX_BODY = 64 * 1024 * 1024

/**
 * What the editor's file handler answers to a request: a status, a body and headers
 *
 * @beta
 */
export interface FileAnswer {
	/** The HTTP status of the answer */
	status: number
	/** The answer's content, sent as the response body */
	body: unknown
	/** Headers besides the body's type: a map's version (`x-map-version`) */
	headers?: Record<string, string>
}

/**
 * The version of a map file: a hash of what is in it. The editor is given it with the map, and sends it back as it
 * saves: a file that changed since (a teammate's work, after a pull) is not written over without asking (S25)
 *
 * @beta
 */
export const mapVersion = (text: string): string => createHash('sha1').update(text).digest('hex').slice(0, 16)

const refuse = (status: number, error: string): FileAnswer => ({ status, body: { error } })

/**
 * Where something of the code is defined, by its id: the first `id: '<id>'` in the game's folder, then in the other
 * games and the engine, then in the rest of the project's code (the scenes of its app). Definitions are plain objects that do not know where they were written, so the code is
 * searched. `key` is another property to look for: `check:` for the game's checks
 *
 * @beta
 */
export async function definitionOf(
	project: string | ProjectLayout,
	game: string,
	id: string,
	key = 'id'
): Promise<{ file: string; line: number } | undefined> {
	const layout = layoutOf(project)
	const { root } = layout
	if (!/^[a-z][a-z0-9_]*$/i.test(key)) return undefined
	const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
	// `id: 'footman'`, or with no id, the property itself: `check: checkField`
	const wanted = id ? new RegExp(`\\b${key}:\\s*['"\`]${escaped}['"\`]`) : new RegExp(`\\b${key}:`)
	const places = [layout.gameFolder(game), ...layout.sources, layout.code]
	const seen = new Set<string>()
	for (const place of places) {
		for (const file of await sources(place)) {
			if (seen.has(file)) continue
			seen.add(file)
			const lines = (await readFile(file, 'utf8')).split('\n')
			const line = lines.findIndex((text) => wanted.test(text))
			if (line >= 0) return { file: relative(root, file), line: line + 1 }
		}
	}
	return undefined
}

/** What an endpoint is asked: the request read once (`asked`), for a game whose folder is there */
interface Asked {
	files: MapFiles
	layout: ProjectLayout
	root: string
	method: string
	url: URL
	/** A parameter of the request: empty when it is not given */
	param(name: string): string
	game: string
	/** The game's folder, and its maps' in it */
	folder: string
	maps: string
	body: string
}

/** What answers one method of one thing the editor asks for */
type Endpoint = (asked: Asked) => Promise<FileAnswer> | FileAnswer

/** One thing the editor asks for: what it is called when a method is refused, and what answers each method it has */
interface Route {
	called: string
	GET?: Endpoint
	PUT?: Endpoint
	POST?: Endpoint
	DELETE?: Endpoint
}

/** A map's file, by the request's `name`, or why there is none to be had */
function mapFileOf(asked: Asked): string | FileAnswer {
	const name = asked.param('name')
	if (!NAME.test(name)) return refuse(400, 'Which map? Its file name is letters, numbers and dashes')
	return join(asked.maps, name + MAP_FILE)
}

/** What a map is, as `map-facts` says it */
interface MapFacts {
	name: string
	modified: number
	size: number
	title?: string
	width?: number
	depth?: number
	players?: number
	version?: string
	preview?: string
	error?: string
}

/** What was read of each map file, as it was then: a map of many thousands of objects is not read again for nothing */
const mapFactsKept = new Map<string, { mtimeMs: number; size: number; facts: MapFacts }>()

async function factsOfMap(file: string, name: string): Promise<MapFacts> {
	const { mtimeMs, size } = await stat(file)
	const kept = mapFactsKept.get(file)
	if (kept?.mtimeMs === mtimeMs && kept.size === size) return kept.facts
	const facts: MapFacts = { name, modified: Math.round(mtimeMs), size }
	const text = await readFile(file, 'utf8')
	try {
		const map = JSON.parse(text) as { name?: string; width?: number; depth?: number; players?: unknown[]; preview?: string }
		Object.assign(facts, {
			title: map.name,
			width: map.width,
			depth: map.depth,
			players: map.players?.length ?? 0,
			version: mapVersion(text),
			...(map.preview && { preview: map.preview })
		})
	} catch (error) {
		facts.error = error instanceof Error ? error.message : String(error)
	}
	mapFactsKept.set(file, { mtimeMs, size, facts })
	return facts
}

/** The version of a file as it is on disk now, or null where there is none */
const onDisk = async (file: string) => ((await exists(file)) ? mapVersion(await readFile(file, 'utf8')) : null)

/** Whether a file changed on disk since the editor had it (`version`, empty for none), and is not to be written over (`force=1` writes it all the same) */
async function changedSince(asked: Asked, file: string): Promise<string | null | undefined> {
	const had = asked.url.searchParams.get('version')
	const now = await onDisk(file)
	return had !== null && asked.param('force') !== '1' && now !== (had === '' ? null : had) ? now : undefined
}

/** A prefab's file, by the request's `name`, or why there is none to be had */
function prefabFileOf(asked: Asked): string | FileAnswer {
	const name = asked.param('name')
	if (!NAME.test(name)) return refuse(400, 'Which prefab? Its file name is letters, numbers and dashes')
	return join(asked.folder, 'prefabs', name + PREFAB_FILE)
}

/** The values kept from the tuning panel, by tunable id: numbers, and nothing else */
function tuningValues(body: string): Record<string, number> {
	const data = JSON.parse(body) as unknown
	if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error('That is not values by id')
	return Object.fromEntries(
		Object.entries(data).map(([id, value]) => {
			if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id) || typeof value !== 'number' || !Number.isFinite(value))
				throw new Error(`"${id}" is not a tunable with a number`)
			return [id, value]
		})
	)
}

/** The game's `data.json`, by kind and id: `{}` where it has none */
const dataOf = async (file: string) =>
	(await exists(file)) ? (JSON.parse(await readFile(file, 'utf8')) as Record<string, Record<string, DataEntry>>) : {}

/** The looks the dev server knows how to read and write, from what the client says (`MapFiles`), or why it does not */
function looksOf(files: MapFiles): Required<Pick<MapFiles, 'readLooksFile' | 'readLooksEntry' | 'looksText'>> | FileAnswer {
	const { readLooksFile, readLooksEntry, looksText } = files
	if (!readLooksFile || !readLooksEntry || !looksText) return refuse(500, 'The dev server does not know what looks are')
	return { readLooksFile, readLooksEntry, looksText }
}

const isAnswer = (value: unknown): value is FileAnswer => typeof value === 'object' && value !== null && 'status' in value

/**
 * What the editor asks for under `/__editor/`, by name and method (`answer`), each in a game's folder (`game=td`).
 * `ping` is answered before, without a game
 */
const ROUTES: Record<string, Route> = {
	/** `GET folder?game=td`: `{ folder }`, where the game is in the project */
	folder: { called: "a game's folder", GET: ({ root, folder }) => ({ status: 200, body: { folder: relative(root, folder) } }) },

	/** `GET maps?game=td`: the maps of a game, `{ maps: [{ name, modified, size }] }`, the newest first */
	maps: {
		called: 'the maps',
		GET: async ({ maps }) => {
			const files = (await exists(maps)) ? (await readdir(maps)).filter((file) => file.endsWith(MAP_FILE)) : []
			const list = await Promise.all(
				files.map(async (file) => {
					const { mtimeMs, size } = await stat(join(maps, file))
					return { name: file.slice(0, -MAP_FILE.length), modified: Math.round(mtimeMs), size }
				})
			)
			return { status: 200, body: { maps: list.sort((a, b) => b.modified - a.modified) } }
		}
	},

	/**
	 * `GET map-facts?game=td`: what the Project panel says of each map, read from its file: `{ maps: [{ name, title, width,
	 * depth, players, version, preview, modified, size }] }`, the newest first; `error` in the place of them for a file
	 * that does not read. Kept until the file changes
	 */
	'map-facts': {
		called: 'what the maps are',
		GET: async ({ maps }) => {
			const files = (await exists(maps)) ? (await readdir(maps)).filter((file) => file.endsWith(MAP_FILE)) : []
			const list = await Promise.all(files.map((file) => factsOfMap(join(maps, file), file.slice(0, -MAP_FILE.length))))
			return { status: 200, body: { maps: list.sort((a, b) => b.modified - a.modified) } }
		}
	},

	/**
	 * `GET map?game=td&name=road`: a map, as its file has it, its version in `x-map-version`. `PUT map?…&version=…` with a
	 * map file as the body: writes `road.vgmap.json` and `road.names.ts`, `{ file, names, version }`. With the version the
	 * editor had, a file that changed since is not written: 409 with `{ error, version }` of the file now; `force=1` writes it
	 */
	map: {
		called: 'a map',
		GET: async (asked) => {
			const file = mapFileOf(asked)
			if (isAnswer(file)) return file
			if (!(await exists(file))) return refuse(404, `There is no map "${asked.param('name')}" in ${relative(asked.root, asked.maps)}`)
			const text = await readFile(file, 'utf8')
			try {
				return { status: 200, body: JSON.parse(text), headers: { 'x-map-version': mapVersion(text) } }
			} catch {
				return refuse(500, `${relative(asked.root, file)} is not a map file`)
			}
		},
		PUT: async (asked) => {
			const file = mapFileOf(asked)
			if (isAnswer(file)) return file
			const { files, game, maps, root } = asked
			let map
			try {
				map = files.parseMap(JSON.parse(asked.body))
			} catch (error) {
				return refuse(400, error instanceof Error ? error.message : 'That is not a map')
			}
			if (map.game !== undefined && map.game !== game) return refuse(400, `"${map.name}" is a map for the game "${map.game}", not for "${game}"`)
			// looked at and written with no other save of it between
			return oneAtATime(file, async (): Promise<FileAnswer> => {
				// the file as the editor last had it, or nothing for one it makes: one changed since is the editor's to decide
				const now = await changedSince(asked, file)
				if (now !== undefined) return { status: 409, body: { error: `${relative(root, file)} changed on disk since it was opened`, version: now } }
				await mkdir(maps, { recursive: true })
				// read and written out again here: what gets onto the disk is a map, whatever was sent
				const text = files.mapText(map)
				await writeOwn(file, text)
				const name = asked.param('name')
				const names = join(maps, name + NAMES_FILE)
				await writeOwn(names, files.mapNamesSource(name, map))
				return { status: 200, body: { file: relative(root, file), names: relative(root, names), version: mapVersion(text) } }
			})
		}
	},

	/**
	 * `GET map-version?game=td&name=road`: `{ version }` of the file as it is now, `null` for none (the editor asks as it
	 * gets the focus back, for a change made on disk)
	 */
	'map-version': {
		called: "a map's version",
		GET: async (asked) => {
			const file = mapFileOf(asked)
			return isAnswer(file) ? file : { status: 200, body: { version: await onDisk(file) } }
		}
	},

	/**
	 * `GET map-files?game=td&name=road`: the files the map brings with it (a ground made of a picture), kept beside its
	 * file in `road.files/`, as `{ files: { 'textures/grass.jpg': base64 } }`; none for a map without. `PUT` with
	 * `{ files }` as the body: they are what `road.files/` holds from then on. Its test points too, saved from Play here
	 * (`tests/<name>.save.json`), and its replays (`replays/<name>.json`)
	 */
	'map-files': {
		called: "a map's files",
		GET: async (asked) => {
			const file = mapFileOf(asked)
			if (isAnswer(file)) return file
			const kept = file.slice(0, -MAP_FILE.length) + MAP_FILES
			const files: Record<string, string> = {}
			for (const path of await filesUnder(kept)) files[path] = (await readFile(join(kept, path))).toString('base64')
			return { status: 200, body: { files } }
		},
		PUT: async (asked) => {
			const file = mapFileOf(asked)
			if (isAnswer(file)) return file
			const kept = file.slice(0, -MAP_FILE.length) + MAP_FILES
			let files: Record<string, string>
			try {
				files = (JSON.parse(asked.body) as { files: Record<string, string> }).files ?? {}
			} catch {
				return refuse(400, "That is not a map's files")
			}
			// an asset of a kind where its kind goes, or a test point or a replay of Play here
			const wrong = Object.keys(files)
				.filter((path) => !TEST_POINT.test(path) && !REPLAY.test(path))
				.map((path) => writable(path) && `${path}: ${writable(path)}`)
				.find(Boolean)
			if (wrong) return refuse(400, wrong)
			// what it holds is what was sent: the rest goes. One save of them at a time. What was sent is written first, and
			// only then is the rest taken away: a write that fails (a full disk) leaves the files that were there, not none
			return oneAtATime(kept, async () => {
				const before = (await exists(kept)) ? await filesUnder(kept) : []
				for (const [path, data] of Object.entries(files)) {
					const to = join(kept, path)
					await mkdir(dirname(to), { recursive: true })
					// the editor's own: a page that imports it is not loaded again for it
					writtenFiles.add(resolve(to))
					await writeWhole(to, Buffer.from(data, 'base64'))
				}
				for (const path of before) {
					if (Object.hasOwn(files, path)) continue
					await rm(join(kept, path), { force: true })
					// and the folders it leaves empty
					for (let folder = dirname(join(kept, path)); folder.startsWith(kept + sep); folder = dirname(folder)) {
						if ((await readdir(folder)).length) break
						await rm(folder, { recursive: true, force: true })
					}
				}
				if (!Object.keys(files).length) await rm(kept, { recursive: true, force: true })
				return { status: 200, body: { folder: relative(asked.root, kept), files: Object.keys(files) } }
			})
		}
	},

	/** `GET source?game=td&id=footman`: where `id: 'footman'` is in the code, `{ file, line }`, to open it in the code editor (`key=check` for another property) */
	source: {
		called: 'where something is defined',
		GET: async ({ layout, game, param }) => {
			const key = param('key') || 'id'
			const found = await definitionOf(layout, game, param('id'), key)
			return found ? { status: 200, body: found } : refuse(404, `Nothing in the code says ${key}: '${param('id')}'`)
		}
	},

	/**
	 * `GET code?game=td`: the files of the game's folder that are code or data, with the definitions found in each (`id: 'x'`,
	 * `define*(…)`): `{ folder, files: [{ path, size, definitions: [{ name, kind, line }] }] }`. With `path=ai/rush.ts`, that file
	 * read: `{ path, text, definitions }`. Read only; a path out of the game's folder (`..`, absolute, a link out) is refused
	 */
	code: {
		called: "the game's code",
		GET: async ({ root, folder, param }) => {
			const path = param('path')
			if (!path) return { status: 200, body: { folder: relative(root, folder), files: await listCode(folder) } }
			const read = await readCode(folder, path)
			return 'error' in read ? refuse(read.status, read.error) : { status: 200, body: read }
		}
	},

	/**
	 * `GET scaffold?game=td`: what new code the editor can write, `{ kinds, folders }` (the folders the project lists for
	 * it, none by default). `POST` with `{ kind, id, name?, folder? }` writes a stub from a template, `{ file, line, kind }`:
	 * 409 where a file has the name, 403 for a folder not on the list. No text is taken (`scaffoldFiles.ts`)
	 */
	scaffold: {
		called: 'new code',
		GET: ({ layout, game }) => ({ status: 200, body: { kinds: SCAFFOLD_KINDS, folders: scaffoldFolders(layout, game) } }),
		POST: async ({ layout, game, body }) => {
			const written = await writeStub(layout, game, body)
			return 'error' in written ? refuse(written.status, written.error) : { status: 200, body: written }
		}
	},

	/** `GET prefabs?game=td`: the game's prefabs, copies of what was selected saved under names to put down again: `{ prefabs: [{ name, clip }] }` */
	prefabs: {
		called: 'the prefabs',
		GET: async ({ folder }) => {
			const prefabs = join(folder, 'prefabs')
			const names = (await exists(prefabs)) ? (await readdir(prefabs)).filter((file) => file.endsWith(PREFAB_FILE)) : []
			// one that does not read is listed with what is wrong with it, not the whole list refused for it
			const list = await Promise.all(
				names.map(async (file) => {
					const name = file.slice(0, -PREFAB_FILE.length)
					try {
						return { name, clip: JSON.parse(await readFile(join(prefabs, file), 'utf8')) as unknown }
					} catch (error) {
						return { name, error: error instanceof Error ? error.message : String(error) }
					}
				})
			)
			return { status: 200, body: { prefabs: list } }
		}
	},

	/** `PUT prefab?game=td&name=camp` with a copy of a selection (a prefab's file, or the first files' bare copy) writes it; `DELETE` takes it away */
	prefab: {
		called: 'a prefab',
		PUT: async (asked) => {
			const file = prefabFileOf(asked)
			if (isAnswer(file)) return file
			let clip: { contents?: { kind?: unknown } }
			try {
				clip = JSON.parse(asked.body) as typeof clip
			} catch {
				return refuse(400, 'That is not a prefab')
			}
			// a copy of a selection with a name and a version
			if (clip?.contents?.kind !== 'v12-clip') return refuse(400, 'A prefab is a copy of what was selected on a map')
			await mkdir(join(file, '..'), { recursive: true })
			await writeOwn(file, `${JSON.stringify(clip, null, '\t')}\n`)
			return { status: 200, body: { file: relative(asked.root, file) } }
		},
		DELETE: async (asked) => {
			const file = prefabFileOf(asked)
			if (isAnswer(file)) return file
			if (!(await exists(file))) return refuse(404, `There is no prefab ${asked.param('name')}`)
			writtenFiles.add(resolve(file))
			await rm(file)
			return { status: 200, body: { file: relative(asked.root, file) } }
		}
	},

	/** `PUT scenario?game=td&name=gate-under-attack`, with a scenario file: read as one, and written into `tests/scenarios/td` */
	scenario: {
		called: 'a scenario',
		PUT: async ({ files, layout, root, game, param, body }) => {
			const name = param('name')
			if (!NAME.test(name)) return refuse(400, 'Which scenario? Its file name is letters, numbers and dashes')
			if (!files.readScenario) return refuse(500, 'The dev server does not know what scenarios are')
			let scenario: { name: string; game: string }
			try {
				scenario = files.readScenario(JSON.parse(body))
			} catch (error) {
				return refuse(400, error instanceof Error ? error.message : 'That is not a scenario')
			}
			if (scenario.game !== game) return refuse(400, `That is a scenario of "${scenario.game}", not of "${game}"`)
			const folder = join(layout.scenarios, game)
			await mkdir(folder, { recursive: true })
			const file = join(folder, `${name}.scenario.json`)
			await writeWhole(file, `${JSON.stringify(scenario, null, '\t')}\n`)
			return { status: 200, body: { file: relative(root, file) } }
		}
	},

	/** `PUT tuning?game=td`, with values by tunable id: kept in the game's `tuning.json` (see `layTuning`), `{ file, tuning }` */
	tuning: {
		called: 'the tuning',
		PUT: async ({ folder, root, body }) => {
			let values: Record<string, number>
			try {
				values = tuningValues(body)
			} catch (error) {
				return refuse(400, error instanceof Error ? error.message : 'That is not values by id')
			}
			const file = join(folder, 'tuning.json')
			// read, merged and written with no other save of it between: two at once keep both
			return oneAtATime(file, async () => {
				const before = (await exists(file)) ? (JSON.parse(await readFile(file, 'utf8')) as Record<string, number>) : {}
				const sorted = sortedKeys({ ...before, ...values })
				await writeWhole(file, `${JSON.stringify(sorted, null, '\t')}\n`)
				return { status: 200, body: { file: relative(root, file), tuning: sorted } }
			})
		}
	},

	/**
	 * The game's data (S61), the values of its definitions changed in the editor over what its code says: `GET data?game=td`
	 * is its `data.json`, `{}` when it has none (`&pack=<id>`: that pack's `data`). `PUT data?game=td&kind=units&id=footman`, with values of the definition
	 * as its fields nest them: merged into what the file has of it (a `null` takes a field out, back to what the code
	 * says), `{ file, values }` (see `layData`). The kinds are the engine's (`DATA_KINDS`). With `removed=1` the
	 * definition is taken out of the game instead (campaign plan RC3): its values gone, its id in `removed` of its kind;
	 * `removed=0` puts it back. `PUT data?game=td&section=ai&race=orc`, with a profile as the body, is how the game's
	 * computers play that race (campaign plan AR4): `ai.races.orc` of the file, whole, an empty one taking it out.
	 * `PUT data?game=td&section=tags&id=lifesteal` (or `callings`, `defaults`, `cellLayers`), with an entry as the body, is
	 * that entry whole (`null` takes it out): a tag named, a calling, what is taken of a default set (items-and-spells
	 * plan, phase 9), what is said of a layer of cells' values (`cellLayers.grass`: its styles, `DataCellLayer`)
	 */
	data: {
		called: "the game's data",
		// (`&pack=gnomes`: the data of that pack of the game's own, `{}` when it has none)
		GET: async ({ folder, param }) => {
			const pack = param('pack')
			if (!pack) return { status: 200, body: await dataOf(join(folder, DATA_FILE)) }
			if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(pack)) return refuse(400, `"${pack}" is no id of a pack`)
			const whole = (await dataOf(join(folder, 'packs', pack, 'pack.json'))) as { data?: Record<string, unknown> }
			return { status: 200, body: whole.data ?? {} }
		},
		PUT: async ({ files, folder, root, param, body }) => {
			// where the values go: the game's data.json, or the data of a pack of its own (campaign plan RC6), as the
			// editor's project says (`project.dataPack`): `packs/<id>/pack.json`, its `data`, made where there is none
			const pack = param('pack')
			if (pack && !/^[a-z0-9][a-z0-9_.-]*$/i.test(pack)) return refuse(400, `"${pack}" is no id of a pack`)
			const file = pack ? join(folder, 'packs', pack, 'pack.json') : join(folder, DATA_FILE)
			const read = async () =>
				pack ? (((await dataOf(file)) as { data?: Record<string, Record<string, DataEntry>> }).data ?? {}) : await dataOf(file)
			const write = async (next: Record<string, unknown>) => {
				if (!pack) return writeWhole(file, `${JSON.stringify(sortedKeys(next), null, '\t')}\n`)
				const whole: Record<string, unknown> = (await exists(file)) ? JSON.parse(await readFile(file, 'utf8')) : { id: pack, version: '1.0.0' }
				if (Object.keys(next).length) whole.data = sortedKeys(next)
				else delete whole.data
				await mkdir(dirname(file), { recursive: true })
				return writeWhole(file, `${JSON.stringify(whole, null, '\t')}\n`)
			}
			// a part of the rules as data, whole (campaign plan RC7): `rules.supply`…
			if (param('section') === 'rules') {
				const path = param('path')
				if (!/^(combat\.damageTable|supply|heroes|resources|upkeep)$/.test(path)) return refuse(400, `"${path}" is no part of the rules as data`)
				let value: unknown
				try {
					value = JSON.parse(body || 'null')
				} catch {
					return refuse(400, 'That is not JSON')
				}
				return oneAtATime(file, async () => {
					const current = (await read()) as Record<string, unknown> & { rules?: Record<string, unknown> }
					const rules: Record<string, unknown> = { ...current.rules }
					const [first, second] = path.split('.')
					if (second) {
						const inner: Record<string, unknown> = { ...(rules[first] as Record<string, unknown> | undefined) }
						if (value === null) delete inner[second]
						else inner[second] = value
						if (Object.keys(inner).length) rules[first] = inner
						else delete rules[first]
					} else if (value === null) delete rules[first]
					else rules[first] = value
					const next: Record<string, unknown> = { ...current, rules: sortedKeys(rules) }
					if (!Object.keys(rules).length) delete next.rules
					await write(next)
					return { status: 200, body: { file: relative(root, file), values: {} } }
				})
			}
			// a tag named, a calling, what is taken of a default set (items-and-spells plan, phase 9), what is said of a layer of
			// cells' values (its styles of grass, by layer): one entry whole by its id, `null` taking it out: `tags.lifesteal`,
			// `callings.vanguard`, `defaults.items`, `cellLayers.grass`
			const section = param('section')
			if (section === 'tags' || section === 'callings' || section === 'defaults' || section === 'cellLayers') {
				const id = param('id')
				if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id)) return refuse(400, `"${id}" is no id`)
				let value: unknown
				try {
					value = JSON.parse(body || 'null')
				} catch {
					return refuse(400, 'That is not JSON')
				}
				if (value !== null && typeof value !== 'string' && (typeof value !== 'object' || Array.isArray(value)))
					return refuse(400, `${section}.${id} is a word or an object`)
				return oneAtATime(file, async () => {
					const current = (await read()) as Record<string, unknown>
					const entries: Record<string, unknown> = { ...(current[section] as Record<string, unknown> | undefined) }
					if (value === null) delete entries[id]
					else entries[id] = value
					const next: Record<string, unknown> = { ...current, [section]: sortedKeys(entries) }
					if (!Object.keys(entries).length) delete next[section]
					await write(next)
					return { status: 200, body: { file: relative(root, file), values: {} } }
				})
			}
			if (param('section') === 'ai') {
				const race = param('race')
				if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(race)) return refuse(400, `"${race}" is no id of a race`)
				let profile: DataEntry
				try {
					profile = dataEntry(JSON.parse(body || '{}'), 0)
				} catch (error) {
					return refuse(400, error instanceof Error ? error.message : 'That is not a profile of the computer')
				}
				return oneAtATime(file, async () => {
					const current = (await read()) as Record<string, unknown> & { ai?: { races?: Record<string, DataEntry> } }
					const races = { ...current.ai?.races }
					if (Object.keys(profile).length) races[race] = profile
					else delete races[race]
					const ai = { ...current.ai, races: sortedKeys(races) }
					if (!Object.keys(races).length) delete (ai as { races?: unknown }).races
					const next: Record<string, unknown> = { ...current, ai }
					if (!Object.keys(ai).length) delete next.ai
					await write(next)
					return { status: 200, body: { file: relative(root, file), values: profile } }
				})
			}
			const kind = param('kind')
			const id = param('id')
			if (!files.DATA_KINDS.includes(kind)) return refuse(400, `The data is of ${files.DATA_KINDS.join(', ')}, not "${kind}"`)
			if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(id)) return refuse(400, `"${id}" is no id of a definition`)
			const removed = param('removed')
			if (removed === '1' || removed === '0')
				return oneAtATime(file, async () => {
					const current = (await read()) as Record<string, Record<string, DataEntry> | undefined> & { removed?: Record<string, string[]> }
					const byId = { ...current[kind] }
					if (removed === '1') delete byId[id]
					const list = (current.removed?.[kind] ?? []).filter((each) => each !== id)
					if (removed === '1') list.push(id)
					const lists = { ...current.removed, [kind]: list.sort() }
					if (!list.length) delete lists[kind]
					const next: Record<string, unknown> = { ...current, [kind]: sortedKeys(byId), removed: sortedKeys(lists) }
					if (!Object.keys(byId).length) delete next[kind]
					if (!Object.keys(lists).length) delete next.removed
					await write(next)
					return { status: 200, body: { file: relative(root, file), values: {} } }
				})
			let values: DataEntry
			try {
				values = dataEntry(JSON.parse(body || '{}'), 0)
			} catch (error) {
				return refuse(400, error instanceof Error ? error.message : 'That is not values of a definition')
			}
			// read, merged and written with no other save of it between: two definitions saved at once keep both
			return oneAtATime(file, async () => {
				const current = await read()
				const merged = mergeEntry(current[kind]?.[id] ?? {}, values)
				const byId = { ...current[kind] }
				if (Object.keys(merged).length) byId[id] = merged
				else delete byId[id]
				const next = { ...current, [kind]: sortedKeys(byId) }
				if (!Object.keys(next[kind]).length) delete next[kind]
				await write(next)
				return { status: 200, body: { file: relative(root, file), values: merged } }
			})
		}
	},

	/**
	 * `GET looks?game=td`: the game's `looks.json`, `{}` when it has none. `PUT looks?game=td&type=lich`, with what
	 * the type looks like as the body (empty to take it out): writes it, one unit type at a time
	 */
	looks: {
		called: "a game's looks",
		GET: async ({ files, folder }) => {
			const looks = looksOf(files)
			if (isAnswer(looks)) return looks
			const file = join(folder, LOOKS_FILE)
			return { status: 200, body: (await exists(file)) ? looks.readLooksFile(JSON.parse(await readFile(file, 'utf8'))) : {} }
		},
		PUT: async ({ files, folder, root, param, body }) => {
			const looks = looksOf(files)
			if (isAnswer(looks)) return looks
			const type = param('type')
			if (!NAME.test(type)) return refuse(400, 'Which unit type? Its id is letters, numbers and dashes')
			let entry: unknown
			try {
				entry = body ? looks.readLooksEntry(JSON.parse(body), type) : undefined
			} catch (error) {
				return refuse(400, error instanceof Error ? error.message : 'That is not what a unit looks like')
			}
			const file = join(folder, LOOKS_FILE)
			// read, merged and written with no other save of it between
			return oneAtATime(file, async () => {
				const next: Record<string, unknown> = (await exists(file)) ? { ...looks.readLooksFile(JSON.parse(await readFile(file, 'utf8'))) } : {}
				if (entry) next[type] = entry
				else delete next[type]
				await writeWhole(file, looks.looksText(next))
				return { status: 200, body: { file: relative(root, file), looks: next } }
			})
		}
	},

	/**
	 * A file of the game's own (a panel's, `editor.files`): `GET game-files?game=td&path=waves.json` is `{ text, version }`,
	 * 404 with `{ version: null }` for none, and `&version=1` answers `{ version }` alone, for a watch; `GET …&dir=waves`
	 * is `{ files }`, the paths under it. `PUT …&version=…` with the file's text as the body writes it, `{ file, version }`,
	 * 409 as for a map when it changed since; `DELETE …&version=…` takes it away, 409 the same. Paths are from the game's
	 * folder, of letters, numbers, dashes and dots: none leads out of it. Only data is written or taken away (`DATA_FILES`:
	 * `.json`, `.txt`, `.csv`, `.yaml`, …), never the game's code
	 */
	'game-files': {
		called: 'a file of the game',
		GET: (asked) => gameFile(asked),
		PUT: (asked) => gameFile(asked),
		DELETE: (asked) => gameFile(asked)
	}
}

/**
 * Answers what the editor asks, for a project at `root` (or laid out as `ProjectLayout` says). `request` is what comes
 * after `/__editor/`: `GET ping` is `{ editor: true }`, that there is a project here; the rest is of a game
 * (`game=td`), but for `GET project`, what the project is (`projectFacts`); its maps (`maps`, `map-facts`, `map`, `map-version`, `map-files`), prefabs (`prefabs`, `prefab`), scenarios, tuning,
 * data, looks, its own files (`game-files`), its code shown read only (`code`), new code from a template (`scaffold`) and where it defines something (`source`), each as its entry in
 * the routes of this file says. What is asked of nothing there is 404; a method a thing has not, 405. The project's
 * scripts (`run`) are not here: the plugin alone answers them, on a dev server (`runScripts.ts`)
 *
 * @beta
 */
export async function answer(files: MapFiles, project: string | ProjectLayout, method: string, request: string, body = ''): Promise<FileAnswer> {
	const layout = layoutOf(project)
	const { root } = layout
	const url = new URL(request, 'http://editor')
	const what = url.pathname.slice(1)
	// the editor asks whether there is a project here (`findProject`): there is, where this answers
	if (what === 'ping') return { status: 200, body: { editor: true } }
	if (what === 'project')
		return method === 'GET' ? { status: 200, body: await projectFacts(layout) } : refuse(405, `The editor cannot ${method} the project`)
	const game = url.searchParams.get('game') ?? ''
	if (!NAME.test(game)) return refuse(400, 'Which game? Its id is letters, numbers and dashes')
	const folder = layout.gameFolder(game)
	if (!(await exists(folder))) return refuse(404, `There is no game "${game}" in the project: its folder would be ${relative(root, folder)}`)
	const route = Object.hasOwn(ROUTES, what) ? ROUTES[what] : undefined
	if (!route) return refuse(404, `The editor has nothing called "${what}"`)
	const endpoint = (['GET', 'PUT', 'POST', 'DELETE'] as const).includes(method as 'GET') ? route[method as 'GET'] : undefined
	if (!endpoint) return refuse(405, `The editor cannot ${method} ${route.called}`)
	const param = (name: string) => url.searchParams.get(name) ?? ''
	const answered = await endpoint({ files, layout, root, method, url, param, game, folder, maps: join(folder, 'maps'), body })
	// the ids the game's files name, written anew when one of those changed (CG1)
	if (answered.status === 200 && method !== 'GET' && files.gameIdsSource && changesIds(what, url)) await writeIds(files, game, folder)
	return answered
}

/** Whether a request writes one of the files the ids are read from: data, looks, `fx.json`, `sounds.json`, a cinematic (not a pack's data) */
function changesIds(what: string, url: URL): boolean {
	if (what === 'data') return !url.searchParams.get('pack')
	if (what === 'looks') return true
	if (what !== 'game-files') return false
	const path = url.searchParams.get('path') ?? ''
	return path === 'fx.json' || path === 'sounds.json' || /^cinematics\/[^/]+\.json$/.test(path)
}

/** The JSON of a file of a game's folder, `undefined` for none or one that is not JSON */
async function jsonOf(file: string): Promise<unknown> {
	try {
		return JSON.parse(await readFile(file, 'utf8'))
	} catch {
		return undefined
	}
}

/** Writes `<game>.ids.ts` in the game's folder from the files that name ids; the same text as before is left alone */
async function writeIds(files: MapFiles, game: string, folder: string): Promise<void> {
	const cinematics: { file: string; data: unknown }[] = []
	for (const path of (await filesUnder(folder, 'cinematics')).filter((each) => /^cinematics\/[^/]+\.json$/.test(each)).sort()) {
		const data = await jsonOf(join(folder, path))
		if (data !== undefined) cinematics.push({ file: path.slice('cinematics/'.length, -'.json'.length), data })
	}
	const text = files.gameIdsSource!(game, {
		data: await jsonOf(join(folder, DATA_FILE)),
		looks: await jsonOf(join(folder, LOOKS_FILE)),
		fx: await jsonOf(join(folder, 'fx.json')),
		sounds: await jsonOf(join(folder, 'sounds.json')),
		cinematics
	})
	await oneAtATime(join(folder, game + IDS_FILE), async () => writeOwn(join(folder, game + IDS_FILE), text))
}

/** A path of a game's own file, as the editor's `gameFilePath` has it: letters, numbers, dashes and dots between `/`, nothing up */
const GAME_PART = /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/

/**
 * What a game's own files written through `game-files` may be: data, never code. A panel (an extension of the editor,
 * maybe someone else's) that wrote a game's `.ts` would change what the game runs, and the page would not even load
 * again for it (RV39)
 */
const DATA_FILES = /\.(json|jsonc|json5|txt|csv|tsv|md|yaml|yml|toml|xml)$/i

/** The files of a game's own that its editor panels read and write (`editor.files`): inside its folder, nowhere else */
async function gameFile(asked: Asked): Promise<FileAnswer> {
	const { root, folder, method, url } = asked
	const dir = url.searchParams.get('dir')
	const path = dir ?? asked.param('path')
	if ((dir === null || dir !== '') && !path.split('/').every((part) => GAME_PART.test(part) && part !== '..'))
		return refuse(400, `"${path}" is not a file of the game: a path from its folder, of letters, numbers, dashes and dots`)
	const file = resolve(folder, path)
	// (and once more, as the disk has it: nothing out of the game's folder)
	if (file !== resolve(folder) && !file.startsWith(resolve(folder) + sep)) return refuse(400, `"${path}" is not in the game's folder`)
	if (dir !== null) {
		if (method !== 'GET') return refuse(405, `The editor cannot ${method} a folder`)
		return { status: 200, body: { files: await filesUnder(folder, path) } }
	}
	if (method === 'GET') {
		if (url.searchParams.has('version')) return { status: 200, body: { version: await onDisk(file) } }
		if (!(await exists(file))) return { status: 404, body: { error: `There is no ${relative(root, file)}`, version: null } }
		const text = await readFile(file, 'utf8')
		return { status: 200, body: { text, version: mapVersion(text) } }
	}
	if (!DATA_FILES.test(path))
		return refuse(403, `"${path}" is not a data file: the editor writes a game's data (.json, .txt, .csv, .yaml, …), never its code`)
	// a write or a taking away, as for a map: one changed on disk since it was read is not written over without asking.
	// Looked at and written with no other save of it between
	return oneAtATime(file, async (): Promise<FileAnswer> => {
		const now = await changedSince(asked, file)
		if (now !== undefined) return { status: 409, body: { error: `${relative(root, file)} changed on disk since it was read`, version: now } }
		writtenFiles.add(resolve(file))
		if (method === 'PUT') {
			await mkdir(join(file, '..'), { recursive: true })
			await writeWhole(file, asked.body)
			return { status: 200, body: { file: relative(root, file), version: mapVersion(asked.body) } }
		}
		await rm(file, { force: true })
		return { status: 200, body: { file: relative(root, file), version: null } }
	})
}

/**
 * What a module that defines an extension of the editor is given to take its new versions itself, and hand them to the
 * page's editors (`hotExtensions`, the page's `ExtensionRegistry`): no global of the page's. By the entry that names
 * little (`@v12-engine/editor/scene`): the editor's own extension is such a module
 *
 * @internal
 */
export const HOT_ACCEPT =
	"import { hotExtensions as __v12HotExtensions } from '@v12-engine/editor/scene'\nif (import.meta.hot) import.meta.hot.accept((next) => __v12HotExtensions(next))"

/**
 * Whether a module of the project defines an extension of the editor (imports `defineEditorExtension` and calls it)
 * and does not take its new versions itself yet: one of the project's own scripts, not a package's
 *
 * @internal
 */
export function hotExtension(code: string, id: string): boolean {
	if (id.includes('/node_modules/') || id.startsWith('\0') || !/\.(m?[jt]sx?)(\?|$)/.test(id)) return false
	return (
		/\bimport\s*(type\s+)?\{[^}]*\bdefineEditorExtension\b[^}]*\}\s*from/.test(code) &&
		/\bdefineEditorExtension\s*\(/.test(code) &&
		!/import\.meta\.hot\.accept\s*\(/.test(code)
	)
}

/**
 * The plugin: `plugins: [editorFiles()]` in `vite.config.ts`. A project laid out another way than this repository says
 * how (`EditorFilesOptions`): `editorFiles({ games: 'games', public: 'static' })`, or
 * `editorFiles({ gameFolder: () => 'src/game' })` for a project that is one game
 *
 * @public
 */
export function editorFiles(options: EditorFilesOptions = {}): Plugin {
	let root = process.cwd()
	/** The files of `@v12-engine/assets`, where the project serves them (`assetsPackage`): listed with the shared ones */
	let packaged = async (): Promise<AssetFile[]> => []
	/** What runs the project's scripts for the Run panel: its children stop with the dev server (`closeBundle`) */
	let runner: ScriptRunner | undefined
	// a script named that could not be run is said as the config is read, not when its button is pressed
	ScriptRunner.check(options.run ?? [])
	return {
		name: 'editor-files',
		apply: 'serve',
		configResolved(config) {
			root = config.root
			const assets = config.plugins.find((plugin) => plugin.name === ASSETS_PLUGIN) as { api?: { files(): Promise<PackageFiles> } } | undefined
			if (assets?.api)
				packaged = async () =>
					(await assets.api!.files()).files.map((file) => ({
						path: file.path,
						kind: file.kind,
						size: file.bytes,
						modified: 0,
						group: file.group,
						...(file.groupName && { groupName: file.groupName }),
						...(file.credit && { credit: file.credit }),
						...(file.animations && { animations: file.animations }),
						...(file.parts && { parts: file.parts }),
						file: file.file
					}))
		},
		// every page of the dev server hears of a model or texture saved on disk, and the games and editors in it load it anew
		// (`hotFiles`): the library does not ask the bundler for its socket, the page does
		// (a module of its own, for the bundler to find the client by its name: an inline script's imports are left as written)
		resolveId: (id) => (id === ASSET_EVENTS_MODULE ? `\0${ASSET_EVENTS_MODULE}` : undefined),
		load: (id) => (id === `\0${ASSET_EVENTS_MODULE}` ? assetEventsScript(options.modules?.client) : undefined),
		transformIndexHtml: () => [{ tag: 'script', attrs: { type: 'module', src: `/@id/__x00__${ASSET_EVENTS_MODULE}` }, injectTo: 'body' }],
		configureServer(server) {
			// the pages are told when a file changed on disk (a game's file edited by hand), not left to ask every moment
			announceFileChanges(server, root)
			const scripts = (runner = new ScriptRunner({
				root,
				scripts: options.run ?? [],
				tell: (data) => server.ws.send({ type: 'custom', event: RUN_EVENT, data })
			}))
			// the engine's map files, through the dev server, the first time they are needed
			let files: Promise<MapFiles> | undefined
			const engine = () =>
				(files ??= Promise.all([
					server.ssrLoadModule(options.modules?.engine ?? '@v12-engine/engine'),
					server.ssrLoadModule(options.modules?.looks ?? '@v12-engine/client/looks-file')
				]).then(([engine, looks]) => ({ ...engine, ...looks, ...(options.ids === false && { gameIdsSource: undefined }) }) as MapFiles))
			server.middlewares.use((req, res, next) => {
				if (!req.url?.startsWith(EDITOR_FILES)) return next()
				const send = ({ status, body, headers }: FileAnswer) => {
					res.statusCode = status
					res.setHeader('content-type', 'application/json')
					for (const [header, value] of Object.entries(headers ?? {})) res.setHeader(header, value)
					res.end(JSON.stringify(body))
				}
				const asksRun = isRunRequest(req.url.slice(EDITOR_FILES.length))
				const asksFbx = isFbxRequest(req.url.slice(EDITOR_FILES.length))
				if (asksRun || asksFbx) {
					// what starts a process asks more than what writes a file (`refusedRun`), before anything of the request is read
					const refused = refusedRun(req.method ?? 'GET', req.headers, req.socket.remoteAddress)
					if (refused) return send(refused)
				} else {
					// only pages of this dev server write to the project: not a page of some other site that is open next to it
					const { origin, host } = req.headers
					if (origin && new URL(origin).host !== host) return send(refuse(403, 'Only the editor of this project writes its files'))
				}
				const chunks: Buffer[] = []
				let size = 0
				req.on('data', (chunk: Buffer) => {
					size += chunk.length
					if (size <= MAX_BODY) chunks.push(chunk)
				})
				req.on('end', () => {
					if (size > MAX_BODY) return send(refuse(413, 'That is too big for the editor to write'))
					const request = req.url!.slice(EDITOR_FILES.length)
					const method = req.method ?? 'GET'
					const body = Buffer.concat(chunks)
					// assets are files as they come; maps are read by the engine first
					const layout = layoutOf(root, options)
					const answered = asksFbx
						? answerFbx(method, body)
						: asksRun
							? scripts.answer(method, request, body.toString('utf8'))
							: isAssetRequest(request)
								? answerAssets(layout, method, request, { body, touched: (file, how) => server.watcher.emit(how, file), packaged })
								: engine().then((files) => answer(files, layout, method, request, body.toString('utf8')))
					answered.then(send, (error) => {
						server.config.logger.error(error instanceof Error ? (error.stack ?? error.message) : String(error))
						send(refuse(500, error instanceof Error ? error.message : String(error)))
					})
				})
			})
		},
		// the scripts started from the editor stop with the dev server
		closeBundle() {
			return runner?.stopAll()
		},
		// a module that defines an extension of the editor takes its new versions itself (hot reload): run again as it is
		// saved, it hands what it exports to the page's editors, which put the new one in the place of the old, their
		// layout, the panels' state and the shared values kept. Nothing for the game to write
		transform(code, id) {
			if (!hotExtension(code, id)) return
			return { code: `${code}\n${HOT_ACCEPT}\n`, map: null }
		},
		// nothing loads again when the editor saves: the page that saved it has the map, and a game reads it when it starts.
		// A game's data and looks go on where every module that reads them takes its new versions itself (hot reload,
		// `hotRules` and `hotView`): the games and editors of the page take them, and the page stays
		hotUpdate({ file, modules }) {
			// a file on its way to its place (`writeWhole`): nothing yet
			if (isWriting(file)) return []
			if (writtenFiles.delete(resolve(file))) return []
			if (!WRITTEN.test(file)) return
			const hot = TAKEN_HOT.test(file) && modules.length > 0 && modules.every((module) => [...module.importers].every((by) => by.isSelfAccepting))
			if (!hot) return []
		}
	}
}
