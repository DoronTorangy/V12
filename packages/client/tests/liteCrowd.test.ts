/**
 * The lite twins of the client's crowd files (category E): `crowdPoint.test.ts`, `crowdPointMissing.test.ts`,
 * `crowdLease.test.ts`, `skeletonToCrowd.test.ts`, `closeUpSpread.test.ts`, `crowdDrawnBox.test.ts`,
 * `crowdUploads.test.ts` and `framePoints.test.ts`. On the renderer of our own a unit of a model is a copy in its
 * model's batches either way (`lite/units/bodies.ts`): with a skeleton of its own (a row of the poses' texture) or as a
 * baked copy (a row of its model's bake, two blended by the shader). A switch is a copy moving from one batch to
 * another, nothing built; a place on the model is read from the row it is drawn from (`points.ts`), so a baked copy
 * answers one with no skeleton. Each `describe` names the old file. The units are the fixture game's soldiers drawn
 * as the shared art's knight, on the test renderer (`@v12-engine/render/testing`), its files read from the disk
 * (`liteUnitsStage.ts`).
 */
import { LocalSession } from '@v12-engine/engine'
import { createTestRenderer, type TestBatch } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import { bakeClips, rowsOf } from '#client/lite/units/bake'
import { parseSkinnedGlb, clipsOnto } from '#client/lite/units/gltfSkin'
import type { UnitVisual } from '#client/lite/units/looks'
import { pointInto, pointOn } from '#client/lite/units/points'
import { posedWorlds, sampleInto, Skeleton } from '#client/lite/units/skeleton'
import { SKELETON_LEASE, UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { art, keptRenderer } from './liteUnitsStage'

const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 0.7 }
const PARTS: UnitVisual = { height: 1.8, shapes: [{ shape: 'cylinder', size: [0.5, 1.2, 0.5], offset: [0, 0.6, 0], color: 'team' }] }
const STEP = 1 / 20

afterEach(() => vi.restoreAllMocks())

/** The units' view on the test renderer over the fixture game, the knight's files read from the disk */
async function stage(look: Partial<UnitVisual> = {}, options: Partial<ConstructorParameters<typeof UnitsView>[1]> = {}) {
	// (its stand-ins for `fetch` and the pictures: the files from the disk)
	keptRenderer()
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const renderer = createTestRenderer()
	const model = { ...KNIGHT, ...look.model }
	const looks: Record<string, UnitVisual> = { soldier: { ...PARTS, ...look, model } }
	const view = new UnitsView(renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => looks[entity.def.id],
		assets: { modelUrl: (src) => src },
		aspect: () => renderer.aspect,
		baked: { near: 25 },
		...options
	})
	/** The camera, `distance` cells from a point, looking at it */
	const look_ = (x: number, z: number, distance: number) => {
		Object.assign(renderer.camera, { position: [x, distance * 0.8, z - distance * 0.6], target: [x, 0, z] })
		renderer.frame(0)
	}
	look_(24, 24, 40)
	/** The world stepped and what it said taken in, then a frame drawn */
	const tick = (dt = STEP) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, dt)
		renderer.frame(dt * 1000)
	}
	/** A frame with no step of the world */
	const frame = (dt = 1 / 60) => {
		view.frame(1, dt)
		renderer.frame(dt * 1000)
	}
	const ready = async () => {
		tick()
		await view.prepare([model])
		tick()
	}
	const stats = () => view.stats as { rows: number; bodies: { skeletons: number; copies: number } }
	/** The live batches of the units' models */
	const batches = () => renderer.live((batch) => batch.material.kind.name === 'unit model') as TestBatch[]
	return { world, session, state, view, renderer, tick, frame, ready, stats, batches, look: look_ }
}

