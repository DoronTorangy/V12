import { chopped, resourcesDeposited } from '#engine/engineEvents'
import { defineComponent } from '#engine/components'
import type { ResourceId } from '#engine/defs'
import { edgeDistance, type Entity, type EntityId, type HarvesterState, type Order, type ResourceState } from '#engine/entity'
import type { GatheringInfo } from '#engine/session/protocol'
import { closestPointOnRect, dist, distSq, type Vec2 } from '#engine/math'
import type { OrderBehavior, OrderInits, OrderStatus } from '#engine/registry'
import { faceTowards, halt, moveTo, moveToEntity, setAnchored, setGhost } from '#engine/systems/movement'
import { earn } from '#engine/player'
import type { World } from '#engine/world'
import { engineMessage, type MessageRef, toMessage } from '#engine/messages'
import { cos, hypot, sin } from '#engine/exactMath'
import { moving, deposit } from '../entity'

/** Edge distance at which a worker can get to work on a resource or hand in what it carries */
const REACH = 0.7
const RESOURCE_SEARCH_RADIUS = 30
/** How close to its spot a worker has to be to start on a tree */
const SPOT_RANGE = 0.45
/** How near a tree's spot a worker whose walk is over has to be to work it: next to it, where someone stands on the spot */
const NEXT_TO_SPOT = 1.3
/** How many trees out of reach an order remembers, not to go for them again */
const OUT_OF_REACH_KEPT = 8
/** Places to wait at a full mine, side by side: workers past that many share them */
const WAITING_PLACES = 5
/** How close to its place a worker waits: on it, nearly, or it would stand in the next one's */
const WAIT_RANGE = 0.15
/** Seconds between two blows of the axe */
const CHOP_INTERVAL = 1

/**
 * The step a worker is at: walking to its resource, gathering, bringing the load home
 *
 * @internal
 */
export type HarvestPhase = 'toResource' | 'gathering' | 'toDropOff'

/**
 * What a worker carries and where it gathers (`UnitTypeDef.harvester`): set as it is spawned (and as its type changes),
 * for a type that gathers. Its owner and their allies are told what it carries (`GatheringInfo`)
 *
 * @beta
 */
export const gathering = defineComponent<HarvesterState, GatheringInfo>({ id: 'core.harvester', // a worker's load, nothing carried yet
	onSpawn: (entity) => {
		if (entity.def.kind === 'unit' && entity.def.harvester) entity.set(gathering, { carrying: 0, kind: null, resource: 0 })
	},
	replicate: 'allies',
	snapshot: (state) => ({ carrying: state.carrying, kind: state.kind }),
	same: (a, b) => a.carrying === b.carrying && a.kind === b.kind })

/**
 * What a worker carries and where it gathers: none for a type that does not gather (`gathering`)
 *
 * @beta
 */
export const harvesterOf = (entity: Entity): HarvesterState | undefined => entity.get(gathering)

/** Whether a building takes in a resource. Any drop-off will do for a worker that has not gathered anything yet */
const accepts = (building: Entity, kind: ResourceId | null | undefined) => {
	const { dropOff } = building.def
	if (!kind) return !!dropOff
	return dropOff === true || (Array.isArray(dropOff) && dropOff.includes(kind))
}

/** Closest building of the player that takes the resource */
export function findDropOff(world: World, entity: Entity, kind: ResourceId | null | undefined = harvesterOf(entity)?.kind): Entity | undefined {
	let best: Entity | undefined
	let bestDistance = Infinity
	for (const other of world.index.ownedBy(entity.owner)) {
		if (!other.operational || !accepts(other, kind)) continue
		const d = distSq(entity.pos, other.pos)
		if (d < bestDistance) {
			bestDistance = d
			best = other
		}
	}
	return best
}

/**
 * Whether a worker may gather from a resource: one of a kind it gathers (`harvester.ids`), and then as the game's
 * `canHarvest` hook says
 *
 * @beta
 */
export function canHarvest(world: World, worker: Entity, source: Entity): boolean {
	return harvestRefusal(world, worker, source) === null
}

