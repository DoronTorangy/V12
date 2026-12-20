import type { Entity } from './entity'
import { defineHook } from './hooks'
import type { GamePack } from './packs/pack'
import { attackReaches } from './systems/combat'
import type { World } from './world'

/*
 * Friendly fire, an opt-in pack: as in classic RTS games, a unit told to attack one of its own side's does
 */

/**
 * The friendly fire pack's id
 *
 * @beta
 */
export const FRIENDLY_FIRE = 'core.friendlyFire'

/**
 * What the friendly fire pack is made with (`friendlyFirePack`)
 *
 * @beta
 */
export interface FriendlyFireOptions {
	/** What of its own side's, and its allies', a unit may be told to attack: anything its attack reaches when left out */
	attacks?: (world: World, attacker: Entity, target: Entity) => boolean
}

/**
 * Friendly fire, as in classic RTS games: a unit told to attack (the attack command, never a right click) one of its own or
 * an ally's attacks it. Never of its own accord: units do not pick their own side to attack, nor fight back at it.
 * Nothing of a neutral player's (a rock, a critter) is made a target by it
 *
 * @beta
 */
export function friendlyFirePack(options: FriendlyFireOptions = {}): GamePack {
	const attacks = options.attacks ?? (() => true)
	const friendly = defineHook({
		hook: 'canAttack',
		id: 'friendlyFire',
		run(world, event) {
			const { attacker, target } = event
			if (!event.cancelled || !event.ordered || world.player(target.owner).neutral) return
			if (world.areEnemies(attacker.owner, target.owner)) return
			if (attackReaches(world, attacker, target) && attacks(world, attacker, target)) event.cancelled = false
		}
	})
	return { id: FRIENDLY_FIRE, options, hooks: [friendly] }
}