describe('crowdPoint.test.ts: the points of a crowd’s copies', () => {
	const file = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
	const { rig } = file
	const clips = new Map(clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).map((clip) => [clip.name, clip]))

	it('are where the frame the copy shows has them, scaled and turned as the model is, with no skeleton', () => {
		const frames = bakeClips(rig, clips, ['Idle_A', 'Melee_1H_Attack_Chop'])!
		const chop = frames.clips.get('Melee_1H_Attack_Chop')!
		const row = chop.start + 10
		// the same frame posed on a skeleton
		const skeleton = new Skeleton(rig)
		const clip = clips.get('Melee_1H_Attack_Chop')!
		sampleInto(clip, clip.from + ((clip.to - clip.from) * 10) / (chop.frames - 1), skeleton.pose, null)
		const worlds = posedWorlds(rig, skeleton.pose).slice()
		// the model at 0.7, turned half about, standing at (5, 1, 9)
		const s = 0.7
		const model = new Float32Array([-s, 0, 0, 0, 0, s, 0, 0, 0, 0, -s, 0, 5, 1, 9, 1])
		const out = { x: 0, y: 0, z: 0 }
		for (const name of ['handslot.r', 'head']) {
			pointInto(pointOn(rig, {}, name)!, frames.data, row * frames.floats, model, out)
			const node = rig.names.indexOf(name) * 16
			expect(out.x).toBeCloseTo(-worlds[node + 12] * s + 5, 4)
			expect(out.y).toBeCloseTo(worlds[node + 13] * s + 1, 4)
			expect(out.z).toBeCloseTo(-worlds[node + 14] * s + 9, 4)
		}
	})

	it('are the empties of the file too, which no skin has: under the node they hang from', () => {
		// the knight with an empty half over its head, and another beside that
		const file = Buffer.from(art('characters/models/characters/knight.glb'))
		const long = file.readUInt32LE(12)
		const gltf = JSON.parse(file.toString('utf8', 20, 20 + long))
		const head = gltf.nodes.find((node: { name?: string }) => node.name === 'head')
		head.children = [...(head.children ?? []), gltf.nodes.length]
		gltf.nodes.push({ name: 'over', translation: [0, 0.5, 0], children: [gltf.nodes.length + 1] }, { name: 'beside', translation: [0.25, 0, 0] })
		const text = Buffer.from(JSON.stringify(gltf))
		const json = Buffer.concat([text, Buffer.alloc((4 - (text.length % 4)) % 4, 0x20)])
		const start = Buffer.from(file.subarray(0, 20))
		start.writeUInt32LE(file.length - long + json.length, 8)
		start.writeUInt32LE(json.length, 12)
		const { rig } = parseSkinnedGlb(new Uint8Array(Buffer.concat([start, json, file.subarray(20 + long)])).buffer)
		expect(rig.names).not.toContain('over')
		const rest = pointOn(rig, {}, 'head', [0, 0.5, 0])!
		expect(pointOn(rig, {}, 'over')!.joint).toBe(rest.joint)
		pointOn(rig, {}, 'over')!.at.forEach((value, axis) => expect(value).toBeCloseTo(rest.at[axis], 5))
		const beside = pointOn(rig, {}, 'head', [0.25, 0.5, 0])!
		pointOn(rig, { points: { hat: { at: 'beside' } } }, 'hat')!.at.forEach((value, axis) => expect(value).toBeCloseTo(beside.at[axis], 5))
		expect(pointOn(rig, {}, 'nowhere')).toBeUndefined()
	})

	it('are answered by a copy among the crowd where it stands, and it stays a copy', async () => {
		const { world, view, ready, stats, tick } = await stage()
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		expect(stats().bodies).toMatchObject({ skeletons: 0, copies: 1 })
		const hand = view.point(unit.id, 'handslot.r')!
		const head = view.point(unit.id, 'head')!
		expect(Math.hypot(hand.x - 24, hand.z - 24)).toBeLessThan(1.5)
		expect(head.y).toBeGreaterThan(hand.y)
		expect(head.y).toBeLessThan(2.5)
		tick()
		expect(stats().bodies).toMatchObject({ skeletons: 0, copies: 1 })
		expect(stats().rows).toBe(0)
	})
})

