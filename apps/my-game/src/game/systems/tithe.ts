import { defineComponent, defineEvent, defineListener, entityDied, type Entity, type GamePack, pay, type World } from '@v12-engine/engine'
import { MSG, PLAYER, RES, UNIT } from '../../ids'

/*
 * The tithe (`book-two.md` §6, the Compact's second line): a season clock a mission starts (`startTithe`: II.1 every
 * eight minutes, two seasons; II.7 one cart). At each season a cart comes out at the player's Granary loaded with a share
 * of their Grain (a tenth; the Ledger's harder ask a seventh), taken from them, and is theirs to walk to the ford's
 * `stone`. Delivered: `tithePaid` grows and Harrow's steward thanks the Reach; the cart lost on the way: the Compact's
 * grievance (`titheMissed`)
 */

export interface TitheState {
	/** Seconds between seasons; 0 when no tithe runs */
	every: number
	/** When the next season comes, in the world's seconds */
	next: number
	/** How many seasons are left to come */
	left: number
	/** The share of the Grain a cart takes */
	share: number
	paid: number
	missed: number
	/** The carts on the road, with what each carries */
	carts: { id: number; load: number }[]
}

export const titheState = defineComponent<TitheState>({ id: 'warden.tithe', default: () => ({ every: 0, next: 0, left: 0, share: 0.1, paid: 0, missed: 0, carts: [] }) })

export const titheCart = defineEvent<{ cart: number; load: number }>({ id: 'warden.titheCart', replicate: 'everyone' })
export const tithePaid = defineEvent<{ cart: number; load: number; paid: number }>({ id: 'warden.tithePaid', replicate: 'everyone' })
export const titheMissed = defineEvent<{ cart: number; missed: number }>({ id: 'warden.titheMissed', replicate: 'everyone' })

/** How near the stone a cart must come to be delivered */
export const STONE_REACH = 3

const stateOf = (world: World) => world.state(titheState)

/** The tithe so far: carts paid and missed */
export const titheOf = (world: World) => ({ paid: stateOf(world).paid, missed: stateOf(world).missed })

/** Starts the season clock: a cart every so many seconds, so many seasons, a share of the Grain each */
export function startTithe(
	world: World,
	{ every, seasons, share = 0.1, first = every }: { every: number; seasons: number; share?: number; first?: number }
): void {
	world.setState(titheState, { ...stateOf(world), every, next: world.time + first, left: seasons, share })
}

/** A season come: the cart out at the Granary with the share taken from the player's Grain */
export function sendCart(world: World): Entity | undefined {
	const state = stateOf(world)
	const granary = [...world.index.ownedBy(PLAYER)].find((each) => each.alive && each.def.id === UNIT.granary && !each.hidden)
	if (!granary) return undefined
	const purse = world.player(PLAYER).resources
	const load = Math.floor((purse[RES.grain] ?? 0) * state.share)
	pay(purse, { [RES.grain]: load })
	const cart = world.spawn(UNIT.cart, PLAYER, { x: granary.pos.x + 3, z: granary.pos.z + 3 })
	world.setState(titheState, { ...stateOf(world), carts: [...stateOf(world).carts, { id: cart.id, load }] })
	world.events.emit(titheCart, { cart: cart.id, load })
	world.hint(PLAYER, MSG['b2.fences.hint.tithe'], { seconds: 8 })
	return cart
}

/** Twice a second: a season come, a cart at the stone */
const titheSystem = {
	name: 'warden.tithe',
	phase: 'cleanup' as const,
	every: 15,
	update(world: World) {
		const state = stateOf(world)
		if (state.every > 0 && state.left > 0 && world.time >= state.next) {
			world.setState(titheState, { ...state, left: state.left - 1, next: state.next + state.every })
			sendCart(world)
		}
		if (!world.map.has('stone')) return
		const stone = world.map.point('stone')
		for (const { id, load } of stateOf(world).carts) {
			const cart = world.get(id)
			if (!cart?.alive || Math.hypot(cart.pos.x - stone.x, cart.pos.z - stone.z) > STONE_REACH) continue
			const now = stateOf(world)
			world.setState(titheState, { ...now, paid: now.paid + 1, carts: now.carts.filter((each) => each.id !== id) })
			world.events.emit(tithePaid, { cart: id, load, paid: now.paid + 1 })
			world.hint(PLAYER, MSG['b2.fences.tithe.1'], { seconds: 6 })
			world.kill(cart, undefined, false, 'removed')
		}
	}
}

/** A cart lost on the road: the tithe missed */
const cartLost = defineListener({
	id: 'warden.cartLost',
	event: entityDied,
	run(world, { entity, reason }) {
		const state = stateOf(world)
		if (reason === 'removed' || !state.carts.some((each) => each.id === entity.id)) return
		world.setState(titheState, { ...state, missed: state.missed + 1, carts: state.carts.filter((each) => each.id !== entity.id) })
		world.events.emit(titheMissed, { cart: entity.id, missed: state.missed + 1 })
	}
})

/** The tithe, as a pack of the rules */
export function withTithe(): GamePack {
	return { id: 'warden.tithe', components: [titheState], events: [titheCart, tithePaid, titheMissed], systems: [titheSystem], listeners: [cartLost] }
}
