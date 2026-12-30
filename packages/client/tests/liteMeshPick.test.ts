/**
 * A pick by what is drawn (`lite/units/drawnMesh.ts`, `UnitsView.meshHit`, `ScreenPick.entityAt`): a model's triangles
 * in the pose it is drawn in, tried against a ray in bunches, say what every triangle of it placed one by one says, on a
 * skeleton and as a baked copy between two rows and two clips; a limb is hit where its pose has it and not where it was
 * bound; the slack round a silhouette is so many pixels however far off it is; one unit behind another is picked through
 * the gap of the one in front; a building seen through, a tree's crown, a unit with no model
 */
import { LocalSession, Terrain } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { GameState } from '#client/client/GameState'
import type { ModelDef } from '#client/client/looks'
import type { PickRay } from '#client/client/pickBox'
import { CameraMaths } from '#client/lite/camera/index'
import { type PickEntity, PickIndex, ScreenPick } from '#client/lite/picking/index'
import { rowsOf } from '#client/lite/units/bake'
import type { ModelBody } from '#client/lite/units/bodies'
import { drawnMeshOf, drawnPiece, type DrawnPose, type MeshHit, MeshPick } from '#client/lite/units/drawnMesh'
import { parseSkinnedGlb, type SkinnedPiece } from '#client/lite/units/gltfSkin'
import type { UnitVisual } from '#client/lite/units/looks'
import { posedTriangles } from '#client/lite/units/shatter'
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { keptRenderer, model as fileOf } from './liteUnitsStage'

const ray = (from: readonly number[], to: readonly number[]): PickRay => {
	const way = to.map((value, axis) => value - from[axis])
	const long = Math.hypot(...way)
	return { origin: { x: from[0], y: from[1], z: from[2] }, direction: { x: way[0] / long, y: way[1] / long, z: way[2] / long } }
}
const nothing = (): MeshHit => ({ distance: -1, off: Infinity, along: 0 })
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const still = (data: number[]): DrawnPose => ({ data: Float32Array.from(data), at: 0, next: 0, share: 0, leaving: 0, leavingNext: 0, leavingShare: 0, leavingWeight: 0 })

/** Two boards a cell high, half a cell wide, a cell of air between them: the body on the first joint, the arm on the second */
function boards() {
	const board = (x: number, joint: number): SkinnedPiece =>
		({
			positions: Float32Array.from([x, 0, 0, x + 0.5, 0, 0, x + 0.5, 1, 0, x, 1, 0]),
			joints: Float32Array.from([0, 1, 2, 3].flatMap(() => [joint, 0, 0, 0])),
			weights: Float32Array.from([0, 1, 2, 3].flatMap(() => [1, 0, 0, 0])),
			indices: Uint32Array.from([0, 1, 2, 0, 2, 3])
		}) as SkinnedPiece
	return drawnMeshOf([drawnPiece(board(0, 0)), drawnPiece(board(1.5, 1))], { joints: [0, 1], inverseBind: Float32Array.from([...IDENTITY, ...IDENTITY]) } as never)
}

describe('a mesh as a ray sees it', () => {
	const mesh = boards()
	const model = Float32Array.from(IDENTITY)
	const rest = still([...IDENTITY, ...IDENTITY])
	const at = (x: number, y: number, slack = 0, pose = rest, away = 10): MeshHit => {
		const pick = new MeshPick()
		const out = nothing()
		pick.begin(ray([x, y, -away], [x, y, 0]), slack)
		pick.mesh(mesh, pose, model)
		pick.done(out)
		return out
	}

	it('is hit on a board, from either side, and not in the gap between two', () => {
		expect(at(0.25, 0.5).distance).toBeCloseTo(10, 5)
		expect(at(1.75, 0.5).distance).toBeCloseTo(10, 5)
		expect(at(1, 0.5)).toMatchObject({ distance: -1, off: Infinity })
	})

	it('has a limb where its pose has it, not where it was bound', () => {
		// (the arm a quarter turn up round where it hangs from, (1.5, 0): along the way up, then over to the left)
		const raised = still([...IDENTITY, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1, 0, 1.5, -1.5, 0, 1])
		expect(at(1.75, 0.5, 0, raised).distance).toBe(-1)
		expect(at(1, 0.25, 0, raised).distance).toBeCloseTo(10, 5)
	})

	it('says how far off its nearest edge is, as an angle: twice as far away, half of it', () => {
		const near = at(0.6, 0.5, 0.05)
		expect(near.distance).toBe(-1)
		expect(near.off).toBeCloseTo(0.01, 6)
		expect(near.along).toBeCloseTo(10, 3)
		expect(at(0.6, 0.5, 0.05, rest, 20).off).toBeCloseTo(0.005, 6)
		// (past the slack: nothing)
		expect(at(0.6, 0.5, 0.005).off).toBe(Infinity)
	})

	it('leaves out what is not drawn: a node of no size', () => {
		const gone = still([...IDENTITY, ...new Array(16).fill(0)])
		expect(at(1.75, 0.5, 0.05, gone).distance).toBe(-1)
		expect(at(0.25, 0.5, 0.05, gone).distance).toBeCloseTo(10, 5)
	})
})

