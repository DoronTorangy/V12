/**
 * Where the Withering and the fall of a kingdom are tried (`src/game/lib/withering.ts`, `fall.ts`), by eye: a green country of 256 by 256
 * with a town of forty houses, farms, woods of each kind, a river with a bridge, a pond. `tests/lib` plays its rules on small maps.
 *
 *     /?play&map=blight        and then, in the page: lib.wither(game.session.world, { id: 'pit', from: 'pit', reach: 200, speed: 1 })
 */
import type { GameMap } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	along,
	blob,
	both,
	box,
	disc,
	doodad,
	ease,
	either,
	everywhere,
	finish,
	ford,
	fresh,
	fromWater,
	keep,
	not,
	paint,
	paintSteep,
	path,
	point,
	pond,
	raise,
	river,
	road,
	rough,
	scatter,
	sow,
	STYLE,
	wander,
	wood,
	setDown
} from './lib'

const HOUSES = ['harrowfell/fisher_house_1', 'harrowfell/fisher_house_2', 'harrowfell/fisher_house_3', 'harrowfell/net_loft']

export default function blight(): GameMap {
	const town = { x: 104, z: 122 }
	const map = fresh({
		id: 'blight',
		name: 'The dying country',
		played: { width: 216, depth: 216 },
		margin: 20,
		tile: 'meadow',
		environment: environments.windsteads,
		seats: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0.2, 0.45, 0.9], controller: 'person', start: town },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [0.85, 0.2, 0.15], controller: 'nobody', start: { x: 200, z: 206 } }
		]
	})
	const hills = rough(11, 44)
	raise(map, not(disc(town.x, town.z, 46, 26)), (x, z) => hills(x, z) * 5)

	const stream = wander(
		[
			{ x: 150, z: 255 },
			{ x: 158, z: 200 },
			{ x: 146, z: 150 },
			{ x: 156, z: 96 },
			{ x: 146, z: 40 },
			{ x: 152, z: 0 }
		],
		5
	)
	const banks = river(map, stream, { width: 8, deep: true })
	pond(map, blob(62, 70, 11, { ragged: 0.3 }))
	const water = fromWater(map)

	const east = road(map, [{ x: 28, z: 118 }, town, { x: 138, z: 128 }], { name: 'west road' })
	ford(map, box(136, 120, 168, 136, 2))
	const far = road(
		map,
		[
			{ x: 162, z: 128 },
			{ x: 190, z: 150 },
			{ x: 226, z: 156 }
		],
		{ name: 'east road' }
	)
	const south = road(map, [town, { x: 100, z: 80 }, { x: 92, z: 26 }], { name: 'south road' })
	paint(map, disc(town.x, town.z, 9, 3), 'saltFlags', ['path', 0.3])
	doodad(map, 'harrowfell/bridge_stone', { x: 151, z: 128 }, { scale: 1.6 })

	// the town: houses along rings about its square, their doors to it
	const kept = []
	for (const [ring, count, radius] of [
		[0, 9, 15],
		[1, 14, 24.5],
		[2, 19, 34]
	]) {
		for (let i = 0; i < count; i++) {
			const turn = (i / count) * Math.PI * 2 + ring * 0.37
			const at = { x: town.x + Math.cos(turn) * radius, z: town.z + Math.sin(turn) * radius }
			if (along(east, 4)(at.x, at.z) > 0.1 || along(south, 4)(at.x, at.z) > 0.1) continue
			doodad(map, HOUSES[(i * 7 + ring) % HOUSES.length], at, {
				yaw: -turn - Math.PI / 2 + Math.sin(i * 3) * 0.2,
				scale: 1.15,
				blocks: 2.4,
				name: `house ${ring + 1}-${i + 1}`
			})
			kept.push(disc(at.x, at.z, 4.5, 1))
		}
	}
	doodad(map, 'harrowfell/lighthouse', { x: town.x + 1, z: town.z + 1 }, { blocks: 3, name: 'tower' })
	kept.push(disc(town.x, town.z, 12, 1))

	// the farms, far apart to the south and the east
	for (const [name, x, z] of [
		['farm', 118, 52],
		['mill', 200, 118],
		['croft', 64, 178]
	] as const) {
		setDown(map, name === 'croft' ? 'farmhouse_2' : 'farmhouse_1', { x, z }, { yaw: 0.6, name: `${name} house` })
		doodad(map, HOUSES[3], { x: x + 9, z: z + 3 }, { yaw: 2.2, scale: 1.1, blocks: 2.2, name: `${name} loft` })
		point(map, name, { x: x + 3, z: z - 6 })
		kept.push(disc(x + 4, z, 11, 3))
		const field = box(x - 24, z - 14, x - 6, z + 8, 2)
		paint(map, field, 'goldGrass')
		sow(map, field, STYLE.highGrass)
		kept.push(field)
	}
	const settled = either(...kept)
	keep(map, settled, 'open')

	paintSteep(map, everywhere, 0.6, 'scree')
	paint(map, (x, z) => ease(3, 0.5, water(x, z)), 'tidalMud', ['shingle', 0.4])
	paint(map, both(blob(52, 208, 40), not(settled)), 'moss', ['nightSoil', 0.4])
	paint(map, both(blob(196, 60, 44), not(settled)), 'goldGrass', ['meadow', 0.3])
	sow(map, both(not(settled), not(blob(52, 208, 34)), not(blob(196, 60, 40)), not(banks)), STYLE.meadow)
	sow(map, both(blob(196, 60, 40), not(settled), not(banks)), STYLE.highGrass)

	const open = both(not(settled), not(banks), not(disc(town.x, town.z, 44, 6)))
	wood(map, both(open, either(blob(208, 200, 34), blob(104, 214, 26), blob(48, 100, 20), blob(178, 170, 18))), 'green')
	wood(map, both(open, blob(52, 208, 36)), 'moth')
	wood(map, both(open, either(blob(214, 90, 24), blob(128, 24, 20))), 'fir')
	wood(map, both(open, blob(200, 44, 24)), 'gold')
	scatter(map, both(open, box(20, 20, 236, 236)), 'meadow', { density: 0.05 })
	scatter(map, (x, z) => ease(3.5, 1, water(x, z)), 'bank', { density: 0.5 })

	point(map, 'town', town)
	point(map, 'pit', { x: 216, z: 214 })
	point(map, 'crossing', { x: 168, z: 130 })
	path(map, 'front', [far[far.length - 1], { x: 226, z: 226 }], 2)
	return finish(map, { names: ['pit', 'town', 'mill', 'crossing', 'farm', 'croft'] })
}
