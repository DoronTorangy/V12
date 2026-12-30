/**
 * What is under the pointer with no renderer (`lite/picking`'s `ScreenPick` on a `PickIndex` and `CameraMaths`), over
 * a world of units by their bodies (posed boxes and capsules), buildings by their triangles and in front of units,
 * trees by their foot through their holes, what stands beside the ground point, the hidden passed over: the entity
 * under every point of a grid of the view from several cameras, the ground and the items there, the points put on the
 * screen and the corners of the view, the entities in a box of the view and the candidates of a selection box, each
 * pinned (snapshots) where it was checked against the old client's `ScreenSpace` on Babylon over the same world; a
 * posed unit's body picked as a ray box by box says; then the rules of a pick, case by case
 */
import { Rng, Terrain } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import type { CinematicPose } from '#client/client/RtsCamera'
import { CameraMaths, RtsCamera } from '#client/lite/camera/index'
import { rayHitsBox } from '#client/client/pickBox'
import { box as boxShape, type KitShape, torus } from '#client/lite/kit/shapes'
import { mat4, Quat, Vec3 } from '#client/lite/maths/index'
import { type PickEntity, PickIndex, type PickWorld, ScreenPick } from '#client/lite/picking/index'

const WIDTH = 800
const HEIGHT = 600
const SIZE = 64

const made: (() => void)[] = []
afterEach(() => {
	for (const dispose of made.splice(0)) dispose()
})

interface Stub extends PickEntity {
	mine: boolean
	own?: { shared: boolean }
	/** How it is drawn: what the pick is told of it */
	height: number
	box?: { min: { x: number; y: number; z: number }; max: { x: number; y: number; z: number } }
	foot?: { radius: number; top: number }
}

function canvasOf(): HTMLCanvasElement {
	const canvas = document.createElement('canvas')
	Object.defineProperty(canvas, 'clientWidth', { value: WIDTH })
	Object.defineProperty(canvas, 'clientHeight', { value: HEIGHT })
	canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: WIDTH, height: HEIGHT, right: WIDTH, bottom: HEIGHT }) as DOMRect
	document.body.append(canvas)
	made.push(() => canvas.remove())
	return canvas
}

/** The box around a mesh's own points */
function boxOf(positions: ArrayLike<number>) {
	const min = { x: Infinity, y: Infinity, z: Infinity }
	const max = { x: -Infinity, y: -Infinity, z: -Infinity }
	for (let i = 0; i < positions.length; i += 3) {
		min.x = Math.min(min.x, positions[i])
		min.y = Math.min(min.y, positions[i + 1])
		min.z = Math.min(min.z, positions[i + 2])
		max.x = Math.max(max.x, positions[i])
		max.y = Math.max(max.y, positions[i + 1])
		max.z = Math.max(max.z, positions[i + 2])
	}
	return { min, max }
}

/** A shape of the kit stood where a node of the same place, turns and size would stand it */
function standing(shape: KitShape, x: number, y: number, z: number, turn = Quat.Identity(), scale: [number, number, number] = [1, 1, 1]) {
	const matrix = new Float32Array(16)
	mat4.composeAt(new Vec3(scale[0], scale[1], scale[2]), turn, new Vec3(x, y, z), matrix, 0)
	return { matrix, positions: shape.positions, indices: shape.indices }
}

/**
 * A world of units, buildings, trees and items about the middle of a map of hills, written into a `PickIndex` for
 * `ScreenPick`, with a camera over it
 */