describe('crowdPointMissing.test.ts: a point of a crowd’s copy that its model does not have', () => {
	it('is nothing, and no skeleton is made for it', async () => {
		const { world, view, ready, stats, tick } = await stage()
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		for (let shot = 0; shot < 20; shot++) expect(view.point(unit.id, 'launch')).toBeUndefined()
		tick()
		expect(stats()).toMatchObject({ rows: 0, bodies: { skeletons: 0, copies: 1 } })
	})

	it('where its model declares it, is answered from the copy’s frame (no skeleton either: the bake has every joint)', async () => {
		const { world, view, ready, stats, tick } = await stage({ model: { ...KNIGHT, points: { launch: { at: 'handslot.r', offset: [0, 0.3, 0] } } } })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		const launch = view.point(unit.id, 'launch')
		expect(launch).toBeDefined()
		expect(Math.hypot(launch!.x - 24, launch!.z - 24)).toBeLessThan(1.5)
		tick()
		expect(stats()).toMatchObject({ rows: 0, bodies: { skeletons: 0, copies: 1 } })
	})
})

describe('crowdLease.test.ts: a skeleton lent', () => {
	it('of a copy asked for a point: none lent, whether its model has the point or not', async () => {
		const { world, view, ready, stats, tick } = await stage({ model: { ...KNIGHT, points: { tip: { at: 'handslot.r' } } } })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		expect(view.point(unit.id, 'tip')).toBeDefined()
		expect(view.point(unit.id, 'launch')).toBeUndefined()
		tick()
		expect(stats().bodies).toMatchObject({ skeletons: 0, copies: 1 })
	})

	/** A unit far off, of a type baked as `near` says, lent a skeleton (`ownSkeleton`) */
	async function lent(near: number, distance: number) {
		const s = await stage({}, { baked: { near } })
		const unit = s.world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		s.look(24, 24, distance)
		await s.ready()
		s.view.ownSkeleton(unit.id)
		s.tick()
		expect(s.stats().bodies).toMatchObject({ skeletons: 1, copies: 0 })
		// the lease over
		const now = performance.now()
		vi.spyOn(performance, 'now').mockImplementation(() => now + SKELETON_LEASE + 1)
		s.tick()
		s.tick()
		return s
	}

	it('goes back among the copies once its lease is over, where the game bakes every type past 25 cells', async () => {
		const { stats } = await lent(25, 40)
		expect(stats()).toMatchObject({ rows: 0, bodies: { skeletons: 0, copies: 1 } })
	})

	it('goes back among the copies where its type is baked at any distance', async () => {
		const { stats } = await lent(0, 10)
		expect(stats()).toMatchObject({ rows: 0, bodies: { skeletons: 0, copies: 1 } })
	})

	it('keeps its skeleton up close', async () => {
		const { stats } = await lent(25, 10)
		expect(stats()).toMatchObject({ rows: 1, bodies: { skeletons: 1, copies: 0 } })
	})
})

describe('skeletonToCrowd.test.ts: a skeleton let go of for the crowd', () => {
	it('lets its row go, its copy moving from the skeletons’ batch into the copies’, nothing made or let go of', async () => {
		const { world, view, renderer, ready, stats, tick, batches } = await stage({}, { baked: { near: 0 } })
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		view.ownSkeleton(unit.id)
		tick()
		expect(stats()).toMatchObject({ rows: 1, bodies: { skeletons: 1 } })
		const live = batches()
		const geometries = renderer.recorded.geometries.filter((each) => !each.disposed).length
		const drawing = live.filter((batch) => batch.count > 0)
		expect(drawing.length).toBeGreaterThan(0)
		const now = performance.now()
		vi.spyOn(performance, 'now').mockImplementation(() => now + SKELETON_LEASE + 1)
		tick()
		expect(stats()).toMatchObject({ rows: 0, bodies: { skeletons: 0, copies: 1 } })
		// the skeleton's batches empty, kept for the next unit; another batch of the same model holds the copy
		for (const batch of drawing) expect(batch.count).toBe(0)
		expect(batches().filter((batch) => batch.count > 0).length).toBe(drawing.length)
		expect(batches().length).toBe(live.length)
		expect(renderer.recorded.geometries.filter((each) => !each.disposed).length).toBe(geometries)
	})
})

