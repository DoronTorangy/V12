import { constructionFinished, worked as workedEvent } from '#engine/engineEvents'
import { constructionOf, type Cost, footprintOf, type UnitTypeDef } from '#engine/defs'
import { constructionSite, underConstruction } from '#engine/systems/construction'
import { edgeDistance, type Entity, type EntityId, type PlayerId } from '#engine/entity'
import { closestPointOnRect, distToRect, type Rect, type Vec2 } from '#engine/math'
import type { OrderBehavior, OrderInits, OrderStatus } from '#engine/registry'
import { faceTowards, halt, moveTo, moveToEntity, setAnchored, setGhost, walkOn } from '#engine/systems/movement'
import { footprintCell } from '#engine/grid'
import { shortOf, spend } from '#engine/player'
import { startProducing } from '#engine/systems/production'
import { unlocked } from '#engine/tech'
import type { World } from '#engine/world'
import { engineMessage, type MessageRef } from '#engine/messages'
import { moving, deposit } from '../entity'

/** Edge distance from which a worker can work on a building */
const WORK_RANGE = 0.8
/** A builder that cannot get any closer than this because of units in the way starts building anyway */
const CROWDED_RANGE = 3

/**
 * Ground a structure of this type covers when placed at `point`
 *
 * @beta
 */
export function siteOf(def: UnitTypeDef, point: Vec2): Rect & { cellX: number; cellZ: number } {
	const fp = footprintOf(def)
	const cell = footprintCell(point.x, point.z, fp.w, fp.d)
	return { x: cell.x + fp.w / 2, z: cell.z + fp.d / 2, hw: fp.w / 2, hd: fp.d / 2, cellX: cell.x, cellZ: cell.z }
}

/**
 * Why this structure cannot be placed here right now, or undefined when it can. The ground has to be free,
 * then the `canPlace` hook has its say. With `fog`, ground the player has never seen counts as taken too:
 * that is for the player's own preview, which must not give away what is in the dark
 *
 * @beta
 */
export function placementProblem(world: World, def: UnitTypeDef, point: Vec2, player?: PlayerId, fog = false): MessageRef | undefined {
	const fp = footprintOf(def)
	const site = siteOf(def, point)
	if (def.builtOn !== undefined) {
		// over a resource of its kind, one nothing stands on yet: its ground is the resource's
		const source = resourceAt(world, def, point)
		if (!source) return engineMessage('buildOnResource', { resource: def.builtOn })
		if (world.get(source.get(deposit)!.under)?.alive) return engineMessage('cannotBuildThere')
	} else if (!world.grid.canPlace(site.cellX, site.cellZ, fp.w, fp.d)) return engineMessage('cannotBuildThere')
	// what is built is in the way of who walks: where the navigation has no room for it, nothing more is built
	if (def.kind === 'building' && world.nav.obstacleRoom() <= 0) return engineMessage('tooManyBuildings')
	if (fog && player !== undefined) {
		const { team } = world.player(player)
		const explored =
			world.fog.isExplored(team, site.x - site.hw + 0.5, site.z - site.hd + 0.5) &&
			world.fog.isExplored(team, site.x + site.hw - 0.5, site.z - site.hd + 0.5) &&
			world.fog.isExplored(team, site.x - site.hw + 0.5, site.z + site.hd - 0.5) &&
			world.fog.isExplored(team, site.x + site.hw - 0.5, site.z + site.hd - 0.5)
		if (!explored) return engineMessage('cannotBuildThere')
	}
	if (!world.hooks.has('canPlace')) return undefined
	const event = world.hooks.run('canPlace', { def, site, player, cancelled: false })
	return event.cancelled ? (event.reason ?? engineMessage('cannotBuildThere')) : undefined
}

const near: Entity[] = []

/**
 * The resource a building that goes up on one (`UnitTypeDef.builtOn`) would stand on when placed at `point`: one of its
 * kind that covers the very same ground. None where there is none
 *
 * @beta
 */
export function resourceAt(world: World, def: UnitTypeDef, point: Vec2): Entity | undefined {
	if (def.builtOn === undefined) return undefined
	const site = siteOf(def, point)
	for (const other of world.spatial.query(site.x, site.z, Math.max(site.hw, site.hd) + 1, near)) {
		if (!other.alive || other.def.resource?.id !== def.builtOn || !other.cell) continue
		const fp = footprintOf(other.def)
		if (other.cell.x === site.cellX && other.cell.z === site.cellZ && fp.w === site.hw * 2 && fp.d === site.hd * 2) return other
	}
	return undefined
}

/**
 * Which cells of the ground a structure would cover at `point` are in the way, row by row from its corner (`w` across,
 * `d` rows: `siteOf`'s cell first): taken (`free` says no), or not explored (`explored` says no, where it is asked).
 * What a preview draws cell by cell (RV88); `placementProblem` says the whole, the game's own say among it. None for a
 * structure built on a resource, whose ground is the resource's
 *
 * @beta
 */
