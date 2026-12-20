import { defineComponent, defineHook, type Entity, type GamePack, type PlayerId, stance, stancesPack, type World } from '@v12-engine/engine'

/*
 * Orders (`book-one.md` §5, `campaign.md` I.5, I.8): the engine's stances (`stancesPack`: aggressive, defensive, hold
 * fire, no attack, each a button of the unit's), and a standing order of a player's over them: hold fire, for every
 * unit of theirs and every one that comes after, until it is lifted (`holdFire`). Under it a unit fires back at whoever
 * hits it and no more. The restraint it shows is counted: every second, every unit of the player's holding its fire with
 * an enemy within its reach (`restraintOf`), for what a mission or the Ledger makes of it
 */

/** A player's standing orders, and the restraint counted */
export interface StandingOrders {
	holdFire: PlayerId[]
	restraint: Record<number, number>
}

export const standingOrders = defineComponent<StandingOrders>({ id: 'warden.standingOrders', default: () => ({ holdFire: [], restraint: {} }) })

/** The stance of hold fire, as the engine names it */
export const HOLD_FIRE = 'holdFire'

const stateOf = (world: World) => world.state(standingOrders)

/** Whether a player's units hold their fire by standing order */
export const holdsFire = (world: World, player: PlayerId) => stateOf(world).holdFire.includes(player)

/** The restraint a player's units showed: unit-seconds of holding fire with an enemy in reach */
export const restraintOf = (world: World, player: PlayerId) => stateOf(world).restraint[player] ?? 0

/** Whether a unit is one a standing order is for: a unit of the player's that fights */
const fights = (entity: Entity) => entity.alive && entity.def.kind === 'unit' && (entity.def.attacks?.length ?? 0) > 0

/** Puts a player's units under a standing order to hold their fire, or lifts it: every one now, and every one that comes */
export function holdFire(world: World, player: PlayerId, on: boolean): void {
	const state = stateOf(world)
	const holding = state.holdFire.filter((each) => each !== player)
	world.setState(standingOrders, { ...state, holdFire: on ? [...holding, player] : holding })
	for (const entity of world.index.ownedBy(player)) {
		if (!fights(entity)) continue
		if (on) entity.set(stance, HOLD_FIRE)
		else if (entity.get(stance) === HOLD_FIRE) entity.remove(stance)
	}
}

/** A unit that comes into being under a standing order holds its fire too */
const underOrders = defineHook({
	hook: 'spawn',
	id: 'warden.underOrders',
	run(world, entity) {
		if (fights(entity) && holdsFire(world, entity.owner)) entity.set(stance, HOLD_FIRE)
	}
})

/** Every second: the restraint of every unit holding its fire with an enemy within its reach */
const restraintSystem = {
	name: 'warden.restraint',
	phase: 'cleanup' as const,
	every: 30,
	update(world: World) {
		const { holdFire: players } = stateOf(world)
		if (!players.length) return
		const restraint = { ...stateOf(world).restraint }
		for (const player of players) {
			for (const entity of world.index.ownedBy(player)) {
				if (!fights(entity) || entity.get(stance) !== HOLD_FIRE) continue
				const near = world.spatial.query(entity.pos.x, entity.pos.z, 8, [])
				if (near.some((other) => other.alive && world.areEnemies(player, other.owner))) restraint[player] = (restraint[player] ?? 0) + 1
			}
		}
		world.setState(standingOrders, { ...stateOf(world), restraint })
	}
}

/** Orders, as packs of the rules: the engine's stances, and the standing order over them */
export function withOrders(): GamePack[] {
	return [stancesPack(), { id: 'warden.orders', components: [standingOrders], hooks: [underOrders], systems: [restraintSystem] }]
}
