/** Bits every helper of a mission needs: where a name of the map is, orders for a few units at once, how far two are from each other */
import { areaShapeOf, type Entity, exactMath, type IssuedCommand, shapeBounds, type Vec2, type World } from '@v12-engine/engine'

/** A place, or a name on the map: of a unit or a building, of a point, or of a region (its middle) */
export type Place = Vec2 | string

export function placeOf(world: World, place: Place): Vec2 {
	if (typeof place !== 'string') return { x: place.x, z: place.z }
	const named = world.named(place)
	if (named) return { x: named.pos.x, z: named.pos.z }
	const shape = areaShapeOf({ region: place }, world.map.regions)
	if (shape) {
		const { x0, z0, x1, z1 } = shapeBounds(shape)
		return { x: (x0 + x1) / 2, z: (z0 + z1) / 2 }
	}
	const { x, z } = world.map.point(place)
	return { x, z }
}

export const away = (a: Vec2, b: Vec2): number => exactMath.hypot(a.x - b.x, a.z - b.z)

type Told = Extract<IssuedCommand, { type: 'order' }>['order']
/** Gives units of one player an order, as that player would (after what they are doing, with `queue`) */
export function order(world: World, units: readonly Entity[], told: Told, queue = false): void {
	const alive = units.filter((unit) => unit.alive)
	if (alive.length) world.issue({ type: 'order', player: alive[0].owner, entities: alive.map(({ id }) => id), order: told, ...(queue && { queue }) })
}

/** Someone who can be seen, hurt and led about: not a building, not a stone */
export const isSomeone = (unit: Entity) => unit.alive && unit.isUnit && !unit.def.invulnerable && !unit.def.ignored