/** Why a worker may not gather from a resource (`canHarvest`): null where it may, and undefined where nothing is said */
function harvestRefusal(world: World, worker: Entity, source: Entity): MessageRef | undefined | null {
	const kind = source.def.resource?.id
	const kinds = worker.def.harvester?.ids
	if (!kind || !worker.def.harvester) return undefined
	// a resource someone has built on is theirs alone (`UnitTypeDef.builtOn`)
	const above = world.get(source.get(deposit)?.under)
	const allowed = (!kinds || kinds.includes(kind)) && (!above?.alive || above.owner === worker.owner)
	if (!world.hooks.has('canHarvest')) return allowed ? null : engineMessage('cannotGather', { resource: kind })
	const decided = world.hooks.run('canHarvest', {
		worker,
		source,
		cancelled: !allowed,
		...(!allowed && { reason: engineMessage('cannotGather', { resource: kind }) })
	})
	return decided.cancelled ? (decided.reason ?? engineMessage('cannotGather', { resource: kind })) : null
}
/** Whether another worker fits. Resources that are worked on from outside, like trees, are claimed by whoever is on their way */
const hasRoom = (source: Entity) => source.get(deposit)!.occupants < Math.max(source.def.resource!.slots, 1)

/** Whether a worker can get next to it. Trees inside a forest have to wait for the ones around them to fall */
function reachable(world: World, source: Entity): boolean {
	const cell = source.cell
	const fp = source.def.footprint
	if (!cell || !fp) return true
	for (let i = 0; i < fp.w; i++)
		if (world.grid.occupantAt(cell.x + i, cell.z - 1) === 0 || world.grid.occupantAt(cell.x + i, cell.z + fp.d) === 0) return true
	for (let j = 0; j < fp.d; j++)
		if (world.grid.occupantAt(cell.x - 1, cell.z + j) === 0 || world.grid.occupantAt(cell.x + fp.w, cell.z + j) === 0) return true
	return false
}

/** Where to stand to work on a source from outside: in front of its free side that is closest to the worker */
function workSpot(world: World, entity: Entity, source: Entity): Vec2 {
	const { cell, pos } = source
	const fp = source.def.footprint
	const reach = entity.def.radius + 0.2
	let best: Vec2 | undefined
	let bestDistance = Infinity
	if (cell && fp) {
		const sides = [
			{ x: -1, z: 0, free: world.grid.occupantAt(cell.x - 1, cell.z) === 0 },
			{ x: 1, z: 0, free: world.grid.occupantAt(cell.x + fp.w, cell.z) === 0 },
			{ x: 0, z: -1, free: world.grid.occupantAt(cell.x, cell.z - 1) === 0 },
			{ x: 0, z: 1, free: world.grid.occupantAt(cell.x, cell.z + fp.d) === 0 }
		]
		for (const side of sides) {
			if (!side.free) continue
			const spot = { x: pos.x + side.x * (fp.w / 2 + reach), z: pos.z + side.z * (fp.d / 2 + reach) }
			const distance = distSq(entity.pos, spot)
			if (distance < bestDistance) {
				bestDistance = distance
				best = spot
			}
		}
	}
	best ??= closestPointOnRect(entity.pos, source.rect, reach)
	return world.nav.closestPoint(best, 3) ?? best
}

/** How far `findResource` looks at first. Most of the time the next tree is right there */
const RESOURCE_SEARCH_STEPS = [6, 12]
const nearby: Entity[] = []

/**
 * Closest resource with something left within `radius` of the point, of a kind when one is named.
 * `free` only takes what another worker can still get at. Among equally close ones, the oldest.
 */
export function findResource(
	world: World,
	near: Vec2,
	radius: number,
	kind?: ResourceId,
	free = false,
	worker?: Entity,
	skip?: readonly EntityId[]
): Entity | undefined {
	// look close by first and further only when there is nothing: everything within the distance looked at comes back,
	// so whatever is found within it is the closest there is
	for (const step of RESOURCE_SEARCH_STEPS) {
		if (step >= radius) break
		const found = closestResource(world, near, step, kind, free, worker, skip)
		if (found) return found
	}
	return closestResource(world, near, radius, kind, free, worker, skip)
}

