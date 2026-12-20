/**
 * The lite twins of `sceneShadows.test.ts` and `staticShadows.test.ts` (in part): the sun's shadows of the views on the
 * renderer of our own, cast into the cascades by the renderer's own culling (`cascadeCull` in `culling.ts`, which the
 * test renderer runs as the real one does: `TestBatch.cast`). Each cascade gets what stands in it and throws its shadow
 * into the view where that cascade is read: a unit near the camera into the first, one far off into the last, one
 * whose shadow the sun lays along the view into the next too; a tree out of the view whose long shadow at a low sun
 * falls into it, from the side the sun comes in by alone, and none at noon; small things far off cast none, each
 * stopping at its own distance, the big ones still do; as many cascades as the quality says; a unit into two at most, the
 * nearest its shadow falls in (`unitsCascades`). And what moves, for the
 * shadows' still layer: a unit's parts.
 */
import { createTestRenderer, type TestBatch, type TestRenderer } from '@v12-engine/render/testing'
import { smallCastsTo } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import { PART_SHADOWS, type PartsBody, UnitParts } from '#client/lite/units/parts'
import { FoliageView } from '#client/lite/foliage/index'
import { FOLIAGE_MODEL_PLAIN } from '#client/lite/foliage/shaders'
import { Terrain } from '@v12-engine/engine'
import { LiteSceneShadows } from '#client/lite/world/shadows'
import type { ShapeDef } from '#client/client/looks'

/** A renderer whose camera stands at the origin, 10 up, looking along +z, its shadows 120 cells deep in three cascades */
function stage(sun: [number, number, number] = [0.02, -1, 0.02]) {
	const renderer = createTestRenderer()
	Object.assign(renderer.camera, { position: [0, 10, 0], target: [0, 10, 1], near: 1, far: 500 })
	Object.assign(renderer.sun, { direction: sun, shadowDistance: 120, lambda: 0.6 })
	const parts = new UnitParts(renderer, 64, PART_SHADOWS)
	/** A thing of these parts standing at (x, 0, z): what is drawn of it */
	const put = (shapes: readonly ShapeDef[], x: number, z: number): PartsBody => {
		const body = parts.body(shapes)
		parts.stand(body, true, undefined, '')
		parts.follow(body, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1]))
		return body
	}
	const frame = () => {
		parts.flush()
		renderer.frame()
	}
	return { renderer, parts, put, frame }
}

/** A box `size` across and `tall` high, standing on the ground */
const box = (size: number, tall = size): ShapeDef[] => [{ shape: 'box', size: [size, tall, size], offset: [0, tall / 2, 0], color: [0.5, 0.5, 0.5] }]

/** The cascades each copy of the units' parts is cast into, by where it stands (x, z), in the last frame */
function castInto(renderer: TestRenderer): Map<string, number[]> {
	const into = new Map<string, number[]>()
	for (const batch of renderer.live((each) => each.material.kind.name === 'unit parts'))
		batch.cast.forEach((cascade, c) => {
			for (let k = 0; k < cascade.count; k++) {
				const at = cascade.seen[k] * 16
				const key = `${batch.matrices[at + 12]},${batch.matrices[at + 14]}`
				into.set(key, [...(into.get(key) ?? []), c])
			}
		})
	for (const each of into.values()) each.sort()
	return into
}