const KNIGHT = { src: 'characters/knight.glb', animationsFrom: 'characters/rig_medium_clips.glb', scale: 0.7 } as ModelDef

type Seen = { records: Map<number, { body: ModelBody }>; bodies: { palette(body: ModelBody): { row?: Float32Array; at: number } } }

/** Knights of the fixture game drawn for real, two of them one behind the other as seen from the south */
async function knights(baked: UnitVisual['baked'], model: ModelDef = KNIGHT) {
	const world = await testWorld()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const looks: Record<string, UnitVisual> = { soldier: { height: 1.8, shapes: [{ shape: 'box', size: [0.4, 1.4, 0.4], offset: [0, 0.7, 0], color: 'team' }], model, baked } }
	const index = new PickIndex()
	const view = new UnitsView(keptRenderer().renderer, {
		ground: session.terrain,
		state,
		visualOf: (entity) => looks[entity.def.id],
		assets: { modelUrl: (src) => src },
		aspect: () => 1.5,
		picks: index
	})
	const tick = (dt = 1 / 20) => {
		for (const taken of session.update(dt)) view.sync(state.apply(taken))
		view.frame(session.alpha, 1 / 60)
	}
	const front = world.spawn('soldier', PLAYER, { x: 24, z: 22 }, { facing: Math.PI }).id
	const back = world.spawn('soldier', PLAYER, { x: 24.3, z: 23.6 }, { facing: Math.PI }).id
	tick()
	return { world, session, state, view, index, tick, front, back, ready: () => view.prepare([model]) }
}

/** The nearest a ray hits of every triangle of a unit's model, each placed on its own by the pose it is drawn in */
function oneByOne(view: UnitsView, id: number, pieces: SkinnedPiece[], { origin: o, direction: d }: PickRay): number {
	const { records, bodies } = view as unknown as Seen
	const { body } = records.get(id)!
	let { row, at } = bodies.palette(body)
	const frames = body.model.baked?.frames
	if (body.kind === 'crowd' && frames) {
		// (as the shader mixes them: two rows by the fraction, the clip being left the same way)
		const mixed = new Float32Array(frames.floats)
		const [now, , left, weight] = body.settings
		for (const [shown, share] of [[now, 1 - weight], [left, weight]] as const) {
			const { row: a, next: b } = rowsOf(shown)
			for (let k = 0; k < mixed.length; k++)
				mixed[k] += share * (frames.data[a * frames.floats + k] * (1 - (shown - a)) + (b > a ? frames.data[b * frames.floats + k] * (shown - a) : 0))
		}
		row = mixed
		at = 0
	}
	let nearest = Infinity
	for (const piece of pieces) {
		const { positions: p } = posedTriangles(piece, row, at, body.matrix)
		for (let i = 0; i < p.length; i += 9) {
			const [ax, ay, az] = [p[i + 3] - p[i], p[i + 4] - p[i + 1], p[i + 5] - p[i + 2]]
			const [bx, by, bz] = [p[i + 6] - p[i], p[i + 7] - p[i + 1], p[i + 8] - p[i + 2]]
			const [hx, hy, hz] = [d.y * bz - d.z * by, d.z * bx - d.x * bz, d.x * by - d.y * bx]
			const det = ax * hx + ay * hy + az * hz
			if (Math.abs(det) < 1e-12) continue
			const [sx, sy, sz] = [o.x - p[i], o.y - p[i + 1], o.z - p[i + 2]]
			const u = (sx * hx + sy * hy + sz * hz) / det
			const [qx, qy, qz] = [sy * az - sz * ay, sz * ax - sx * az, sx * ay - sy * ax]
			const v = (d.x * qx + d.y * qy + d.z * qz) / det
			if (u < 0 || v < 0 || u + v > 1) continue
			const along = (bx * qx + by * qy + bz * qz) / det
			if (along > 0 && along < nearest) nearest = along
		}
	}
	return nearest
}

