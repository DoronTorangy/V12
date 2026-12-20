import type { MapTarget } from '../../mapFields'
import type { Vec2 } from '../../math'
import type { MapRule } from '../rule'

/** One thing a name, and the cameras players start looking from */
export const nameRules: MapRule = {
	id: 'names',
	check(map, _registry, say, _context) {
		// the rules find things by name: one thing a name
		const named = new Map<string, { at: Vec2; about: MapTarget }[]>()
		const name = (value: string | undefined, at: Vec2, about: MapTarget) => {
			if (value) named.set(value, [...(named.get(value) ?? []), { at, about }])
		}
		for (const object of map.objects) name(object.name, object, { object: object.id })
		for (const camp of map.camps) name(camp.name, camp, { camp: camp.id })
		for (const region of map.regions) name(region.name, region.shape, { region: region.id })
		for (const point of map.points) name(point.name, point, { point: point.id })
		for (const path of map.paths) name(path.name, path.points[0] ?? { x: 0, z: 0 }, { path: path.id })
		for (const [value, places] of named) {
			if (places.length > 1)
				say({
					message: `"${value}" is the name of ${places.length} things: the rules find only one`,
					error: true,
					at: places[1].at,
					rule: 'name-twice',
					about: places[1].about
				})
		}
		for (const player of map.players) {
			if (player.camera && !map.cameras.some((camera) => camera.name === player.camera)) {
				say({
					message: `${player.name} starts looking from "${player.camera}", which is no camera of the map`,
					at: player.start,
					rule: 'unknown-camera',
					about: { player: player.id }
				})
			}
		}
	}
}