describe('the casters of each cascade (sceneShadows.test.ts: WorldShadows)', () => {
	it('draws a unit into the cascades its shadow falls in by the view: near into the first, far into the last', () => {
		const { renderer, put, frame } = stage()
		// looking down a little: the ground seen from 11.4 cells on
		renderer.camera.target = [0, 0, 30]
		put(box(3), 0, 12)
		put(box(3), 0, 80)
		// out of the view behind the camera: in no cascade
		put(box(3), 0, -30)
		frame()
		const into = castInto(renderer)
		expect(into.get('0,12')).toEqual([0])
		expect(into.get('0,80')).toEqual([2])
		expect(into.get('0,-30')).toBeUndefined()
		// the stats count them
		expect(renderer.stats().cascades.map((each) => each.copies)).toEqual([1, 0, 1])
	})

	it('draws into the next too what the sun lays its shadow along the view into, and into both what crosses the seam', () => {
		// the sun low along the view: a shadow reaches far down it
		const { renderer, put, frame } = stage([0, -0.3, 1])
		put(box(1, 6), 0, 12)
		frame()
		expect(castInto(renderer).get('0,12')).toEqual([0, 1])
	})

	it('casts a unit into so many cascades at most, the nearest its shadow falls in (MapShadows.unitsCascades, 2; the map’s over the game’s)', () => {
		// the sun low along the view: a tall unit's shadow down all three
		const { renderer, put, frame } = stage([0, -0.3, 1])
		put(box(1, 20), 0, 15)
		put(box(3), 0, 80)
		frame()
		// the renderer alone: no limit
		expect(castInto(renderer).get('0,15')).toEqual([0, 1, 2])
		// the client's default, 2: the nearest two; one far off still into the last it falls in alone
		const shadows = new LiteSceneShadows(renderer.casters)
		expect(renderer.casters.unitsCascades).toBe(2)
		frame()
		expect(castInto(renderer).get('0,15')).toEqual([0, 1])
		expect(castInto(renderer).get('0,80')).toEqual([2])
		// the game's say, the map's over it; 0 every one
		shadows.look = { unitsCascades: 1 }
		frame()
		expect(castInto(renderer).get('0,15')).toEqual([0])
		shadows.map = { unitsCascades: 0 }
		frame()
		expect(castInto(renderer).get('0,15')).toEqual([0, 1, 2])
		// the culling off: every cascade its box is in, no limit
		shadows.map = { unitsCascades: 1, cull: false }
		frame()
		expect(castInto(renderer).get('0,15')?.length).toBeGreaterThan(1)
		shadows.dispose()
		expect(renderer.casters.unitsCascades).toBeUndefined()
	})

	it('keeps a tree out of the view whose shadow falls into it at a low sun, from the side the sun is alone', () => {
		// looking down at the origin from above; the sun low from +x, 14 degrees up
		const low: [number, number, number] = [-Math.cos(0.244), -Math.sin(0.244), 0]
		const { renderer, put, frame } = stage(low)
		Object.assign(renderer.camera, { position: [0, 40, -10], target: [0, 0, 0] })
		/** How far across the view is on the ground, either side of its middle */
		const tree = box(1, 6)
		// (the ground the shadows fall on, in the view: what reads them)
		put(box(400, 0.01), 0, 0)
		frame()
		const half = 40 * Math.tan(0.4) * (1280 / 720)
		// 15 past the side the sun comes in by: its shadow (some 24 cells to the ground) falls in. As far past the other, it falls away; 60 past, short of the view
		put(tree, half + 15, 0)
		put(tree, -half - 15, 0)
		put(tree, half + 60, 0)
		frame()
		const into = castInto(renderer)
		const kept = (x: number) => [...into.keys()].some((key) => Math.abs(Number(key.split(',')[0]) - x) < 0.01)
		expect(kept(half + 15)).toBe(true)
		expect(kept(-half - 15)).toBe(false)
		expect(kept(half + 60)).toBe(false)
		// at noon, none of them (the ground beside)
		renderer.sun.direction = [0.001, -1, 0]
		frame()
		expect([...castInto(renderer).keys()].filter((key) => key !== '0,0')).toEqual([])
	})

	it('casts no shadow of what is small and far, as the defaults say; the big still do', () => {
		const { renderer, put, frame } = stage()
		put(box(1), 0, 30)
		put(box(1), 2, 100)
		put(box(12, 3), -10, 100)
		put(box(2), 6, 100)
		frame()
		const into = castInto(renderer)
		expect([...into.keys()].sort()).toEqual(['-10,100', '0,30'])
	})

	it('stops small things one by one over the last cells before `near`, each at its own distance for good', () => {
		const stops = Array.from({ length: 200 }, (_, id) => smallCastsTo(id + 1, 70, 10))
		expect(Math.min(...stops)).toBeGreaterThanOrEqual(60)
		expect(Math.max(...stops)).toBeLessThanOrEqual(70)
		for (let at = 62; at <= 68; at += 2) expect(stops.filter((stop) => stop < at).length / stops.length).toBeCloseTo((at - 60) / 10, 0)
		expect(smallCastsTo(7, 70, 0)).toBe(70)
		// on the renderer: forty small boxes in a row from 58 to 72 cells off, fewer cast the farther
		const { renderer, put, frame } = stage()
		for (let i = 0; i < 40; i++) put(box(1), 0, 58 + i * 0.35)
		frame()
		const cast = [...castInto(renderer).keys()].map((key) => Number(key.split(',')[1]))
		const eye = (z: number) => Math.hypot(z, 10 - 0.5)
		expect(cast.length).toBeGreaterThan(5)
		expect(cast.length).toBeLessThan(35)
		// none past `near`, every one before its band
		expect(cast.every((z) => eye(z) <= 70 + 1)).toBe(true)
		for (let i = 0; i < 40; i++) if (eye(58 + i * 0.35) < 59) expect(cast).toContain(58 + i * 0.35)
		// each its own for good: the same again
		frame()
		expect([...castInto(renderer).keys()].map((key) => Number(key.split(',')[1]))).toEqual(cast)
	})

	it('splits the shadows into as many cascades as the quality says', () => {
		const { renderer, put, frame } = stage()
		put(box(3), 0, 80)
		frame()
		expect(castInto(renderer).get('0,80')).toEqual([2])
		renderer.shadows.cascades = 2
		frame()
		// two of the same reach: the far one in the second, the third draws nothing
		expect(castInto(renderer).get('0,80')).toEqual([1])
		expect(renderer.stats().cascades[2].copies).toBe(0)
		// the sun's shadows off: none
		renderer.sun.shadows = false
		frame()
		expect(castInto(renderer).size).toBe(0)
	})

	it.todo('bounds the casters by the ground, and again when it changes (Renderer.casters.floor: set by the lite world, not asserted here)')
	it('lets the game’s code decide thing by thing whether it casts (WorldShadows.casts), and takes the game’s and the map’s say on culling off (look.cull: false)', () => {
		const { renderer, put, frame } = stage()
		const shadows = new LiteSceneShadows(renderer.casters)
		// small and far (casts none by the defaults), near, and one behind the camera
		put(box(1), 2, 100)
		put(box(1), 0, 30)
		put(box(1), 0, -30)
		frame()
		expect([...castInto(renderer).keys()].sort()).toEqual(['0,30'])
		// told what each is in each cascade it is in: a unit's, its size and distance, whether the culling keeps it
		const told: { kept: boolean; unit: boolean; cascade: number; size: number; distance: number }[] = []
		shadows.casts = (caster) => void told.push({ kept: caster.kept, unit: caster.unit, cascade: caster.cascade, size: caster.size, distance: caster.distance })
		frame()
		expect(told.length).toBeGreaterThan(0)
		expect(told.every((each) => each.unit)).toBe(true)
		expect(told.some((each) => each.kept)).toBe(true)
		expect(told.some((each) => !each.kept && each.distance > 90)).toBe(true)
		// the code's say over the culling's: the small and far one in, the near one out
		shadows.casts = (caster) => caster.distance > 90 || (caster.kept && caster.distance < 20 ? false : undefined)
		frame()
		const decided = [...castInto(renderer).keys()].sort()
		expect(decided).toContain('2,100')
		shadows.casts = undefined
		frame()
		expect([...castInto(renderer).keys()].sort()).toEqual(['0,30'])
		// the culling off, by the game or the map over it: every cascade its box is in, small and far too
		shadows.look = { cull: false }
		frame()
		expect(castInto(renderer).has('2,100')).toBe(true)
		expect(castInto(renderer).has('0,30')).toBe(true)
		shadows.map = { cull: true }
		frame()
		expect([...castInto(renderer).keys()].sort()).toEqual(['0,30'])
		shadows.dispose()
		expect(renderer.casters.cull).toBe(true)
	})
})

