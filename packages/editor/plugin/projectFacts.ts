/**
 * What the Project panel says of a project (`project` of the editor's plugin): read from its files as they are, for a
 * page to show and to open in the code editor. Reads, and writes nothing
 */
import { readdir, readFile, stat } from 'node:fs/promises'
import { dirname, join, relative as relativePath, resolve, sep } from 'node:path'
import type { ProjectLayout } from './projectLayout.ts'

/** A path from a folder, with / between its parts wherever it is read: what the editor and the tests are told, as git keeps it */
export const relative = (from: string, to: string): string => relativePath(from, to).split(sep).join('/')

export const exists = (path: string): Promise<boolean> =>
	stat(path).then(
		() => true,
		() => false
	)

/** Every TypeScript file in a folder and down */
export async function sources(folder: string): Promise<string[]> {
	if (!(await exists(folder))) return []
	const out: string[] = []
	for (const entry of await readdir(folder, { withFileTypes: true })) {
		const path = join(folder, entry.name)
		if (entry.isDirectory()) {
			if (entry.name !== 'node_modules') out.push(...(await sources(path)))
		} else if (/\.tsx?$/.test(entry.name)) out.push(path)
	}
	return out
}

/** A place in a file of the project, from its root: to open in the code editor */
interface CodePlace {
	file: string
	line?: number
}

/** What is read of a project: see the editor's `ProjectFacts`, which says what each is */
interface Facts {
	file?: string
	name?: string
	version?: string
	scripts: (CodePlace & { name: string; command: string })[]
	library: (CodePlace & { name: string; wanted: string; installed?: string })[]
	workspaces?: CodePlace & { patterns: string[] }
	node: { running: string; wanted?: string; file?: string }
	desktop?: string
	servers: (Partial<CodePlace> & { script?: string; command?: string })[]
	layers: string[]
	entries: (CodePlace & { entry: string; files: number })[]
	app?: CodePlace
}