function closestResource(
	world: World,
	near: Vec2,
	radius: number,
	kind: ResourceId | undefined,
	free: boolean,
	worker?: Entity,
	skip?: readonly EntityId[]
): Entity | undefined {
	let best: Entity | undefined
	let bestDistance = radius * radius
	for (const other of world.spatial.query(near.x, near.z, radius, nearby)) {
		if (!other.alive || !other.get(deposit) || other.get(deposit)!.amount <= 0) continue
		if (kind && other.def.resource!.id !== kind) continue
		if (skip?.includes(other.id)) continue
		if (free && !other.def.resource!.entered && (!hasRoom(other) || !reachable(world, other))) continue
		const d = distSq(near, other.pos)
		if (d > bestDistance || (d === bestDistance && best && other.id > best.id)) continue
		// what this worker may gather from, asked last: it can be a game's hook
		if (worker && !canHarvest(world, worker, other)) continue
		if (d < bestDistance || (d === bestDistance && best && other.id < best.id)) {
			bestDistance = d
			best = other
		}
	}
	return best
}

/**
 * What a worker hands in at where it gathers: the building of its owner's that stands on the resource and takes it
 * (`UnitTypeDef.builtOn`, a cursed mine), finished. None for a resource gathered the ordinary way
 */
function gatheringAt(world: World, worker: Entity, source: Entity): Entity | undefined {
	const above = world.get(source.get(deposit)?.under)
	if (!above?.alive || !above.operational || above.owner !== worker.owner) return undefined
	return accepts(above, source.def.resource!.id) ? above : undefined
}

/** Where the `slot`th of `of` workers gathering at a building stands: round its edge, spread out evenly */
function spotAround(world: World, worker: Entity, building: Entity, slot: number, of: number): Vec2 {
	const angle = (slot / Math.max(of, 1)) * Math.PI * 2
	const far = { x: building.pos.x + sin(angle) * 50, z: building.pos.z + cos(angle) * 50 }
	const spot = closestPointOnRect(far, building.rect, worker.def.radius + 0.2)
	return world.nav.closestPoint(spot, 3) ?? spot
}

/** Hands in what a worker carries: cut by upkeep for what has it, then as the game's `beforeDeposit` says */
function dropOff(world: World, entity: Entity): void {
	const harvester = harvesterOf(entity)!
	// what it carries came from somewhere, so it knows what it is
	const kind = harvester.kind!
	// upkeep is taken at the door, from the resources that have it
	const income = world.registry.resource(kind)?.upkeep ? world.settings.economy.upkeep(world, entity.owner).income : 1
	let amount = Math.round(harvester.carrying * income)
	const upkeep = income < 1 ? Math.round(harvester.carrying) - amount : 0
	// what the game makes of it: more from a mine near the keep, nothing in a famine
	if (world.hooks.has('beforeDeposit')) {
		const before = world.hooks.run('beforeDeposit', { worker: entity, player: entity.owner, kind, amount, cancelled: false })
		amount = before.cancelled ? 0 : before.amount
	}
	earn(world.player(entity.owner).resources, kind, amount)
	world.events.emit(resourcesDeposited, { entity, player: entity.owner, kind, amount, ...(upkeep > 0 && { upkeep }) })
	harvester.carrying = 0
}

/**
 * What harvesting keeps through every step of it, and from one load to the next: the kind it gathers and where it last
 * did, the resource it holds a place at (`claimed`, a tree, a place round a building on a resource), the building it
 * gathers at (`inPlace`), the place it walks to and the one it waits at, whether it walked to its place already, the
 * seconds to its next swing (`chop`: the rhythm goes on from one load to the next), the hall it brings its loads to
 *
 * @beta
 */
