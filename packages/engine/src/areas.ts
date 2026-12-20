import { enteredArea as enteredAreaEvent, leftArea as leftAreaEvent } from '#engine/engineEvents'
import { defineComponent } from './components'
import type { Entity } from './entity'
import type { Vec2 } from './math'
import type { System } from './registry'
import type { World } from './world'
import { hypot } from './exactMath'
import type { MapRegion } from './map'

/**
 * Where an area is on the map: a circle, a rectangle by its middle and size, or a polygon by its corners round a middle
 * of its own (`points`, each from `x` and `z`, three or more, in order round it: moving the middle moves it whole)
 *
 * @beta
 */
export type AreaShape =
	| { kind: 'circle'; x: number; z: number; radius: number }
	| { kind: 'rect'; x: number; z: number; width: number; depth: number }
	| { kind: 'polygon'; x: number; z: number; points: Vec2[] }

/**
 * The box round a shape: its least and greatest x and z on the map
 *
 * @beta
 */
export function shapeBounds(shape: AreaShape): { x0: number; z0: number; x1: number; z1: number } {
	if (shape.kind === 'circle')
		return { x0: shape.x - shape.radius, z0: shape.z - shape.radius, x1: shape.x + shape.radius, z1: shape.z + shape.radius }
	if (shape.kind === 'rect')
		return { x0: shape.x - shape.width / 2, z0: shape.z - shape.depth / 2, x1: shape.x + shape.width / 2, z1: shape.z + shape.depth / 2 }
	let x0 = Infinity
	let z0 = Infinity
	let x1 = -Infinity
	let z1 = -Infinity
	for (const point of shape.points) {
		x0 = Math.min(x0, shape.x + point.x)
		z0 = Math.min(z0, shape.z + point.z)
		x1 = Math.max(x1, shape.x + point.x)
		z1 = Math.max(z1, shape.z + point.z)
	}
	return shape.points.length ? { x0, z0, x1, z1 } : { x0: shape.x, z0: shape.z, x1: shape.x, z1: shape.z }
}

/**
 * How much ground a shape covers, in cells
 *
 * @beta
 */
export function shapeArea(shape: AreaShape): number {
	if (shape.kind === 'circle') return Math.PI * shape.radius * shape.radius
	if (shape.kind === 'rect') return shape.width * shape.depth
	let twice = 0
	const { points } = shape
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) twice += points[j].x * points[i].z - points[i].x * points[j].z
	return Math.abs(twice) / 2
}

/**
 * A shape as a circle or a rectangle: a polygon as the rectangle round it. For what draws only those (mist, clouds and
 * weather in a region of the map)
 *
 * @beta
 */
export function shapeAsBox(shape: AreaShape): Exclude<AreaShape, { kind: 'polygon' }> {
	if (shape.kind !== 'polygon') return shape
	const { x0, z0, x1, z1 } = shapeBounds(shape)
	return { kind: 'rect', x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0 }
}

/**
 * A shape moved to stand at a point and sized `scale` times: a prefab's area where the prefab is put
 *
 * @beta
 */
export function shapeAt(shape: AreaShape, at: Vec2, scale = 1): AreaShape {
	if (shape.kind === 'circle') return { kind: 'circle', x: at.x, z: at.z, radius: shape.radius * scale }
	if (shape.kind === 'rect') return { kind: 'rect', x: at.x, z: at.z, width: shape.width * scale, depth: shape.depth * scale }
	return { kind: 'polygon', x: at.x, z: at.z, points: shape.points.map((point) => ({ x: point.x * scale, z: point.z * scale })) }
}

/**
 * Where something of the map is, by a shape of its own or by a region of the map, named: mist, clouds and weather in
 * places (`MapMistArea.shape`). By the region, it is where the region is, moved with it, and is the rules' too
 *
 * @beta
 */
export type AreaRef = AreaShape | { region: string }

/**
 * The shape an `AreaRef` stands for: its own, or the named region's among the map's. Nothing for a region that is
 * not there
 *
 * @beta
 */
export function areaShapeOf(ref: AreaRef, regions: readonly MapRegion[]): AreaShape | undefined {
	if ('region' in ref) return regions.find((region) => region.name === ref.region)?.shape
	return ref
}

/**
 * A named part of the map that the rules watch: who walks into it and out of it (`enteredArea`, `leftArea` events),
 * and who is in it now (`world.areas`). Units count, by where their middle is; buildings, scenery and units inside
 * something do not. Given in `Rules.areas`
 *
 * @beta
 */
export interface AreaDef {
	/** Shared by every game, like other ids: give it a prefix of the game's (`'td.gate'`) */
	id: string
	/** The area's shape in cells, one of the `AreaShape`s */
	shape: AreaShape
}

/**
 * Typed help for writing an area
 *
 * @beta
 */
export const defineArea = (def: AreaDef): AreaDef => def

/**
 * Whether a point is in a shape
 *
 * @beta
 */
export function inShape(shape: AreaShape, point: Vec2): boolean {
	const dx = point.x - shape.x
	const dz = point.z - shape.z
	if (shape.kind === 'circle') return dx * dx + dz * dz <= shape.radius * shape.radius
	if (shape.kind === 'rect') return Math.abs(dx) <= shape.width / 2 && Math.abs(dz) <= shape.depth / 2
	// a polygon: in where a line from the point crosses its edges an odd number of times
	const { points } = shape
	let odd = false
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const a = points[i]
		const b = points[j]
		if (a.z > dz !== b.z > dz && dx < ((b.x - a.x) * (dz - a.z)) / (b.z - a.z) + a.x) odd = !odd
	}
	return odd
}