describe('a unit as it is drawn', () => {
	for (const baked of [false, { near: 0 }] as const)
		it(`is hit where each of its triangles is, ${baked ? 'a baked copy' : 'on a skeleton'}, as it walks off and swings`, async () => {
			const { world, session, view, tick, front, ready } = await knights(baked)
			await ready()
			tick()
			const { pieces } = parseSkinnedGlb(fileOf(KNIGHT.src))
			expect((view as unknown as Seen).records.get(front)!.body.kind).toBe(baked ? 'crowd' : 'skeleton')
			const out = nothing()
			let hits = 0
			let misses = 0
			for (let moment = 0; moment < 6; moment++) {
				if (moment === 2) session.send({ type: 'order', entities: [front], order: { type: 'move', point: { x: 30, z: 20 } }, queue: false })
				for (let i = 0; i < 4; i++) tick()
				const { x, z } = world.entities.get(front)!.pos
				for (let i = 0; i < 60; i++) {
					// (over the unit and about it, from a camera's side)
					const to = [x + Math.sin(i * 2.4) * 0.8, 0.05 + (i / 60) * 1.7, z + Math.cos(i * 5.1) * 0.2]
					const seen = ray([x + 3, 9, z - 8], to)
					expect(view.meshHit(front, seen, 0, out)).toBe(true)
					const truth = oneByOne(view, front, pieces, seen)
					// (an edge grazed goes either way: a hair's rounding)
					if ((truth === Infinity) !== out.distance < 0) {
						view.meshHit(front, seen, 1e-4, out)
						expect(out.off).toBeLessThan(1e-4)
					} else if (truth < Infinity) expect(out.distance).toBeCloseTo(truth, 2)
					if (truth < Infinity) hits++
					else misses++
				}
			}
			expect(hits).toBeGreaterThan(40)
			expect(misses).toBeGreaterThan(40)
		})
})

describe('what a hand holds', () => {
	it('is its unit, out past the box round its joints', async () => {
		const stage = await knights(false, { ...KNIGHT, hold: [{ src: 'gear/axe_2handed.glb', at: 'handslot.r' }] })
		await stage.ready()
		stage.tick()
		const { screen, maths } = looking(stage, 14)
		const out = nothing()
		let past = 0
		for (let y = 100; y < 500; y += 4)
			for (let x = 250; x < 550; x += 4) {
				const under = maths.rayTo(x, y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } })
				if (stage.index.boxHit(under, 'unit') || !stage.view.meshHit(stage.front, under, 0, out) || out.distance < 0) continue
				past++
				expect(screen.entityAt(x, y)?.id).toBe(stage.front)
			}
		expect(past).toBeGreaterThan(5)
	})
})

/** What is under each point of a view `size` pixels a side, from the south and above */
function looking(stage: Awaited<ReturnType<typeof knights>>, distance: number, more: { through?: (id: number) => boolean } = {}) {
	const { index, state, view, session } = stage
	const maths = new CameraMaths()
	maths.update({ position: [24, distance * 0.45, 23 - distance * 0.9], target: [24, 0.7, 23], fov: 0.8, near: 0.1, far: 500, roll: 0 }, 800, 600)
	const screen = new ScreenPick(index, maths, session.terrain as Terrain, {
		entities: () => state.entities.values(),
		get: (id) => state.entities.get(id),
		items: () => [],
		mayCommand: () => true,
		middleOf: () => 0.5,
		seenThrough: more.through,
		meshHit: (id, along, slack, out) => view.meshHit(id, along, slack, out),
		meshReach: (id) => view.meshReach(id)
	})
	return { screen, maths }
}