function world() {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = Math.sin(x * 0.4) * 0.8 + Math.cos(z * 0.3)
	const terrain = new Terrain(SIZE, SIZE, heights)
	const lite = new RtsCamera(canvasOf(), terrain, {})
	made.push(() => lite.dispose())
	const rng = new Rng(17)
	const index = new PickIndex()
	const entities = new Map<number, Stub>()
	const items: { id: number; x: number; z: number }[] = []
	const about = () => 32 + (rng.next() - 0.5) * 30
	const ground = (x: number, z: number) => terrain.heightAt(x, z)
	let ids = 0
	const add = (stub: Partial<Stub> & { pos: { x: number; z: number } }): Stub => {
		const entity: Stub = {
			id: ++ids,
			hidden: false,
			isUnit: false,
			isBuilding: false,
			mine: false,
			height: 2,
			def: { radius: 0.5 } as Stub['def'],
			...stub
		}
		entities.set(entity.id, entity)
		return entity
	}
	/** A mesh of an entity's, in the index */
	const draw = (mesh: ReturnType<typeof standing>, entity: Stub) => {
		index.set('entity', entity.id, { matrix: mesh.matrix, box: boxOf(mesh.positions), mesh: { positions: mesh.positions, indices: mesh.indices } })
	}

	// units: some drawn posed (a box about them, leaning), some with no model yet (a capsule), some flying, some hidden
	for (let i = 0; i < 40; i++) {
		const pos = { x: about(), z: about() }
		const unit = add({
			pos,
			isUnit: true,
			mine: i % 3 !== 0,
			hidden: i % 13 === 0,
			height: 1.5 + rng.next() * 2,
			def: { radius: 0.4 + rng.next() * 0.6 } as Stub['def']
		})
		if (i % 17 === 5) unit.own = { shared: true }
		if (i % 4 !== 0) {
			const floor = ground(pos.x, pos.z)
			const lean = rng.next() - 0.5
			unit.box = {
				min: { x: pos.x - unit.def.radius + lean, y: floor, z: pos.z - unit.def.radius },
				max: { x: pos.x + unit.def.radius + lean, y: floor + unit.height, z: pos.z + unit.def.radius }
			}
		}
		// a few with triangles of their own where they were made: taken only for the ones not drawn posed
		if (i % 5 === 0) {
			draw(standing(boxShape({ width: 1.2, height: 3, depth: 1.2 }), pos.x + 1.5, ground(pos.x, pos.z) + 1.5, pos.z), unit)
		}
	}
	// buildings: boxes turned and stretched, some of them the player's, one hidden
	for (let i = 0; i < 14; i++) {
		const pos = { x: about(), z: about() }
		const building = add({
			pos,
			isBuilding: true,
			mine: i % 2 === 0,
			hidden: i === 9,
			height: 3,
			def: { radius: 1.5, footprint: { w: 3, d: 2 } } as Stub['def']
		})
		const shape = boxShape({ width: 3, height: 3 + rng.next() * 3, depth: 2 })
		const turn = Quat.RotationYawPitchRoll(rng.next() * 6, 0, 0)
		const scale: [number, number, number] = [0.8 + rng.next() * 0.6, 1, 0.8 + rng.next() * 0.6]
		// (the hidden one's mesh is not drawn: the index is not told of it)
		if (building.hidden) continue
		draw(standing(shape, pos.x, ground(pos.x, pos.z) + 1.5, pos.z, turn, scale), building)
	}
	// trees: a ring of leaves high up with a hole through it, and a foot under it
	for (let i = 0; i < 16; i++) {
		const pos = { x: about(), z: about() }
		const tree = add({
			pos,
			hidden: i === 3,
			height: 4,
			foot: { radius: 1 + rng.next(), top: 3 + rng.next() * 2 },
			def: { radius: 0.3 } as Stub['def']
		})
		if (!tree.hidden) draw(standing(torus({ diameter: 2.4, thickness: 0.5, tessellation: 8 }), pos.x, ground(pos.x, pos.z) + 3, pos.z), tree)
		index.setFoot(tree.id, { x: pos.x, z: pos.z, floor: ground(pos.x, pos.z), ...tree.foot! })
	}
	// items: small boxes on the ground, some too small to hit but by the ground beside them
	for (let i = 0; i < 12; i++) {
		const item = { id: 500 + i, x: about(), z: about() }
		items.push(item)
		if (i % 3 === 0) continue
		const mesh = standing(boxShape({ size: 0.6 }), item.x, ground(item.x, item.z) + 0.3, item.z)
		index.set('item', item.id, { matrix: mesh.matrix, box: boxOf(mesh.positions), mesh: { positions: mesh.positions, indices: mesh.indices } })
	}

	const spanOf = (id: number) => ({ bottom: id % 7 === 0 ? 1 : 0, top: (id % 7 === 0 ? 1 : 0) + entities.get(id)!.height })
	const drawnBox = (id: number) => entities.get(id)?.box
	const middleOf = (id: number) => entities.get(id)!.height * 0.4
	const mayCommand = (entity: { id: number }) => entities.get(entity.id)!.mine || !!entities.get(entity.id)!.own?.shared

	// ours
	const maths = new CameraMaths()
	const pick = new ScreenPick<Stub>(index, maths, terrain, {
		entities: () => entities.values(),
		get: (id) => entities.get(id),
		items: () => items,
		mayCommand,
		spanOf,
		drawnBox,
		middleOf
	})
	/** The camera at a pose, the pick told the frame is a new one */
	const look = (pose: CinematicPose) => {
		lite.held = true
		// (no cut: the snapshots are of a camera whose height goes smoothly over the ground)
		lite.setPose(pose, false)
		lite.update(1 / 60)
		maths.update(lite.view, WIDTH, HEIGHT)
	}
	return { pick, look, entities, items, index, rng, lite, terrain }
}

