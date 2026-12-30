/**
 * The kit a game's own renderers draw with on the renderer of our own (`lite/kit`), the hands' marks on it
 * (`lite/client/marks.ts`) and the layers of cells' orchestration (`lite/layers`), each with no card: the list of
 * renderers runs them in their order and leaves out one that throws; a shape is made once a key and its copies stand
 * in slots (the last moves into a place let go of); the shapes are Babylon's builders' in Babylon's frames (their
 * extents and the world matrices of a Babylon node written down here, as Babylon made them) and a copy stands where a
 * Babylon node of the same place, turns and size put its mesh; the rings of the selection go past the ground's sixteen
 * circles; and the layers' parts are told what the old client's `CellLayerViews` told its own for the same map and the
 * same changes (pinned, a snapshot, where it was checked equal).
 */
import { LocalSession } from '@v12-engine/engine'
import type { Renderer } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'
import type { CellLayerView } from '#client/client/cellLayerViews'
import { GameState, type StateChanges } from '#client/client/GameState'
import type { GroundRing } from '#client/client/groundMaterial'
import { LiteAimIndicator, LiteFormationRings, LitePlacementGhost, LiteSelectionRings } from '#client/lite/client/marks'
import {
	box,
	createKitDraw,
	cylinder,
	disc,
	GrowingRings,
	KIT_FLOATS,
	KIT_SHAPES,
	type KitRenderer,
	LiteFeatures,
	type LiteRenderKit,
	merged,
	plane,
	strip,
	torus
} from '#client/lite/kit/index'
import { LiteCellLayers } from '#client/lite/layers/index'
import { composeInto } from '#client/lite/units/place'
import { PLAYER, run, testWorld } from './helpers'

/** A renderer as far as the kit asks: what it was asked for, kept */
function fakeRenderer() {
	const geometries: { vertices: number; disposed: boolean; positions: Float32Array; normals?: Float32Array; sphere?: [readonly number[], number] }[] =
		[]
	const materials: { flags: string; blend: boolean; backFaceCulling: boolean; order: unknown }[] = []
	const batches: {
		material: (typeof materials)[number]
		matrices: Float32Array
		extra: Float32Array
		count: number
		casts: boolean
		touched: number
		disposed: boolean
	}[] = []
	const renderer: KitRenderer = {
		geometry(data) {
			const geometry: (typeof geometries)[number] & Record<'writePositions' | 'writeStream' | 'bounds' | 'dispose', (...given: never[]) => void> = {
				vertices: data.positions.length / 3,
				disposed: false,
				positions: data.positions,
				writePositions: (positions: Float32Array) => void (geometry.positions = positions.slice()),
				writeStream: (_name: string, normals: Float32Array) => void (geometry.normals = normals.slice()),
				bounds: (centre: readonly number[], radius: number) => void (geometry.sphere = [centre, radius]),
				dispose: () => void (geometry.disposed = true)
			}
			geometries.push(geometry)
			return geometry as never
		},
		kindMaterial(kind, options) {
			const material = {
				kind,
				flags: options.flags ?? '',
				blend: !!options.blend,
				backFaceCulling: options.backFaceCulling ?? true,
				order: options.order
			}
			materials.push(material)
			return material as never
		},
		batch(_geometry, material, matrices, count, options) {
			const batch = {
				material: material as never as (typeof materials)[number],
				matrices,
				extra: options!.extra!,
				count,
				casts: !!options?.castsShadows,
				touched: 0,
				disposed: false,
				touch(now?: number) {
					batch.touched++
					if (now !== undefined) batch.count = now
				},
				touchExtra() {
					batch.touched++
				},
				dispose: () => void (batch.disposed = true)
			}
			batches.push(batch)
			return batch as never
		}
	}
	return { renderer, geometries, materials, batches }
}

const guardOf = () => {
	const failed = new Set<string>()
	return { failed, fail: (part: string) => void failed.add(part) }
}

const kitOf = (draw = createKitDraw(fakeRenderer().renderer)) => ({ draw }) as unknown as LiteRenderKit