export interface HarvestKept {
	/** The resource kind the worker gathers, set once it knows what it works */
	kind?: ResourceId
	/** Where the resource it last gathered from stands, to look for the next of its kind near */
	at?: Vec2
	/** The resource whose place at it the worker holds (a tree, or a place round a building on a resource); 0 or unset when none */
	claimed?: EntityId
	/** The building of its owner's that stands on the resource it gathers, where it works round that building; 0 or unset otherwise */
	inPlace?: EntityId
	/** The place it walks to and works from, in front of its tree or round the building */
	spot?: Vec2
	/** The place it waits at, beside a mine or building with no room; cleared once it gets a place */
	waitSpot?: Vec2
	/** Whether it has already set off for its `spot`, so a spot someone stands on is told from one not yet walked to */
	walked?: boolean
	/** The trees it walked to and could not get next to, the last few: not gone for again by this order */
	outOfReach?: EntityId[]
	/** Seconds to its next swing at a tree; the rhythm goes on from one load to the next */
	chop?: number
	/** The building it last brought, or is bringing, its load to; reset to 0 after each hand-in so the closest is chosen again */
	dropOff?: EntityId
}

/**
 * Walking to its resource, and to its place at it (`HarvestState`)
 *
 * @beta
 */
export interface HarvestToResource extends HarvestKept {
	/** The step this state is in, `'toResource'` */
	phase: 'toResource'
}

/**
 * At work (`HarvestState`): the seconds of it left, and what it works (`working`) or is inside of (a mine's, `inside`)
 *
 * @beta
 */
export interface HarvestGathering extends HarvestKept {
	/** The step this state is in, `'gathering'` */
	phase: 'gathering'
	/** Seconds of work left before the load is taken */
	timer: number
	/** The resource it works from outside, like a tree */
	working?: EntityId
	/** The mine it is inside of, hidden, while it works there */
	inside?: EntityId
}

/**
 * Bringing the load home (`HarvestState`): whether it is its last, the resource used up
 *
 * @beta
 */
export interface HarvestToDropOff extends HarvestKept {
	/** The step this state is in, `'toDropOff'` */
	phase: 'toDropOff'
	/** Whether this is the last load, the resource used up: the order is done once it is handed in */
	last?: boolean
}

/**
 * What `harvest` and `return` keep in their orders: the step it is at, with what that step keeps beside what every
 * step does (`HarvestKept`). A step's own fields stay in the order as it goes on to the next (a save has them as they
 * were), and are read only in their step
 *
 * @beta
 */
export type HarvestState = HarvestToResource | HarvestGathering | HarvestToDropOff

/** The fields a step has of its own, beside its phase and what every step keeps */
type OwnOf<P extends HarvestPhase> = Omit<Extract<HarvestState, { phase: P }>, 'phase' | keyof HarvestKept>

/** On to the next step, with what it starts with: in the order, where its fields were */
function goOn<P extends HarvestPhase>(state: HarvestState, phase: P, own: OwnOf<P>): void {
	Object.assign(state, own)
	state.phase = phase
}

/** Gives up the tree the worker had for itself */
function release(world: World, state: HarvestKept): void {
	const claimed = world.entities.get(state.claimed ?? 0)
	state.claimed = 0
	const resource = claimed?.get(deposit)
	if (resource) resource.occupants = Math.max(resource.occupants - 1, 0)
}

/**
 * Where a worker waits for a mine with no room: next to its edge on the side of the town hall, a place each (by the
 * worker's id: the one in front of the hall, then one side, then the other), so that waiting workers stand side by side
 */
function waitingSpot(world: World, entity: Entity, mine: Entity): Vec2 {
	const margin = entity.def.radius + 0.2
	const towards = findDropOff(world, entity)?.pos ?? entity.pos
	const front = closestPointOnRect(towards, mine.rect, margin)
	const slot = entity.id % WAITING_PLACES
	const along = (slot % 2 ? 1 : -1) * Math.ceil(slot / 2) * (entity.def.radius * 2 + 0.15)
	const outX = front.x - mine.pos.x
	const outZ = front.z - mine.pos.z
	const length = hypot(outX, outZ) || 1
	// along the edge, and back onto it where that goes round a corner
	return closestPointOnRect({ x: front.x - (outZ / length) * along, z: front.z + (outX / length) * along }, mine.rect, margin)
}