const POSES: CinematicPose[] = [
	{ x: 32, z: 32, distance: 32, yaw: 0, pitch: (56 * Math.PI) / 180 },
	{ x: 28, z: 36, distance: 18, yaw: 0.9, pitch: 0.6 },
	{ x: 36, z: 30, distance: 44, yaw: -2.4, pitch: 1.1 },
	{ x: 32, z: 32, distance: 26, yaw: 3.6, pitch: 0.35, fov: 50, roll: 0.2 }
]

describe('what is under the pointer', () => {
	it('is the entity the client’s was at every point of the view, from every camera', () => {
		const { pick, look, entities } = world()
		const by = { unit: 0, building: 0, tree: 0, none: 0 }
		for (const pose of POSES) {
			look(pose)
			const grid: number[] = []
			for (let y = 6; y < HEIGHT; y += 12)
				for (let x = 6; x < WIDTH; x += 12) {
					const ours = pick.entityAt(x, y)
					grid.push(ours?.id ?? 0)
					const found = ours && entities.get(ours.id)!
					by[!found ? 'none' : found.isUnit ? 'unit' : found.isBuilding ? 'building' : 'tree']++
					expect(found?.hidden ?? false).toBe(false)
				}
			expect(grid.join(' ')).toMatchSnapshot()
		}
		// every way of picking was asked: plenty of each under the pointer
		expect(by.unit).toBeGreaterThan(300)
		expect(by.building).toBeGreaterThan(300)
		expect(by.tree).toBeGreaterThan(100)
		expect(by.none).toBeGreaterThan(1000)
	})

	it('finds the ground and the items the client’s did, and puts points on the screen where they are', () => {
		const { pick, look, items, entities, terrain } = world()
		let found = 0
		const r = (value: number, digits = 1) => Math.round(value * 10 ** digits) / 10 ** digits
		for (const pose of POSES) {
			look(pose)
			const grounds: (number | null)[] = []
			const under: number[] = []
			for (let y = 10; y < HEIGHT; y += 20)
				for (let x = 10; x < WIDTH; x += 20) {
					const ours = pick.groundAt(x, y)
					grounds.push(ours && r(ours.x), ours && r(ours.z))
					// the ground under the pointer is on the screen where the pointer is
					if (ours) {
						const back = pick.project(ours.x, terrain.heightAt(ours.x, ours.z), ours.z)
						if (back) expect(Math.hypot(back.x - x, back.y - y)).toBeLessThan(1)
					}
					const item = pick.itemAt(x, y)
					under.push(item ?? 0)
					if (item !== undefined) found++
				}
			const projected: (number | null)[] = []
			for (const entity of entities.values()) {
				const ours = pick.project(entity.pos.x, 1, entity.pos.z)
				projected.push(ours && r(ours.x), ours && r(ours.y))
				const out = { x: -1, y: -1 }
				expect(pick.projectTo(entity.pos.x, 1, entity.pos.z, out)).toBe(ours !== null)
				if (ours) expect(out).toEqual(ours)
			}
			// straight at each item: by its box where it has one, by the ground beside it where it has none
			const straight: (number | null)[] = []
			for (const item of items) {
				const at = pick.project(item.x, terrain.heightAt(item.x, item.z) + 0.3, item.z)
				straight.push(at ? (pick.itemAt(at.x, at.y) ?? 0) : null)
			}
			const corners = pick.viewCorners({ x: pose.x, z: pose.z }).map((corner) => [r(corner.x), r(corner.z)])
			expect({ grounds, under, projected, straight, corners }).toMatchSnapshot()
		}
		expect(found).toBeGreaterThan(20)
	})

	it('holds the entities the client’s did in a box of the view, and offers the same ones to a selection box', () => {
		const { pick, look, rng } = world()
		let some = 0
		let buildings = 0
		for (const pose of POSES) {
			look(pose)
			const held: number[][] = []
			for (let i = 0; i < 150; i++) {
				// boxes of every size, a click's and the whole view's among them
				const width = i % 10 === 0 ? 2 : rng.next() * 400
				const height = i % 10 === 0 ? 2 : rng.next() * 300
				const rect =
					i === 1
						? { x: 0, y: 0, width: WIDTH, height: HEIGHT }
						: { x: rng.next() * (WIDTH - width), y: rng.next() * (HEIGHT - height), width, height }
				for (const filter of [() => true, (entity: { isUnit: boolean }) => entity.isUnit, (entity: { id: number }) => entity.id % 2 === 0])
					held.push(pick.entitiesInRect(rect, filter).map((entity) => entity.id))
				const offered = pick.boxCandidates(rect)
				held.push(offered.map((entity) => entity.id))
				if (offered.length) some++
				// the player's units, or with none of them in it the player's buildings: never both
				if (offered.some((entity) => entity.isUnit))
					expect(offered.every((entity) => entity.isUnit && (entity.mine || entity.own?.shared))).toBe(true)
				else if (offered.length) {
					expect(offered.every((entity) => entity.isBuilding && entity.mine)).toBe(true)
					buildings++
				}
			}
			expect(held.map((ids) => ids.join(',')).join(' ')).toMatchSnapshot()
		}
		expect(some).toBeGreaterThan(200)
		expect(buildings).toBeGreaterThan(0)
	})
})

