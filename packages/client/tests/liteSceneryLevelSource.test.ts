/**
 * The lite twin of `sceneryLevelSource.test.ts`: copies of a model drawn at a lighter level are drawn with that level's
 * triangles (`lite/scenery` `SceneryView`, on the test renderer). Until the level's file has come they are drawn with
 * the nearest finer one there is (the model's own), view and shadow alike; once it comes they are looked at again and
 * drawn from it (C13: the Well's trees laid out as the map loaded cast their shadows at full in chunks said to be at a
 * lighter level). The near one stays at the model's. My-game's fir and its `lod1` file, read from the disk.
 *
 * Also (placed.test.ts' LevelTracker): a level taken once its file has loaded, the drawer drawing what is there; a
 * picture not made (yet) drawn at the nearest finer level there is, never as a picture.
 */
import type { MapDoodad } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { SceneryView } from '#client/lite/scenery/SceneryView'

const FIR = 'nature/fir_medium_1.glb'
const LOD1 = 'nature/fir_medium_1.lod1.glb'

let time = 0
/** The level's file held back until let go */
let release: () => void = () => undefined
beforeEach(() => {
	time = 0
	vi.spyOn(performance, 'now').mockImplementation(() => time * 1000)
	const globals = globalThis as Record<string, unknown>
	const held = new Promise<void>((resolve) => (release = resolve))
	globals.fetch = async (url: string) => {
		if (url === LOD1) await held
		const bytes = readFileSync(fileURLToPath(new URL(`../../../apps/my-game/public/models/${url}`, import.meta.url)))
		return { ok: true, status: 200, arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }
	}
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
	globals.ImageData ??= class {
		constructor(
			readonly data: Uint8ClampedArray,
			readonly width: number,
			readonly height: number
		) {}
	}
})
afterEach(() => vi.restoreAllMocks())

function world(levels: object[]) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [0, 10, -10], target: [0, 0, 40] })
	const view = new SceneryView(
		renderer,
		{ heightAt: () => 0 },
		{
			assets: { modelUrl: (src) => src, levelsOf: (src) => (src === FIR ? [{ src: LOD1, ratio: 0.4 }] : undefined) },
			detail: { game: { models: { [FIR]: levels } } as never },
			log: { warn: () => undefined, info: () => undefined, error: () => undefined } as never
		}
	)
	view.batching = { enabled: false }
	const frame = () => {
		view.frame()
		renderer.frame()
	}
	const settled = async () => {
		for (let i = 0; i < 20; i++) await new Promise((resolve) => setTimeout(resolve, 0))
		time += 1
		frame()
	}
	/** The copies drawn, by how many triangles their geometry has: those of the view and those cast alone */
	const drawn = (role: 'view' | 'cast') => {
		const out = new Map<number, number>()
		for (const batch of renderer.live(
			(each: TestBatch) => !each.options.parts && each.count > 0 && (role === 'view' ? each.options.seen !== false : each.options.seen === false)
		))
			out.set(batch.geometry.indexCount / 3, Math.max(out.get(batch.geometry.indexCount / 3) ?? 0, batch.count))
		return out
	}
	return { renderer, view, frame, settled, drawn }
}

const fir = (id: number, z: number): MapDoodad => ({ id, model: FIR, x: 0, z, yaw: 0, scale: [1, 1, 1] })

describe('copies at a lighter level (sceneryLevelSource.test.ts)', () => {
	it('are drawn with the nearest level there is until the level’s file comes, then with its triangles', async () => {
		const { view, settled, drawn } = world([{}, { ratio: 0.4, from: 40 }])
		view.set([fir(1, 60), fir(2, 62), fir(3, 5)])
		await settled()
		await settled()
		// the far two want the lighter level; its file not come, all three drawn with the model's own triangles
		expect(view.stats.levels).toEqual([1, 2])
		const full = [...drawn('view').keys()]
		expect(full).toHaveLength(1)
		expect(drawn('view').get(full[0])).toBe(3)
		// their shadows as well (cast by copies of their own)
		expect([...drawn('cast')]).toEqual([...drawn('view')])
		// the level's file come: the far two drawn from it, fewer triangles, the near one as it was
		release()
		await settled()
		await settled()
		const now = drawn('view')
		expect(now.size).toBe(2)
		const lighter = [...now.keys()].find((triangles) => triangles !== full[0])!
		expect(lighter).toBeLessThan(full[0])
		expect([now.get(full[0]), now.get(lighter)]).toEqual([1, 2])
		expect(view.stats).toMatchObject({ doodads: 3, copies: 3 })
		// their shadows cast from the level's triangles too
		expect([...drawn('cast')]).toEqual([...now])
	})

	it('draws a thing whose picture is not made at the nearest finer level there is, never as a picture', async () => {
		const { view, settled, drawn } = world([{}, { draw: 'impostor', from: 40 }])
		view.set([fir(1, 80)])
		await settled()
		await settled()
		expect(view.stats.levels[1]).toBe(1)
		expect(view.stats.pictures).toBe(0)
		// its model's own triangles, a copy
		expect([...drawn('view').values()]).toEqual([1])
	})
})
