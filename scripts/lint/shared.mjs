/**
 * What the repository's lints read the source with (X2): one walker, one import parser, and the places they know.
 * Paths are from the repository's root, with forward slashes, whatever folder the lint is run from
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, normalize, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

/** The root of the repository */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

export const ENGINE = 'packages/engine/src'
export const CLIENT = 'packages/client/src'
export const EDITOR = 'packages/editor/src'
export const EXAMPLE = 'apps/example/src'
export const STARTERS = 'packages/create/starters'

/** The source files under a folder of the repository, by their path from its root; none where there is no folder */
export const files = (folder) =>
	existsSync(join(ROOT, folder))
		? readdirSync(join(ROOT, folder), { withFileTypes: true }).flatMap((entry) =>
				entry.isDirectory() ? files(`${folder}/${entry.name}`) : /\.tsx?$/.test(entry.name) ? [`${folder}/${entry.name}`] : []
			)
		: []

const cache = new Map()
/** A file of the repository, by its path from its root (read once a run) */
export const read = (file) => {
	if (!cache.has(file)) cache.set(file, readFileSync(join(ROOT, file), 'utf8').replaceAll('\r\n', '\n'))
	return cache.get(file)
}

/** Every module a source names: `import … from`, `export … from`, `import(…)`, `import '…'` */
export function importsOf(source) {
	return [...source.matchAll(/(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"]([^'"]+)['"]/g)].map((match) => match[1])
}

/** The source with its comments taken out: what a file says about a name is not a use of it */
export const withoutComments = (source) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`])\/\/.*$/gm, '$1')

/** Each package's own name for its source (`imports` of its package.json): `#client/ui` is `packages/client/src/ui` */
export const OWN = { '#engine/': ENGINE, '#client/': CLIENT, '#editor/': EDITOR, '#example/': EXAMPLE }

/** Whether an import is of a file by its path: relative, or by its package's own name for it */
export const byPath = (spec) => spec.startsWith('.') || spec.startsWith('#')

/** Where an import by a path leads, from the file it is in, by its path from the root */
export const targetOf = (file, spec) => {
	const own = Object.keys(OWN).find((prefix) => spec.startsWith(prefix))
	return normalize(own ? join(OWN[own], spec.slice(own.length)) : join(dirname(file), spec))
		.split('\\')
		.join('/')
}

/** Whether a path from the root is outside a folder of it */
export const outside = (folder, path) => relative(folder, path).startsWith('..')

/**
 * The games' code that runs in the simulation, outside the engine: the rules of the example's games (layer `game`), and
 * a starter's game (`game.ts`, `createGame`) and the folder of its game, but for how it looks (`view/`) and its scenes
 * (`scenes.ts`), as in the example
 */
export const gamesRules = () => [
	...files(`${EXAMPLE}/games`).filter((file) => /^apps\/example\/src\/games\/[^/]+\/(?!view\/|game\.ts$)/.test(file)),
	...readdirSync(join(ROOT, STARTERS)).flatMap((starter) => {
		const src = `${STARTERS}/${starter}/src`
		const rules = reachedFrom(src, ['rules', 'game'])
		return files(src).filter((file) => {
			const place = file.slice(src.length + 1)
			// its game (`game.ts`, `createGame`) is rules: its view is fetched by a loader (`game.view(() => import(…))`)
			if (place === 'rules.ts' || place === 'game.ts') return true
			if (!place.includes('/') || place.includes('/view/') || /\/scenes\.ts$/.test(place)) return false
			// a file the rules never import that draws (the client's, Babylon's): the client's side, wherever it is kept
			// (the examples starter's `looks.ts` beside each category's rules)
			return rules.has(file) || !staticImportsOf(read(file)).some((spec) => /^(@v12-engine\/client|@babylonjs\/)/.test(spec))
		})
	})
]

/** What a source imports as it is loaded: `import … from`, `export … from`, `import '…'`; not `import(…)`, fetched when asked */
const staticImportsOf = (source) => [...source.matchAll(/(?:\bfrom\s*|^\s*import\s+)['"]([^'"]+)['"]/gm)].map((match) => match[1])

/** The files of a folder its entries (`rules`, `game`: names in it without `.ts`) import as they load, they among them */
function reachedFrom(folder, entries) {
	const file = (path) => [`${path}.ts`, `${path}.tsx`, `${path}/index.ts`, path].find((each) => /\.tsx?$/.test(each) && existsSync(join(ROOT, each)))
	const reached = new Set()
	const visit = (path) => {
		if (!path || reached.has(path) || !path.startsWith(`${folder}/`)) return
		reached.add(path)
		for (const spec of staticImportsOf(read(path))) if (spec.startsWith('.')) visit(file(targetOf(path, spec)))
	}
	for (const entry of entries) visit(file(`${folder}/${entry}`))
	return reached
}

/** `Math`'s functions that differ between engines, and `**`: the simulation's own are `exactMath`'s */
export const INEXACT =
	/\bMath\.(sin|cos|tan|asin|acos|atan|atan2|sinh|cosh|tanh|asinh|acosh|atanh|exp|expm1|log|log1p|log2|log10|pow|cbrt|hypot)\(|[\w)\]]\s*\*\*\s*[\w(]/

/** A rule: its name, what it is for, and what breaks it (a line each; none where it holds) */
export const rule = (name, check) => ({ name, check })
