/** Land that dies as the renderer's field shows it (`WitherView`): what it reads of the layer, how it eases, what becomes of the scenery */
import type { MapDoodad } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { paintWither, type WitherLook, witherDrainOf } from '../src/client/wither'
import { WitherView } from '../src/lite/world/WitherView'

const SIDE = 64
const tree = (id: number, x: number, z: number): MapDoodad => ({ id, model: 'oak', x, z, yaw: 0, scale: [1, 1, 1], name: `oak ${id}` })

function view(look: Partial<WitherLook> = {}, layer = new Uint8Array(SIDE * SIDE)) {
	const ground = { width: SIDE, depth: SIDE, cells: { rot: layer }, heightAt: () => 0 }
	const written: ({ x?: number; y?: number } | undefined)[] = []
	const scenery = new Map<number, MapDoodad>()
	const wither = new WitherView(
		{ layer: 'rot', scenery: { oak: 'oak_dead' }, ...look },
		ground,
		{ write: (_data, region) => void written.push(region) },
		() => ['grass', 'dust', 'ash'],
		() => ({ add: (doodad) => void scenery.set(doodad.id, doodad), remove: (id) => void scenery.delete(id) })
	)
	const run = (seconds: number, focus?: { x: number; z: number }) => {
		for (let t = 0; t < seconds; t += 0.05) wither.frame(0.05, 1, focus)
	}
	return { wither, layer, written, scenery, run }
}
const standing = (scenery: Map<number, MapDoodad>) => [...scenery.values()].map(({ model }) => model).sort()

