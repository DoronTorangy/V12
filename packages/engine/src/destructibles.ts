import type { Entity } from './entity'
import { defineHook } from './hooks'
import type { GamePack } from './packs/pack'
import { attackReaches } from './systems/combat'
import type { World } from './world'

/*
 * Destructibles, an opt-in pack (review RV95): rocks, barricades and gates to break down, beyond the trees that are
 * felled. A thing of the map that stands in the way as a building does, and that a unit attacks when it is told to
 */

/**
 * The destructibles pack's id
 *
 * @beta
 */
export const DESTRUCTIBLES = 'core.destructibles'

/**
 * What the destructibles pack is made with (`destructiblesPack`)
 *
 * @beta
 */
export interface DestructiblesOptions {
	/** Whether something is brought down by being attacked when told to, in code: its type's `destructible` when left out */
	destructible?: (world: World, entity: Entity) => boolean
}

/**
 * Destructibles, as in classic RTS games: what is `destructible` (`UnitTypeDef.destructible`, a building of the neutral player
 * placed on the map: rocks, a barricade, a gate to break down) stands in the way until it is brought down, and any unit
 * whose attack reaches it attacks it when told to (the attack command), never of its own accord, as trees are felled
 * by what fells them. A gate that opens and shuts is the map's (`setGate`); one that is broken down is a destructible
 *
 * @beta
 */
export function destructiblesPack(options: DestructiblesOptions = {}): GamePack {
	const destructible = options.destructible ?? ((_world: World, entity: Entity) => !!entity.def.destructible)
	const attacked = defineHook({
		hook: 'canAttack',
		id: 'destructibles',
		run(world, event) {
			if (!event.cancelled || !event.ordered) return
			if (destructible(world, event.target) && attackReaches(world, event.attacker, event.target)) event.cancelled = false
		}
	})
	return { id: DESTRUCTIBLES, options, hooks: [attacked] }
}