const LIBRARY = '@v12-engine/'
/** An import of the library, in any of the ways there are: `from '…'`, `import('…')`, `import '…'` */
const IMPORTED = /(?:\bfrom\s+|\bimport\s*\(\s*|\bimport\s+)['"](@v12-engine\/[^'"]+)['"]/g
const SERVER_STARTED = /\bstartServer\s*\(|\bnew\s+GameRooms\s*\(/

const readText = (file: string) => readFile(file, 'utf8').catch(() => undefined)

/** The line a word first is on, counted from 1 */
function lineOf(text: string, word: string): number | undefined {
	const at = text.indexOf(word)
	return at < 0 ? undefined : text.slice(0, at).split('\n').length
}

/** The folders from one up to the top of the disk, itself first */
function upFrom(folder: string): string[] {
	const out = [resolve(folder)]
	for (let up = dirname(out[0]); up !== out.at(-1); up = dirname(up)) out.push(up)
	return out
}

/** The first of a file's folders up that has it */
async function foundUp(root: string, name: string): Promise<string | undefined> {
	for (const folder of upFrom(root)) if (await exists(join(folder, name))) return join(folder, name)
	return undefined
}

/** A package's version as it is installed, from where the project finds it */
async function installedVersion(root: string, name: string): Promise<string | undefined> {
	const file = await foundUp(root, join('node_modules', name, 'package.json'))
	if (!file) return undefined
	return (JSON.parse((await readText(file)) ?? '{}') as { version?: string }).version
}

/** The files of the project's code: its code folder, and those at its top (a `server.ts`, its `vite.config.ts`) */
async function codeOf(layout: ProjectLayout): Promise<string[]> {
	const top = (await readdir(layout.root, { withFileTypes: true })).filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name))
	return [...new Set([...top.map((entry) => join(layout.root, entry.name)), ...(await sources(layout.code))])].sort()
}

/**
 * What a project is, as its files say: its `package.json` (name, version, scripts, the library's packages, the
 * workspaces it is in), the Node it asks for (`.nvmrc`, `engines`), a desktop app (Electron's main process, `electron/main.mjs`), its servers, the
 * layers of `npm create @v12-engine` that can be told from what they leave, and the library's entries its code imports
 *
 * @internal
 */
export async function projectFacts(layout: ProjectLayout): Promise<Facts> {
	const { root } = layout
	const place = (file: string) => relative(root, file)
	const packageFile = join(root, 'package.json')
	const packageText = await readText(packageFile)
	const manifest = JSON.parse(packageText ?? '{}') as {
		name?: string
		version?: string
		scripts?: Record<string, string>
		dependencies?: Record<string, string>
		devDependencies?: Record<string, string>
		workspaces?: string[] | { packages?: string[] }
		engines?: { node?: string }
	}
	const lineIn = (word: string) => (packageText ? lineOf(packageText, `"${word}"`) : undefined)
	const scriptsAt = packageText?.indexOf('"scripts"') ?? -1
	/** A script's line: looked for after `"scripts"`, a word of that name elsewhere being something else */
	const scriptLine = (name: string) => {
		if (!packageText || scriptsAt < 0) return undefined
		const at = packageText.indexOf(`"${name}"`, scriptsAt)
		return at < 0 ? undefined : packageText.slice(0, at).split('\n').length
	}
	const scripts = Object.entries(manifest.scripts ?? {}).map(([name, command]) => ({
		name,
		command,
		file: 'package.json',
		line: scriptLine(name)
	}))

	const wanted = { ...manifest.devDependencies, ...manifest.dependencies }
	const library = await Promise.all(
		Object.keys(wanted)
			.filter((name) => name.startsWith(LIBRARY))
			.sort()
			.map(async (name) => ({ name, wanted: wanted[name], installed: await installedVersion(root, name), file: 'package.json', line: lineIn(name) }))
	)

	// the workspaces it has, or those of the repository it is in
	let workspaces: Facts['workspaces']
	for (const folder of upFrom(root)) {
		const text = await readText(join(folder, 'package.json'))
		if (!text) continue
		const said = (JSON.parse(text) as { workspaces?: string[] | { packages?: string[] } }).workspaces
		const patterns = Array.isArray(said) ? said : said?.packages
		if (patterns) {
			workspaces = { patterns, file: place(join(folder, 'package.json')), line: lineOf(text, '"workspaces"') }
			break
		}
	}

	const nvmrc = await foundUp(root, '.nvmrc')
	const node: Facts['node'] = {
		running: process.version,
		...(nvmrc
			? { wanted: (await readText(nvmrc))?.trim(), file: place(nvmrc) }
			: manifest.engines?.node
				? { wanted: manifest.engines.node, file: 'package.json' }
				: {})
	}
	const desktop = (await exists(join(root, 'electron/main.mjs'))) ? 'electron' : undefined

	// what the code imports of the library, and where it starts a server and the app
	const code = await codeOf(layout)
	const byEntry = new Map<string, { files: number; file: string; line: number }>()
	let app: CodePlace | undefined
	const started: CodePlace[] = []
	for (const file of code) {
		const text = (await readText(file)) ?? ''
		const inFile = new Set<string>()
		for (const found of text.matchAll(IMPORTED)) {
			const entry = found[1]
			if (inFile.has(entry)) continue
			inFile.add(entry)
			const seen = byEntry.get(entry)
			if (seen) seen.files++
			else byEntry.set(entry, { files: 1, file: place(file), line: text.slice(0, found.index).split('\n').length })
		}
		// (the words as they are called: a comment that says `startApp` calls nothing)
		const lines = text.split('\n')
		const called = (word: RegExp) => lines.findIndex((each) => word.test(each) && !/^\s*(\*|\/\/|\/\*)/.test(each))
		if (!app) {
			const line = called(/\bstartApp\s*\(/)
			if (line >= 0) app = { file: place(file), line: line + 1 }
		}
		const server = called(SERVER_STARTED)
		if (server >= 0) started.push({ file: place(file), line: server + 1 })
	}
	const entries = [...byEntry].map(([entry, where]) => ({ entry, ...where })).sort((a, b) => (a.entry < b.entry ? -1 : 1))

	// a script that runs one, by the file it names, then a file that starts one and no script names
	const serverScripts = await Promise.all(
		scripts
			.filter((script) => /server/i.test(script.name))
			.map(async (script) => {
				const named = script.command.split(/\s+/).find((word) => /\.[cm]?[jt]sx?$/.test(word))
				return {
					script: script.name,
					command: script.command,
					...(named && (await exists(join(root, named))) ? { file: place(join(root, named)) } : { file: script.file, line: script.line })
				}
			})
	)
	const servers: Facts['servers'] = [...serverScripts, ...started.filter((one) => !serverScripts.some((script) => script.file === one.file))]

	// `npm create @v12-engine` writes down no list of its layers: what each leaves behind says it was laid
	const top = async (name: string) => (await readText(join(root, name))) ?? ''
	const serverFile = await top('server.ts')
	const viteConfig = (await top('vite.config.ts')) + (await top('vite.config.js'))
	const layers = [
		`${LIBRARY}editor` in wanted && 'editor',
		(manifest.scripts?.server || serverFile) && 'server',
		/\bGameRooms\b/.test(serverFile) && 'rooms',
		manifest.scripts?.test && 'tests',
		`${LIBRARY}assets` in wanted && 'assets',
		desktop && 'desktop',
		(/config\/vite(\.ts)?['"]/.test(viteConfig) || Object.values(manifest.scripts ?? {}).some((command) => command.includes(`${LIBRARY}source`))) &&
			'source'
	].filter((layer): layer is string => typeof layer === 'string' && layer !== '')

	return {
		...(packageText && { file: 'package.json' }),
		...(manifest.name && { name: manifest.name }),
		...(manifest.version && { version: manifest.version }),
		scripts,
		library,
		...(workspaces && { workspaces }),
		node,
		...(desktop && { desktop }),
		servers,
		layers,
		entries,
		...(app && { app })
	}
}