/** Into a mine: out of sight, a place in it taken */
function enter(world: World, entity: Entity, state: HarvestToResource, resource: ResourceState): void {
	state.waitSpot = undefined
	resource.occupants++
	world.setHidden(entity, true)
}

function leave(world: World, entity: Entity, state: HarvestGathering): void {
	const mine = world.entities.get(state.inside ?? 0)
	state.inside = 0
	const resource = mine?.get(deposit)
	if (resource) resource.occupants = Math.max(resource.occupants - 1, 0)

	// come out on the side facing the town hall
	const towards = findDropOff(world, entity)?.pos ?? entity.pos
	const exit = mine ? closestPointOnRect(towards, mine.rect, entity.def.radius + 0.2) : entity.pos
	world.setHidden(entity, false, exit)
}

/** Stops where it stands, if it was on its way */
function stop(world: World, entity: Entity): void {
	if (entity.get(moving)!.status === 'moving') halt(world, entity)
}

/** Walks to a spot to wait at, and waits there: what a worker does for a place that has no room */
function wait(world: World, entity: Entity, spot: Vec2): void {
	if (dist(entity.pos, spot) > WAIT_RANGE) {
		if (entity.get(moving)!.status !== 'moving') moveTo(world, entity, spot, { range: WAIT_RANGE * 0.5 })
	} else stop(world, entity)
}

/**
 * To the spot in front of a tree and nowhere else, or workers on neighbouring trees end up in each other: still on its
 * way (`true`), or there, or next to it where someone stands on it (`false`)
 */
function walkingToSpot(world: World, entity: Entity, state: HarvestKept, spot: Vec2): boolean {
	const away = dist(entity.pos, spot)
	if (away <= SPOT_RANGE) return false
	if (entity.get(moving)!.status === 'moving') return true
	// someone is standing there: next to it will do
	if (state.walked && away < NEXT_TO_SPOT) return false
	state.walked = true
	moveTo(world, entity, spot, { range: SPOT_RANGE * 0.6 })
	return true
}

/** At work from here on: in the way like anyone else (it is on the road that workers pass through each other) */
function setToWork(world: World, entity: Entity): void {
	stop(world, entity)
	setGhost(world, entity, false)
	setAnchored(world, entity, true)
}

/**
 * A worker at a resource its owner's building stands on (`UnitTypeDef.builtOn`): a place round the building, as many
 * as it has room for (`gatherers`), waited for in line beside it when they are all taken; then to work
 */
function gatherInPlace(world: World, entity: Entity, state: HarvestToResource, source: Entity, resource: ResourceState, at: Entity): OrderStatus {
	const most = at.def.gatherers ?? 5
	if (state.claimed !== source.id) {
		release(world, state)
		if (resource.occupants >= most) {
			wait(world, entity, (state.waitSpot ??= waitingSpot(world, entity, at)))
			return 'running'
		}
		state.waitSpot = undefined
		state.spot = spotAround(world, entity, at, resource.occupants, most)
		resource.occupants++
		state.claimed = source.id
		state.walked = false
	}
	state.inPlace = at.id
	if (walkingToSpot(world, entity, state, state.spot!)) return 'running'
	setToWork(world, entity)
	faceTowards(world, entity, at.pos, 1)
	const working = source.id
	harvesterOf(entity)!.resource = source.id
	goOn(state, 'gathering', { working, timer: source.def.resource!.gatherTime ?? entity.def.harvester!.gatherTime })
	return 'running'
}

