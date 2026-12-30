#!/usr/bin/env node
/**
 * `v12`: a project's own commands, from its folder (`npm run map …` in a project made with `npm create @v12-engine`).
 *
 *   v12 map check [map …] | picture <map> <out.png> | picture [folder] --all | diff <before> <after> <out.png> | diff <before> <after> --text | run <script.ts> <map>
 *                | merge <base> <ours> <theirs> | generate <game> <name> [--generator id] [--seed N] …
 *   v12 save diff <a> <b>
 *   v12 film <page> [cinematic] --out film.mp4 [--size 1920x1080] [--fps 60] [--from s] [--until s] …
 *
 * The project is read as its page reads it, through its own Vite, so its game (`src/game.ts`: every game made there,
 * `createGame`) and a script for `map run` are TypeScript with nothing built first. Its maps are in `src/maps`
 */
import { existsSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const [command, ...args] = process.argv.slice(2)

/** The project's games: every game made in its `src/game.ts` (what `createGame` gives), its rules and its view fetched */
async function gamesOf(module) {
	const games = {}
	for (const value of Object.values(module)) {
		if (value && typeof value === 'object' && typeof value.id === 'string' && typeof value.toRules === 'function' && value.hasView) {
			games[value.id] = { module: value.toRules(), view: await value.toView() }
		}
	}
	return games
}

async function map(project) {
	// the project's own Vite, as its page builds with
	const require = createRequire(join(project, 'package.json'))
	const { createServer } = await import(pathToFileURL(require.resolve('vite')).href)
	const server = await createServer({
		root: project,
		server: { middlewareMode: true, hmr: false, watch: null },
		appType: 'custom',
		logLevel: 'error'
	})
	try {
		const games = await gamesOf(await server.ssrLoadModule('/src/game.ts'))
		if (!Object.keys(games).length) throw new Error('src/game.ts makes no game (`export const game = createGame({ id, name })`, with its view)')
		// the map editor's: a project made without the editor has no map command. Whether the package is there, not whether
		// its command resolves: in the library's own repository the packages are read as they are written, nothing built,
		// and the command's file resolves through Vite below, not through Node
		const editor = (require.resolve.paths('@v12-engine/editor') ?? []).some((dir) => existsSync(join(dir, '@v12-engine/editor/package.json')))
		if (!editor) throw new Error("v12 map is the map editor's: this project has none. npm install @v12-engine/editor")
		const { mapCommand } = await server.ssrLoadModule('@v12-engine/editor/map-command')
		return await mapCommand(args, {
			games,
			mapsOf: () => join(project, 'src/maps'),
			load: (path) => server.ssrLoadModule(path),
			name: 'npm run map',
			root: project
		})
	} finally {
		await server.close()
	}
}

/**
 * `v12 film`: a cinematic made into a video, in a browser opened for it (the editor package's `filmCommand`). A page
 * given without an address is one of this project's, on its own dev server
 */
async function film(project) {
	const require = createRequire(join(project, 'package.json'))
	const found = (name, missing) => {
		try {
			return pathToFileURL(require.resolve(name)).href
		} catch {
			throw new Error(missing)
		}
	}
	const { filmCommand } = await import(
		found(
			'@v12-engine/editor/film-command',
			"v12 film is the map editor's: this project has none, or one from before it. npm install @v12-engine/editor"
		)
	)
	// asked how it is used, it says so with no browser
	const asks = !args.length || args[0] === 'help' || args.includes('--help')
	const playwright = asks ? undefined : await import(found('playwright', 'v12 film opens Chrome with playwright: npm install -D playwright'))
	const chromium = playwright?.chromium ?? playwright?.default.chromium
	return filmCommand(args, {
		chromium,
		async serve() {
			const { createServer } = await import(
				found('vite', 'v12 film starts the dev server of this project, and Vite is not there: give the address of its page')
			)
			const server = await createServer({ root: project, server: { hmr: false, watch: null }, logLevel: 'error' })
			await server.listen()
			const address = server.resolvedUrls?.local[0]
			if (!address) throw new Error('The dev server of this project gave no address')
			return { address, close: () => server.close() }
		}
	})
}

/** A save as a file keeps it: what `encodeSave` writes, or something that holds that text as its `save` (a saved game, a scenario) */
function saveIn(engine, path) {
	const text = readFileSync(path, 'utf8')
	const read = JSON.parse(text)
	return typeof read?.save === 'string' ? engine.decodeSave(read.save) : engine.decodeSave(text)
}

/** A value of a save, short enough for a line */
const shown = (value) => {
	const text = value === undefined ? 'nothing' : JSON.stringify(value)
	return text.length > 200 ? `${text.slice(0, 200)}…` : text
}

/**
 * `v12 save diff a b`: where two saves of a game first differ, as a replay that came apart says it (the engine's
 * `saveDifference`): the path (`entities[id 11].pos.x`) and what each holds there. Exits 1 when they differ, 0 when not
 */
async function save(project) {
	const [what, ...files] = args
	if (what !== 'diff' || files.length !== 2) {
		console.log('v12 save diff <a> <b>: where two saves of a game first differ (an entity and its field), exit 1 if they do')
		return what === 'help' || what === undefined ? 0 : 1
	}
	const require = createRequire(join(project, 'package.json'))
	const engine = await import(pathToFileURL(require.resolve('@v12-engine/engine')).href)
	const [a, b] = files.map((file) => saveIn(engine, file))
	const found = engine.saveDifference(a, b)
	if (!found) {
		console.log('The two saves are the same')
		return 0
	}
	console.log(`They differ first at ${found.path || 'the top'}: ${shown(found.a)} in ${files[0]}, ${shown(found.b)} in ${files[1]}`)
	return 1
}

try {
	// npm runs a script from the project's folder; the paths it was given are where it was asked from
	const project = resolve(process.env.npm_config_local_prefix ?? process.cwd())
	if (process.env.INIT_CWD) process.chdir(process.env.INIT_CWD)
	if (command === 'map') process.exitCode = await map(project)
	else if (command === 'save') process.exitCode = await save(project)
	else if (command === 'film') process.exitCode = await film(project)
	else {
		console.log('v12 map …: the maps of this project from the command line (v12 map help)')
		console.log('v12 save diff <a> <b>: where two saves of a game first differ')
		console.log('v12 film <page> [cinematic] --out film.mp4: a cinematic made into a video (v12 film help)')
		process.exitCode = command ? 1 : 0
	}
} catch (error) {
	console.error(error instanceof Error ? error.message : error)
	process.exitCode = 1
}
