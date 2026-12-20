/**
 * What a unit carries (`UnitTypeDef.inventory`): its slots of items, the component the stats, the abilities and the
 * shops read. Here alone, of nothing but components, so that what reads it (the stats, on every hit) loads nothing of
 * the shops (`items.ts`)
 */
import { defineComponent } from './components'
import type { Entity, ItemInstance } from './entity'
import type { CarriedItem, InventoryInfo } from './session/protocol'
import type { World } from './world'

/**
 * The slots of what a unit carries (`UnitTypeDef.inventory`), null for an empty one: set as it is spawned (and as its
 * type changes), for a type with slots. Sent to everyone who sees it as `InventoryInfo`: the items it carries, and to
 * its owner and their allies the slots, for commands
 *
 * @beta
 */
export const inventorySlots = defineComponent<(ItemInstance | null)[], InventoryInfo>({ id: 'core.inventory', refs: (slots) => ({ items: (slots as (ItemInstance | null)[]).flatMap((carried) => (carried ? [carried.item] : [])) }),
	// its slots, empty, for a type that carries
	onSpawn: (entity) => {
		if (entity.def.inventory)
			entity.set(
				inventorySlots,
				Array.from({ length: entity.def.inventory }, () => null)
			)
	},
	replicate: 'everyone',
	snapshot(slots, _entity, { ally }) {
		const items: string[] = []
		for (const slot of slots) if (slot) items.push(slot.item)
		if (!ally) return items.length ? { items } : undefined
		return {
			items,
			slots: slots.map(
				(slot): CarriedItem | null =>
					slot && {
						id: slot.id,
						item: slot.item,
						charges: slot.charges,
						cooldown: slot.state?.cooldown ?? 0,
						...(slot.state?.charges !== undefined && { uses: slot.state.charges })
					}
			)
		}
	},
	same: (a, b) =>
		a.items.length === b.items.length &&
		a.items.every((item, i) => item === b.items[i]) &&
		(a.slots === undefined) === (b.slots === undefined) &&
		(!a.slots ||
			(a.slots.length === b.slots!.length &&
				a.slots.every((slot, i) => {
					const other = b.slots![i]
					return (
						slot === other ||
						(!!slot &&
							!!other &&
							slot.id === other.id &&
							slot.item === other.item &&
							slot.charges === other.charges &&
							slot.cooldown === other.cooldown &&
							slot.uses === other.uses)
					)
				}))) })

/**
 * The slots of what a unit carries, null for an empty one: none for a type that carries nothing (`inventorySlots`)
 *
 * @beta
 */
export const slotsOf = (entity: Entity): (ItemInstance | null)[] | undefined => entity.get(inventorySlots)

/**
 * The index of the first free slot of the entity's inventory, or -1 when it has none or no inventory
 *
 * @beta
 */
export const freeSlot = (entity: Entity) => slotsOf(entity)?.findIndex((slot) => slot === null) ?? -1

/** What carries no passive carries: one list for all of them */
const NONE: readonly string[] = Object.freeze([])

/**
 * The passives of what an entity carries (`ItemDef.passive`), by ability id, in slot order: those of items sharing a
 * `unique` name once, the first carried (unless the game says otherwise, `ItemSettings.unique`). What the abilities
 * system keeps up and the triggers go by
 *
 * @beta
 */
export function carriedPassives(world: World, entity: Entity): readonly string[] {
	// asked of every unit on every hit and every upkeep: what carries no passive makes no list
	const slots = slotsOf(entity)
	if (!slots) return NONE
	let out: string[] | undefined
	let seen: Set<string> | undefined
	const unique = world.settings.items.unique
	for (const instance of slots) {
		if (!instance) continue
		const def = world.registry.item(instance.item)
		if (!def.passive) continue
		if (unique && def.unique !== undefined) {
			if (seen?.has(def.unique)) continue
			;(seen ??= new Set()).add(def.unique)
		}
		;(out ??= []).push(def.passive)
	}
	return out ?? NONE
}