/** A camera over flat ground and what is put under it */
function flat(
	entities: (Partial<PickEntity> & { id: number; pos: { x: number; z: number } } & { box?: Stub['box'] })[],
	more: Partial<PickWorld> = {}
) {
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)))
	const lite = new RtsCamera(canvasOf(), terrain, {})
	made.push(() => lite.dispose())
	lite.lookAt({ x: 32, z: 32 })
	lite.update(1 / 60)
	const maths = new CameraMaths().update(lite.view, WIDTH, HEIGHT)
	const index = new PickIndex()
	const all = new Map(
		entities.map((entity) => [
			entity.id,
			{ hidden: false, isUnit: false, isBuilding: false, def: { radius: 0.5 }, ...entity } as PickEntity & { box?: Stub['box'] }
		])
	)
	const pick = new ScreenPick(index, maths, terrain, {
		entities: () => all.values(),
		get: (id) => all.get(id),
		items: () => [],
		mayCommand: () => true,
		spanOf: () => ({ bottom: 0, top: 2 }),
		drawnBox: (id) => all.get(id)?.box,
		middleOf: () => 1,
		...more
	})
	const at = (x: number, y: number, z: number) => maths.project(x, y, z)!
	return { pick, index, at, all }
}
const cube = (x: number, y: number, z: number, half: number) => {
	const positions = new Float32Array([-1, -1, -1, 1, -1, -1, 1, 1, -1, -1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, 1, -1, 1, 1].map((v) => v * half))
	const indices = [0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2]
	return {
		matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1],
		box: { min: { x: -half, y: -half, z: -half }, max: { x: half, y: half, z: half } },
		mesh: { positions, indices }
	}
}

