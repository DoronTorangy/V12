/** The proving ground: a flat meadow with two starts, where a thing is tried before it is on a map */
import { createMap, type GameMap } from '@v12-engine/engine'
import { tiles } from '../../src/game/tiles'
import { PLAYER } from '../../src/ids'

export default function proving(): GameMap {
	const map = createMap({
		width: 96,
		depth: 96,
		game: 'oathbone',
		name: 'Proving ground',
		tileset: tiles.map((tile) => tile.id),
		players: 2,
		height: 1
	})
	map.tiles.fill(7)
	map.players[0].start = { x: 24, z: 48 }
	map.players[1].start = { x: 72, z: 48 }
	const line = [
		'tidesworn',
		'cinderhart',
		'stormshepherd',
		'palewing',
		'krakenbride',
		'glazemother',
		'skyquiver',
		'silkreaver',
		'whalebane',
		'fusewick',
		'herdfather',
		'duskregent'
	]
	map.objects = line.map((type, i) => ({ id: i + 1, type, owner: PLAYER, x: 32 + (i % 6) * 4, z: 46 + Math.floor(i / 6) * 5, facing: 0, scale: 1 }))
	return map
}