export function placementCells(
	def: UnitTypeDef,
	point: Vec2,
	free: (cellX: number, cellZ: number) => boolean,
	explored?: (cellX: number, cellZ: number) => boolean
): boolean[] | undefined {
	if (def.builtOn !== undefined) return undefined
	const { w, d } = footprintOf(def)
	const { cellX, cellZ } = siteOf(def, point)
	const blocked: boolean[] = []
	for (let z = cellZ; z < cellZ + d; z++) for (let x = cellX; x < cellX + w; x++) blocked.push(!free(x, z) || (!!explored && !explored(x, z)))
	return blocked
}

/**
 * Whether this structure can be placed here right now, see `placementProblem`
 *
 * @beta
 */
export function canPlaceStructure(world: World, def: UnitTypeDef, point: Vec2, player?: PlayerId, fog = false): boolean {
	return placementProblem(world, def, point, player, fog) === undefined
}

const inside: Entity[] = []

/** Moves units standing on a construction site out of the way */
function clearSite(world: World, site: Rect): void {
	world.spatial.query(site.x, site.z, Math.max(site.hw, site.hd) * 1.5 + 1, inside)
	for (const unit of inside) {
		if (!unit.get(moving) || unit.hidden || unit.flying) continue
		if (distToRect(unit.pos, site) >= unit.def.radius) continue
		const outside = closestPointOnRect(unit.pos, site, unit.def.radius + 0.3)
		const point = world.nav.closestPoint(outside, 6) ?? outside
		world.place(unit, point)
		// teleporting drops the path
		walkOn(world, unit)
	}
}

function workOn(world: World, entity: Entity, building: Entity | undefined, state: WorkState, dt: number): OrderStatus {
	const site = building && underConstruction(building)
	if (!site) return 'done'
	if (edgeDistance(entity, building) > WORK_RANGE) {
		moveToEntity(world, entity, building, WORK_RANGE * 0.5)
		return 'running'
	}
	if (entity.get(moving)!.status === 'moving') halt(world, entity)
	setAnchored(world, entity, true)
	faceTowards(world, entity, building.pos, dt)
	site.builders++
	// a blow of its hammer now and then, for the screen (`worked`), as a repair has
	const hammer = (state.hammer ?? HAMMER_INTERVAL * 0.5) - dt
	if (hammer <= 0) world.events.emit(workedEvent, { worker: entity, target: building })
	state.hammer = hammer <= 0 ? hammer + HAMMER_INTERVAL : hammer
	return 'running'
}

/**
 * What `construct` keeps: the seconds to its builder's next blow of the hammer
 *
 * @beta
 */
export interface WorkState {
	/** Seconds to its next blow, for the screen (`worked`) */
	hammer?: number
}

/**
 * What `build` keeps: whether it walked to the site already, and the building once it is put down
 *
 * @beta
 */
export interface BuildState extends WorkState {
	/** It walked to the site already */
	walked?: boolean
	/** It walks through the others: its walk to the site failed once, held up among them (workers round a mine) */
	ghost?: boolean
	/** The building, once it is put down */
	building?: EntityId
}

/**
 * What `repair` keeps: whether it walked to it already, what of the cost it still owes, the seconds to its next swing
 *
 * @beta
 */
export interface RepairState {
	/** It walked to it already */
	walked?: boolean
	/** What of the cost of the repair it owes still */
	owed?: Cost
	/** Seconds to its next swing */
	hammer?: number
}

/** Whether the ground lets a builder get within work of a site from where it is, its own side of it: units are not asked, and one that flies needs none */
function canWalkTo(world: World, entity: Entity, site: Rect): boolean {
	if (entity.flying) return true
	const way = world.nav.findPath(entity.pos, closestPointOnRect(entity.pos, site, entity.def.radius + 0.15))
	return !!way && distToRect(way[way.length - 1], site) - entity.def.radius <= WORK_RANGE
}

