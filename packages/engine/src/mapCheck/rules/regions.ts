import { shapeBounds } from '#engine/areas'
import type { MapRule } from '../rule'

/** Regions on the map */
export const regionRules: MapRule = {
	id: 'regions',
	check(map, _registry, say, _context) {
		const { width, depth } = map
		for (const region of map.regions) {
			const { shape } = region
			const reach = shapeBounds(shape)
			if (reach.x1 <= 0 || reach.z1 <= 0 || reach.x0 >= width || reach.z0 >= depth)
				say({
					message: `The region ${region.name} is outside the map`,
					error: true,
					at: shape,
					rule: 'region-off-map',
					about: { region: region.id }
				})
			else if (reach.x0 < 0 || reach.z0 < 0 || reach.x1 > width || reach.z1 > depth)
				say({
					message: `The region ${region.name} goes past the edge of the map`,
					at: shape,
					rule: 'region-past-edge',
					about: { region: region.id }
				})
		}
	}
}