describe("the list of a game's own renderers", () => {
	it('makes them in their order, tells each of a snapshot and a frame, and sends the copies after the last', () => {
		const said: string[] = []
		const draw = { flush: () => said.push('flush'), dispose() {} }
		const make = (name: string) => () => ({
			sync: () => void said.push(`${name} sync`),
			frame: (alpha: number, dt: number) => void said.push(`${name} frame ${alpha} ${dt}`),
			dispose: () => void said.push(`${name} gone`)
		})
		const features = new LiteFeatures({ draw } as unknown as LiteRenderKit, [make('a'), make('b')], guardOf())
		expect(features.count).toBe(2)
		features.sync({} as StateChanges)
		features.frame(0.5, 0.016)
		features.dispose()
		features.dispose()
		features.frame(0.5, 0.016)
		expect(said).toEqual(['a sync', 'b sync', 'a frame 0.5 0.016', 'b frame 0.5 0.016', 'flush', 'b gone', 'a gone'])
	})

	it('leaves out one that throws, by its name, and goes on with the rest', () => {
		const guard = guardOf()
		let frames = 0
		const features = new LiteFeatures(
			kitOf(),
			[
				() => {
					throw new Error('made wrong')
				},
				() => ({
					sync() {
						throw new Error('a snapshot')
					},
					frame: () => void frames++,
					dispose() {}
				}),
				() => ({ frame: () => void frames++, dispose() {} })
			],
			guard
		)
		expect([...guard.failed]).toEqual(['renderers[0]'])
		features.sync({} as StateChanges)
		expect([...guard.failed]).toEqual(['renderers[0]', 'renderers[1]'])
		features.frame(1, 0.1)
		expect(frames).toBe(1)
		expect(features.count).toBe(1)
	})

	it('grows a ring on the ground and takes it away after its time', () => {
		const laid = new Map<string, GroundRing>()
		const rings = new GrowingRings({ set: (name, ring) => (ring ? laid.set(name, ring) : laid.delete(name), true) }, 0.6)
		rings.add(4, 5, [1, 0, 0], 1, 3)
		rings.frame(0.3)
		const [ring] = [...laid.values()]
		expect(ring.radius).toBeCloseTo(2, 5)
		expect(ring.alpha).toBeCloseTo(0.5, 5)
		rings.frame(0.4)
		expect(laid.size).toBe(0)
	})
})

