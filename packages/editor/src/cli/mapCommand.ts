/**
 * Maps from the command line, with no editor and no browser (`v12 map …` in a project, `npm run map` in the
 * repository's example):
 *
 *   map check [map …]                 the problems of maps (every map of the games' folders with none); exits 1 on an error
 *   map picture <map> <out.png>       the map seen from above
 *   map picture [<folder>] --all      a picture of every map (of the folder, of the games' folders with none), `<map>.png` beside it
 *   map diff <before> <after> <out.png>   what changed, marked on a picture of the second
 *   map diff <before> <after> --text  what changed in words, for a review: the size, things added, removed, moved and
 *                                     resized, cells repainted and where (with an <out.png> too, the picture as well)
 *   map run <script.ts> <map>         a script given a MapEditor on the map, which is saved when it ends
 *   map merge <base> <ours> <theirs>  git's three versions of a map merged into ours, by thing and by cell of the ground;
 *                                     exits 1 where both sides changed the same (ours kept there, and said)
 *   map generate <game> <name> …      a map made by the game's generator, written into its maps' folder
 *
 * A map is a `.vgmap.json` file; its game is the one it says, the one whose folder it is in, or the only one there is.
 * What games there are, and where their maps are, is the caller's (`MapCommandOptions`)
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { deflateSync } from 'node:zlib'
import {
	checkMap,
	createRegistry,
	type GameMap,
	type Rules,
	generateMap,
	type MapGenerator,
	type MapSymmetry,
	mapNamesSource,
	mapText,
	mergeMaps,
	parseMap,
	type Registry
} from '@v12-engine/engine'
import type { GameView } from '@v12-engine/client'
import { encodePng, LOOK_RULES, mapDiffPicture, mapPicture } from '@v12-engine/client/common'
import { MapEditor } from '#editor/editor/MapEditor'
import { mapChanges } from '#editor/editor/mapChanges'

/**
 * A game the map command knows: its rules, its look (the ground's tiles of its pictures), and generators besides its
 * own (`--generator id`)
 *
 * @beta
 */
export interface MapCommandGame {
	/** The rules of the game (its `Rules` module) the command loads maps with */
	module: Rules
	/** The game's look, whose ground tiles the map pictures are drawn with */
	view: GameView
	/** Generators besides the engine's own, by id, that `--generator id` can name */
	generators?: Record<string, MapGenerator>
}

/**
 * What the map command works with (`mapCommand`)
 *
 * @beta
 */
export interface MapCommandOptions {
	/** The games it knows, by id */
	games: Record<string, MapCommandGame>
	/** Where a game's maps are: `check` with no map looks there, `generate` writes there */
	mapsOf: (game: string) => string
	/** Loads a script for `run` (Vite's `ssrLoadModule`, or `import`) */
	load: (path: string) => Promise<unknown>
	/** How the command is called, in its help: `v12 map`, `npm run map` */
	name?: string
	/** What paths are shown from, in `check`'s lines */
	root?: string
}

const MAP_FILE = '.vgmap.json'

/** What the commands of one run share: the options, the games, and the name in the help (D12: a run's own, not the module's) */
interface Run {
	readonly options: MapCommandOptions
	readonly games: MapCommandOptions['games']
	readonly name: string
}

/** A map file, with the game it is for */
async function open(cx: Run, path: string): Promise<{ map: GameMap; game: string; registry: Registry; view: GameView }> {
	const map = parseMap(JSON.parse(await readFile(path, 'utf8')))
	const full = resolve(path)
	const folder = Object.keys(cx.games).find((id) => full.startsWith(resolve(cx.options.mapsOf(id))))
	const only = Object.keys(cx.games).length === 1 ? Object.keys(cx.games)[0] : undefined
	const game = (map.game && cx.games[map.game] ? map.game : undefined) ?? folder ?? only ?? map.game ?? ''
	const known = cx.games[game]
	if (!known) throw new Error(`${path} is a map of the game "${game}", which the command does not know: ${Object.keys(cx.games).join(', ')}`)
	return { map, game, registry: createRegistry(known.module), view: known.view }
}

/** Every map file of the games' folders */
async function everyMap(cx: Run): Promise<string[]> {
	const out: string[] = []
	for (const game of Object.keys(cx.games)) {
		const folder = cx.options.mapsOf(game)
		const files = await readdir(folder).catch(() => [] as string[])
		out.push(...files.filter((file) => file.endsWith(MAP_FILE)).map((file) => join(folder, file)))
	}
	return [...new Set(out)]
}

