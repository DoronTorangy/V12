/**
 * The lite twin of `debrisFetched.test.ts`, as far as lite goes: there is no physics engine on the renderer of our own
 * (nothing is fetched for it, at the first break or ever), and what breaks into pieces of what it is made of flies
 * all the same (`lite/units/debris.ts`): a ballistic body a piece, away from what broke it and up, turning, landing
 * on the ground and lying there until it sinks and is gone, as the client's did with Havok. What `shatter`s is cut
 * into pieces of itself (`lite/units/shatter.ts`: its triangles in the pose it is drawn in, the client's `fracture`),
 * each drawn with its model's picture and colour, flown and gone the same way.
 */
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { LIE, LiteDebris, launch, MOST_PIECES, scatter, SINK } from '#client/lite/units/debris'
import { cutShards, posedTriangles } from '#client/lite/units/shatter'
import { PART_SHADOWS, UnitParts } from '#client/lite/units/parts'
import { PART_FLOATS } from '#client/lite/units/shaders'
import { LocalSession } from '@v12-engine/engine'
import { fixtureGame, testWorld as engineWorld } from '@v12-engine/engine/testing'
import { GameState } from '#client/client/GameState'
import type { UnitVisual } from '#client/lite/units/looks'
import { UnitsView } from '#client/lite/units/UnitsView'
import { flatTerrain, NEUTRAL, PLAYER, run } from './helpers'
import { keptRenderer } from './liteUnitsStage'

const STEP = 1 / 60
const STONE = { shape: 'box' as const, size: [0.3, 0.2, 0.25] as [number, number, number], color: [0.5, 0.45, 0.4] as [number, number, number] }

/** Seeded numbers from 0 to 1 */
const seeded = (seed = 7) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646

/** Each piece drawn now: where its middle is */
function pieces(renderer: TestRenderer) {
	return renderer
		.live((batch) => batch.material.kind.name === 'unit parts')
		.flatMap((batch) => Array.from({ length: batch.count }, (_, i) => [batch.matrices[i * 16 + 12], batch.matrices[i * 16 + 13], batch.matrices[i * 16 + 14]]))
}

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

