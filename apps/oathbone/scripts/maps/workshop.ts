/** Every part of the map library on one small map: where it is tried, by eye and by `tests/maps.test.ts` */
import type { GameMap } from '@v12-engine/engine'
import { ENEMY, PLAYER } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	along,
	base,
	beside,
	blob,
	both,
	box,
	cliff,
	disc,
	ease,
	effect,
	everywhere,
	finish,
	ford,
	fresh,
	fromWater,
	light,
	neutral,
	not,
	paint,
	paintSteep,
	raise,
	ramp,
	ring,
	river,
	road,
	rough,
	scatter,
	sow,
	STYLE,
	wander,
	wood
} from './lib'

export default function workshop(): GameMap {
	const home = { x: 52, z: 58 }
	const away = { x: 118, z: 62 }
	const map = fresh({
		id: 'workshop',
		name: 'The workshop',
		played: { width: 110, depth: 70 },
		tile: 'meadow',
		environment: environments.harbor,
		seats: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0.2, 0.45, 0.9], controller: 'person', start: home },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [0.85, 0.2, 0.15], controller: 'nobody', start: away }
		]
	})

	const hills = rough(3, 30)
	raise(map, everywhere, (x, z) => hills(x, z) * 4)
	cliff(map, blob(100, 88, 9, { ragged: 0.2 }))
	ramp(map, box(97, 76, 103, 82, 0.5))
	const stream = wander(
		[
			{ x: 70, z: 129 },
			{ x: 76, z: 90 },
			{ x: 86, z: 68 },
			{ x: 80, z: 40 },
			{ x: 84, z: 1 }
		],
		4
	)
	const banks = river(map, stream, { width: 6, deep: true })
	base(map, { name: 'home', at: home, back: 300, wood: 'moth' })
	base(map, { name: 'away', at: away, back: 60, wood: 'snow', gold: 6000 })
	const way = road(map, [home, { x: 82, z: 52 }, away], { name: 'way' })
	ford(map, along(way, 8))

	const water = fromWater(map)
	paintSteep(map, everywhere, 0.6, 'scree')
	paint(map, (x, z) => ease(2.5, 0.5, water(x, z)), 'tidalMud', ['shingle', 0.4])
	sow(map, not(disc(home.x, home.z, 14, 3)), STYLE.meadow)
	wood(map, both(box(30, 80, 68, 100, 8), not(banks)), 'green')
	scatter(map, (x, z) => ease(3.5, 1, water(x, z)), 'bank', { density: 0.5 })
	beside(map, way, 'wilds/stump_1', { every: 8, aside: 3.2, sides: 2, lamp: { height: 1.4, when: 'always' } })
	const stone = { x: 100, z: 46 }
	neutral(map, 'markstone', stone, 'stone')
	ring(map, stone, 5, 7, 'forest/rock_medium_1', { scale: 1.4, blocks: 0.9, uneven: 0.2 })
	light(map, stone, { when: 'always', color: [0.4, 0.8, 1] })
	effect(map, 'fireflies', { x: 60, z: 90 })
	return finish(map, { names: ['home', 'home-gold', 'away', 'away-gold', 'way', 'stone'] })
}
