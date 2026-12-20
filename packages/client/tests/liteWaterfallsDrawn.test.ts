/**
 * The lite twin of `waterfallView.dom.test.ts` (with `liteSkyWater`'s meshes and pictures beside the client's): the
 * waterfalls on the renderer (`lite/water/WaterfallView.ts`, over the test renderer). Found as the map is first drawn,
 * a sheet and its foam in two batches, with mist at the foot; none where the look turns them off, those placed where it
 * says, one stopped not drawn; found again once a change near water rests, not for one far from it; no mist where the
 * quality leaves it out nor where the look has none; heard where the look names a sound, at each one's foot, louder
 * for a higher fall; and taking no shadow, casting none.
 *
 * Obsolete on lite: the sheet's and the foam's material held within WebGPU's 16 vertex outputs with what Babylon's
 * defines and the client's plugins stack on it (`vertexOutputs`, `VERTEX_OUTPUTS`): the falls are a material kind of
 * the renderer's whose WGSL is its own, of a fixed set of outputs, made as its batch is.
 */
import { createMap, mapTerrain, updateMapTerrain, WATER_DEEP } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { MapEmitter } from '#client/client/maps/looks'
import { WaterfallView } from '#client/lite/water/WaterfallView'

/** A map of 32 a level up west of x 14, a river across it from west to east at z 10..14: one fall over the cliff */
async function river() {
	const map = createMap({ width: 32, depth: 32, tileset: [] })
	for (let z = 0; z < 32; z++)
		for (let x = 0; x < 32; x++) {
			if (x < 14) map.levels[z * 32 + x] = 1
			if (z >= 10 && z < 14) map.water[z * 32 + x] = WATER_DEEP
		}
	const terrain = mapTerrain(map)
	const renderer = createTestRenderer()
	// what the mist plays on: each played kept, each stopped taken out
	const playing = new Set<object>()
	const fx = {
		play: () => {
			const handle = { stop: () => playing.delete(handle) }
			playing.add(handle)
			return handle as never
		}
	}
	const view = new WaterfallView(renderer, terrain, { fx: () => fx })
	await view.ready
	const heard: MapEmitter[][] = []
	view.onSounds = (emitters) => heard.push(emitters)
	const batches = () => renderer.live((batch) => batch.material.kind.name === 'waterfall' && batch.count > 0)
	return { map, terrain, renderer, view, playing, heard, batches }
}

describe('the waterfalls drawn on the renderer (waterfallView.dom.test.ts)', () => {
	it('are found as the map is first drawn, a sheet and its foam in two batches, with mist at its foot', async () => {
		const { view, playing, batches } = await river()
		view.frame(0.016)
		expect(view.list).toHaveLength(1)
		expect(view.list[0]).toMatchObject({ x: 14, z: 12, facing: Math.PI / 2 })
		expect(batches()).toHaveLength(2)
		for (const batch of batches()) expect((batch.geometry as unknown as { data: { indices: Uint32Array } }).data.indices.length).toBeGreaterThan(0)
		expect(playing.size).toBe(1)
	})

	it('are none when the look turns them off, only those placed when it does not find them, and those placed where it says', async () => {
		const { view, batches } = await river()
		view.frame(0.016)
		view.setLook({ on: false })
		view.frame(0.016)
		expect(view.list).toEqual([])
		expect(batches()).toEqual([])
		view.setLook({ auto: false })
		view.setPlaced([{ id: 7, x: 14, z: 20, facing: Math.PI / 2, width: 3 }])
		view.frame(0.016)
		expect(view.list).toHaveLength(1)
		expect(view.list[0]).toMatchObject({ placed: 7, width: 3 })
		// one stopped is not drawn
		view.setPlaced([{ id: 7, x: 14, z: 20, facing: Math.PI / 2, on: false }])
		view.frame(0.016)
		expect(view.list).toEqual([])
	})

	it('are found again once a change near water rests, not for one far from it', async () => {
		const { map, terrain, view } = await river()
		view.frame(0.016)
		const before = view.list
		view.groundChanged({ x: 2, z: 26, width: 3, depth: 3 })
		view.frame(0.5)
		expect(view.list).toBe(before)
		// the river dried at the cliff: found again a moment after, and gone
		for (let z = 10; z < 14; z++) for (let x = 12; x < 17; x++) map.water[z * 32 + x] = 0
		updateMapTerrain(map, terrain, { x: 12, z: 10, width: 5, depth: 4 })
		view.groundChanged({ x: 12, z: 10, width: 5, depth: 4 })
		view.frame(0.05)
		expect(view.list).toBe(before)
		view.frame(0.2)
		expect(view.list).toEqual([])
	})

	it('have no mist where the quality leaves it out, nor where the look has none', async () => {
		const { view, playing } = await river()
		view.frame(0.016)
		expect(playing.size).toBe(1)
		view.setDetail(false)
		expect(playing.size).toBe(0)
		view.setDetail(true)
		expect(playing.size).toBe(1)
		view.setLook({ mist: 0 })
		expect(playing.size).toBe(0)
	})

	it('are heard where the look names a sound: at the foot of each, louder for a higher fall', async () => {
		const { view, heard } = await river()
		view.frame(0.016)
		expect(view.emitters).toEqual([])
		view.setLook({ sound: 'falls', volume: 1 })
		const [emitter] = heard[heard.length - 1]
		expect(emitter).toMatchObject({ sound: 'falls' })
		expect(emitter.x).toBeGreaterThan(14)
		expect(emitter.z).toBeCloseTo(12)
		expect(emitter.volume).toBeGreaterThan(0.5)
		expect(emitter.reach).toBeGreaterThan(6)
		view.setLook({})
		expect(heard[heard.length - 1]).toEqual([])
	})

	it('take no shadow of the sun’s and cast none', async () => {
		const { view, batches } = await river()
		view.frame(0.016)
		for (const batch of batches()) expect(batch.cascades).toBe(0)
		// the kind has no cascade's shader, and its light is the sky's, the sun's and the lamps' with no shadow read
		const kind = batches()[0].material.kind
		expect(kind.cascade('')).toBeUndefined()
		const source = kind.view('')!
		// (`sunlit`, the cascades' read, never called: at most its definition, where the frame's WGSL brings it)
		expect(source.split('sunlit(').length - 1).toBe(source.includes('fn sunlit(') ? 1 : 0)
	})
})
