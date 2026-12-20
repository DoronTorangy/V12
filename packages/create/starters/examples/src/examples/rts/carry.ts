/**
 * What carries others (`UnitTypeDef.transport`): a ship on the water, a zeppelin in the air, a tower soldiers go into.
 * Units of its side get in when told to (a right-click on it: the `board` order), are out of the world while inside, and
 * get out on the land nearest it (the `unload` order, the card's Unload button). What a ship or a zeppelin carries dies
 * with it; what a building holds comes out when it falls. The examples' cards send `carry`, as a player's clicks would
 */
import { defineCommand, defineComponent, type Entity, oneOf, type UnitTypeDef, type Vec2, type World } from '@v12-engine/engine'
import { UNIT } from '../common/units'
import { ownedOf } from './base'

/** The transports' ids */
export const CARRY = { ship: 'rtsTransportShip', zeppelin: 'rtsZeppelin', tower: 'rtsGarrisonTower' } as const

/** Who rides: the shared units that walk */
const riders: readonly string[] = [UNIT.footman, UNIT.archer, UNIT.mage, UNIT.knight]

/** A transport ship: it goes on deep water and nowhere else (`naval`), and takes eight on board */
export const ship: UnitTypeDef = {
	id: CARRY.ship,
	name: 'Transport Ship',
	kind: 'unit',
	radius: 1.6,
	naval: true,
	transport: { capacity: 8, takes: (unit) => riders.includes(unit.id) },
	stats: { health: 900, armor: 10, moveSpeed: 4.5 },
	sight: 11,
	// a ship comes about slowly
	turnRate: 2.2
}

/** A zeppelin: it flies (`flying`), over cliffs and water alike, and takes eight up with it */
export const zeppelin: UnitTypeDef = {
	id: CARRY.zeppelin,
	name: 'Zeppelin',
	kind: 'unit',
	radius: 1.5,
	flying: true,
	transport: { capacity: 8, takes: (unit) => riders.includes(unit.id) },
	stats: { health: 600, armor: 5, moveSpeed: 4.2 },
	sight: 12,
	turnRate: 1.8
}

/**
 * A tower soldiers go into: four of them, out of reach inside. It shoots only while someone is in it, and each one
 * inside adds 12 to its arrows (`transport.armed`)
 */
export const garrisonTower: UnitTypeDef = {
	id: CARRY.tower,
	name: 'Garrison Tower',
	kind: 'building',
	radius: 1,
	footprint: { w: 2, d: 2 },
	transport: { capacity: 4, takes: (unit) => riders.includes(unit.id), armed: 12 },
	stats: { health: 1800, attackDamage: 4, attackSpeed: 1.1, attackRange: 9, armor: 30 },
	sight: 13,
	attacks: [{ damagePoint: 0.3, acquisitionRange: 9, projectileSpeed: 26, targets: ['ground', 'air'] }]
}

export const carryUnits: UnitTypeDef[] = [ship, zeppelin, garrisonTower]

/**
 * Where an example's transport goes, kept in the world (a component of its state) as each example lays itself out:
 * where it waits for its passengers, where it goes across to, and where it lets them out over there
 */
export interface Route {
	/** Where it waits by the passengers' side: on the water by the near bank, in the air over them */
	moor: Vec2
	/** Where it goes across to */
	across: Vec2
	/** Where it lets them out on the far side */
	land: Vec2
}

export const route = defineComponent<Route>({
	id: 'rts.route',
	default: () => ({ moor: { x: 0, z: 0 }, across: { x: 0, z: 0 }, land: { x: 0, z: 0 } })
})

/** The player's transport: their ship, zeppelin or tower */
export const transportOf = (world: World, player: number): Entity | undefined =>
	ownedOf(world, player).find((each) => each.def.transport && !each.hidden)

/** The player's units that could get in: what walks and is not inside already */
export const ridersOf = (world: World, player: number): Entity[] =>
	ownedOf(world, player).filter((each) => !each.hidden && riders.includes(each.def.id))

/**
 * What the cards send: everyone gets in (`board`), the transport goes across or back (`move`), lets them out on the
 * far side (`unload` at a point: it goes there first) or where it is, or it is sunk (killed, and its passengers with it)
 */
export const carry = defineCommand('rts.carry', { step: oneOf('board', 'across', 'unload', 'back', 'sink') }, (world, player, { step }) => {
	const transport = transportOf(world, player)
	if (!transport) return
	const { across, land, moor } = world.state(route)
	const order = (entities: Entity[], init: Record<string, unknown>) =>
		world.issue({ type: 'order', player, entities: entities.map((each) => each.id), order: init as never })
	if (step === 'board') order(ridersOf(world, player), { type: 'board', target: transport.id })
	else if (step === 'across') order([transport], { type: 'move', point: across })
	else if (step === 'back') order([transport], { type: 'move', point: moor })
	else if (step === 'unload') order([transport], transport.isStructure ? { type: 'unload' } : { type: 'unload', point: land })
	else world.kill(transport)
})
