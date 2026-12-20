import type { MapRule } from '../rule'

/** Paths on the map: on it, and what they paint and carve there to be had */
export const pathRules: MapRule = {
	id: 'paths',
	check(map, registry, say, { onMap }) {
		for (const path of map.paths) {
			const about = { path: path.id }
			if (path.points.some((point) => !onMap(point)))
				say({ message: `The path ${path.name} goes off the map`, at: path.points[0], rule: 'path-off-map', about })
			// a tile neither the map's tileset nor the game has is painted nowhere
			for (const tile of [path.paint, path.profile?.ground])
				if (tile !== undefined && !map.tileset.includes(tile) && !registry.tiles.some((def) => def.id === tile))
					say({
						message: `The path ${path.name} paints with ${tile}, which neither the map's tiles nor the game's are`,
						at: path.points[0],
						rule: 'path-tile-missing',
						about
					})
			if (path.profile && path.points.length < 2)
				say({
					message: `The path ${path.name} carves its bed with one point: it carves nothing until it has two`,
					at: path.points[0],
					rule: 'path-profile-short',
					about
				})
		}
	}
}