describe('what moves, for the shadows (staticShadows.test.ts: the still layer)', () => {
	it('a unit’s parts move (their shadows drawn over the still layer every frame they change)', () => {
		const { renderer, put, frame } = stage()
		put(box(1), 0, 5)
		frame()
		const units = renderer.live((batch: TestBatch) => batch.material.kind.name === 'unit parts')
		expect(units.length).toBeGreaterThan(0)
		expect(units.every((batch) => batch.options.moving)).toBe(true)
	})

	it('a bush that sways (lite/foliage/bushes) casts as what moves, and its shadow sways with it (the client’s foliage moved)', async () => {
		const renderer = createTestRenderer()
		const SIZE = 32
		const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { bush: new Uint8Array(SIZE * SIZE).fill(1) } })
		const geometry = renderer.geometry({
			positions: new Float32Array([-0.5, 0, -0.5, 0.5, 0, -0.5, 0.5, 1, -0.5, -0.5, 1, -0.5]),
			normals: new Float32Array(12),
			colours: new Float32Array(12),
			indices: new Uint32Array([0, 1, 2, 0, 2, 3])
		} as never)
		const leaf = { key: 'leaf', plain: true, cutout: false, twoSided: true, colour: [0.3, 0.6, 0.2, 1] as const, material: () => renderer.material({}) }
		const model = { src: 'bush.glb', pieces: [{ look: leaf, geometry, positions: new Float32Array(0), normals: new Float32Array(0), indices: new Uint32Array(0) }], min: [-0.5, 0, -0.5], max: [0.5, 1, 0.5] }
		const view = new FoliageView(
			{ layer: 'bush', renderer, terrain, cells: () => terrain.cells.bush, log: () => undefined, models: { load: async () => model } as never },
			{ models: [{ src: 'bush.glb', scale: 1 }], shadow: true }
		)
		view.lay()
		await view.ready
		await (view as unknown as { models: { ready: Promise<void> } }).models.ready
		view.frame({ dt: 1 / 60, focus: { x: 16, z: 16 }, wind: { blowing: false, strength: 0, x: 0, z: 0 }, walkers: () => [] } as never)
		const bushes = renderer.live((batch) => batch.material.kind.name === 'foliage model plain')
		expect(bushes.length).toBeGreaterThan(0)
		// drawn every frame over the still layer, casting; not into the velocity's layer (the view's cost as it was)
		for (const batch of bushes) expect([batch.options.moving, batch.options.castsShadows, batch.options.velocity]).toEqual([true, true, false])
		// its cascade pass moves its vertices as the view's does: the wind, the springs, the gusts
		const cascade = FOLIAGE_MODEL_PLAIN.cascade!('')!
		expect(cascade).toContain('worldPos.x += shaken.x * tip * shakeReach')
		expect(cascade).toContain('cascade.viewProjection * worldPos')
		expect(cascade).not.toMatch(/^\s*#/m)
		view.dispose()
	})
	it.todo(
		'keeps a cascade’s still layer only while all it was drawn from is the same (the renderer’s stillTasks: not kept apart by the test renderer)'
	)
})
