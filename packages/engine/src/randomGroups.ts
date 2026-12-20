import { entityDied } from '#engine/engineEvents'
import { defineComponent } from './components'
import { defineListener } from './events'
import { createItem, dropOnGround } from './items'
import type { MapItemTable, MapRandomGroup } from './map'
import type { Registry } from './registry'
import type { Rng } from './rng'

/** One of a list by weight, or nothing for an empty list */
function byWeight<T extends { weight: number }>(list: readonly T[], rng: Rng): T | undefined {
	const total = list.reduce((sum, entry) => sum + Math.max(entry.weight, 0), 0)
	if (total <= 0) return undefined
	let at = rng.next() * total
	for (const entry of list) {
		at -= Math.max(entry.weight, 0)
		if (at < 0) return entry
	}
	return list[list.length - 1]
}

/**
 * The unit types a random group can be drawn from, as the game has them
 *
 * @internal
 */
export function groupChoices(group: MapRandomGroup, registry: Registry): { type: string; weight: number }[] {
	if (group.choices?.length) return group.choices.filter((choice) => registry.units.has(choice.type) && choice.weight > 0)
	if (group.level === undefined) return []
	// any creep of the level: a unit type with a bounty
	return registry.units
		.all()
		.filter((def) => def.kind === 'unit' && def.bounty && (def.level ?? 1) === group.level)
		.map((def) => ({ type: def.id, weight: 1 }))
}

/**
 * A unit type drawn from a random group, as the game starts: nothing when it has none to draw from
 *
 * @internal
 */
export const drawFromGroup = (group: MapRandomGroup, registry: Registry, rng: Rng): string | undefined =>
	byWeight(groupChoices(group, registry), rng)?.type

/**
 * An item drawn from a table as something dies: nothing when it drops nothing this time
 *
 * @internal
 */
export function drawFromTable(table: MapItemTable, registry: Registry, rng: Rng): string | undefined {
	if (table.chance !== undefined && rng.next() >= table.chance) return undefined
	return byWeight(tableItems(table, registry), rng)?.item
}

/**
 * The items a table draws from, each with its weight: an item by id as it is, a line of a level or a class its
 * weight shared among the game's items that match (in the game's order: the same draw from the same seed)
 *
 * @internal
 */
export function tableItems(table: MapItemTable, registry: Registry): { item: string; weight: number }[] {
	const out: { item: string; weight: number }[] = []
	for (const entry of table.items) {
		if (entry.item !== undefined) {
			if (registry.items.has(entry.item)) out.push({ item: entry.item, weight: entry.weight })
			continue
		}
		if (entry.level === undefined && entry.class === undefined) continue
		const matching = registry.items
			.all()
			.filter((def) => (entry.level === undefined || (def.level ?? 1) === entry.level) && (entry.class === undefined || def.class === entry.class))
		for (const def of matching) out.push({ item: def.id, weight: entry.weight / matching.length })
	}
	return out
}

/**
 * The item table a thing placed on a map drops from when it dies (`MapObject.drops`), by name
 *
 * @internal
 */
export const mapDrops = defineComponent<string>({ id: 'core.mapDrops' })

/** What a thing placed on a map drops when it dies: one item from its table, on the ground where it fell */
export const dropFromTable = defineListener({
	id: 'core.dropFromTable',
	event: entityDied,
	run(world, { entity }) {
		const name = entity.get(mapDrops)
		if (!name) return
		const table = world.map.itemTable(name)
		const item = table && drawFromTable(table, world.registry, world.rng)
		if (item) dropOnGround(world, createItem(world, item), entity.pos)
	}
})
