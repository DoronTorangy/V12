/**
 * A project to start from (S60): `npm create @v12-engine my-game` puts one together in `my-game` from layers (create
 * N2), each a folder of files laid over the ones before:
 *
 * 1. `base/`: what every project has: its page, its `package.json`, its TypeScript config
 * 2. `layers/<option>/`: what an option on adds (the editor, a server, the tests, a desktop app), in `LAYERS`'s order
 * 3. `starters/<starter>/`: the game, its rules, look and maps, and its README
 * 4. `starters/<starter>/layers/<option>/`: what the starter adds with an option on (its tests)
 *
 * A `package.json` of a layer is merged into the one before (scripts, dependencies), not laid over it. A line of
 * `// @if <option>`, `<!-- @if <option> -->` or `# @if <option>` keeps what follows, to its `@end`, only with the option on (`!<option>`
 * with it off, `a|b` with either on); the marker lines are left out. The command line (`cli.mjs`) asks or is told how, and the install test
 * makes its project with this too (`scripts/install-test/run.mjs`), so what is made is what is tested
 */
import { existsSync, readdirSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { DEFAULT_STARTER, starterNamed } from './starters.mjs'

export { DEFAULT_STARTER, starterNamed, starters } from './starters.mjs'

const here = fileURLToPath(new URL('.', import.meta.url))
/** What the packages of the library are installed as: the version of this one, as the three are versioned together */
const own = JSON.parse(await readFile(fileURLToPath(new URL('./package.json', import.meta.url)), 'utf8'))

/** What a package may be called (npm's rules): lower case, no spaces, nothing that leads out of a folder */
export function packageName(folder) {
	const name = basename(resolve(folder))
		.toLowerCase()
		.replace(/[^a-z0-9._~-]+/g, '-')
		.replace(/^[._-]+|-+$/g, '')
	return name || 'my-game'
}

/**
 * What a game is called where it is shown, from its folder's name: `orc-wars`, Orc wars; `Orc Wars`, Orc Wars. My game
 * where the folder's name makes no name
 */
export function titleOf(folder) {
	const words = basename(resolve(folder))
		.replace(/[-_.~\s]+/g, ' ')
		.trim()
	const title = words ? words[0].toUpperCase() + words.slice(1) : ''
	return title && !titleProblem(title) ? title : 'My game'
}

/**
 * Why a game cannot be called this, or nothing: the title is written into its code, its page and its README as it is,
 * so it has no quotes, backslashes or angle brackets, and fits on a line
 */
export function titleProblem(title) {
	if (!title.trim()) return 'A game needs a name'
	if (title.length > 60) return 'A name of 60 letters at most'
	if (/["'`\\<>\n\r]/.test(title)) return 'A name without quotes, backslashes or angle brackets'
	return undefined
}

/**
 * The options that are layers, in the order they are laid: each may have a folder in `layers/` and in a starter's
 * `layers/`, and is a name its files' `@if` lines may ask about
 */
export const LAYERS = ['editor', 'server', 'rooms', 'tests', 'assets', 'desktop', 'source']

/**
 * What a file's `@if` lines may ask about: the layers, and what changes a few lines and has no files of its own
 * (`ratings`; `single`, a server of one game at a time, where `server` is any server and `rooms` one of rooms;
 * `generator`, the starter's, not the command line's: its random map made in a worker, `starters`)
 */
export const OPTIONS = ['editor', 'server', 'single', 'rooms', 'ratings', 'tests', 'assets', 'desktop', 'source', 'generator']

/** What a server of the game is: one game at a time (`single`), many games in rooms that players find and make (`rooms`), or none */
export const SERVERS = ['single', 'rooms', 'none']

/** What may install and run a project: its words for that are `commandsOf`'s */
export const PACKAGE_MANAGERS = ['npm', 'pnpm', 'yarn', 'bun']

/** A package manager's words: what installs, and what runs a script of the project */
export function commandsOf(packageManager = 'npm') {
	if (!PACKAGE_MANAGERS.includes(packageManager))
		throw new Error(`There is no package manager "${packageManager}": they are ${PACKAGE_MANAGERS.join(', ')}`)
	const install = packageManager === 'yarn' ? 'yarn' : `${packageManager} install`
	const run = (script) =>
		packageManager === 'npm'
			? script === 'test'
				? 'npm test'
				: `npm run ${script}`
			: packageManager === 'bun'
				? `bun run ${script}`
				: `${packageManager} ${script}`
	return { install, run }
}

/** The files whose words may be the game's name and may have `@if` lines: its code, its page, its README, its maps, its shell's main process */
const TEXT = new Set(['.ts', '.mjs', '.html', '.md', '.json', '.css'])
const isText = (path) => TEXT.has(extname(path)) || basename(path) === '_gitignore'

/** The order of the keys of a project's `package.json`: the rest after, as they came */
const TOP = ['name', 'private', 'version', 'type', 'main']

/** The order of a project's scripts, as one reads them: the rest after, as they came */
const SCRIPTS = ['dev', 'build', 'preview', 'server', 'test', 'typecheck']

/**
 * Makes a project in `folder`, which is to be empty or not there:
 *
 * - `starter`: the game it starts from (`starters`), `DEFAULT_STARTER` (`empty`) when left out, as on the command line
 * - `title`: what the game is called where it is shown, made from the folder's name when left out (`orc-wars`, Orc wars)
 * - `editor`: its map editor (`/?editor`, `src/editor.ts`, the dev server's plugin); on when left out
 * - `server`: a server of the game: `single`, one game at a time (`server.ts`, `/?server`); `rooms`, a room for each
 *   map, games players make and matchmaking (`/?find-game`, Find a game); or `none`. `single` when left out
 * - `ratings`: the server keeps a rating for each player (`ratings.json`); off when left out, and with no server
 * - `tests`: a test of its rules (`tests/`, Vitest); on when left out
 * - `assets`: the shared art (`@v12-engine/assets`: models only: adventurers with their clips, buildings, trees and rocks, props, weapons), served by the dev server and
 *   copied into a build as the game uses it (`assetsPackage`); on when left out, and always for a starter that plays
 *   with it (`needs`)
 * - `desktop`: the page as a desktop app, in an Electron shell (`electron/`, `npm run app`, `npm run package`): the dev
 *   server on the port the shell opens, and the page built for the shell's Chromium. Off when left out: Electron is
 *   some 100 to 260 MB, fetched the first time the app is opened
 * - `packageManager`: what installs and runs it (`PACKAGE_MANAGERS`): its README and comments say its words; `npm`
 *   when left out
 * - `source`: the library read as it is written, for a project inside the library's own repository (`apps/`): its
 *   configs name the condition the packages' `exports` give their source under, with the plugins the source needs,
 *   and `{{root}}` in the layer's files is the way to the repository's root from the project. Off when left out
 * - `dependencies`: written over the template's (the install test's packed packages, `file:./…`); the library's are
 *   `^` this package's version otherwise
 *
 * Nothing is written until the whole project is put together. Gives the project's name, its title, where it is, and
 * the options it was made with
 */
export async function createProject(folder, options = {}) {
	const {
		starter = DEFAULT_STARTER,
		editor = true,
		server = 'single',
		tests = true,
		desktop = false,
		source = false,
		packageManager = 'npm',
		dependencies = {}
	} = options
	const ratings = !!options.ratings && server !== 'none'
	const words = commandsOf(packageManager)
	const needs = starterNamed(starter).needs ?? []
	if (options.assets === false && needs.includes('assets'))
		throw new Error(`The ${starter} starter plays with the shared art (@v12-engine/assets): it cannot be left out`)
	const assets = options.assets ?? true
	if (!SERVERS.includes(server)) throw new Error(`There is no server "${server}": a server is ${SERVERS.join(', ')}`)
	const where = resolve(folder)
	if (notEmpty(where)) throw new Error(`${where} is not empty: a project is made in an empty folder, or a new one`)
	const name = packageName(where)
	const title = options.title ?? titleOf(where)
	const problem = titleProblem(title)
	if (problem) throw new Error(`"${title}": ${problem}`)
	const generator = !!starterNamed(starter).generator
	const on = {
		editor,
		server: server !== 'none',
		single: server === 'single',
		rooms: server === 'rooms',
		ratings,
		tests,
		assets,
		desktop,
		source,
		generator
	}
	// the way from the project to the repository's root (`{{root}}` in the source layer): this package is `packages/create` of it
	const root = relative(where, resolve(here, '../..')).split(sep).join('/') || '.'
	const files = await putTogether(starter, on)
	const project = JSON.parse(files.get('package.json'))
	project.name = name
	// the map editor's package only in a project with the editor: one without it installs none of it
	for (const library of [
		'@v12-engine/engine',
		'@v12-engine/client',
		...(editor ? ['@v12-engine/editor'] : []),
		...(assets ? ['@v12-engine/assets'] : [])
	])
		project.dependencies[library] = `^${own.version}`
	// the `v12` command's package too, a dev dependency of a project with the editor: the five are versioned as one
	if (project.devDependencies?.['@v12-engine/create']) project.devDependencies['@v12-engine/create'] = `^${own.version}`
	// what is given for the library's packages stands in for those the project has (the install test's packed ones),
	// a dev dependency (the `v12` command's package) among them
	for (const [dependency, version] of Object.entries(dependencies)) {
		if (project.devDependencies && dependency in project.devDependencies) project.devDependencies[dependency] = version
		else if (!dependency.startsWith('@v12-engine/') || dependency in project.dependencies) project.dependencies[dependency] = version
	}
	files.set('package.json', `${JSON.stringify(project, null, '\t')}\n`)
	for (const [path, content] of files) {
		const file = join(where, path === '_gitignore' ? '.gitignore' : path)
		await mkdir(dirname(file), { recursive: true })
		await writeFile(
			file,
			typeof content === 'string'
				? said(
						named(content, name, title).replaceAll('{{root}}', () => root),
						words,
						path
					)
				: content
		)
	}
	return { name, title, where, starter, editor, server, ratings, tests, assets, desktop, source, packageManager }
}

/**
 * The files of a project of `starter` with the options `on` (by name, true or false), by their path in it: text with
 * its `@if` lines kept or left out, the rest as bytes. Throws for a marker it cannot read, wherever it is
 */
export async function putTogether(starter, on) {
	const folders = [
		join(here, 'base'),
		...LAYERS.filter((layer) => on[layer]).map((layer) => join(here, 'layers', layer)),
		join(here, 'starters', starter),
		...LAYERS.filter((layer) => on[layer]).map((layer) => join(here, 'starters', starter, 'layers', layer))
	]
	const files = new Map()
	for (const folder of folders) {
		if (!existsSync(folder)) continue
		for (const entry of await readdir(folder, { recursive: true, withFileTypes: true })) {
			if (!entry.isFile()) continue
			const path = relative(folder, join(entry.parentPath, entry.name)).split('\\').join('/')
			// a starter's own layers are laid after it, each when its option is on; its list of the files its page asks
			// for (`files.txt`, which the tests read) is no part of a game
			if (folder.endsWith(join('starters', starter)) && (path.startsWith('layers/') || path === 'files.txt')) continue
			const bytes = await readFile(join(entry.parentPath, entry.name))
			if (!isText(path)) {
				files.set(path, bytes)
				continue
			}
			const text = kept(bytes.toString('utf8'), on, path)
			// a file all of whose lines are for options off is not there: the Vite config of a project with neither the
			// editor nor the shared art
			if (!text.trim()) {
				files.delete(path)
				continue
			}
			files.set(path, basename(path) === 'package.json' && files.has(path) ? merged(files.get(path), text) : text)
		}
	}
	return files
}

/** `text` with what its `@if` lines keep for the options `on`, without them; `path` is for what an error says */
export function kept(text, on, path = 'a file') {
	const marker = /^\s*(?:\/\/|<!--|#)\s*@(if|end)\b\s*(!?)([\w|-]*)\s*(?:-->)?\s*$/
	const open = []
	const lines = []
	text.split('\n').forEach((line, index) => {
		const found = marker.exec(line)
		if (!found) {
			if (open.every(Boolean)) lines.push(line)
			return
		}
		const [, word, not, asked] = found
		if (word === 'end') {
			if (!open.length) throw new Error(`${path}:${index + 1}: an @end with no @if`)
			open.pop()
			return
		}
		// `@if editor|server`: any of them on
		const options = asked.split('|')
		for (const option of options) {
			if (!(option in on)) throw new Error(`${path}:${index + 1}: @if ${option}, an option there is not (${Object.keys(on).join(', ')})`)
		}
		const any = options.some((option) => on[option])
		open.push(not ? !any : any)
	})
	if (open.length) throw new Error(`${path}: an @if with no @end`)
	return lines.join('\n')
}

/** A layer's `package.json` merged into the one before: its scripts and dependencies added, in the order one reads them */
function merged(before, layer) {
	const project = JSON.parse(before)
	for (const [key, value] of Object.entries(JSON.parse(layer))) {
		project[key] = value && typeof value === 'object' && !Array.isArray(value) ? { ...project[key], ...value } : value
	}
	const order = (key) => (SCRIPTS.includes(key) ? SCRIPTS.indexOf(key) : SCRIPTS.length)
	if (project.scripts) project.scripts = Object.fromEntries(Object.entries(project.scripts).sort(([a], [b]) => order(a) - order(b)))
	for (const key of ['dependencies', 'devDependencies']) {
		if (project[key]) project[key] = Object.fromEntries(Object.entries(project[key]).sort(([a], [b]) => a.localeCompare(b)))
	}
	// what a layer adds at the top (the desktop app's `main`) where one reads it, before the scripts
	const top = (key) => (TOP.includes(key) ? TOP.indexOf(key) : TOP.length)
	return `${JSON.stringify(Object.fromEntries(Object.entries(project).sort(([a], [b]) => top(a) - top(b))), null, '\t')}\n`
}

/** The starters' game is `my-game`, My game: the project's is its own, in its code, its page, its README and its maps */
const named = (text, name, title) => text.replaceAll('my-game', () => name).replaceAll('My game', () => title)

/** Folders git or the system leaves in a folder that is still new: a project is made beside them */
const LEFT_BY_TOOLS = new Set(['.git', '.DS_Store', 'Thumbs.db'])

/** Whether there is something in a folder: a project is made in an empty one (a fresh `git init` is empty) */
export const notEmpty = (where) => existsSync(where) && readdirSync(where).some((entry) => !LEFT_BY_TOOLS.has(entry))

/** The starters say npm's words (`npm run dev`, `npm test`): the project says its package manager's, but in its `package.json` */
const said = (text, words, path) =>
	basename(path) === 'package.json'
		? text
		: text
				.replace(/\bnpm run ([\w:-]+)/g, (_, script) => words.run(script))
				.replace(/\bnpm test\b/g, words.run('test'))
				.replace(/\bnpm install\b/g, words.install)