describe('closeUpSpread.test.ts: units come up close together', () => {
	it('each has a skeleton of its own the frame they came up close in, its copy moved over, nothing built (no frames spread over)', async () => {
		const { world, view, renderer, ready, stats, tick, look } = await stage({}, { baked: { near: 25 } })
		const units = Array.from({ length: 10 }, (_, i) => world.spawn('soldier', PLAYER, { x: 20 + (i % 5) * 2, z: 20 + Math.floor(i / 5) * 2 }))
		look(24, 22, 60)
		await ready()
		tick()
		expect(stats().bodies).toMatchObject({ skeletons: 0, copies: 10 })
		const geometries = renderer.recorded.geometries.length
		const batches = renderer.recorded.batches.length
		const drawing = renderer.live((batch) => batch.count > 0 && batch.material.kind.name === 'unit model').length
		// a zoom into them
		look(24, 22, 12)
		tick()
		expect(stats().bodies).toMatchObject({ skeletons: 10, copies: 0 })
		expect(stats().rows).toBe(10)
		expect(units.every((unit) => view.drawn(unit.id)?.visible)).toBe(true)
		// (a copy moving from one batch to another: no geometry made, the skeletons' batches made once for all ten)
		expect(renderer.recorded.geometries.length).toBe(geometries)
		expect(renderer.recorded.batches.length - batches).toBeLessThanOrEqual(drawing)
	})
})

describe('crowdDrawnBox.test.ts: a crowd’s copy as it is drawn', () => {
	const file = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
	const { rig } = file
	const clips = new Map(clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).map((clip) => [clip.name, clip]))

	it('is baked with the box round its joints in each frame', () => {
		const frames = bakeClips(rig, clips, ['Idle_A', 'Melee_1H_Attack_Chop'])!
		expect(frames.joints.length).toBe(frames.rows * 6)
		const chop = frames.clips.get('Melee_1H_Attack_Chop')!
		for (const row of [0, chop.start, chop.start + chop.frames - 1]) {
			const skeleton = new Skeleton(rig)
			const clip = row < chop.start ? clips.get('Idle_A')! : clips.get('Melee_1H_Attack_Chop')!
			const frame = row < chop.start ? 0 : row - chop.start
			const count = row < chop.start ? frames.clips.get('Idle_A')!.frames : chop.frames
			sampleInto(clip, clip.from + ((clip.to - clip.from) * frame) / (count - 1), skeleton.pose, null)
			const posed = posedWorlds(rig, skeleton.pose)
			const box = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
			for (const joint of rig.joints)
				for (let axis = 0; axis < 3; axis++) {
					box[axis] = Math.min(box[axis], posed[joint * 16 + 12 + axis])
					box[3 + axis] = Math.max(box[3 + axis], posed[joint * 16 + 12 + axis])
				}
			box.forEach((value, k) => expect(frames.joints[row * 6 + k]).toBeCloseTo(value, 4))
		}
		expect(rowsOf(3.5)).toEqual({ row: 3, next: 4 })
		expect(rowsOf(3)).toEqual({ row: 3, next: 3 })
	})

	it('has its frame’s box where it stands, with a margin; none out of sight', async () => {
		const { world, view, ready, stats, tick } = await stage()
		const unit = world.spawn('soldier', PLAYER, { x: 24, z: 24 })
		await ready()
		expect(stats().bodies.copies).toBe(1)
		const box = view.boxOf(unit.id)!
		expect(box.min[0]).toBeLessThan(24)
		expect(box.max[0]).toBeGreaterThan(24)
		expect(box.min[2]).toBeLessThan(24)
		expect(box.max[2]).toBeGreaterThan(24)
		// round the knight's joints, at 0.7: under two cells tall, a margin under its feet
		expect(box.min[1]).toBeLessThan(0)
		expect(box.max[1]).toBeGreaterThan(1)
		expect(box.max[1]).toBeLessThan(2.2)
		view.hide(unit.id, true)
		tick()
		expect(view.boxOf(unit.id)).toBeUndefined()
	})
})

