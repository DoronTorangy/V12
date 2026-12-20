import type { ItemDef } from './defs'
import { itemPicked } from './engineEvents'
import type { Entity } from './entity'
import { defineHook } from './hooks'
import { createItem, type GroundItem, REACH } from './items'
import { distanceToEdge } from './entity'
import { fire } from './orders/cast'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Runes, an opt-in pack (review RV95): items used as they are picked up, by walking over them as by the order, and
 * never carried (`ItemDef.powerUp`): a rune of healing, a tome
 */

/**
 * The runes pack's id
 *
 * @beta
 */
export const RUNES = 'core.runes'

/**
 * What the runes pack is made with (`runesPack`)
 *
 * @beta
 */
export interface RunesOptions {
	/** Whether an item is used as it is picked up, in code: its `powerUp` when left out */
	powerUp?: (item: ItemDef) => boolean
	/** Who picks one up by walking over it: any unit of a player's, not hidden, when left out */
	takes?: (world: World, entity: Entity, item: GroundItem) => boolean
	/** How many ticks apart the ground is looked over for who walked onto a rune: 3 when left out */
	every?: number
}

/**
 * Uses an item on the ground as a rune is used: whoever picked it casts its ability (where it stands, no mana), and it
 * is gone from the ground, told as an item picked (`itemPicked`). What the runes pack does as a unit walks over one;
 * false for an item not on the ground
 *
 * @beta
 */
export function usePowerUp(world: World, entity: Entity, groundId: number): boolean {
	const index = world.items.findIndex((item) => item.id === groundId)
	if (index < 0) return false
	const [item] = world.items.splice(index, 1)
	const instance = createItem(world, item.item, item.charges)
	instance.id = item.id
	world.events.emit(itemPicked, { entity, item: instance })
	const ability = world.registry.item(item.item).ability
	if (ability) fire(world, entity, world.registry.ability(ability), undefined, instance)
	return true
}

/**
 * Runes, as in classic RTS games: an item that is a power-up (`ItemDef.powerUp`, `RunesOptions.powerUp` in code) is used as
 * it is picked up, by a unit that walks over it (`RunesOptions.takes`) or is told to pick it up, and never carried:
 * whoever picked it casts its ability where it stands. A rune of healing is an item whose ability heals around; a tome
 * one whose ability has the tomes pack's `tome` effect. `usePowerUp` does it in code
 *
 * @beta
 */
export function runesPack(options: RunesOptions = {}): GamePack {
	const powerUp = options.powerUp ?? ((item: ItemDef) => !!item.powerUp)
	const takes =
		options.takes ??
		((world: World, entity: Entity) => entity.isUnit && !entity.hidden && !world.player(entity.owner).neutral && !entity.def.invulnerable)
	const walkedOver: System = {
		name: 'runes',
		phase: 'cleanup',
		every: Math.max(1, Math.round(options.every ?? 3)),
		update(world) {
			if (!world.items.length) return
			// a copy: a rune used takes itself off the ground
			for (const item of [...world.items]) {
				if (!powerUp(world.registry.item(item.item))) continue
				for (const entity of world.spatial.query(item.x, item.z, REACH)) {
					if (!entity.alive || distanceToEdge(item, entity) > REACH || !takes(world, entity, item)) continue
					usePowerUp(world, entity, item.id)
					break
				}
			}
		}
	}
	// told to pick one up: used at once, not carried
	const ordered = defineHook({
		hook: 'beforePickUp',
		id: 'runes',
		run(world, event) {
			if (!powerUp(world.registry.item(event.item))) return
			event.cancelled = true
			usePowerUp(world, event.entity, event.ground)
		}
	})
	return { id: RUNES, options, systems: [walkedOver], hooks: [ordered] }
}