const option = (args: string[], name: string, fallback: number) => {
	const i = args.indexOf(`--${name}`)
	return i >= 0 ? Number(args[i + 1]) || fallback : fallback
}
/** An option's words (`--name value`), or nothing */
const text = (args: string[], name: string): string | undefined => {
	const at = args.indexOf(`--${name}`)
	return at >= 0 ? args[at + 1] : undefined
}
const plain = (args: string[]) => args.filter((arg, i) => !arg.startsWith('--') && !args[i - 1]?.startsWith('--'))

async function check(cx: Run, paths: string[]): Promise<number> {
	const files = paths.length ? paths : await everyMap(cx)
	let errors = 0
	for (const file of files) {
		const { map, registry, view } = await open(cx, file)
		// the checks of what it looks like too, as the editor's: the client's and the game view's own
		const problems = checkMap(map, registry, [...LOOK_RULES, ...(view?.world?.mapRules ?? [])])
		const root = cx.options.root
		const name = root && file.startsWith(root) ? file.slice(root.length + 1) : file
		if (!problems.length) {
			console.log(`ok    ${name}`)
			continue
		}
		console.log(`${problems.some((problem) => problem.error) ? 'error' : 'warn '} ${name}`)
		for (const problem of problems) {
			const at = problem.at ? ` (at ${Math.round(problem.at.x)}, ${Math.round(problem.at.z)})` : ''
			console.log(`      ${problem.error ? 'error' : 'warning'}: ${problem.message}${at}`)
			if (problem.error) errors++
		}
	}
	return errors ? 1 : 0
}

/** Flags that stand alone, taken out of the arguments so that they do not hide the word after them from `plain` */
const FLAGS = ['--all', '--text']
const flag = (args: string[], name: string) => args.includes(`--${name}`)
const withoutFlags = (args: string[]) => args.filter((arg) => !FLAGS.includes(arg))

async function picture(cx: Run, args: string[]): Promise<number> {
	const [path, out] = plain(withoutFlags(args))
	const scale = option(args, 'scale', 2)
	const draw = async (file: string, to: string) => {
		const { map, registry, view } = await open(cx, file)
		await writeFile(to, encodePng(mapPicture(map, registry, { scale, tiles: view.ground?.tiles }), deflateSync))
		console.log(`Wrote ${to}`)
	}
	if (flag(args, 'all')) {
		// every map of a folder, or of the games' folders, a picture beside each
		const folder = path
		const files = folder ? (await readdir(folder)).filter((file) => file.endsWith(MAP_FILE)).map((file) => join(folder, file)) : await everyMap(cx)
		if (!files.length) throw new Error(`There is no map to draw${folder ? ` in ${folder}` : ''}`)
		for (const file of files) await draw(file, `${file.slice(0, -MAP_FILE.length)}.png`)
		return 0
	}
	if (!path || !out) throw new Error(`${cx.name} picture <map> <out.png> [--scale N] | picture [<folder>] --all [--scale N]`)
	await draw(path, out)
	return 0
}

async function diff(cx: Run, args: string[]): Promise<number> {
	const [beforePath, afterPath, out] = plain(withoutFlags(args))
	const words = flag(args, 'text')
	if (!beforePath || !afterPath || (!out && !words))
		throw new Error(`${cx.name} diff <before> <after> <out.png> [--scale N] | diff <before> <after> --text [<out.png>]`)
	const before = await open(cx, beforePath)
	const after = await open(cx, afterPath)
	if (words) {
		const lines = mapChanges(before.map, after.map)
		console.log(lines.length ? lines.join('\n') : 'no change')
	}
	if (out) {
		await writeFile(
			out,
			encodePng(
				mapDiffPicture(before.map, after.map, after.registry, { scale: option(args, 'scale', 2), tiles: after.view.ground?.tiles }),
				deflateSync
			)
		)
		console.log(`Wrote ${out}`)
	}
	return 0
}

/**
 * What a script for `map run` is: given an editor on the map, it changes it; the map is saved when it ends
 *
 * @beta
 */
export type MapScript = (editor: MapEditor, context: { game: string; file: string }) => void | Promise<void>

async function run(cx: Run, args: string[], load: (path: string) => Promise<{ default?: MapScript }>): Promise<number> {
	const [script, path] = plain(args)
	if (!script || !path) throw new Error(`${cx.name} run <script.ts> <map>`)
	const { map, game, registry } = await open(cx, path)
	const editor = new MapEditor(map, registry)
	const module = await load(resolve(script))
	if (typeof module.default !== 'function') throw new Error(`${script} has no default export: a function given the MapEditor`)
	await module.default(editor, { game, file: path })
	await writeFile(path, mapText(editor.map))
	// the names next to it, as the editor writes them
	const stem = basename(path).slice(0, -MAP_FILE.length)
	await writeFile(join(dirname(path), `${stem}.names.ts`), mapNamesSource(stem, editor.map))
	console.log(`${editor.steps.undo.length} changes, saved to ${path}`)
	return 0
}