describe('crowdUploads.test.ts: a crowd’s uploads a frame', () => {
	/** Many copies far off, standing; what each batch was told the last frame */
	async function crowd() {
		const s = await stage({}, { baked: { near: 0 } })
		const units = Array.from({ length: 60 }, (_, i) => s.world.spawn('soldier', PLAYER, { x: 10 + (i % 10), z: 10 + Math.floor(i / 10) }))
		await s.ready()
		for (let i = 0; i < 4; i++) s.tick()
		const told = () => {
			const before = s.batches().map((batch) => [batch.touched, batch.extraTouched])
			return () => s.batches().reduce((sum, batch, i) => ({ moved: sum.moved + batch.touched - before[i][0], carried: sum.carried + batch.extraTouched - before[i][1] }), { moved: 0, carried: 0 })
		}
		return { ...s, units, told }
	}

	it('are the frames alone where the copies stand but play: what they carry, not their matrices', async () => {
		const { frame, told, stats } = await crowd()
		expect(stats().bodies.copies).toBe(60)
		const since = told()
		frame(1 / 30)
		const playing = since()
		expect(playing.moved).toBe(0)
		expect(playing.carried).toBeGreaterThan(0)
	})

	it('are nothing where nothing moved nor changed its frame', async () => {
		const { frame, told, view } = await crowd()
		// held still where they are (a frame of no time): no row changes
		frame(1 / 30)
		frame(0)
		frame(0)
		const since = told()
		frame(0)
		expect(since()).toEqual({ moved: 0, carried: 0 })
		expect(view).toBeDefined()
	})

	it('are the matrices where one moved, with the frame before’s kept for the velocity', async () => {
		const { session, units, tick, told, batches } = await crowd()
		session.send({ type: 'order', entities: [units[7].id], order: { type: 'move', point: { x: 30, z: 30 } } })
		const since = told()
		for (let i = 0; i < 3; i++) tick()
		expect(since().moved).toBeGreaterThan(0)
		expect(batches().some((batch) => batch.count > 0 && !!batch.previous)).toBe(true)
	})
})

describe('framePoints.test.ts: the points of a frame', () => {
	it('are the same asked twice in a frame, and where the unit is in the next frame after it moved', async () => {
		const { world, view, session, ready, tick, stats } = await stage()
		const unit = world.spawn('soldier', PLAYER, { x: 20, z: 24 })
		await ready()
		const first = { ...view.point(unit.id, 'head')! }
		expect(view.point(unit.id, 'head')).toEqual(first)
		// another point of the same unit is its own
		expect(view.point(unit.id, 'handslot.r')).not.toEqual(first)
		session.send({ type: 'order', entities: [unit.id], order: { type: 'move', point: { x: 30, z: 24 } } })
		for (let i = 0; i < 20; i++) tick()
		const next = view.point(unit.id, 'head')!
		const drawn = view.drawn(unit.id)!
		expect(next.x).toBeGreaterThan(first.x + 1)
		expect(Math.hypot(next.x - drawn.x, next.z - drawn.z)).toBeLessThan(1)
		expect(stats().rows).toBe(0)
	})
})
