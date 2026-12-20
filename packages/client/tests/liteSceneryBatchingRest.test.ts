/**
 * More of the lite twin of `doodadBatching.test.ts` (the rest: `liteSceneryBatching`, `liteSceneryCopies`, `liteScenery`'s
 * parts and triangles): the scenery on the renderer (`lite/scenery`), its models read from the shared art's files. What
 * is made to shine is kept as copies, never merged (its glow its batches'); a model's copies stop casting far from the
 * eye only where the biggest of its doodads is small (the shadows' small things).
 *
 * Obsolete on lite: a plain colour written into the merged mesh's vertices (`PLAIN_COLOR`, so that materials of plain
 * colours merge into one mesh): a lite chunk is merged a look (a material) apiece, its colour the look's own block, a
 * tint a mesh of its own; the copies kept by chunk of the map (`copyChunk`: a mesh a chunk, boxed round its own, laid
 * out again by chunk, a chunk's mesh kept, the longest kept let go past 512): a model's copies are one batch a piece for
 * the map, each copy culled by its sphere (`liteSceneryCopies`); the biggest of a chunk of copies said in the mesh's
 * metadata for Babylon's shadow passes: the lite copies' batch is told how it casts (`smallCasts`), asserted here.
 *
 * Not on lite (gaps, in the check's list): a doodad's clips (`play`: the scenery's models have no skeleton); a lifted
 * doodad set again (moved, tinted: `add`) is lifted no more, and merged again once still.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SceneryView, type SceneryOptions } from '#client/lite/scenery/SceneryView'

let time = 0
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => {
		// (the shared art's by their group, the first folder; my-game's doodads from its own)
		const path = url.startsWith('doodads/')
			? `../../../apps/my-game/public/models/${url}`
			: `../../assets/groups/${url.slice(0, url.indexOf('/'))}/models/${url}`
		const bytes = readFileSync(fileURLToPath(new URL(path, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
})
afterEach(() => vi.restoreAllMocks())

function world(options: Partial<SceneryOptions> = {}) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [8, 20, -8], target: [8, 0, 8] })
	const view = new SceneryView(renderer, { heightAt: () => 0 }, { assets: { modelUrl: (src) => src, levelsOf: () => undefined }, ...options })
	const frame = () => {
		view.frame()
		renderer.frame()
	}
	const settled = async () => {
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		frame()
	}
	return { renderer, view, frame, settled }
}

let ids = 0
const doodad = (model: string, x: number, z: number, more: Partial<MapDoodad> = {}): MapDoodad => ({
	id: ++ids,
	model,
	x,
	z,
	yaw: 0,
	scale: [1, 1, 1],
	...more
})

describe('the scenery batched, the rest (doodadBatching.test.ts)', () => {
	it('keeps what glows as copies, its batches glowing, and merges the rest', async () => {
		const { view, settled, frame, renderer } = world()
		const beacon = doodad('doodads/torBeacon.glb', 3, 3)
		const sword = doodad('items/sword.glb', 1, 1)
		view.set([beacon, sword])
		await settled()
		time = 5
		frame()
		expect([view.drawnAs(beacon.id), view.drawnAs(sword.id)]).toEqual(['copies', 'chunk'])
		const glowing = renderer.live((batch) => !batch.options.parts && batch.count > 0 && !!batch.glowColour)
		expect(glowing.length).toBeGreaterThan(0)
	})

	it('casts a model’s copies as small things only while the biggest of its doodads is small', async () => {
		const casters = (renderer: ReturnType<typeof world>['renderer']) =>
			renderer.live((batch) => !batch.options.parts && batch.options.seen === false && batch.count > 0)
		// a forest of swords: copies
		const small = world({ shadows: { small: 2 } })
		small.view.set(Array.from({ length: 16 }, (_, i) => doodad('items/sword.glb', i, 0)))
		await small.settled()
		expect(casters(small.renderer).length).toBeGreaterThan(0)
		expect(casters(small.renderer).every((batch) => !!batch.options.smallCasts)).toBe(true)
		// one of them eight times as big: the model's copies cast at any distance
		const big = world({ shadows: { small: 2 } })
		big.view.set([...Array.from({ length: 15 }, (_, i) => doodad('items/sword.glb', i, 0)), doodad('items/sword.glb', 20, 0, { scale: [8, 8, 8] })])
		await big.settled()
		expect(casters(big.renderer).length).toBeGreaterThan(0)
		expect(casters(big.renderer).every((batch) => !batch.options.smallCasts)).toBe(true)
	})
})