describe("the kit's shapes and copies", () => {
	it('makes a shape once a key and a look, and a batch of its own for another look', () => {
		const { renderer, geometries, materials, batches } = fakeRenderer()
		const draw = createKitDraw(renderer)
		let made = 0
		const make = () => (made++, cylinder({ height: 1 }))
		const lit = draw.shape('flame', make)
		expect(draw.shape('flame', make)).toBe(lit)
		const through = draw.shape('flame', make, { unlit: true, seenThrough: true, bothSides: true, overAll: true })
		expect(through).not.toBe(lit)
		expect(made).toBe(1)
		expect(geometries.length).toBe(1)
		expect(materials.map((each) => `${each.flags}|${each.blend}|${each.backFaceCulling}`)).toEqual(['|false|true', 'unlit over|true|false'])
		expect(batches.length).toBe(2)
		expect(draw.shape('ring', () => torus(), { casts: true }) && batches[2].casts).toBe(true)
		expect(KIT_SHAPES.cascade('casts')).toBeTruthy()
		expect(KIT_SHAPES.cascade('unlit')).toBeUndefined()
		expect(KIT_SHAPES.copyFloats('')).toBe(KIT_FLOATS)
		draw.dispose()
		expect(batches.every((batch) => batch.disposed) && geometries.every((geometry) => geometry.disposed)).toBe(true)
	})

	it('keeps copies in slots: the last moves into a place let go of, and a copy gone hears nothing more', () => {
		const { renderer, batches } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const set = draw.shape('box', () => box())
		const a = set.add({ x: 1, y: 0, z: 0 }, { colour: [1, 0, 0] })
		const b = set.add({ x: 2, y: 0, z: 0 }, { colour: [0, 1, 0], alpha: 0.5 })
		const c = set.add({ x: 3, y: 0, z: 0 }, { colour: [0, 0, 1], glow: [0.2, 0.3, 0.4] })
		const [batch] = batches
		expect(set.count).toBe(3)
		a.remove()
		a.remove()
		a.set({ x: 9, y: 9, z: 9 })
		draw.flush()
		expect(set.count).toBe(2)
		expect(batch.count).toBe(2)
		// c stands in a's place with its colour and its glow; b where it was
		expect([batch.matrices[12], batch.matrices[16 + 12]]).toEqual([3, 2])
		expect([...batch.extra.slice(0, KIT_FLOATS)].map((value) => +value.toFixed(2))).toEqual([0, 0, 1, 1, 0.2, 0.3, 0.4, 0])
		expect(batch.extra[KIT_FLOATS + 3]).toBeCloseTo(0.5, 6)
		c.set({ x: 7, y: 0, z: 0 })
		b.paint({ alpha: 0.25 })
		expect(batch.matrices[12]).toBe(7)
		expect([batch.extra[KIT_FLOATS + 1], batch.extra[KIT_FLOATS + 3]]).toEqual([1, 0.25])
		expect(draw.stats).toEqual({ sets: 1, copies: 2 })
		// more copies than it was made for: made again twice as long, those it held where they were
		const many = Array.from({ length: 40 }, (_, i) => set.add({ x: 100 + i, y: 0, z: 0 }))
		expect(set.count).toBe(42)
		const grown = batches[batches.length - 1]
		expect(grown).not.toBe(batch)
		expect(grown.matrices[12]).toBe(7)
		for (const copy of many) copy.remove()
		expect(set.count).toBe(2)
	})

	it('frees the geometry of a shape of its own with it', () => {
		const { renderer, geometries, batches } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const line = draw.once(
			strip(
				[
					{ x: 0, y: 0, z: 0 },
					{ x: 4, y: 0, z: 0 },
					{ x: 4, y: 0, z: 3 }
				],
				0.1
			)
		)
		line.add()
		expect(geometries[0].vertices).toBe(6)
		line.dispose()
		line.dispose()
		expect(geometries[0].disposed && batches[0].disposed).toBe(true)
		expect(draw.stats.sets).toBe(0)
	})

	it('moves the points of a shape of its own, and what the pointer finds of it with them; never those of a shape others draw too', () => {
		const { renderer, geometries, batches } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const cloth = draw.once(plane({ size: 2 }))
		cloth.add().on({})
		const down = (x: number) => ({ origin: { x, y: 0, z: -5 }, direction: { x: 0, y: 0, z: 1 } })
		expect(draw.pick(down(0))).toBeDefined()
		expect(draw.pick(down(10))).toBeUndefined()
		const { normals } = plane({ size: 2 })
		const moved = plane({ size: 2 }).positions.map((part, i) => (i % 3 ? part : part + 10))
		const before = batches[0].touched
		cloth.reshape(moved, normals)
		expect(geometries[0].positions).toEqual(moved)
		expect(geometries[0].normals).toEqual(normals)
		expect(geometries[0].sphere![0]).toEqual([10, 0, 0])
		draw.flush()
		expect(batches[0].touched).toBeGreaterThan(before)
		expect(draw.pick(down(0))).toBeUndefined()
		expect(draw.pick(down(10))).toBeDefined()
		expect(() => draw.shape('ring', () => plane({ size: 2 })).reshape(moved, normals)).toThrow('once')
		cloth.dispose()
		expect(() => cloth.reshape(moved, normals)).not.toThrow()
	})

	it("are Babylon's builders' shapes in Babylon's frames", () => {
		const extent = (positions: ArrayLike<number>) => {
			const low = [Infinity, Infinity, Infinity]
			const high = [-Infinity, -Infinity, -Infinity]
			for (let i = 0; i < positions.length; i++) {
				low[i % 3] = Math.min(low[i % 3], positions[i])
				high[i % 3] = Math.max(high[i % 3], positions[i])
			}
			return [...low, ...high].map((value) => +value.toFixed(3))
		}
		// the extents of Babylon's `CreateTorus`, `CreateCylinder` and `CreateDisc` for the same options
		expect(extent(torus({ diameter: 6, thickness: 0.12, tessellation: 96 }).positions)).toEqual([-3.06, -0.06, -3.06, 3.06, 0.06, 3.06])
		expect(extent(cylinder({ height: 2.4, diameterTop: 0, diameterBottom: 1.1, tessellation: 8 }).positions)).toEqual([
			-0.55, -1.2, -0.55, 0.55, 1.2, 0.55
		])
		expect(extent(cylinder({ height: 5, diameterTop: 2.6, diameterBottom: 0.8, tessellation: 8 }).positions)).toEqual([
			-1.3, -2.5, -1.3, 1.3, 2.5, 1.3
		])
		// a wedge: its arc from the x axis on, in the plane of x and y, facing -z
		const wedge = disc({ radius: 9, arc: 0.2, tessellation: 24 })
		expect(extent(wedge.positions)).toEqual([0, 0, 0, 9, 8.56, 0])
		expect([...wedge.normals.slice(0, 3)]).toEqual([0, 0, -1])
		expect([...plane({ size: 2 }).normals.slice(0, 3)]).toEqual([0, 0, -1])
		// every triangle wound the renderer's way: (b - a) x (c - a) away from its normals (its front face, as Babylon's)
		for (const shape of [wedge, torus(), cylinder({ diameterTop: 0 }), box({ width: 2, height: 1, depth: 3 }), plane()]) {
			const { positions: p, normals: n, indices } = shape
			for (let i = 0; i < indices.length; i += 3) {
				const [a, b, c] = [indices[i] * 3, indices[i + 1] * 3, indices[i + 2] * 3]
				const [ux, uy, uz] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
				const [vx, vy, vz] = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
				const face = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx]
				const mean = [n[a] + n[b] + n[c], n[a + 1] + n[b + 1] + n[c + 1], n[a + 2] + n[b + 2] + n[c + 2]]
				expect(face[0] * mean[0] + face[1] * mean[1] + face[2] * mean[2]).toBeLessThan(0)
			}
		}
	})

	it('stands a copy where a Babylon node of the same place, turns and size put its mesh', () => {
		// with each, the world matrix Babylon's node computed (`position`, `rotation` (pitch, yaw, roll), `scaling`)
		const cases = [
			{
				x: 3,
				y: 1,
				z: -2,
				yaw: 0.7,
				pitch: Math.PI / 2,
				roll: 0,
				scale: [2, 3, 1],
				theirs: [1.529684, 0, -1.288435, 0, 1.932653, 0, 2.294527, 0, 0, -1, 0, 0, 3, 1, -2, 1]
			},
			{
				x: 0,
				y: 0,
				z: 0,
				yaw: -1.9,
				pitch: 0,
				roll: 0,
				scale: [1, 1.12, 1],
				theirs: [-0.32329, 0, 0.9463, 0, 0, 1.12, 0, 0, -0.9463, 0, -0.32329, 0, 0, 0, 0, 1]
			},
			{
				x: 5,
				y: 2,
				z: 8,
				yaw: 0.3,
				pitch: 0.4,
				roll: -0.2,
				scale: [1, 1, 1],
				theirs: [0.91343, -0.182987, -0.36354, 0, 0.302583, 0.902701, 0.305899, 0, 0.272192, -0.389418, 0.879923, 0, 5, 2, 8, 1]
			}
		]
		for (const { x, y, z, yaw, pitch, roll, scale, theirs } of cases) {
			const ours = new Float32Array(16)
			composeInto(ours, 0, x, y, z, yaw, pitch, roll, scale[0], scale[1], scale[2])
			for (let i = 0; i < 16; i++) expect(ours[i]).toBeCloseTo(theirs[i], 5)
		}
		// dashes merged as `Mesh.MergeMeshes` baked them: a box turned about y the way its node was
		const dash = merged([{ shape: box({ width: 0.28, height: 0.04, depth: 1.2 }), x: 10, y: 1, z: 20, yaw: Math.PI / 2 }])
		const xs = [...dash.positions].filter((_, i) => i % 3 === 0)
		const zs = [...dash.positions].filter((_, i) => i % 3 === 2)
		expect([Math.min(...xs), Math.max(...xs)].map((value) => +value.toFixed(3))).toEqual([9.4, 10.6])
		expect([Math.min(...zs), Math.max(...zs)].map((value) => +value.toFixed(3))).toEqual([19.86, 20.14])
	})
})