describe('the rules of a pick, case by case', () => {
	it('takes the unit nearest the camera of two under the pointer, by its head as by its feet', () => {
		// the camera looks north from the south: the one further south is in front
		const { pick, at } = flat([
			{ id: 1, pos: { x: 32, z: 33 }, isUnit: true },
			{ id: 2, pos: { x: 32, z: 32 }, isUnit: true }
		])
		const head = at(32, 1.9, 32)
		expect(pick.entityAt(head.x, head.y)?.id).toBe(2)
		// the feet of the one behind show through the body of the one in front: the one in front
		const feet = at(32, 0.1, 33)
		expect(pick.entityAt(feet.x, feet.y)?.id).toBe(2)
		// its head is over the other's
		const over = at(32, 1.9, 33)
		expect(pick.entityAt(over.x, over.y)?.id).toBe(1)
		const beside = at(40, 0, 32)
		expect(pick.entityAt(beside.x, beside.y)).toBeUndefined()
	})

	it('takes a building in front of a unit by its triangles, and the unit in front of a building', () => {
		const { pick, index, at } = flat([
			{ id: 1, pos: { x: 32, z: 32 }, isUnit: true },
			{ id: 2, pos: { x: 32, z: 30.5 }, isBuilding: true },
			{ id: 3, pos: { x: 32, z: 36 }, isBuilding: true }
		])
		// a wall south of the unit, between it and the camera, as high as it hides the unit's feet
		index.set('entity', 2, cube(32, 1, 30.5, 1))
		const feet = at(32, 0.2, 32)
		expect(pick.entityAt(feet.x, feet.y)?.id).toBe(2)
		// its head shows over the wall
		const head = at(32, 1.9, 32)
		expect(pick.entityAt(head.x, head.y)?.id).toBe(1)
		// the wall gone: the unit by its feet; a building behind it does not take the click
		index.remove('entity', 2)
		index.set('entity', 3, cube(32, 3, 36, 3))
		expect(pick.entityAt(feet.x, feet.y)?.id).toBe(1)
		const roof = at(32, 5.5, 36)
		expect(pick.entityAt(roof.x, roof.y)?.id).toBe(3)
	})

	it('does not take a unit drawn posed where only its triangles as it was made are, and takes one with no posed box there', () => {
		const posed = flat([{ id: 1, pos: { x: 32, z: 32 }, isUnit: true, box: { min: { x: 31.5, y: 0, z: 31.5 }, max: { x: 32.5, y: 2, z: 32.5 } } }])
		// its triangles stand where it was made, five cells aside
		posed.index.set('entity', 1, cube(37, 1, 32, 1))
		const made1 = posed.at(37, 1, 32)
		expect(posed.pick.entityAt(made1.x, made1.y)).toBeUndefined()
		const drawn = posed.at(32, 1, 32)
		expect(posed.pick.entityAt(drawn.x, drawn.y)?.id).toBe(1)
		const plain = flat([{ id: 1, pos: { x: 32, z: 32 }, isUnit: true }])
		plain.index.set('entity', 1, cube(37, 1, 32, 1))
		expect(plain.pick.entityAt(made1.x, made1.y)?.id).toBe(1)
	})

	it('takes a tree by its foot through its leaves, before the ground and not past it, then what stands beside the ground point', () => {
		const { pick, index, at, all } = flat([
			{ id: 1, pos: { x: 32, z: 32 } },
			{ id: 2, pos: { x: 40, z: 32 }, def: { radius: 0.5 } as PickEntity['def'] }
		])
		index.setFoot(1, { x: 32, z: 32, floor: 0, radius: 2, top: 4 })
		// through the middle of its crown, where no triangle is
		const crown = at(32, 3.5, 32)
		expect(pick.entityAt(crown.x, crown.y)?.id).toBe(1)
		// the air beside the crown, outside the square inside its box: the ground behind
		const air = at(34, 3.9, 32)
		expect(pick.entityAt(air.x, air.y)).toBeUndefined()
		// hidden: passed over
		all.get(1)!.hidden = true
		expect(pick.entityAt(crown.x, crown.y)).toBeUndefined()
		// a click on the ground a quarter of a cell from a small thing's edge takes it; half a cell does not
		const near = at(40.7, 0, 32)
		expect(pick.entityAt(near.x, near.y)?.id).toBe(2)
		const far = at(41.1, 0, 32)
		expect(pick.entityAt(far.x, far.y)).toBeUndefined()
		all.get(2)!.hidden = true
		expect(pick.entityAt(near.x, near.y)).toBeUndefined()
	})
})

