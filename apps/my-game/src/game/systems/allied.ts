import { defineComponent, defineHook, type GamePack, type PlayerId, type World } from '@v12-engine/engine'
import { UNIT } from '../../ids'

/*
 * Allied command (`book-one.md` §5, `campaign.md` I.7): another people's units under the player's hand for a day, while
 * their owner stays their owner. The engine shares control between players (`sides.shareControl`: the player's commands
 * are taken for the ally's units, the HUD selects and orders them as the player's own) and sight (`shareVision`); the
 * two are set allies. Their chief is his own: the player moves Tarin and sets him on what to fight, but his abilities
 * are his to use (`chiefIsHisOwn`)
 */

/** Puts an ally's units under a player's hand (or takes them back): control and sight shared, the two allies */
export function underTheHand(world: World, ally: PlayerId, player: PlayerId, shared = true): void {
	world.sides.shareControl(ally, player, shared)
	world.sides.shareVision(world.player(ally).team, world.player(player).team, shared)
	world.sides.shareVision(world.player(player).team, world.player(ally).team, shared)
	world.sides.setRelation(ally, player, shared ? 'ally' : null)
}

/** The chiefs whose abilities stay their own under another's hand */
const CHIEFS = new Set<string>([UNIT.tarin])

/** A chief's ability is not cast on another player's word: Tarin's are Tarin's */
const chiefIsHisOwn = defineHook({
	hook: 'beforeOrder',
	id: 'warden.chiefIsHisOwn',
	run(world, event) {
		if (event.order.type !== 'cast' || !CHIEFS.has(event.entity.def.id)) return
		const by = world.handling?.player
		if (by !== undefined && by !== event.entity.owner) event.rejected = true
	}
})

/** The ally's units another player has ordered: his until the day is over, which the ally's computer is told of */
export const commanded = defineComponent<number[]>({ id: 'warden.commanded', default: () => [] })

/** An order from another player's hand for an ally's unit: the unit is his now, and the ally's computer leaves it be */
const takenInHand = defineHook({
	hook: 'beforeOrder',
	id: 'warden.takenInHand',
	run(world, event) {
		const by = world.handling?.player
		if (event.rejected || by === undefined || by === event.entity.owner) return
		const taken = world.state(commanded)
		if (taken.includes(event.entity.id)) return
		world.setState(commanded, [...taken, event.entity.id])
		world.computers.tell(event.entity.owner, 'commanded', { unit: event.entity.id })
	}
})

/** Allied command, as a pack of the rules */
export function withAllied(): GamePack {
	return { id: 'warden.allied', hooks: [chiefIsHisOwn, takenInHand], components: [commanded] }
}