/** A game as far as the marks go: soldiers of the player's on a ground */
async function game(count: number) {
	const world = await testWorld()
	const soldiers = Array.from({ length: count }, (_, n) => world.spawn('soldier', PLAYER, { x: 10 + (n % 8) * 2, z: 12 + Math.floor(n / 8) * 2 }))
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	return { world, session, state, soldiers, terrain: session.terrain }
}

describe("the hands' marks on the kit", () => {
	it('rings as many as are selected: the ground’s circles while it has room, copies of the ring past that', async () => {
		const { state, soldiers, terrain } = await game(40)
		const { renderer, batches } = fakeRenderer()
		const draw = createKitDraw(renderer)
		// a ground with room for sixteen, as the client's
		const laid = new Map<string, GroundRing>()
		const ground = {
			set: (name: string, ring: GroundRing | null) =>
				ring ? (laid.has(name) || laid.size < 16) && (laid.set(name, ring), true) : (laid.delete(name), true)
		}
		const rings = new LiteSelectionRings({ state, terrain }, ground, draw)
		const ids = soldiers.map((soldier) => soldier.id)
		rings.frame(1, ids, [])
		draw.flush()
		expect(laid.size).toBe(16)
		expect(rings.copies).toBe(24)
		expect(batches[0].count).toBe(24)
		// the player's own: green, as wide as the client's ring
		const ring = laid.get(`ring:${ids[0]}`)!
		expect(ring.color).toEqual([0.2, 1, 0.25])
		expect(ring.radius).toBeCloseTo(state.get(ids[0])!.def.radius + 0.175, 5)
		// fewer selected: the ground's room is let go, and what is left is all on the ground
		rings.frame(1, ids.slice(30), ids.slice(0, 2))
		draw.flush()
		expect([...laid.keys()].sort()).toEqual([...ids.slice(30).map((id) => `ring:${id}`), ...ids.slice(0, 2).map((id) => `preview:${id}`)].sort())
		expect(batches[0].count).toBe(0)
		expect(laid.get(`preview:${ids[0]}`)!.color).toEqual([0.85, 1, 0.75])
		rings.dispose()
		expect(laid.size).toBe(0)
	})

	it('draws the formation’s rings, the ghost of a building over its cells, and the aim of an ability', async () => {
		const { world, terrain } = await game(1)
		const { renderer, materials } = fakeRenderer()
		const draw = createKitDraw(renderer)
		const formation = new LiteFormationRings(draw, terrain)
		formation.show([
			{ at: { x: 10, z: 10 }, radius: 0.5 },
			{ at: { x: 12, z: 10 }, radius: 0.5 },
			{ at: { x: 14, z: 10 }, radius: 0.8 }
		])
		expect(formation.shown).toBe(3)
		expect(draw.stats.copies).toBe(3)
		formation.show(undefined)
		expect(draw.stats.copies).toBe(0)
		// a mark for the player: seen through, whatever is before it
		expect(materials[0]).toMatchObject({ flags: 'unlit over', blend: true })

		const building = world.registry.unit('barracks')
		const ghost = new LitePlacementGhost(draw, terrain, () => 3)
		const { w, d } = building.footprint!
		ghost.show(building, { x: 20, z: 20 }, true)
		expect(ghost.shown).toBe(2)
		ghost.show(
			building,
			{ x: 20, z: 20 },
			false,
			Array.from({ length: w * d }, (_, i) => i === 0)
		)
		expect(ghost.shown).toBe(1 + w * d)
		ghost.showLine(building, [
			{ point: { x: 20, z: 20 }, fits: true },
			{ point: { x: 24, z: 20 }, fits: false }
		])
		expect(ghost.shown).toBe(2 * w * d)
		ghost.hide()
		expect(draw.stats.copies).toBe(0)

		const aim = new LiteAimIndicator(draw, terrain)
		const from = { x: 10, z: 10 }
		// its reach, and a circle at the pointer: a ring, an edge, a fill
		aim.show({ from, range: 6, area: { shape: 'circle', radius: 2 }, at: 'pointer' }, { x: 13, z: 10 })
		expect(aim.shown).toBe(3)
		// a path of five cells: three pieces, each with two edges, and one across its end
		aim.show({ from, area: { shape: 'line', length: 5, width: 0.5 }, at: 'towards' }, { x: 13, z: 10 })
		expect(aim.shown).toBe(3 + 6 + 1)
		aim.show({ from, area: { shape: 'cone', angle: 1, length: 4 }, at: 'towards' }, { x: 13, z: 10 })
		expect(aim.shown).toBe(1)
		aim.show(undefined, null)
		expect(draw.stats.copies).toBe(0)
	})
})

