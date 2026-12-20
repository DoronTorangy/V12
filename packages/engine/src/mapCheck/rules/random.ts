import { groupChoices, tableItems } from '../../randomGroups'
import type { MapRule } from '../rule'

/** Random groups and item tables: something to draw from, and by names there are */
export const randomRules: MapRule = {
	id: 'random',
	check(map, registry, say, _context) {
		// random groups and item tables, by the names that are given and that there are
		const groups = new Map((map.randomGroups ?? []).map((group) => [group.name, group]))
		const tables = new Set((map.itemTables ?? []).map((table) => table.name))
		for (const group of groups.values()) {
			if (!groupChoices(group, registry).length)
				say({ message: `The random group ${group.name} has nothing of the game to draw from`, error: true, rule: 'empty-random-group' })
		}
		for (const table of map.itemTables ?? []) {
			if (!tableItems(table, registry).length)
				say({ message: `The item table ${table.name} has nothing of the game to draw from`, error: true, rule: 'empty-item-table' })
		}
		for (const object of map.objects) {
			if (object.random && !groups.has(object.random))
				say({
					message: `It is drawn from "${object.random}", which is no random group of the map`,
					error: true,
					at: object,
					rule: 'unknown-random-group',
					about: { object: object.id }
				})
			if (object.drops && !tables.has(object.drops))
				say({
					message: `It drops from "${object.drops}", which is no item table of the map`,
					error: true,
					at: object,
					rule: 'unknown-item-table',
					about: { object: object.id }
				})
		}
		for (const camp of map.camps) {
			for (const unit of camp.units) {
				if (unit.startsWith('@') && !groups.has(unit.slice(1)))
					say({
						message: `A camp has "${unit}", which is no random group of the map`,
						error: true,
						at: camp,
						rule: 'unknown-random-group',
						about: { camp: camp.id }
					})
			}
		}
	}
}