/**
 * The radius of a circle round the whole shape from its middle (`x`, `z`): what the spatial index is asked for
 *
 * @beta
 */
export function shapeReach(shape: AreaShape): number {
	if (shape.kind === 'circle') return shape.radius
	if (shape.kind === 'rect') return hypot(shape.width, shape.depth) / 2
	let most = 0
	for (const point of shape.points) most = Math.max(most, hypot(point.x, point.z))
	return most
}
const reach = shapeReach

/** Who is in each area, by id: kept in the world, so that a save knows, and nobody walks in twice after loading */
export const inside = defineComponent<Record<string, number[]>>({ id: 'core.areas', default: () => ({}) })
/** Areas added while the game runs (`areas.add`): kept in the world, so that a save has them */
export const added = defineComponent<AreaDef[]>({ id: 'core.areasAdded', default: () => [] })

/**
 * The areas of a world, and who is in them
 *
 * @beta
 */
export class Areas {
	private readonly byId = new Map<string, AreaDef>()
	/** Kept between ticks, not made anew */
	private readonly found: Entity[] = []
	private readonly now = new Set<number>()

	constructor(
		private readonly world: World,
		defs: readonly AreaDef[]
	) {
		for (const def of defs) {
			if (this.byId.has(def.id)) throw new Error(`Area "${def.id}" is there twice`)
			this.byId.set(def.id, def)
		}
	}

	/** The areas of the game, then those added while it runs */
	get all(): Iterable<AreaDef> {
		return [...this.byId.values(), ...this.added()]
	}

	/** How many areas there are: the game's and those added while it runs */
	get size(): number {
		return this.byId.size + this.added().length
	}

	/** Gives the area with the id; throws when there is none */
	get(id: string): AreaDef {
		const def = this.find(id)
		if (!def) throw new Error(`There is no area "${id}"`)
		return def
	}

	/** Whether there is an area of that id */
	has(id: string): boolean {
		return !!this.find(id)
	}

	private find(id: string): AreaDef | undefined {
		return this.byId.get(id) ?? this.added().find((def) => def.id === id)
	}

	private added(): AreaDef[] {
		return this.world.state(added)
	}

	/**
	 * Adds an area while the game runs: a zone a spell leaves, a ring that closes in, a part of the map a quest opens.
	 * Who is in it is found at the end of the tick, and walks in then. One of the same id, added before, is replaced
	 */
	add(def: AreaDef): void {
		if (this.byId.has(def.id)) throw new Error(`Area "${def.id}" is one of the game's: it cannot be added again`)
		const list = this.added()
		const index = list.findIndex((other) => other.id === def.id)
		// a copy: the shape may be moved by adding it again, not by changing what was given
		const copy = { id: def.id, shape: { ...def.shape } }
		if (index >= 0) list[index] = copy
		else list.push(copy)
	}

	/** Takes away an area added while the game runs. Who was in it leaves it (`leftArea`). False when there was none */
	remove(id: string): boolean {
		const list = this.added()
		const index = list.findIndex((def) => def.id === id)
		if (index < 0) return false
		list.splice(index, 1)
		const state = this.world.state(inside)
		for (const entityId of state[id] ?? []) {
			const entity = this.world.get(entityId)
			if (entity?.alive) this.world.events.emit(leftAreaEvent, { area: id, entity })
		}
		delete state[id]
		return true
	}

	/** Whether the entity was in the area when the areas were last looked at: the end of the last tick's movement */
	contains(id: string, entity: Entity): boolean {
		return this.idsIn(id).includes(entity.id)
	}

	/** Who is in the area, as of the last look */
	inside(id: string): Entity[] {
		const result: Entity[] = []
		for (const entityId of this.idsIn(id)) {
			const entity = this.world.get(entityId)
			if (entity) result.push(entity)
		}
		return result
	}

	private idsIn(id: string): number[] {
		this.get(id)
		return this.world.state(inside)[id] ?? []
	}

	/** Looks who is in each area now, and tells who walked in and who walked out. What died in one is just gone */
	update(): void {
		const state = this.world.state(inside)
		// the game's, then those added: no list made of both every tick
		for (const area of this.byId.values()) this.look(area, state)
		for (const area of this.added()) this.look(area, state)
	}

	/** Who is in one area now, against who was */
	private look(area: AreaDef, state: Record<string, number[]>): void {
		const { world, found, now } = this
		const { shape } = area
		now.clear()
		for (const entity of world.spatial.query(shape.x, shape.z, reach(shape), found)) {
			if (entity.def.kind !== 'unit' || !entity.alive || entity.hidden || !inShape(shape, entity.pos)) continue
			now.add(entity.id)
		}
		const before = state[area.id] ?? []
		for (const id of before) {
			if (now.has(id)) continue
			const entity = world.get(id)
			if (entity?.alive) world.events.emit(leftAreaEvent, { area: area.id, entity })
		}
		for (const id of now) {
			if (!before.includes(id)) world.events.emit(enteredAreaEvent, { area: area.id, entity: world.get(id)! })
		}
		if (now.size || before.length) state[area.id] = [...now]
	}
}

/** Watches the areas, after everyone has moved. Does nothing in a game without any */
export const areaSystem: System = {
	name: 'areas',
	phase: 'resolve',
	update(world) {
		if (world.areas.size) world.areas.update()
	}
}
