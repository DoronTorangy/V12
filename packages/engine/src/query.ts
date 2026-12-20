/**
 * Asking the world for what is in it by what it is (`world.query`): around a point or a unit, in an area, of whom, of
 * which type, kind and layer, what it carries and how hurt it is, what a player sees, or code; sorted and cut to a few.
 * What a game's code, an ability of its own and a trigger ask; an effect's `where` and `pick` ask the same of what it reaches
 */
import { unitMatches } from './abilities/chance'
import { layerOf } from './abilities/buffs'
import type { EntityKind, Layer, TargetOrder, UnitCondition } from './defs'
import { distanceToEdge, type Entity, type PlayerId } from './entity'
import type { Vec2 } from './math'
import type { World } from './world'

/**
 * What a query of the world asks (`world.query`): each part it says must hold. What a `UnitCondition` says too (a buff,
 * health under a share, a hero, tags, enemy or ally of `of`)
 *
 * @beta
 */
export interface WorldQuery extends UnitCondition {
	/** Around this point or unit: within `radius` of it, and what `nearest` and `farthest` sort by */
	near?: Vec2 | Entity
	/** How far from `near` (to the edge of each, as an effect's radius reaches). Anywhere when left out */
	radius?: number
	/** Only what is inside this area (`defineArea`, a region of the map) */
	area?: string
	/** Whose eyes `is` (enemy or ally) looks with: the owner of `near`, where that is a unit, when left out */
	of?: PlayerId
	/** Only what these players own */
	owner?: PlayerId | readonly PlayerId[]
	/** Only these unit types, by id */
	type?: string | readonly string[]
	/** Only these kinds of things (unit, building, resource…). Everything when left out */
	kinds?: readonly EntityKind[]
	/** Only what is there: on the ground or in the air. Both when left out */
	layers?: readonly Layer[]
	/** Only what this player's team sees now (fog, invisibility) */
	visibleTo?: PlayerId
	/** Not these: the caster, the one already hit */
	except?: Entity | readonly Entity[]
	/** The dead as well (`true`), or the dead alone (`'only'`). The living alone when left out */
	dead?: boolean | 'only'
	/** What is out of the world for now as well (a worker in a mine, a unit in a transport). Left out when left out */
	hidden?: boolean
	/** Code that says yes or no of each, after the rest: anything the parts above do not say */
	where?: (entity: Entity, world: World) => boolean
	/** The order to give them in (`TargetOrder`), or a comparison. In the order they came into the world when left out */
	sort?: TargetOrder | ((a: Entity, b: Entity) => number)
	/** At most this many, the first of the order */
	limit?: number
}

/** Where a query or a pick measures from */
const pointOf = (near: Vec2 | Entity): Vec2 => ('pos' in near ? near.pos : near)

const isEntity = (near: Vec2 | Entity | undefined): near is Entity => !!near && 'pos' in near

const share = (entity: Entity): number => (entity.maxHealth > 0 ? entity.health / entity.maxHealth : 0)

/**
 * Sorts what was found in an order (`TargetOrder`), in place, and gives it: ties by who came into the world first, so
 * the same on every machine. `nearest` and `farthest` need the point they measure from
 *
 * @beta
 */
export function sortTargets(world: World, found: Entity[], order: TargetOrder | ((a: Entity, b: Entity) => number), from?: Vec2): Entity[] {
	if (typeof order === 'function') return found.sort((a, b) => order(a, b) || a.id - b.id)
	if (order === 'random') {
		found.sort((a, b) => a.id - b.id)
		for (let i = found.length - 1; i > 0; i--) {
			const j = world.rng.int(0, i)
			const swap = found[i]
			found[i] = found[j]
			found[j] = swap
		}
		return found
	}
	if (order === 'nearest' || order === 'farthest') {
		if (!from) throw new Error(`Sorting by "${order}" needs a point to measure from (near)`)
		const distance = new Map(found.map((entity) => [entity, distanceToEdge(from, entity)]))
		const sign = order === 'nearest' ? 1 : -1
		return found.sort((a, b) => sign * (distance.get(a)! - distance.get(b)!) || a.id - b.id)
	}
	const by: (entity: Entity) => number = order === 'lowestHealth' || order === 'highestHealth' ? (entity) => entity.health : share
	const sign = order === 'lowestHealth' || order === 'lowestHealthShare' ? 1 : -1
	return found.sort((a, b) => sign * (by(a) - by(b)) || a.id - b.id)
}

/** What a query starts from: the fewest it can, the rest asked of each */
function source(world: World, query: WorldQuery, from: Vec2 | undefined): Iterable<Entity> {
	// a copy: code a query asks may itself ask what is near, which writes into the same list
	if (from && query.radius !== undefined) return [...world.spatial.query(from.x, from.z, query.radius)]
	if (query.area !== undefined) return world.areas.inside(query.area)
	if (typeof query.owner === 'number') return world.index.ownedBy(query.owner)
	return world.entities.values()
}

/**
 * What in the world is all a query asks (`WorldQuery`), in its order, as many as it says: a new list. Throws for a
 * query that asks `is` with no player to ask it of, or sorts by distance with no `near`
 *
 * @beta
 */
export function queryWorld(world: World, query: WorldQuery = {}): Entity[] {
	const from = query.near ? pointOf(query.near) : undefined
	const of = query.of ?? (isEntity(query.near) ? query.near.owner : undefined)
	if (query.is !== undefined && of === undefined) throw new Error(`A query that asks is: "${query.is}" needs a player to ask it of (of, or a unit as near)`)
	const owners = query.owner === undefined ? undefined : typeof query.owner === 'number' ? [query.owner] : query.owner
	const types = query.type === undefined ? undefined : typeof query.type === 'string' ? [query.type] : query.type
	const except = query.except === undefined ? undefined : 'pos' in query.except ? [query.except] : query.except
	const team = query.visibleTo !== undefined ? world.player(query.visibleTo).team : undefined
	const radius = query.radius
	const found: Entity[] = []
	for (const entity of source(world, query, from)) {
		if (query.dead === 'only' ? entity.alive : !query.dead && !entity.alive) continue
		if (entity.hidden && !query.hidden) continue
		if (from && radius !== undefined && distanceToEdge(from, entity) > radius) continue
		if (owners && !owners.includes(entity.owner)) continue
		if (types && !types.includes(entity.def.id)) continue
		if (query.kinds && !query.kinds.includes(entity.def.kind)) continue
		if (query.layers && !query.layers.includes(layerOf(world, entity))) continue
		if (query.area !== undefined && from && radius !== undefined && !world.areas.contains(query.area, entity)) continue
		if (except && except.includes(entity)) continue
		if (team !== undefined && !world.isVisibleTo(entity, team)) continue
		if (!unitMatches(world, query, entity, of)) continue
		if (query.where && !query.where(entity, world)) continue
		found.push(entity)
	}
	if (query.sort !== undefined) sortTargets(world, found, query.sort, from)
	else found.sort((a, b) => a.id - b.id)
	if (query.limit !== undefined) found.length = Math.min(found.length, Math.max(0, Math.floor(query.limit)))
	return found
}
