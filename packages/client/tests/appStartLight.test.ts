/**
 * What a start screen made of `@v12-engine/client/app` imports before any game is played (bug 27): in the dev server
 * every module the app's index names is fetched, nothing shaken out, so none of them may import the client that draws
 * a game, nor Babylon. The scenes fetch those as they open (`await import('#client/client/run')`). Walked here as the
 * dev server walks it: the imports that are kept in the code (not `import type`, not an import of types only)
 */
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '..', 'src')

/** The file a specifier names, from the file that imports it: undefined for a package's */
function resolve(from: string, specifier: string): string | undefined {
	const bare = specifier.startsWith('#client/')
		? join(SRC, specifier.slice('#client/'.length))
		: specifier.startsWith('.')
			? join(dirname(from), specifier)
			: undefined
	if (!bare) return undefined
	return [bare, `${bare}.ts`, `${bare}.tsx`, join(bare, 'index.ts')].find((file) => /\.tsx?$/.test(file) && existsSync(file))
}

/** The specifiers a file imports and exports from that stay in its code (its statements as prettier writes them, at the top) */
function kept(file: string): string[] {
	const code = readFileSync(file, 'utf8')
	const found: string[] = []
	for (const [, what, specifier] of code.matchAll(/^(?:import|export)\s+([^;'"]*?)\s*from\s+'([^']+)'/gm)) {
		if (/^type\s/.test(what)) continue
		// `import { type A, type B }`: no value of it, taken out with the types
		const named = /^\{([\s\S]*)\}$/.exec(what.trim())
		if (named && named[1].split(',').every((element) => !element.trim() || /^type\s/.test(element.trim()))) continue
		found.push(specifier)
	}
	// what is imported for itself: `import './styles.css'`
	for (const [, specifier] of code.matchAll(/^import\s+'([^']+)'/gm)) found.push(specifier)
	return found
}

/** Every module reached from `entry` by the imports kept, with the chain that reaches it */
function reached(entry: string): Map<string, string[]> {
	const chains = new Map<string, string[]>([[entry, [entry]]])
	const queue = [entry]
	while (queue.length) {
		const file = queue.shift()!
		for (const specifier of kept(file)) {
			const next = resolve(file, specifier) ?? specifier
			if (chains.has(next)) continue
			chains.set(next, [...chains.get(file)!, next])
			if (next.startsWith(SRC)) queue.push(next)
		}
	}
	return chains
}

describe('the start screen of an app of scenes (bug 27)', () => {
	it('imports neither Babylon nor the client that draws a game until a scene opens one', () => {
		const chains = reached(join(SRC, 'app', 'index.ts'))
		const heavy = [...chains.keys()].filter((name) => name.startsWith('@babylonjs/') || /client[/\\](GameClient|run)\.ts$/.test(name))
		const said = heavy.map((name) =>
			chains
				.get(name)!
				.map((file) => (file.startsWith(SRC) ? relative(SRC, file) : file))
				.join(' -> ')
		)
		expect(said).toEqual([])
		// the walk is the dev server's: it does reach the app's own modules
		expect(chains.has(join(SRC, 'app', 'campaign.ts'))).toBe(true)
	})
})
