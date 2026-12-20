/**
 * How debris lies on the renderer of our own (`lite/units/debris.ts`), beside `debris.test.ts`' pieces on the client's:
 * there Havok toppled a piece onto a face as it came to rest, and the pieces were never the sun's casters (only
 * `receiveShadows`). Here a piece that lies settles onto the face its weight stands over (`restingFace`: a stick on its
 * end falls onto its side unless it landed all but upright, a box on an edge drops onto a face, a cylinder onto its
 * side or its end, a ball as it lies), the old timings kept (it lies until `LIE`, sinks over `SINK`); and no piece
 * casts a shadow, nor a shot's own model (the client's `Projectiles` never made one a caster either).
 */
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { LIE, LiteDebris, restingFace, restingTurn, SETTLE_TIME, SINK } from '#client/lite/units/debris'
import { PART_SHADOWS, UnitParts } from '#client/lite/units/parts'
import { ShotModels } from '#client/lite/projectiles/shotModels'
import { solid } from '#client/lite/units/solids'
import { UNIT_PARTS, PART_BINDINGS } from '#client/lite/units/shaders'

const STEP = 1 / 60
const STICK = { shape: 'box' as const, size: [0.08, 0.6, 0.08] as [number, number, number], color: [0.4, 0.3, 0.2] as [number, number, number] }
const STONE = { shape: 'box' as const, size: [0.3, 0.2, 0.25] as [number, number, number], color: [0.5, 0.45, 0.4] as [number, number, number] }

/** Seeded numbers from 0 to 1 */
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

function stage(ground = 1) {
	const renderer = createTestRenderer()
	const parts = new UnitParts(renderer, 64, PART_SHADOWS)
	const debris = new LiteDebris(parts, { heightAt: () => ground })
	const frame = (seconds: number) => {
		for (let t = 0; t < seconds; t += STEP) debris.frame(STEP)
		parts.flush()
		renderer.frame()
	}
	return { renderer, debris, frame }
}

/** Each piece's batch and matrix */
const drawn = (renderer: TestRenderer) =>
	renderer
		.live((batch) => batch.material.kind.name === 'unit parts')
		.flatMap((batch) => Array.from({ length: batch.count }, (_, i) => ({ batch, m: Array.from(batch.matrices.subarray(i * 16, i * 16 + 16)) })))

/** A turn about an axis by an angle, as a quaternion */
const about = (axis: [number, number, number], angle: number): [number, number, number, number] => {
	const s = Math.sin(angle / 2)
	return [axis[0] * s, axis[1] * s, axis[2] * s, Math.cos(angle / 2)]
}

describe('what a piece settles onto (restingFace)', () => {
	const stick = [0.04, 0.3, 0.04]
	it('a post all but upright stands on its end, leaning more it falls onto its side; a stick never stays on its end', () => {
		// atan(0.1 / 0.25): 21.8° is as far as a post leans and stands
		const post = [0.1, 0.25, 0.1]
		expect(restingFace(about([1, 0, 0], (15 * Math.PI) / 180), post, 'box')).toEqual([0, -1, 0])
		expect(restingFace(about([1, 0, 0], (30 * Math.PI) / 180), post, 'box')?.[1]).toBe(0)
		// more than three times as tall as narrow: on its side even upright
		expect(restingFace(about([1, 0, 0], 0), stick, 'box')?.[1]).toBe(0)
		expect(restingFace(about([0, 0, 1], (20 * Math.PI) / 180), stick, 'box')?.[1]).toBe(0)
	})

	it('a box on an edge drops onto the face nearer down; a ball lies as it is; a cylinder on its side or its end', () => {
		const cube = [0.2, 0.2, 0.2]
		expect(restingFace(about([0, 0, 1], (40 * Math.PI) / 180), cube, 'box')).toEqual([0, -1, 0])
		expect(Math.abs(restingFace(about([0, 0, 1], (50 * Math.PI) / 180), cube, 'box')![0])).toBe(1)
		expect(restingFace(about([0, 0, 1], 1), cube, 'sphere')).toBeUndefined()
		const log = [0.1, 0.25, 0.1]
		const side = restingFace(about([0, 0, 1], (30 * Math.PI) / 180), log, 'cylinder')!
		expect(side[1]).toBe(0)
		expect(Math.hypot(side[0], side[2])).toBeCloseTo(1)
		expect(restingFace(about([0, 0, 1], (3 * Math.PI) / 180), log, 'cylinder')).toEqual([0, -1, 0])
	})

	it('turns the least way that puts that face straight down, keeping its heading', () => {
		const leaning = about([1, 0, 0], (30 * Math.PI) / 180)
		const to = restingTurn(leaning, stick, 'box')!
		// its own up (the stick's length) level, its x where it was: a quarter turn about x
		const [x, y, z, w] = to
		const upY = 1 - 2 * (x * x + z * z)
		expect(Math.abs(upY)).toBeLessThan(1e-6)
		expect(Math.abs(Math.abs(w) - Math.cos(Math.PI / 4))).toBeLessThan(1e-6)
		expect(Math.abs(y) + Math.abs(z)).toBeLessThan(1e-6)
	})
})

