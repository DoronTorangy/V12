/**
 * No module of a package imports itself back (design review E2): a cycle of imports makes the order modules load in the
 * importer's choice, so what one does as it loads (`defineComponent`, a `const` made of another's export) runs before
 * what it needs, and a bundler cannot split the knot. What is followed is what loads: imports of values and
 * re-exports, by path or by the package's own name for its source (`#engine/…`); a type import loads nothing, and an
 * `import()` loads later. `CYCLES` lists the ones there are, each file of each, and only shrinks: a cycle not on it
 * fails, and so does one on it that is no longer as listed
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import { CLIENT, EDITOR, ENGINE, files, read, ROOT, rule, targetOf, withoutComments } from './shared.mjs'

/**
 * The cycles there are, by package, each its files from the package's `src`: none since the AI's star was broken (B1),
 * and a new one fails
 */
export const CYCLES = {
	[ENGINE]: [],
	[CLIENT]: [],
	[EDITOR]: []
}

/**
 * What a source loads as it loads: the modules it imports values from or re-exports, by the text of each import. Not
 * a type import (`import type`, `export type`, or an import of nothing but `type` names), nor an `import()`
 */
export function loadedImports(source) {
	const code = withoutComments(source)
	const found = []
	for (const match of code.matchAll(/\b(import|export)\s+(type\s+)?([^'";]*?)\s*from\s*['"]([^'"]+)['"]/g)) {
		const [, , typeOnly, names, spec] = match
		if (typeOnly) continue
		// `{ type A, type B }`: nothing but types
		const braced = /^\{([^}]*)\}$/.exec(names.trim())
		if (braced) {
			const listed = braced[1]
				.split(',')
				.map((name) => name.trim())
				.filter(Boolean)
			if (listed.length && listed.every((name) => name.startsWith('type '))) continue
		}
		found.push(spec)
	}
	// `import './x'`: loaded for what it does
	for (const match of code.matchAll(/^\s*import\s*['"]([^'"]+)['"]/gm)) found.push(match[1])
	return found
}

/** The file an import by a path leads to: `.ts`, `.tsx`, or a folder's `index` */
function fileOf(file, spec) {
	const target = targetOf(file, spec)
	for (const each of [target, `${target}.ts`, `${target}.tsx`, `${target}/index.ts`, `${target}/index.tsx`])
		if (/\.tsx?$/.test(each) && existsSync(join(ROOT, each))) return each
	return undefined
}

/** Each file of a package's source and the files of it that it loads */
export function graphOf(folder) {
	const graph = new Map()
	for (const file of files(folder)) {
		const to = new Set()
		for (const spec of loadedImports(read(file))) {
			if (!spec.startsWith('.') && !spec.startsWith('#')) continue
			const target = fileOf(file, spec)
			if (target?.startsWith(`${folder}/`) && target !== file) to.add(target)
		}
		graph.set(file, to)
	}
	return graph
}

/** The cycles of a graph: each set of files that load each other, round and round (Tarjan's), sorted */
export function cyclesOf(graph) {
	let next = 0
	const index = new Map()
	const low = new Map()
	const stack = []
	const on = new Set()
	const found = []
	const visit = (file) => {
		index.set(file, next)
		low.set(file, next)
		next++
		stack.push(file)
		on.add(file)
		for (const to of graph.get(file) ?? []) {
			if (!index.has(to)) {
				visit(to)
				low.set(file, Math.min(low.get(file), low.get(to)))
			} else if (on.has(to)) low.set(file, Math.min(low.get(file), index.get(to)))
		}
		if (low.get(file) !== index.get(file)) return
		const cycle = []
		let each
		do {
			each = stack.pop()
			on.delete(each)
			cycle.push(each)
		} while (each !== file)
		if (cycle.length > 1) found.push(cycle.sort())
	}
	for (const file of graph.keys()) if (!index.has(file)) visit(file)
	return found.sort((a, b) => a[0].localeCompare(b[0]))
}

/** Where a package's cycles are not as `CYCLES` lists them: a new one, one grown, or one gone or shrunk */
export function unlisted(folder, cycles = cyclesOf(graphOf(folder)), listed = CYCLES[folder] ?? []) {
	const named = (cycle) => cycle.map((file) => file.slice(folder.length + 1)).join(', ')
	const key = (cycle) => cycle.join('|')
	const known = new Set(listed.map((cycle) => key([...cycle].sort())))
	const now = new Set(cycles.map((cycle) => key(cycle.map((file) => file.slice(folder.length + 1)))))
	return [
		...cycles
			.filter((cycle) => !known.has(key(cycle.map((file) => file.slice(folder.length + 1)))))
			.map((cycle) => `${folder}: a cycle of ${cycle.length}: ${named(cycle)}`),
		...listed
			.filter((cycle) => !now.has(key([...cycle].sort())))
			.map((cycle) => `${folder}: the listed cycle ${cycle.join(', ')} is not there as listed any more: CYCLES says so`)
	]
}

/** Every file of a package an entry loads as it loads, through what loads (`loadedImports`) */
export function reachedFrom(entry, folder, graph = graphOf(folder)) {
	const reached = new Set()
	const stack = [entry]
	while (stack.length) {
		const file = stack.pop()
		if (reached.has(file)) continue
		reached.add(file)
		for (const to of graph.get(file) ?? []) stack.push(to)
	}
	return reached
}

export const rules = [
	rule('no module loads itself back: the cycles there are, and no other (E2)', () => [ENGINE, CLIENT, EDITOR].flatMap((folder) => unlisted(folder))),

	rule("`@v12-engine/engine` loads nothing of the computer player's kit: a game that lists no brain carries none (E3)", () =>
		[...reachedFrom(`${ENGINE}/index.ts`, ENGINE)].filter((file) => file.startsWith(`${ENGINE}/ai/`)).map((file) => `@v12-engine/engine loads ${file}`)
	)
]
