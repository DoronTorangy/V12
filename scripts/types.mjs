/**
 * The published types of a package (FE1), the last step of its build (`node ../../scripts/types.mjs <package>`).
 *
 * `tsc` writes them file by file into `dist`, what is `@internal` left out (`stripInternal`): a game sees the `@beta`
 * names and nothing else. What it leaves behind is mended here: a file that gives again a name another file no longer
 * has (`export { gameHash } from './mods'`), or takes it (`import { Seat } from './seat'`), names it no more, so the
 * types read clean where nothing skips them (`skipLibCheck: false`). `tsc` takes any doc comment with `@internal` in it
 * for the tag, so a doc comment says the word otherwise.
 *
 * The build writes them whole too (`--stripInternal false --outDir dist/types`, not published), for the API reports
 * (`npm run api`, `declarationsOf`) to read what is `@internal` and check that no name a game can use names one: their
 * `#engine/*` names (the package's `imports`, which a package gives its published types) are made paths of that folder.
 *
 * Why not API Extractor's roll-up of an entry (`dtsRollup`), which leaves out what is `@internal` too: an entry's file
 * has every declaration it reaches, so a `World` of `@v12-engine/engine/testing` is another declaration than the `World`
 * of `@v12-engine/engine` (a class with private members is its declaration's own); and it writes `JSX.Element` as `JSX`
 * and drops the client's widening of the engine's types (`declare module '@v12-engine/engine'`). Read without skipping,
 * the rolled-up types of the three packages had 196 errors; these have none.
 *
 *     node scripts/types.mjs engine
 */
import { existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
/** The folder of the whole declarations, in `dist` */
const WHOLE = 'types'

/** Whether an entry's types are a dev server plugin's, written beside its JavaScript (`tsconfig.plugin.json`) */
const isPlugin = (types) => types.startsWith('./dist/plugin/')

/** Where the whole declarations of an entry are, for the API reports: a plugin's are its published ones */
export const declarationsOf = (types) => (isPlugin(types) ? types : types.replace(/^\.\/dist\//, `./dist/${WHOLE}/`))

/** Every declaration file under a folder */
function declarationFiles(folder, skip = () => false) {
	const found = []
	const walk = (dir) => {
		for (const name of readdirSync(dir)) {
			const path = join(dir, name)
			if (skip(path)) continue
			if (statSync(path).isDirectory()) walk(path)
			else if (name.endsWith('.d.ts')) found.push(path)
		}
	}
	if (existsSync(folder)) walk(folder)
	return found
}

/**
 * The published types of the packages' entries, by name (`@v12-engine/client/internal`): what one package takes of
 * another; and each package's own names of its files (`#client/*`, its `imports`), by its folder
 */
const ENTRIES = new Map()
const ALIASES = []
for (const name of ['engine', 'render', 'client', 'editor']) {
	const folder = join(root, 'packages', name)
	const packageJson = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
	for (const [entry, target] of Object.entries(packageJson.exports))
		if (typeof target === 'object' && target.types) ENTRIES.set(`${packageJson.name}${entry.slice(1)}`, join(folder, target.types))
	for (const key of Object.keys(packageJson.imports ?? {})) if (key.endsWith('/*')) ALIASES.push({ folder, prefix: key.slice(0, -1) })
}

/**
 * The file a specifier of a declaration file names, if it is one of the packages' (relative, `#engine/…`,
 * `@v12-engine/…`): a `#engine/…` of the whole declarations is theirs (`whole`), else the published one
 */
function resolveIn(from, specifier) {
	let base
	if (ENTRIES.has(specifier)) return ENTRIES.get(specifier)
	if (specifier.startsWith('.')) base = join(dirname(from), specifier)
	else {
		const alias = ALIASES.find(({ folder, prefix }) => from.startsWith(`${folder}${sep}`) && specifier.startsWith(prefix))
		if (!alias) return undefined
		const whole = from.startsWith(join(alias.folder, 'dist', WHOLE) + sep)
		base = join(alias.folder, 'dist', whole ? WHOLE : '', specifier.slice(alias.prefix.length))
	}
	base = base.replace(/\.(js|ts|tsx|mjs)$/, '')
	for (const candidate of [`${base}.d.ts`, join(base, 'index.d.ts')]) if (existsSync(candidate)) return candidate
	return undefined
}

/** A list of names as a statement writes them (`a, type b, c as d`): each with the name it takes and the one it gives */
const namesOf = (list) =>
	list
		.split(',')
		.map((part) => part.trim())
		.filter(Boolean)
		.map((part) => {
			const [taken, given = taken] = part.replace(/^type\s+/, '').split(/\s+as\s+/)
			return { part, taken: taken.trim(), given: given.trim() }
		})

const LIST = /^(export|import)( type)? \{([^}]*)\} from '([^']+)';$/
const DECLARED =
	/^export (?:declare )?(?:default )?(?:abstract )?(?:async )?(?:function\*?|class|interface|type|const|let|var|enum|namespace|module) ([\w$]+)/