describe('debris lying on the renderer (debris.test.ts: Havok’s resting)', () => {
	it('lies on a face once landed and settled: no stick on its end, no box on an edge, its lowest side on the ground', () => {
		const { renderer, debris, frame } = stage(1)
		debris.burst({ x: 10, z: 10 }, [{ ...STICK, count: 10 }, { ...STONE, count: 10 }], { from: { x: 8, z: 10 } }, seeded())
		frame(2.5)
		const pieces = drawn(renderer)
		expect(pieces).toHaveLength(20)
		let sticks = 0
		for (const { m } of pieces) {
			// one of its axes straight up or down: the columns' heights are 0 but for one of ±1
			// (each column as long as the piece's side along it)
			const heights = [0, 4, 8].map((c) => Math.abs(m[c + 1]) / Math.hypot(m[c], m[c + 1], m[c + 2]))
			expect(Math.max(...heights)).toBeGreaterThan(1 - 1e-4)
			const length = Math.hypot(m[4], m[5], m[6])
			if (length > 0.5) {
				sticks++
				// a stick: on its side, its middle half its width over the ground
				expect(Math.abs(m[5]) / length).toBeLessThan(1e-3)
				expect(m[13]).toBeCloseTo(1 + 0.04, 3)
			}
		}
		expect(sticks).toBe(10)
		// and still, the same half a second on
		const lying = drawn(renderer).map(({ m }) => m)
		frame(0.5)
		expect(drawn(renderer).map(({ m }) => m)).toEqual(lying)
		// the old timings: lying until LIE, sunk and gone by LIE + SINK
		frame(LIE - 3 + SINK + 0.05)
		expect(debris.size).toBe(0)
	})

	it('settles over a moment, slowly at first, not at once', () => {
		expect(SETTLE_TIME).toBeGreaterThan(0.1)
		expect(SETTLE_TIME).toBeLessThan(0.5)
	})

	it('casts no shadow: the client’s pieces were never the sun’s casters', () => {
		const { renderer, debris, frame } = stage(1)
		debris.burst({ x: 10, z: 10 }, [{ ...STONE, count: 4 }], {}, seeded())
		frame(0.1)
		const pieces = drawn(renderer)
		expect(pieces).toHaveLength(4)
		for (const { batch } of pieces) expect(batch.options.castsShadows).toBe(false)
	})
})

describe('a shot’s own model on the renderer (the client’s Projectiles: never a caster)', () => {
	it('is drawn in batches that cast no shadow', () => {
		const renderer = createTestRenderer()
		const shots = new ShotModels(renderer, { modelUrl: (src) => src })
		const data = solid('box')
		const geometry = renderer.geometry({ positions: data.positions, normals: data.normals, indices: data.indices })
		const material = renderer.kindMaterial(UNIT_PARTS, { flags: '', bindings: PART_BINDINGS, resources: {} })
		// (the file as read: one piece; the reading is the scenery's, its own tests')
		;(shots as unknown as { models: unknown }).models = { loaded: () => ({ pieces: [{ geometry, look: { material: () => material } }] }), missing: () => false }
		const copy = shots.add('gear/arrow_bow.glb')!
		copy.set(1, 1, 1, 0, 0, 1)
		shots.flush()
		renderer.frame()
		const batches = renderer.live((batch) => batch.count > 0)
		expect(batches).toHaveLength(1)
		expect(batches[0].options.castsShadows).toBe(false)
	})
})