describe('what is under the pointer, by what is drawn', () => {
	it('is the unit behind, where the pointer misses the one in front and is on it; the one in front where it is on that', async () => {
		const stage = await knights(false)
		await stage.ready()
		stage.tick()
		const { screen, maths } = looking(stage, 14)
		const { view, index, front, back } = stage
		const out = nothing()
		let through = 0
		let covered = 0
		for (let y = 180; y < 420; y += 3)
			for (let x = 300; x < 500; x += 3) {
				const under = maths.rayTo(x, y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } })
				const onFront = view.meshHit(front, under, 0, out) && out.distance >= 0
				const onBack = view.meshHit(back, under, 0, out) && out.distance >= 0
				if (onFront) {
					expect(screen.entityAt(x, y)?.id).toBe(front)
					covered++
				} else if (onBack) {
					expect(screen.entityAt(x, y)?.id).toBe(back)
					// (and the box of the one in front is what the ray goes into first: what a pick by boxes took)
					if (index.boxHit(under, 'unit')?.id === front) through++
				}
			}
		expect(covered).toBeGreaterThan(20)
		expect(through).toBeGreaterThan(5)
	})

	it('is a small unit a few pixels off its silhouette, however far away, and nothing farther off', async () => {
		const stage = await knights({ near: 0 })
		await stage.ready()
		stage.tick()
		for (const distance of [14, 60]) {
			const { screen, maths } = looking(stage, distance)
			const out = nothing()
			// down the view at the height of the front one's chest, from the left until its mesh is hit
			const chest = maths.project(24, 0.9, 22)!
			const y = Math.round(chest.y)
			const hit = (x: number) => {
				const under = maths.rayTo(x, y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } })
				return stage.view.meshHit(stage.front, under, 0, out) && out.distance >= 0
			}
			let edge = Math.round(chest.x) - 100
			while (!hit(edge)) edge++
			expect(screen.entityAt(edge - 3, y)?.id).toBe(stage.front)
			expect(screen.entityAt(edge - 40, y)).toBeUndefined()
		}
	})

	it('is a building in front of a unit, but not one seen through; a unit before a building it stands at', async () => {
		const stage = await knights(false)
		await stage.ready()
		stage.tick()
		const wall = { id: 999, hidden: false, isUnit: false, isBuilding: true, pos: { x: 24, z: 19 }, def: { radius: 0.5 } }
		stage.state.entities.set(999, wall as never)
		const corners = { min: { x: 22, y: 0, z: 18.9 }, max: { x: 26, y: 3, z: 19.1 } }
		stage.index.set('entity', 999, { matrix: IDENTITY, box: corners })
		const on = (through: boolean) => {
			const { screen, maths } = looking(stage, 14, { through: (id) => through && id === 999 })
			const chest = maths.project(24, 0.9, 22)!
			return (screen.entityAt(chest.x, chest.y) as PickEntity | undefined)?.id
		}
		expect(on(false)).toBe(999)
		expect(on(true)).toBe(stage.front)
		stage.index.set('entity', 999, { matrix: IDENTITY, box: { min: { x: 22, y: 0, z: 26 }, max: { x: 26, y: 3, z: 26.2 } } })
		expect(on(false)).toBe(stage.front)
	})

	it('is a unit with no model yet by its plain parts, and a tree by its trunk, not its crown', async () => {
		const stage = await knights(false)
		// (the model's files not asked for yet: a box in its place)
		const { screen, maths } = looking(stage, 14)
		const middle = maths.project(24, 0.7, 22)!
		expect(screen.entityAt(middle.x, middle.y)?.id).toBe(stage.front)
		const tree = { id: 998, hidden: false, isUnit: false, isBuilding: false, pos: { x: 28, z: 23 }, def: { radius: 0.4 } }
		stage.state.entities.set(998, tree as never)
		stage.index.set('resource', 998, { matrix: IDENTITY, box: { min: { x: 27, y: 0, z: 22 }, max: { x: 29, y: 6, z: 24 } } })
		const trunk = maths.project(28, 1, 22)!
		const crown = maths.project(28, 5, 22)!
		expect(screen.entityAt(trunk.x, trunk.y)?.id).toBe(998)
		expect(screen.entityAt(crown.x, crown.y)?.id).not.toBe(998)
	})
})