/** Mends the published declarations of a folder: what they give or take of each other that is no longer there goes */
function mend(files) {
	const texts = new Map(files.map((file) => [file, readFileSync(file, 'utf8')]))
	let mended = 0
	for (let changed = true; changed;) {
		changed = false
		const given = new Map()
		/** What a file gives, as it is now */
		const exportsOf = (file, seen = new Set()) => {
			if (given.has(file)) return given.get(file)
			if (seen.has(file) || !existsSync(file)) return new Set()
			seen.add(file)
			const names = new Set()
			// another package's, as its build left it
			for (const line of (texts.get(file) ?? readFileSync(file, 'utf8')).split('\n')) {
				const declared = line.match(DECLARED)
				if (declared) names.add(declared[1])
				if (/^export default /.test(line)) names.add('default')
				const list = line.match(/^export( type)? \{([^}]*)\}( from '[^']+')?;$/)
				if (list) for (const { given: name } of namesOf(list[2])) names.add(name)
				const star = line.match(/^export \* (?:as ([\w$]+) )?from '([^']+)';$/)
				if (star && star[1]) names.add(star[1])
				else if (star) {
					const target = resolveIn(file, star[2])
					if (target) for (const name of exportsOf(target, seen)) if (name !== 'default') names.add(name)
				}
			}
			given.set(file, names)
			return names
		}
		for (const [file, text] of texts) {
			const lines = text.split('\n')
			let touched = false
			for (let at = 0; at < lines.length; at++) {
				const match = lines[at].match(LIST)
				if (!match) continue
				const [, kind, type = '', list, specifier] = match
				const target = resolveIn(file, specifier)
				if (!target) continue
				const there = exportsOf(target)
				const names = namesOf(list)
				const kept = names.filter(({ taken }) => there.has(taken))
				if (kept.length === names.length) continue
				lines[at] = kept.length ? `${kind}${type} { ${kept.map(({ part }) => part).join(', ')} } from '${specifier}';` : null
				touched = true
				mended += names.length - kept.length
			}
			if (touched) {
				texts.set(file, lines.filter((line) => line !== null).join('\n'))
				changed = true
			}
		}
	}
	for (const [file, text] of texts) if (text !== readFileSync(file, 'utf8')) writeFileSync(file, text)
	return mended
}

/** The whole declarations with the package's `#engine/*` names made paths of their folder: they read each other */
function ownPaths(files) {
	for (const file of files) {
		const text = readFileSync(file, 'utf8')
		const next = text.replace(/(from |import\()(['"])(#[^'"]+)\2/g, (all, before, quote, specifier) => {
			const target = resolveIn(file, specifier)
			if (!target) return all
			// a folder's `index` is named by the folder, unless a file beside the folder has its name (`lanes/index` and `lanes.ts`)
			const folderOnly = target.endsWith(`${sep}index.d.ts`) && !existsSync(`${dirname(target)}.d.ts`)
			const named = relative(dirname(file), target).replaceAll(sep, '/').replace(/\.d\.ts$/, '')
			const path = folderOnly ? named.replace(/\/index$/, '') : named
			return `${before}${quote}${path.startsWith('.') ? path : `./${path}`}${quote}`
		})
		if (next !== text) writeFileSync(file, next)
	}
}

/** The published types of a package mended, and its whole ones made to read each other: what was mended, by count */
export function publishTypes(name) {
	const folder = join(root, 'packages', name)
	const dist = join(folder, 'dist')
	const whole = join(dist, WHOLE)
	const mended = mend(declarationFiles(dist, (path) => path === whole))
	ownPaths(declarationFiles(whole))
	globalTypes(name, folder)
	return mended
}

/**
 * The global types a package's own declarations are written against and a project's need not have (`types` of its
 * tsconfig): the renderer's are WebGPU's (`GPUDevice`…), which its entries' declarations name for whoever reads them. In
 * the published types alone: in this repository the reference would give every package's program WebGPU's
 * `getContext('webgpu')`
 */
const GLOBAL_TYPES = { render: ['@webgpu/types'] }

function globalTypes(name, folder) {
	const packageJson = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'))
	for (const types of GLOBAL_TYPES[name] ?? [])
		for (const target of Object.values(packageJson.exports)) {
			if (typeof target !== 'object' || !target.types) continue
			for (const file of [join(folder, target.types), join(folder, declarationsOf(target.types))]) {
				const reference = `/// <reference types="${types}" preserve="true" />\n`
				const text = existsSync(file) ? readFileSync(file, 'utf8') : undefined
				if (text !== undefined && !text.startsWith(reference)) writeFileSync(file, reference + text)
			}
		}
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const name = process.argv[2]
	if (!name) throw new Error('Which package: node scripts/types.mjs engine')
	const mended = publishTypes(name)
	console.log(`@v12-engine/${name}: its published types leave out what is @internal (${mended} names they gave or took of it mended)`)
}