/** Walking to the resource and to its place at it, then to work; on to the next of its kind where it is used up */
function toResource(world: World, entity: Entity, order: Order<HarvestState>, state: HarvestToResource, harvester: HarvesterState): OrderStatus {
	const source = world.get(order.init.target)
	const resource = source?.get(deposit)
	if (!source || !resource || resource.amount <= 0) {
		release(world, state)
		// used up: on to the next one of the same kind
		const kind = state.kind ?? source?.def.resource?.id
		const near = state.at ?? source?.pos ?? entity.pos
		const next =
			findResource(world, near, RESOURCE_SEARCH_RADIUS, kind, true, entity) ?? findResource(world, near, RESOURCE_SEARCH_RADIUS, kind, false, entity)
		if (next) {
			order.init.target = next.id
			return 'running'
		}
		if (harvester.carrying > 0) {
			goOn(state, 'toDropOff', { last: true })
			return 'running'
		}
		return 'done'
	}
	const def = source.def.resource!
	const gatherTime = def.gatherTime ?? entity.def.harvester!.gatherTime
	state.kind = def.id
	// every tick of every worker on its way: the point it has, written over
	const where = (state.at ??= { x: 0, z: 0 })
	where.x = source.pos.x
	where.z = source.pos.z
	// gathered where its owner's building stands on it: from round it, handed in on the spot
	const at = gatheringAt(world, entity, source)
	if (at) return gatherInPlace(world, entity, state, source, resource, at)
	state.inPlace = 0
	// a place round a building that has gone is given up
	if (def.entered && state.claimed) release(world, state)
	if (!def.entered) {
		if (state.claimed !== source.id) {
			// a tree each: whoever finds theirs taken goes for the next one
			release(world, state)
			if (!hasRoom(source)) {
				const next = findResource(world, source.pos, RESOURCE_SEARCH_RADIUS, def.id, true, entity)
				if (next) {
					order.init.target = next.id
					return 'running'
				}
			}
			resource.occupants++
			state.claimed = source.id
			state.spot = workSpot(world, entity, source)
			state.walked = false
		}
		// the walk over, the tree not reached, and nobody else at it to wait behind: it cannot be got to from here (behind
		// a cliff, deep in the wood). The nearest other one to where it stands, those it gave up on left out; nothing of
		// the kind within reach, it stops
		const walk = entity.get(moving)!
		if (
			state.walked &&
			resource.occupants <= 1 &&
			walk.status !== 'moving' &&
			walk.goalEntity === 0 &&
			dist(walk.goal, state.spot!) < 0.01 &&
			dist(entity.pos, state.spot!) >= NEXT_TO_SPOT
		) {
			release(world, state)
			const skipped = (state.outOfReach ??= [])
			skipped.push(source.id)
			if (skipped.length > OUT_OF_REACH_KEPT) skipped.shift()
			const next = findResource(world, entity.pos, RESOURCE_SEARCH_RADIUS, def.id, true, entity, skipped)
			if (next) {
				order.init.target = next.id
				return 'running'
			}
			if (harvester.carrying > 0) {
				goOn(state, 'toDropOff', { last: true })
				return 'running'
			}
			return 'done'
		}
		if (walkingToSpot(world, entity, state, state.spot!)) return 'running'
		// trees and the like are worked on from next to them
		setToWork(world, entity)
		const working = source.id
		harvester.resource = source.id
		goOn(state, 'gathering', { working, timer: gatherTime })
		return 'running'
	}
	if (edgeDistance(entity, source) > REACH) {
		moveToEntity(world, entity, source, REACH - 0.2)
		return 'running'
	}
	if (resource.occupants >= def.slots) {
		// busy, wait in line: beside the others, not on top of them. Workers pass through each other on the road,
		// so nothing would push them apart, and the screen would draw them all in one place
		wait(world, entity, (state.waitSpot ??= waitingSpot(world, entity, source)))
		return 'running'
	}
	enter(world, entity, state, resource)
	harvester.resource = source.id
	goOn(state, 'gathering', { inside: source.id, timer: gatherTime })
	return 'running'
}

