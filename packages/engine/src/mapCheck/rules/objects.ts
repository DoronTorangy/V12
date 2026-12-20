import { WATER_DEEP } from '../../terrain'
import type { MapRule } from '../rule'

/** What is placed and the camps: of types the game has, on the map, out of deep water (but what sails, or flies) */
export const objectRules: MapRule = {
	id: 'objects',
	check(map, registry, say, { terrain, onMap }) {
		for (const object of map.objects) {
			if (!registry.units.has(object.type)) {
				say({
					message: `"${object.type}" is no unit type of the game: it is left out`,
					at: object,
					rule: 'unknown-type',
					about: { object: object.id }
				})
				continue
			}
			if (!onMap(object)) {
				say({
					message: `${registry.unit(object.type).name} stands off the map`,
					error: true,
					at: object,
					rule: 'off-map',
					about: { object: object.id }
				})
				continue
			}
			const def = registry.unit(object.type)
			// what flies is over it and what sails is on it: only what walks is wrong there
			if (!def.flying && !def.naval && terrain.waterAt(object.x, object.z) === WATER_DEEP)
				say({ message: `${def.name} stands in deep water`, at: object, rule: 'deep-water', about: { object: object.id } })
		}
		for (const camp of map.camps) {
			const strangers = camp.units.filter((type) => !type.startsWith('@') && !registry.units.has(type))
			if (strangers.length)
				say({
					message: `A camp has creeps the game does not have: ${strangers.join(', ')}`,
					at: camp,
					rule: 'unknown-creeps',
					about: { camp: camp.id }
				})
			if (!onMap(camp)) say({ message: 'A camp stands off the map', error: true, at: camp, rule: 'off-map', about: { camp: camp.id } })
		}
	}
}