describe('units in the index by the boxes they are drawn in, turned as they stand', () => {
	const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

	it('finds on every posed unit’s body the unit a ray box by box finds, from every camera, with nothing said of the units from outside', () => {
		const { look, entities, index, items, terrain, lite } = world()
		// every unit drawn posed in the index by its box (as its view writes it: here along the world's axes, as the
		// client's drawn box is), the others by their capsules' boxes
		for (const entity of entities.values()) {
			if (!entity.isUnit) continue
			const floor = terrain.heightAt(entity.pos.x, entity.pos.z)
			const lift = entity.id % 7 === 0 ? 1 : 0
			const box = entity.box ?? {
				min: { x: entity.pos.x - entity.def.radius, y: floor + lift, z: entity.pos.z - entity.def.radius },
				max: { x: entity.pos.x + entity.def.radius, y: floor + lift + entity.height, z: entity.pos.z + entity.def.radius }
			}
			index.set('unit', entity.id, { matrix: IDENTITY, box })
			if (entity.hidden) index.hide('unit', entity.id)
		}
		const maths = new CameraMaths()
		// (no `spanOf`, no `drawnBox`: the index has the units)
		const pick = new ScreenPick<Stub>(index, maths, terrain, {
			entities: () => entities.values(),
			get: (id) => entities.get(id),
			items: () => items,
			mayCommand: () => true,
			middleOf: (id) => entities.get(id)!.height * 0.4
		})
		let bodies = 0
		const point = { x: 0, y: 0 }
		for (const pose of POSES) {
			look(pose)
			maths.update(lite.view, WIDTH, HEIGHT)
			// on the body of each posed unit: its middle, and a third of the way to each of its sides
			for (const entity of entities.values()) {
				if (!entity.isUnit || entity.hidden || !entity.box) continue
				const { min, max } = entity.box
				for (const [fx, fy, fz] of [
					[0.5, 0.5, 0.5],
					[0.35, 0.5, 0.5],
					[0.65, 0.5, 0.5],
					[0.5, 0.3, 0.5],
					[0.5, 0.7, 0.5]
				]) {
					if (!maths.projectTo(min.x + (max.x - min.x) * fx, min.y + (max.y - min.y) * fy, min.z + (max.z - min.z) * fz, point)) continue
					if (point.x < 0 || point.y < 0 || point.x >= WIDTH || point.y >= HEIGHT) continue
					const ours = pick.entityAt(point.x, point.y)
					bodies++
					// a unit, or what stands in front of it by its triangles: never nothing on a body
					expect(ours).toBeDefined()
					// ours is the unit whose box the ray goes into first, tried here box by box, or
					// what is no unit and is hit by its triangles before that
					const ray = maths.rayTo(point.x, point.y, { origin: { x: 0, y: 0, z: 0 }, direction: { x: 0, y: 0, z: 1 } })
					let first: Stub | undefined
					let nearest = Infinity
					for (const each of entities.values()) {
						if (!each.isUnit || each.hidden) continue
						const floor = terrain.heightAt(each.pos.x, each.pos.z)
						const lift = each.id % 7 === 0 ? 1 : 0
						const box = each.box ?? {
							min: { x: each.pos.x - each.def.radius, y: floor + lift, z: each.pos.z - each.def.radius },
							max: { x: each.pos.x + each.def.radius, y: floor + lift + each.height, z: each.pos.z + each.def.radius }
						}
						const along = rayHitsBox(
							ray.origin.x,
							ray.origin.y,
							ray.origin.z,
							ray.direction.x,
							ray.direction.y,
							ray.direction.z,
							box.min.x,
							box.min.y,
							box.min.z,
							box.max.x,
							box.max.y,
							box.max.z
						)
						if (along !== undefined && along < nearest) {
							nearest = along
							first = each
						}
					}
					const front = index.rayHit(ray, { kinds: ['entity'] })
					const building = front && entities.get(front.id)
					const expected = building && !building.isUnit && !building.hidden && front.distance < nearest ? building : first
					expect(ours?.id).toBe(expected?.id)
				}
			}
		}
		expect(bodies).toBeGreaterThan(300)
	}, 60_000)

	it('takes a unit by the box it is drawn in, not the box along the world’s axes round it', () => {
		const { pick, index, at, all } = flat([{ id: 1, pos: { x: 32, z: 32 }, isUnit: true }])
		// a long thin body lying across the view's diagonal: turned an eighth round y
		const c = Math.SQRT1_2
		index.set('unit', 1, {
			matrix: [c, 0, -c, 0, 0, 1, 0, 0, c, 0, c, 0, 32, 0, 32, 1],
			box: { min: { x: -3, y: 0, z: -0.3 }, max: { x: 3, y: 0.6, z: 0.3 } }
		})
		const along = at(32 + 2 * c, 0.3, 32 - 2 * c)
		expect(pick.entityAt(along.x, along.y)?.id).toBe(1)
		const middle = at(32, 0.3, 32)
		expect(pick.entityAt(middle.x, middle.y)?.id).toBe(1)
		// a corner of the box along the axes that the body is nowhere near
		const corner = at(32 + 1.9, 0.3, 32 + 1.9)
		expect(pick.entityAt(corner.x, corner.y)).toBeUndefined()
		// moved: found where it stands now, and not where it stood
		index.move('unit', 1, [c, 0, -c, 0, 0, 1, 0, 0, c, 0, c, 0, 40, 0, 32, 1])
		all.get(1)!.pos = { x: 40, z: 32 }
		expect(pick.entityAt(middle.x, middle.y)).toBeUndefined()
		const moved = at(40, 0.3, 32)
		expect(pick.entityAt(moved.x, moved.y)?.id).toBe(1)
	})

	it('takes the unit the ray goes into first, a building in front of it by its triangles, and passes over the hidden', () => {
		const { pick, index, at, all } = flat([
			{ id: 1, pos: { x: 32, z: 33 }, isUnit: true },
			{ id: 2, pos: { x: 32, z: 32 }, isUnit: true },
			{ id: 3, pos: { x: 32, z: 30.5 }, isBuilding: true }
		])
		const body = (x: number, z: number) => ({
			matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1],
			box: { min: { x: -0.5, y: 0, z: -0.5 }, max: { x: 0.5, y: 2, z: 0.5 } }
		})
		index.set('unit', 1, body(32, 33))
		index.set('unit', 2, body(32, 32))
		// the camera looks north from the south: the one further south is in front
		const feet = at(32, 0.1, 33)
		expect(pick.entityAt(feet.x, feet.y)?.id).toBe(2)
		const over = at(32, 1.9, 33)
		expect(pick.entityAt(over.x, over.y)?.id).toBe(1)
		// the one in front hidden: the one behind it
		all.get(2)!.hidden = true
		expect(pick.entityAt(feet.x, feet.y)?.id).toBe(1)
		all.get(2)!.hidden = false
		// a wall between it and the camera, as high as it hides its feet
		index.set('entity', 3, cube(32, 1, 30.5, 1))
		const low = at(32, 0.2, 32)
		expect(pick.entityAt(low.x, low.y)?.id).toBe(3)
		const head = at(32, 1.9, 32)
		expect(pick.entityAt(head.x, head.y)?.id).toBe(2)
	})

	it('goes through what is seen through to the unit behind it, and to nothing where there is none', () => {
		for (const indexed of [false, true]) {
			const through = new Set<number>()
			const { pick, index, at } = flat(
				[
					{ id: 1, pos: { x: 32, z: 32 }, isUnit: true },
					{ id: 2, pos: { x: 32, z: 30.5 } }
				],
				{ seenThrough: (id) => through.has(id) }
			)
			if (indexed)
				index.set('unit', 1, {
					matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 32, 0, 32, 1],
					box: { min: { x: -0.5, y: 0, z: -0.5 }, max: { x: 0.5, y: 2, z: 0.5 } }
				})
			index.set('entity', 2, cube(32, 1, 30.5, 1))
			const feet = at(32, 0.2, 32)
			expect(pick.entityAt(feet.x, feet.y)?.id).toBe(2)
			through.add(2)
			expect(pick.entityAt(feet.x, feet.y)?.id).toBe(1)
			// where nobody stands behind it, it is still what is under the pointer
			const side = at(32.9, 0.2, 29.5)
			expect(pick.entityAt(side.x, side.y)?.id).toBe(2)
		}
	})

	it('finds nothing the player does not know of yet, by its triangles or beside it', () => {
		const unknown = new Set([2])
		const { pick, index, at } = flat([{ id: 2, pos: { x: 32, z: 32 } }], { unknown: (entity) => unknown.has(entity.id) })
		index.set('entity', 2, cube(32, 1, 32, 1))
		const middle = at(32, 1, 31)
		const beside = at(32.7, 0, 32)
		expect([pick.entityAt(middle.x, middle.y), pick.entityAt(beside.x, beside.y)]).toEqual([undefined, undefined])
		unknown.clear()
		expect(pick.entityAt(middle.x, middle.y)?.id).toBe(2)
	})

	it('holds a unit in a box of the view by the corners of its own box', () => {
		const { pick, index, at } = flat([{ id: 1, pos: { x: 32, z: 32 }, isUnit: true }])
		index.set('unit', 1, {
			matrix: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 32, 0, 32, 1],
			box: { min: { x: -0.5, y: 0, z: -0.5 }, max: { x: 0.5, y: 3, z: 0.5 } }
		})
		const head = at(32, 2.9, 32)
		// a box round its head alone takes it; one beside it does not
		expect(pick.entitiesInRect({ x: head.x - 4, y: head.y - 4, width: 8, height: 8 }, () => true).map((entity) => entity.id)).toEqual([1])
		expect(pick.entitiesInRect({ x: head.x + 80, y: head.y - 4, width: 8, height: 8 }, () => true)).toEqual([])
		const corners = new Float32Array(24)
		expect(index.corners('unit', 1, corners)).toBe(true)
		expect([corners[21], corners[22], corners[23]]).toEqual([32.5, 3, 32.5])
		index.hide('unit', 1)
		expect(index.corners('unit', 1, corners)).toBe(false)
	})
})
