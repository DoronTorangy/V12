/**
 * What a built page loads at start (`eager.mjs`): its static imports counted, not its `import()`s, the editor and the kit's Timeline never
 * among them, and a page past its budget (`maxKB`, RV75) failing where it was only said (`npm run lint` runs these)
 */
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { EDITOR_MARK, eagerJs, TIMELINE_MARK } from './eager.mjs'

let dist
afterEach(() => rm(dist, { recursive: true, force: true }))

/** A build of one page that imports a chunk at start and another as it needs it, `kb` KB each */
async function build({ kb = 10, lazy = '', shared = '' } = {}) {
	dist = await mkdtemp(join(tmpdir(), 'eager-'))
	await mkdir(join(dist, '.vite'))
	await mkdir(join(dist, 'assets'))
	const manifest = {
		'index.html': { file: 'assets/index.js', isEntry: true, imports: ['_shared.js'], dynamicImports: ['lazy.ts'] },
		'_shared.js': { file: 'assets/shared.js' },
		'lazy.ts': { file: 'assets/lazy.js', isDynamicEntry: true }
	}
	await writeFile(join(dist, '.vite/manifest.json'), JSON.stringify(manifest))
	for (const file of ['index.js', 'shared.js']) await writeFile(join(dist, 'assets', file), 'x'.repeat(kb * 1024))
	if (shared) await writeFile(join(dist, 'assets/shared.js'), shared)
	await writeFile(join(dist, 'assets/lazy.js'), lazy || 'x'.repeat(kb * 1024 * 10))
	return dist
}

describe('what a page loads at start', () => {
	it('counts its static imports, not what it imports as it needs it', async () => {
		expect(await eagerJs(await build())).toEqual([{ page: 'index.html', bytes: 20 * 1024, files: 2 }])
	})

	it('fails past its budget, and passes at it', async () => {
		await build()
		expect(await eagerJs(dist, { maxKB: 20 })).toHaveLength(1)
		await expect(eagerJs(dist, { maxKB: 19 })).rejects.toThrow('index.html loads 20 KB of JavaScript at start, in 2 files: over its budget of 19 KB')
	})

	it('wants the editor in a chunk of its own where the build has one, and none of it where it has none', async () => {
		await build({ lazy: `const element = '${EDITOR_MARK}', timeline = '${TIMELINE_MARK}'` })
		expect(await eagerJs(dist, { editor: true })).toHaveLength(1)
		await expect(eagerJs(dist)).rejects.toThrow('a build without the editor has a chunk that holds it')
	})

	it('fails where a page loads the kit’s Timeline at start, not where it loads as it is needed', async () => {
		await build({ lazy: `const timeline = '${TIMELINE_MARK}'` })
		expect(await eagerJs(dist)).toHaveLength(1)
		await rm(dist, { recursive: true, force: true })
		await build({ shared: `const timeline = '${TIMELINE_MARK}'` })
		await expect(eagerJs(dist)).rejects.toThrow('index.html loads the kit’s Timeline at start'.replace('’', "'"))
	})

	it('wants the mark of the Timeline where the build has an editor: the check would pass for nothing', async () => {
		await build({ lazy: `const element = '${EDITOR_MARK}'` })
		await expect(eagerJs(dist, { editor: true })).rejects.toThrow('the check looks for nothing')
	})
})