export const buildOrder: OrderBehavior<BuildState, OrderInits['build']> = {
	type: 'build',
	building: (order) => !!order.state.building,
	accepts(world, entity, init) {
		return !!init.point && !!init.unitType && !!entity.def.builds?.includes(init.unitType) && world.registry.units.has(init.unitType)
	},
	update(world, entity, order, dt) {
		const { state } = order
		if (state.building) return workOn(world, entity, world.get(state.building), state, dt)

		const def = world.registry.unit(order.init.unitType!)
		const site = siteOf(def, order.init.point!)
		const m = entity.get(moving)!

		const gap = distToRect(entity.pos, site) - entity.def.radius
		if (gap > WORK_RANGE) {
			if (m.status === 'moving') return 'running'
			// held up right in front of it by units standing on the site: close enough, they get moved aside. Not by a cliff or a wood
			const crowded = state.walked && gap <= CROWDED_RANGE && canWalkTo(world, entity, site)
			if (!crowded) {
				// `arrived` too: a walk stalled near its point counts as there, and here it was not near enough
				if (state.walked && (m.status === 'failed' || m.status === 'arrived')) {
					// held up among others (the workers anchored round a mine): once more, walking through them, as a hauling worker does
					if (!state.ghost) {
						state.ghost = true
						setGhost(world, entity, true)
						moveTo(world, entity, closestPointOnRect(entity.pos, site, entity.def.radius + 0.15), { range: 0.3 })
						return 'running'
					}
					world.message(entity.owner, engineMessage('cannotReachSite'))
					return 'failed'
				}
				state.walked = true
				moveTo(world, entity, closestPointOnRect(entity.pos, site, entity.def.radius + 0.15), { range: 0.3 })
				return 'running'
			}
		}

		if (state.ghost) setGhost(world, entity, false)
		if (!unlocked(world, entity.owner, 'unit', def.id, def.requires)) return 'failed'
		const problem = placementProblem(world, def, order.init.point!, entity.owner)
		if (problem) {
			world.message(entity.owner, problem)
			return 'failed'
		}
		const made = startProducing(world, entity, 'structure', def.id, def.cost, def.buildTime ?? 1)
		if (!made) return 'failed'
		halt(world, entity)
		clearSite(world, site)
		const how = constructionOf(def)
		// what appears at once is whole: no site, no builders
		const building = world.spawn(
			def.id,
			entity.owner,
			order.init.point!,
			how === 'instant' ? {} : { underConstruction: { buildTime: made.time, paid: made.cost } }
		)
		state.building = building.id
		// what is there at once is built as it is put down
		if (how === 'instant') world.events.emit(constructionFinished, building)
		// what goes up on its own, or is there at once, leaves its builder free
		return how === 'builder' ? 'running' : 'done'
	},
	end(world, entity, order) {
		setAnchored(world, entity, false)
		if (order.state.ghost) setGhost(world, entity, false)
	}
}

/** Work on an existing construction site: resuming an abandoned one or helping another builder */
export const constructOrder: OrderBehavior<WorkState, OrderInits['construct']> = {
	type: 'construct',
	accepts(world, entity, init) {
		const target = world.get(init.target)
		return (
			!!entity.def.builds?.length &&
			!!target?.has(constructionSite) &&
			constructionOf(target.def) === 'builder' &&
			world.areAllies(entity.owner, target.owner)
		)
	},
	update(world, entity, order, dt) {
		return workOn(world, entity, world.get(order.init.target), order.state, dt)
	},
	end(world, entity) {
		setAnchored(world, entity, false)
	}
}

/** Mending a building from nothing takes this much longer than building it did */
const REPAIR_TIME = 1.5
/** Seconds between two blows of the hammer */
const HAMMER_INTERVAL = 1

/**
 * Whether a worker of the player could mend it
 *
 * @beta
 */
export function canRepair(world: World, player: number, target: Entity): boolean {
	return target.isBuilding && target.operational && target.health < target.maxHealth && world.areAllies(player, target.owner)
}

/** Mend a damaged building. It is paid for as the work goes on */
export const repairOrder: OrderBehavior<RepairState, OrderInits['repair']> = {
	type: 'repair',
	accepts(world, entity, init) {
		const target = world.get(init.target)
		return !!entity.def.builds?.length && !!entity.get(moving) && !!target && canRepair(world, entity.owner, target)
	},
	update(world, entity, order, dt) {
		const { state } = order
		const target = world.get(order.init.target)
		if (!target || !canRepair(world, entity.owner, target)) return 'done'
		if (edgeDistance(entity, target) > WORK_RANGE) {
			if (entity.get(moving)!.status === 'failed' && state.walked) return 'failed'
			state.walked = true
			moveToEntity(world, entity, target, WORK_RANGE * 0.5)
			return 'running'
		}
		if (entity.get(moving)!.status === 'moving') halt(world, entity)
		setAnchored(world, entity, true)
		faceTowards(world, entity, target.pos, dt)

		const time = (target.def.buildTime ?? 20) * REPAIR_TIME
		const mended = Math.min((target.maxHealth / time) * dt, target.maxHealth - target.health)
		const part = (mended / target.maxHealth) * world.settings.economy.repairCost
		const purse = world.player(entity.owner).resources
		// what is owed adds up until it is a whole coin, log, or whatever the building cost
		const owed: Cost = (state.owed ??= {})
		const due: Cost = {}
		for (const kind in target.def.cost) {
			owed[kind] = (owed[kind] ?? 0) + target.def.cost[kind] * part
			due[kind] = Math.floor(owed[kind])
		}
		const short = shortOf(purse, due)
		if (short) {
			world.message(entity.owner, engineMessage('notEnough', { resource: short }))
			return 'failed'
		}
		spend(world, entity.owner, due, 'repair', target.def.id)
		for (const kind in due) owed[kind] -= due[kind]
		target.health += mended

		state.hammer = (state.hammer ?? HAMMER_INTERVAL * 0.5) - dt
		if (state.hammer <= 0) {
			state.hammer += HAMMER_INTERVAL
			world.events.emit(workedEvent, { worker: entity, target })
		}
		return target.health >= target.maxHealth ? 'done' : 'running'
	},
	end(world, entity) {
		setAnchored(world, entity, false)
	}
}