/** At work: a swing now and then, a load once the time is up; then home with it, or back for more */
function gather(world: World, entity: Entity, state: HarvestGathering, harvester: HarvesterState, dt: number): OrderStatus {
	const source = world.get(state.inside || state.working)
	if (source && !state.inside && !state.inPlace) {
		faceTowards(world, entity, source.pos, dt)
		// every blow can be seen and heard
		state.chop = (state.chop ?? CHOP_INTERVAL * 0.5) - dt
		if (state.chop <= 0) {
			state.chop += CHOP_INTERVAL
			world.events.emit(chopped, { worker: entity, source })
		}
	}
	state.timer -= dt
	const resource = source?.get(deposit)
	if (resource && state.timer > 0) return 'running'
	if (source && resource) {
		const kind = source.def.resource!.id
		// a load of one thing: what was carried of the other is dropped
		if (harvester.kind !== kind) harvester.carrying = 0
		const amount = Math.min(entity.def.harvester!.capacity - harvester.carrying, resource.amount)
		resource.amount -= amount
		harvester.carrying += amount
		harvester.kind = kind
	}
	// at a building on the resource: handed in where it stands, and on to the next load
	const at = state.inPlace && source ? gatheringAt(world, entity, source) : undefined
	if (at && harvester.carrying > 0) dropOff(world, entity)
	if (state.inside) leave(world, entity, state)
	else if (!at) {
		setAnchored(world, entity, false)
		setGhost(world, entity, true)
	}
	state.working = 0
	if (source && resource && resource.amount <= 0) world.kill(source, undefined, false, 'depleted')
	if (harvester.carrying > 0) goOn(state, 'toDropOff', {})
	else goOn(state, 'toResource', {})
	return 'running'
}

/** Home with the load, to the nearest hall that takes it; then back for more, or done where it was the last */
function toDropOff(world: World, entity: Entity, state: HarvestToDropOff, harvester: HarvesterState): OrderStatus {
	let hall = world.get(state.dropOff)
	if (!hall?.operational || !accepts(hall, harvester.kind)) {
		hall = findDropOff(world, entity)
		state.dropOff = hall?.id ?? 0
	}
	if (!hall) {
		world.message(entity.owner, engineMessage('nowhereToReturn', { resource: harvester.kind ?? '' }))
		return 'failed'
	}
	if (edgeDistance(entity, hall) > REACH) {
		moveToEntity(world, entity, hall, REACH - 0.2)
		return 'running'
	}
	dropOff(world, entity)
	// the closest place to hand in may be another one next time
	state.dropOff = 0
	if (state.last) return 'done'
	goOn(state, 'toResource', {})
	return 'running'
}

function update(world: World, entity: Entity, order: Order<HarvestState>, dt: number): OrderStatus {
	const { state } = order
	const harvester = harvesterOf(entity)!
	switch (state.phase) {
		case 'toResource':
			return toResource(world, entity, order, state, harvester)
		case 'gathering':
			return gather(world, entity, state, harvester, dt)
		case 'toDropOff':
			return toDropOff(world, entity, state, harvester)
	}
}

function end(world: World, entity: Entity, order: Order<HarvestState>): void {
	const { state } = order
	release(world, state)
	// inside a mine only while at work there
	if (state.phase === 'gathering' && state.inside) leave(world, entity, state)
	setAnchored(world, entity, false)
	setGhost(world, entity, false)
}

/** Gather from a resource, bring it home, repeat */
export const harvestOrder: OrderBehavior<HarvestState, OrderInits['harvest']> = {
	type: 'harvest',
	accepts(world, entity, init) {
		const source = world.get(init.target)
		if (!entity.has(gathering) || !source?.get(deposit)) return false
		const refusal = harvestRefusal(world, entity, source)
		if (refusal === null) return true
		// told why, where the game says
		if (refusal) world.message(entity.owner, toMessage(refusal))
		return false
	},
	start(world, entity, order) {
		const harvester = harvesterOf(entity)
		const kind = world.get(order.init.target)?.def.resource?.id
		// full hands are emptied first. A full load of something else is handed in rather than thrown away
		const full = harvester!.carrying >= entity.def.harvester!.capacity
		order.state.phase = full ? 'toDropOff' : 'toResource'
		order.state.kind = kind
		setGhost(world, entity, true)
	},
	update,
	end
}

/** Hand in what the worker carries, then go back to gathering */
export const returnOrder: OrderBehavior<HarvestState, OrderInits['return']> = {
	type: 'return',
	accepts: (_world, entity) => (harvesterOf(entity)?.carrying ?? 0) > 0,
	start(world, entity, order) {
		order.init.target ??= harvesterOf(entity)!.resource
		order.state.phase = 'toDropOff'
		setGhost(world, entity, true)
	},
	update,
	end
}
