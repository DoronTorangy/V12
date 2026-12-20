/**
 * Sight, fog of war and high ground: each side sees only what its units see (`sight`), the rest of the map dark. And
 * nobody sees up a cliff: archers on a plateau shoot down at units below that cannot see them, until those climb the
 * ramp. The map is played with `reveal: false`, so the player sees through their own units' eyes alone
 */
import { createMap, defineCommand, type GameMap, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, tiles } from '../define'

/** The size of the field, and the plateau on its east side: its cells, from and to */
const SIZE = 40
const PLATEAU = { x0: 22, x1: 36, z0: 10, z1: 30 }
/** The ramp up its west face: four cells wide, two below and two on top */
const RAMP = { x0: 20, x1: 24, z0: 18, z1: 22 }
/** Where the player's party waits below, and the top of the ramp */
const BELOW = { x: 12, z: 20 }
const TOP = { x: 26, z: 20 }

/** A field of grass with a rocky plateau of one level up, and a ramp to it */
function highGroundMap(): GameMap {
	const map = createMap({ name: 'High ground', width: SIZE, depth: SIZE, players: 2, game: 'examples', tileset: tiles.map((each) => each.id) })
	const grass = map.tileset.indexOf('grass') + 1
	const rock = map.tileset.indexOf('rock') + 1
	const dirt = map.tileset.indexOf('dirt') + 1
	map.tiles.fill(grass)
	for (let z = PLATEAU.z0; z < PLATEAU.z1; z++)
		for (let x = PLATEAU.x0; x < PLATEAU.x1; x++) {
			map.levels[z * SIZE + x] = 1
			map.tiles[z * SIZE + x] = rock
		}
	for (let z = RAMP.z0; z < RAMP.z1; z++)
		for (let x = RAMP.x0; x < RAMP.x1; x++) {
			map.ramps[z * SIZE + x] = 1
			map.tiles[z * SIZE + x] = dirt
		}
	map.players[0].start = BELOW
	map.players[1].start = { x: 30, z: 20 }
	return map
}

/** The player's party below the cliff, and the enemy's archers on the plateau above it, all taken away first */
function layOut(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	;[UNIT.footman, UNIT.footman, UNIT.knight, UNIT.archer].forEach((type, i) =>
		world.spawn(type, { at: { x: BELOW.x + 1, z: BELOW.z - 1.5 + i }, owner: PLAYER })
	)
	// they hold their ground (`hold`): they shoot what comes in reach, but never walk down after it
	for (let i = 0; i < 3; i++) world.spawn(UNIT.archer, { at: { x: 24.5, z: 16 + i * 4 }, owner: ENEMY }).order('hold')
	// one more archer deeper on the plateau, out of the reach of anything below: seen only from the top of it
	world.spawn(UNIT.archer, { at: { x: 32, z: 20 }, owner: ENEMY }).order('hold')
}

/** The party walks up the ramp to the top: they see the plateau, and the archers on it, as they get there */
export const climb = defineCommand('mechanics.climb', {}, (world, player) => {
	const ids = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player).map((unit) => unit.id)
	world.issue({ type: 'order', player, entities: ids, order: { type: 'attackMove', point: TOP } })
})

/**
 * The party walks to the foot of the cliff, by the archers' feet, and holds there (`hold`, queued after the move):
 * shot at from the dark, it cannot see whom to hit back, and holding it does not go looking
 */
export const underCliff = defineCommand('mechanics.underCliff', {}, (world, player) => {
	const ids = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player).map((unit) => unit.id)
	world.issue({ type: 'order', player, entities: ids, order: { type: 'move', point: { x: 19, z: 14 } } })
	world.issue({ type: 'order', player, entities: ids, order: { type: 'hold' }, queue: true })
})

export const resetHighGround = defineCommand('mechanics.resetHighGround', {}, (world) => layOut(world))

export const highGround: ExampleDef = {
	id: 'mechanics-high-ground',
	category: 'mechanics',
	title: 'Fog of war and high ground',
	summary:
		'You see only what your units see, and nobody sees up a cliff. Walk under the cliff and arrows come from the dark; climb the ramp and the archers on the plateau are seen, and fought.',
	tags: ['fog', 'fog of war', 'sight', 'vision', 'cliff', 'high ground', 'ramp', 'reveal'],
	map: highGroundMap,
	reveal: false,
	start: (world) => layOut(world),
	source: ['examples/mechanics/highGround.ts', 'examples/mechanics/looks.ts']
}