describe('the layers of cells on the renderer', () => {
	it("tells its parts what the client's told its own, for the same map and the same changes", async () => {
		const { terrain } = await game(1)
		terrain.cells.reeds = new Uint8Array(terrain.width * terrain.depth).fill(1, 0, 400)
		const record = () => {
			const said: string[] = []
			const part = (name: string) => () =>
				({
					lay: (changed?: readonly number[]) => void said.push(`${name} lay ${changed ? [...changed].join(',') : 'all'}`),
					layState: (changed?: readonly number[], over?: number, seen?: boolean) =>
						void said.push(`${name} state ${changed?.join(',')} ${over} ${seen}`),
					frame: (frame: { dt: number; focus: { x: number; z: number }; walkers(): readonly unknown[] }) =>
						void said.push(`${name} frame ${frame.dt} ${frame.focus.x} ${frame.walkers().length}`),
					setDetail: (amount: number) => void said.push(`${name} detail ${amount}`),
					disturb: (x: number, z: number, strength: number) => void said.push(`${name} disturb ${x} ${z} ${strength}`),
					drawn: 7,
					dispose: () => void said.push(`${name} gone`)
				}) as CellLayerView
			return { said, looks: { reeds: [part('reeds a'), part('reeds b')], tracks: part('tracks') } }
		}
		const hall = { id: 5, isBuilding: true, rect: { x: 10, z: 10, hw: 1.5, hd: 1 } }
		const walkers = () => [{ id: 1, x: 0, z: 0, moving: true, own: true }]
		const drive = (layers: {
			standing(added: readonly (typeof hall)[], removed: readonly (typeof hall)[]): void
			lay(layer: string, changed?: readonly number[], over?: number, seen?: boolean): void
			layArea(area: { x: number; z: number; width: number; depth: number } | 'all'): void
			layCells(cells: readonly number[]): void
			setDetail(amount: number): void
			disturb(layer: string, at: { x: number; z: number }, strength?: number): void
			readonly drawn: number
			readonly empty: boolean
			readonly covered: Uint8Array
			dispose(): void
		}) => {
			layers.standing([hall, { ...hall, id: 6, isBuilding: false }], [])
			const covered = [...layers.covered].reduce((sum, value) => sum + value, 0)
			layers.lay('tracks', [3, 4], 2, true)
			layers.lay('reeds')
			layers.layArea({ x: 2, z: 3, width: 2, depth: 1 })
			layers.layCells([9, 8])
			layers.layArea('all')
			layers.setDetail(0.5)
			layers.disturb('reeds', { x: 4, z: 5 }, 1.5)
			layers.standing([], [hall])
			const result = { covered, drawn: layers.drawn, empty: layers.empty, left: [...layers.covered].reduce((sum, value) => sum + value, 0) }
			layers.dispose()
			return result
		}
		const ours = record()
		const lite = new LiteCellLayers({} as Renderer, terrain, ours.looks as never)
		lite.frame(0.1, { x: 6, z: 7 }, walkers, { x: 1, z: 0, strength: 0, blowing: false })
		const liteResult = drive(lite)
		expect(ours.said).toMatchSnapshot()
		// (the hall's cells: those whose middles are under it; what is no building covers none)
		expect(liteResult).toEqual({ covered: 8, drawn: 21, empty: false, left: 0 })
	})
})