/**
 * A map made by a generator, written as a file of the game's (`src/games/<game>/maps/<name>.vgmap.json`, its names
 * beside it), so that the editor opens it and the game lists it as any map: the game's own generator, or one it
 * names (`--generator bay`), from a seed, always the same from the same
 */
async function generate(cx: Run, args: string[]): Promise<number> {
	const [game, name] = plain(args)
	if (!game || !name)
		throw new Error(
			`${cx.name} generate <game> <name> [--generator id] [--seed N] [--size N] [--players N] [--symmetry none|x|z|both|half|quarter] [--param id=value …]`
		)
	const known = cx.games[game]
	if (!known) throw new Error(`The command does not know the game "${game}": ${Object.keys(cx.games).join(', ')}`)
	const which = text(args, 'generator')
	const generator = which ? known.generators?.[which] : known.module.generator
	if (!generator)
		throw new Error(
			which ? `"${game}" has no generator "${which}": ${Object.keys(known.generators ?? {}).join(', ') || 'none'}` : `"${game}" has no generator`
		)
	const registry = createRegistry(known.module)
	const size = option(args, 'size', 128)
	const params: Record<string, number | string | boolean> = {}
	for (let i = 0; i < args.length; i++) {
		if (args[i] !== '--param') continue
		const [id, value] = (args[i + 1] ?? '').split('=')
		if (id) params[id] = value === 'true' ? true : value === 'false' ? false : Number.isNaN(Number(value)) ? value : Number(value)
	}
	const { map, problems, seed } = generateMap(
		generator,
		{
			seed: option(args, 'seed', 1),
			width: size,
			depth: size,
			players: option(args, 'players', 2),
			symmetry: (text(args, 'symmetry') ?? 'none') as MapSymmetry,
			name: text(args, 'name') ?? name,
			params
		},
		registry
	)
	const folder = cx.options.mapsOf(game)
	const path = join(folder, `${name}${MAP_FILE}`)
	await writeFile(path, mapText(map))
	await writeFile(join(folder, `${name}.names.ts`), mapNamesSource(name, map))
	for (const problem of problems) console.error(`${name}: ${problem.message}`)
	console.log(`Wrote ${path} from seed ${seed}: ${map.objects.length} objects, ${map.camps.length} camps, ${map.doodads.length} doodads`)
	return problems.some((problem) => problem.error) ? 1 : 0
}

/**
 * Merges git's three versions of a map (the merge driver's `%O %A %B`: what both came from, ours, theirs) into ours,
 * and says what both changed: git then leaves the file to a person where anything is said. No game is asked: the
 * files git gives are copies, somewhere of its own
 */
async function merge(cx: Run, args: string[]): Promise<number> {
	const [basePath, oursPath, theirsPath] = plain(args)
	if (!basePath || !oursPath || !theirsPath) throw new Error(`${cx.name} merge <base> <ours> <theirs>`)
	const read = async (path: string) => parseMap(JSON.parse(await readFile(path, 'utf8')))
	const { map, conflicts } = mergeMaps(await read(basePath), await read(oursPath), await read(theirsPath))
	await writeFile(oursPath, mapText(map))
	for (const conflict of conflicts) console.error(`${basename(oursPath)}: ${conflict}`)
	if (!conflicts.length) console.log(`Merged into ${oursPath}`)
	return conflicts.length ? 1 : 0
}

/**
 * Runs a map command, given what comes after `map` (`['check']`, `['picture', 'a.vgmap.json', 'a.png']`): the games
 * and their folders are the caller's. Gives back the exit code
 *
 * @beta
 */
export async function mapCommand(args: string[], given: MapCommandOptions): Promise<number> {
	const cx: Run = { options: given, games: given.games, name: given.name ?? 'map' }
	const load = given.load
	const [command, ...rest] = args
	switch (command) {
		case 'check':
			return check(cx, rest)
		case 'picture':
			return picture(cx, rest)
		case 'diff':
			return diff(cx, rest)
		case 'run':
			return run(cx, rest, load as (path: string) => Promise<{ default?: MapScript }>)
		case 'merge':
			return merge(cx, rest)
		case 'generate':
			return generate(cx, rest)
		default:
			console.log(
				`${cx.name} check [map …] | picture <map> <out.png> | picture [folder] --all | diff <before> <after> <out.png> | diff <before> <after> --text | run <script.ts> <map> | merge <base> <ours> <theirs> | generate <game> <name> [--generator id] [--seed N] [--size N] [--players N] [--symmetry s] [--param id=value]`
			)
			return command ? 1 : 0
	}
}
