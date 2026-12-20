/**
 * What a module of the library loads as it is loaded, across the packages (the engine, the client, the editor, the
 * renderer): its imports and re-exports of values, followed by a path, by a package's own name for its source
 * (`#client/…`) and by a package's name through its `exports` (the `@v12-engine/source` way, as this repository is
 * served); not `import type`, nor `import()`, which fetches when it is asked. What is no file of these packages is a
 * package's name, and is where the walk stops: `@babylonjs/core/…` among them
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, normalize } from 'node:path'
import { staticImports } from './entries.mjs'
import { read, ROOT } from './shared.mjs'

/** The packages whose sources a walk goes through, by their names: their folder and their `exports` */
const PACKAGES = new Map(
	['engine', 'client', 'editor', 'render'].map((folder) => {
		const json = JSON.parse(readFileSync(join(ROOT, 'packages', folder, 'package.json'), 'utf8'))
		return [json.name, { folder: `packages/${folder}`, exports: json.exports ?? {} }]
	})
)

/** Each package's own name for its source (its `imports`) */
const OWN = { '#engine/': 'packages/engine/src/', '#client/': 'packages/client/src/', '#editor/': 'packages/editor/src/' }

const slashed = (path) => normalize(path).split('\\').join('/')

/** The source file a path names, as the bundler finds it: as written, or with `.ts`, `.tsx`, `/index.ts`, `/index.tsx` */
const sourceAt = (base) =>
	[base, `${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`].find((file) => /\.tsx?$/.test(file) && existsSync(join(ROOT, file)))

/**
 * What an import of a file (by its path from the root) leads to: `{ file }` for a source file of the packages, `{ name }`
 * for anything else that is a module (another package, Node's), nothing for what is no source (a stylesheet, a file of data)
 */
export function resolveImport(from, spec) {
	const own = Object.keys(OWN).find((prefix) => spec.startsWith(prefix))
	if (own || spec.startsWith('.')) {
		const file = sourceAt(slashed(own ? OWN[own] + spec.slice(own.length) : join(dirname(from), spec)))
		return file ? { file } : undefined
	}
	for (const [name, { folder, exports }] of PACKAGES) {
		if (spec !== name && !spec.startsWith(`${name}/`)) continue
		const way = exports[`.${spec.slice(name.length)}`]
		const source = typeof way === 'string' ? way : way?.['@v12-engine/source']
		const file = source && sourceAt(slashed(join(folder, source)))
		return file ? { file } : { name: spec }
	}
	return { name: spec }
}

/**
 * Everything a module (by its path from the root) loads as it is loaded: each file of the packages reached, with the
 * file that first imported it on the shortest way (`from`), and each other module named, with the file that names it
 */
export function staticGraph(entry) {
	const from = new Map([[entry, null]])
	const named = []
	const queue = [entry]
	while (queue.length) {
		const file = queue.shift()
		if (!/\.tsx?$/.test(file)) continue
		for (const spec of staticImports(read(file))) {
			const target = resolveImport(file, spec)
			if (!target) continue
			if (target.name) named.push({ name: target.name, by: file })
			else if (!from.has(target.file)) {
				from.set(target.file, file)
				queue.push(target.file)
			}
		}
	}
	return { from, named }
}

/** The way from the entry of a graph to a file of it: the entry first */
export function wayTo(graph, file) {
	const way = []
	for (let at = file; at; at = graph.from.get(at)) way.unshift(at)
	return way
}

/** Babylon's modules, all but Lite's (whose low-level layer the renderer is made on): a page loads none of them */
export const BABYLON = /^@babylonjs\/(?!lite(\/|$))[a-z-]+(\/|$)/

/** Each import of Babylon a module loads as it is loaded: the file that imports it, the way there and the module named */
export const babylonReached = (entry) => {
	const graph = staticGraph(entry)
	return graph.named.filter(({ name }) => BABYLON.test(name)).map(({ name, by }) => ({ name, by, way: wayTo(graph, by) }))
}