describe('land that dies', () => {
	it('is there at once as the map begins, and eased after', () => {
		const { wither, layer, run } = view()
		layer[10 * SIDE + 10] = 255
		run(0.05)
		expect(wither.at(10.5, 10.5)).toBe(1)
		layer[10 * SIDE + 11] = 255
		run(0.4)
		expect(wither.at(11.5, 10.5)).toBeGreaterThan(0)
		expect(wither.at(11.5, 10.5)).toBeLessThan(1)
		run(5)
		expect(wither.at(11.5, 10.5)).toBe(1)
		expect(wither.at(-1, 400)).toBe(0)
	})

	it('is nothing to draw while nothing is dead, and again once all of it lives', () => {
		const { wither, layer, run } = view()
		run(0.5)
		expect(wither.shows).toBe(false)
		layer[10 * SIDE + 10] = 255
		run(0.3)
		expect(wither.shows).toBe(true)
		layer[10 * SIDE + 10] = 0
		run(0.3)
		// (still fading)
		expect(wither.shows).toBe(true)
		run(12)
		expect(wither.shows).toBe(false)
	})

	it('writes only the squares that change, and none once all is still', () => {
		const { wither, layer, written, run } = view()
		run(1)
		written.length = 0
		layer[40 * SIDE + 40] = 200
		run(0.3)
		expect(new Set(written.map((region) => `${region?.x},${region?.y}`))).toEqual(new Set(['32,32']))
		run(8)
		expect(wither.written).toBe(0)
	})

	it('reads a value as the game says: how dead, and how fed', () => {
		const { wither, layer, run } = view({ dead: (value) => (value >> 4) / 15, fed: (value) => (value & 15) / 15 })
		layer[0] = 0xf0
		layer[1] = 0x8f
		run(0.05)
		expect([wither.at(0, 0), wither.fedAt(0, 0)]).toEqual([1, 0])
		expect(wither.at(1, 0)).toBeCloseTo(8 / 15)
		expect(wither.fedAt(1, 0)).toBe(1)
	})

	it('finds its grounds among the map’s tiles, and none where the map has not got them', () => {
		const { wither, run } = view({ ground: 'dust', scar: 'mud' })
		run(0.05)
		expect(wither.state.ground).toEqual({ dead: 2, scar: -1 })
	})

	it('puts a dead model under a living one, and leaves it alone there', () => {
		const { wither, layer, scenery, run } = view()
		for (const doodad of wither.stand([tree(1, 20.5, 20.5), { ...tree(2, 30.5, 20.5), model: 'rock' }])) scenery.set(doodad.id, doodad)
		run(0.5)
		expect(standing(scenery)).toEqual(['oak', 'rock'])
		layer[20 * SIDE + 20] = 255
		run(0.6)
		expect(standing(scenery)).toEqual(['oak', 'oak_dead', 'rock'])
		run(6)
		expect(standing(scenery)).toEqual(['oak_dead', 'rock'])
		// (it lives again only if the game says so)
		layer[20 * SIDE + 20] = 0
		run(12)
		expect(standing(scenery)).toEqual(['oak', 'rock'])
	})

	it('leaves nothing of what crumbles, a little at a time', () => {
		const { wither, layer, scenery, run } = view({ scenery: { fern: false } })
		for (const doodad of wither.stand([{ ...tree(3, 20.5, 20.5), model: 'fern' }])) scenery.set(doodad.id, doodad)
		run(0.5)
		layer[20 * SIDE + 20] = 255
		run(0.4)
		expect(scenery.size).toBe(1)
		run(6)
		expect(scenery.size).toBe(0)
		// (one that comes where the land is dead is not there at all)
		expect(wither.put({ ...tree(4, 20.5, 20.5), model: 'fern' })).toEqual([])
	})

	it('takes the dead model of what is taken away with it', () => {
		const { wither } = view()
		const [living] = wither.put(tree(7, 5, 5))
		expect(living.id).toBe(7)
		expect(wither.take(7)).toBeGreaterThan(1_000_000_000)
		expect(wither.take(7)).toBeUndefined()
	})

	it('dims the picture as the camera goes over it, by no more than the look says', () => {
		const { wither, layer, run } = view({ mood: 0.5 })
		layer.fill(255, 0, (SIDE * SIDE) / 2)
		run(6, { x: 32, z: 56 })
		expect(wither.state.mood).toBe(0)
		run(8, { x: 32, z: 12 })
		expect(wither.state.mood).toBeCloseTo(0.5, 1)
	})

	it('is on the minimap: black where it is dead, ash where nothing feeds it, the far side at the top', () => {
		const { wither, layer, run } = view({ dead: (value) => (value >> 4) / 15, fed: (value) => (value & 15) / 15 })
		layer[0] = 0xff
		layer[1] = 0xf0
		run(8)
		const pixels = new Uint8ClampedArray(SIDE * SIDE * 4)
		paintWither(wither.drawn!, SIDE, SIDE, pixels)
		const at = (x: number, z: number) => [...pixels.subarray(((SIDE - 1 - z) * SIDE + x) * 4, ((SIDE - 1 - z) * SIDE + x) * 4 + 4)]
		expect(at(5, 5)[3]).toBe(0)
		expect(at(0, 0)[3]).toBeGreaterThan(200)
		expect(Math.max(...at(0, 0).slice(0, 3))).toBeLessThan(30)
		expect(at(1, 0)[0]).toBeGreaterThan(at(0, 0)[0])
		// painted again only as it changes; and the map as it was where the look says so
		const { moved } = wither.drawn!
		run(2)
		expect(wither.drawn!.moved).toBe(moved)
		expect(view({ map: false }).wither.drawn).toBeUndefined()
	})
})

describe('what is dead drained by what it is', () => {
	const drain: WitherLook['drain'] = {
		light: [0.9, 0.8, 0.7],
		much: 0.8,
		of: { iron: { light: [1.4, 0.5, -1] }, 'wilds/*': { much: 0.5 }, 'wilds/stump_*': { much: 0.2 }, 'wilds/stump_1.glb': { much: 0.1 } }
	}
	it('takes what is said of its stuff or its path, the nearest first, the rest from everything', () => {
		expect(witherDrainOf(drain, 'wood')).toBeUndefined()
		expect(witherDrainOf(undefined, 'wood')).toBeUndefined()
		expect(witherDrainOf(drain, 'wilds/log.glb')).toEqual([0.9, 0.8, 0.7, 0.5])
		expect(witherDrainOf(drain, 'wilds/stump_2.glb')![3]).toBe(0.2)
		expect(witherDrainOf(drain, 'wilds/stump_1.glb')![3]).toBe(0.1)
	})
	it('is never lighter than it was alive', () => {
		expect(witherDrainOf(drain, 'iron')).toEqual([1, 0.5, 0, 0.8])
	})
})
