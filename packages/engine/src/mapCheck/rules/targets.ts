import {
	campFields,
	type MapFieldDef,
	mapFields,
	type MapTarget,
	objectFields,
	playerFields,
	regionFields,
	TARGET_FIELDS,
	targetName
} from '../../mapFields'
import type { Vec2 } from '../../math'
import type { MapRule } from '../rule'

/** A field that names a region, a point or a path the map has not (any more) */
export const targetRules: MapRule = {
	id: 'targets',
	check(map, registry, say, _context) {
		// a field that names a region, a point or a path the map has not (any more): taken away, or never there
		const naming = (fields: readonly MapFieldDef[], data: Record<string, unknown> | undefined, about: MapTarget | undefined, at?: Vec2) => {
			for (const field of fields) {
				const kind = field.kind as (typeof TARGET_FIELDS)[number]
				const id = data?.[field.id]
				if (!(TARGET_FIELDS as readonly string[]).includes(field.kind) || typeof id !== 'number') continue
				if (targetName(map, kind, id) === undefined)
					say({
						message: `${field.name} names a ${kind} the map does not have`,
						error: true,
						rule: 'missing-target',
						...(at && { at }),
						...(about && { about })
					})
			}
		}
		for (const object of map.objects) naming(objectFields(registry, object.type), object.data, { object: object.id }, object)
		for (const camp of map.camps) naming(campFields(registry), camp.data, { camp: camp.id }, camp)
		for (const region of map.regions) naming(regionFields(registry), region.data, { region: region.id })
		for (const player of map.players) naming(playerFields(registry), player.data, { player: player.id }, player.start)
		naming(mapFields(registry), map.data, undefined)
	}
}