describe('what breaks apart, with no physics (debrisFetched.test.ts)', () => {
	it('starts its pieces in what broke and flies them away from what broke it, and up, as the client’s scatter', () => {
		const flying = scatter([{ ...STONE, count: 20 }], { x: 10, y: 1, z: 10 }, { from: { x: 6, z: 10 }, height: 2 }, seeded())
		expect(flying).toHaveLength(20)
		for (const { at, velocity } of flying) {
			expect(Math.abs(at.x - 10)).toBeLessThanOrEqual(0.3)
			expect(at.y).toBeGreaterThan(1)
			expect(at.y).toBeLessThanOrEqual(1 + 0.15 + 2)
			// away from what broke it, a quarter turn either side at most, and up
			expect(velocity.x).toBeGreaterThan(0)
			expect(velocity.y).toBeGreaterThan(0)
		}
		// a blast twice as hard: twice as fast
		const hard = launch({ x: 0, z: 0 }, { strength: 2 }, seeded(3))
		const soft = launch({ x: 0, z: 0 }, { strength: 1 }, seeded(3))
		expect(hard.velocity.y).toBeCloseTo(soft.velocity.y * 2)
	})

	it('flies, lands on the ground and lies there, then sinks and is gone', () => {
		const { renderer, debris, frame } = stage(1)
		debris.burst({ x: 10, z: 10 }, [{ ...STONE, count: 6 }], { from: { x: 8, z: 10 } }, seeded())
		frame(0)
		expect(pieces(renderer)).toHaveLength(6)
		// in the air a moment after
		frame(0.15)
		expect(Math.max(...pieces(renderer).map(([, y]) => y))).toBeGreaterThan(1.3)
		// down and lying a while after: on the ground (its middle no lower than half its smallest side over it), away from the blow
		frame(2.5)
		const lying = pieces(renderer)
		for (const [x, y] of lying) {
			expect(y).toBeGreaterThanOrEqual(1 + 0.1 - 1e-4)
			expect(y).toBeLessThan(1 + 0.3)
			expect(x).toBeGreaterThan(10)
		}
		// still: the same a second on
		frame(0.5)
		expect(pieces(renderer)).toEqual(lying)
		// sinking, then gone
		frame(LIE - 3 + SINK / 2)
		expect(Math.max(...pieces(renderer).map(([, y]) => y))).toBeLessThan(1.1)
		frame(SINK)
		expect(pieces(renderer)).toHaveLength(0)
		expect(debris.size).toBe(0)
	})

	it('draws each piece in its own colour, where a piece gone before stood in another', () => {
		const { renderer, debris, frame } = stage(1)
		debris.burst({ x: 0, z: 0 }, [{ ...STONE, color: [0.1, 0.1, 0.1], count: 4 }], {}, seeded())
		frame(LIE + SINK + 0.1)
		const GOLD: [number, number, number] = [0.9, 0.7, 0.2]
		debris.burst({ x: 0, z: 0 }, [STONE, { ...STONE, color: GOLD, count: 2 }], {}, seeded())
		frame(0)
		const colours = renderer
			.live((batch) => batch.material.kind.name === 'unit parts')
			.flatMap((batch) => Array.from({ length: batch.count }, (_, i) => [...batch.extra!.subarray(i * PART_FLOATS, i * PART_FLOATS + 4)].map((v) => +v.toFixed(3))))
		expect(colours.sort()).toEqual([[...STONE.color, 1], [...GOLD, 1], [...GOLD, 1]].map((each) => each.map((v) => +v.toFixed(3))).sort())
	})

	it('keeps no more pieces than the most, the oldest gone first; none where the most is none', () => {
		const { debris } = stage()
		debris.burst({ x: 0, z: 0 }, [{ ...STONE, count: MOST_PIECES }])
		debris.burst({ x: 5, z: 0 }, [{ ...STONE, count: 10 }])
		expect(debris.size).toBe(MOST_PIECES)
		debris.most = 0
		debris.dispose()
		debris.burst({ x: 0, z: 0 }, [STONE])
		expect(debris.size).toBe(0)
	})

	it('breaks what dies into what it is made of, gone at once in the pieces (a unit, and a tree)', async () => {
		const world = await engineWorld(fixtureGame(), { terrain: flatTerrain(32) })
		world.fog.setRevealed(PLAYER, true)
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const renderer = createTestRenderer()
		const box = (height: number): UnitVisual => ({ height, shapes: [{ shape: 'box', size: [1, height, 1], offset: [0, height / 2, 0], color: [0.5, 0.5, 0.5] }] })
		const looks: Record<string, UnitVisual> = { soldier: { ...box(2), death: { debris: [{ ...STONE, count: 5 }] } }, tree: { ...box(3), debris: [{ ...STONE, count: 3 }] } }
		const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], resources: true })
		const step = () => {
			run(world, STEP)
			for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
			units.frame(1, STEP)
			renderer.frame()
		}
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const tree = world.spawn('tree', NEUTRAL, { x: 20, z: 10 })
		for (let i = 0; i < 6; i++) step()
		world.kill(soldier)
		world.kill(tree, undefined, false, 'felled')
		for (let i = 0; i < 4; i++) step()
		// the boxes of what died gone, their pieces flying: 5 and 3 of the stone's size
		const sizes = renderer.live((batch) => batch.material.kind.name === 'unit parts').flatMap((batch) => Array.from({ length: batch.count }, (_, i) => +Math.hypot(batch.matrices[i * 16], batch.matrices[i * 16 + 1], batch.matrices[i * 16 + 2]).toFixed(2)))
		expect(sizes.filter((size) => size === 0.3)).toHaveLength(8)
		expect(sizes.filter((size) => size === 1)).toHaveLength(0)
	})

	it('cuts triangles into about so many pieces of themselves, both sides, about their middles, lit by their faces', () => {
		// a strip of 40 triangles along x, in the world
		const positions = new Float32Array(40 * 9)
		for (let t = 0; t < 40; t++) positions.set([t, 0, 0, t + 1, 0, 0, t, 1, 0], t * 9)
		const shards = cutShards({ positions, uvs: new Float32Array(40 * 6) }, 6, seeded())
		expect(shards).toHaveLength(6)
		expect(shards.reduce((sum, shard) => sum + shard.indices.length / 6, 0)).toBe(40)
		for (const shard of shards) {
			// the front and the back: as many corners twice, the back the other way round, its normals turned
			const corners = shard.indices.length / 2
			expect(shard.positions.length).toBe(corners * 6)
			expect([shard.normals[0], shard.normals[1], shard.normals[2]]).toEqual([0, 0, 1])
			expect([shard.normals[corners * 3], shard.normals[corners * 3 + 1], shard.normals[corners * 3 + 2]]).toEqual([-0, -0, -1])
			expect(shard.indices[corners]).toBe(corners + 2)
			// its corners about its middle, as far as its half each way
			for (let i = 0; i < corners; i++) expect(Math.abs(shard.positions[i * 3])).toBeLessThanOrEqual(shard.half[0] + 1e-6)
			expect(shard.middle[2]).toBe(0)
		}
		// fewer triangles, fewer pieces
		expect(cutShards({ positions: positions.slice(0, 27) }, 10, seeded())).toHaveLength(3)
	})

	it('puts a skinned piece’s corners where its pose and its place have them', () => {
		const piece = {
			positions: new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0]),
			uvs: new Float32Array([0, 0, 1, 0, 0, 1]),
			joints: new Float32Array([0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
			weights: new Float32Array([1, 0, 0, 0, 0.25, 0.25, 0, 0, 1, 0, 0, 0]),
			indices: new Uint32Array([0, 1, 2])
		}
		// joint 0 where it rests, joint 1 two up; the model at x 10
		const row = new Float32Array(32)
		row.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], 0)
		row.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 2, 0, 1], 16)
		const model = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 0, 0, 1])
		const { positions, uvs } = posedTriangles(piece, row, 0, model)
		// (the second half on each of its two joints: half as far up)
		expect(Array.from(positions)).toEqual([10, 0, 0, 11, 1, 0, 10, 3, 0])
		expect(Array.from(uvs)).toEqual([0, 0, 1, 0, 0, 1])
	})

	it('flies a model’s pieces, drawn with its picture and colour, and they land, lie and sink and are gone', () => {
		const renderer = createTestRenderer()
		const parts = new UnitParts(renderer, 64, PART_SHADOWS)
		const debris = new LiteDebris(parts, { heightAt: () => 1 }, renderer)
		const positions = new Float32Array(12 * 9)
		for (let t = 0; t < 12; t++) positions.set([t * 0.2, 1, 0, t * 0.2 + 0.2, 1, 0, t * 0.2, 1.5, 0], t * 9)
		const shards = cutShards({ positions }, 4, seeded())
		debris.shards(shards.map((shard) => ({ shard, colour: [0.8, 0.2, 0.1] as const })), { strength: 1 }, seeded())
		const drawn = () => renderer.live((batch) => batch.material.kind.name !== 'unit parts' && batch.count > 0)
		expect(drawn()).toHaveLength(4)
		expect(drawn().every((batch) => batch.options.castsShadows === false)).toBe(true)
		expect(drawn()[0].material.resources).toBeDefined()
		for (let t = 0; t < 2; t += STEP) debris.frame(STEP)
		renderer.frame()
		// down on the ground, none under it
		for (const batch of drawn()) expect(batch.matrices[13]).toBeGreaterThanOrEqual(1 - 1e-3)
		for (let t = 0; t < LIE + SINK; t += STEP) debris.frame(STEP)
		renderer.frame()
		expect(drawn()).toHaveLength(0)
		expect(debris.size).toBe(0)
	})

	it('cuts a unit’s model that shatters into pieces of itself where it stands, gone at once in them', async () => {
		const world = await engineWorld(fixtureGame(), { terrain: flatTerrain(32) })
		world.fog.setRevealed(PLAYER, true)
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		// (the shared art's files, fetched as the units' models are)
		keptRenderer()
		const renderer = createTestRenderer()
		const looks: Record<string, UnitVisual> = { soldier: { height: 1.8, shapes: [], model: { src: 'characters/knight.glb', scale: 1 }, death: { shatter: 10 } } }
		const units = new UnitsView(renderer, { ground: session.terrain, state, visualOf: (entity) => looks[entity.def.id], assets: { modelUrl: (src) => src }, baked: false })
		const step = () => {
			run(world, STEP)
			for (const snapshot of session.update(STEP)) units.sync(state.apply(snapshot))
			units.frame(1, STEP)
			renderer.frame()
		}
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		for (let i = 0; i < 20; i++) {
			step()
			await new Promise((resolve) => setTimeout(resolve, 0))
		}
		const models = () => renderer.live((batch) => batch.material.kind.name === 'unit model' && batch.count > 0)
		expect(models().length).toBeGreaterThan(0)
		world.kill(soldier)
		for (let i = 0; i < 10; i++) {
			step()
			await new Promise((resolve) => setTimeout(resolve, 0))
		}
		// its copies gone, its pieces flying: a batch each, about so many
		const shards = renderer.live((batch) => batch.material.kind.name !== 'unit model' && batch.material.kind.name !== 'unit parts' && batch.count > 0)
		expect(models()).toHaveLength(0)
		expect(shards.length).toBeGreaterThanOrEqual(8)
		expect(shards.length).toBeLessThanOrEqual(20)
		// where it stood, about its height
		const middles = shards.map((batch) => [batch.matrices[12], batch.matrices[13], batch.matrices[14]])
		expect(middles.every(([x, , z]) => Math.hypot(x - 10, z - 10) < 3)).toBe(true)
		units.dispose()
	})
})
