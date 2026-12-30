/**
 * Sight that stops at trees (`FogSettings.sightStops`, in this game's rules): a path through a wood is lit as a path, its first trees with
 * it, and what lies behind them stays dark. A camp waits in a clearing the path passes: the party walks by it unseen and unseeing, until
 * the trees between them are felled
 */
import { createMap, defineCommand, exactMath, type GameMap, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, tiles } from '../define'
import { TREE } from '../nature/grass'
import { plant } from '../nature/land'

const SIZE = 48
/** The path's bends, from where the party starts to where it comes out, and how far to each side of it nothing grows */
const BENDS = [
	{ x: 5, z: 12 },
	{ x: 16, z: 12 },
	{ x: 24, z: 20 },
	{ x: 24, z: 30 },
	{ x: 34, z: 37 },
	{ x: 44, z: 37 }
]
const ASIDE = 2.5
/** The clearing off the path, and the camp in it */
const CLEARING = { x: 33, z: 25, radius: 3.5 }
/** The trees that stand between the path and the clearing */
const BETWEEN = { x0: 25, x1: 31, z0: 22, z1: 28 }

/** How far a point is from the path */
function fromPath(x: number, z: number): number {
	let least = Infinity
	for (let i = 1; i < BENDS.length; i++) {
		const [a, b] = [BENDS[i - 1], BENDS[i]]
		const [dx, dz] = [b.x - a.x, b.z - a.z]
		const share = Math.min(Math.max(((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz), 0), 1)
		least = Math.min(least, exactMath.hypot(x - a.x - dx * share, z - a.z - dz * share))
	}
	return least
}

function woodMap(): GameMap {
	const map = createMap({
		name: 'A path through a wood',
		width: SIZE,
		depth: SIZE,
		players: 2,
		game: 'examples',
		tileset: tiles.map((each) => each.id)
	})
	const [grass, dirt] = ['grass', 'dirt'].map((tile) => map.tileset.indexOf(tile) + 1)
	for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) map.tiles[z * SIZE + x] = fromPath(x + 0.5, z + 0.5) < 1.6 ? dirt : grass
	map.players[0].start = BENDS[0]
	map.players[1].start = CLEARING
	return map
}

/** A tree on every second cell, wherever the path and the clearing leave room */
const trees = () => {
	const places: { x: number; z: number }[] = []
	for (let z = 0; z < SIZE; z += 2)
		for (let x = (z / 2) % 2; x < SIZE; x += 2)
			if (fromPath(x + 0.5, z + 0.5) > ASIDE && exactMath.hypot(x + 0.5 - CLEARING.x, z + 0.5 - CLEARING.z) > CLEARING.radius) places.push({ x, z })
	return places
}

function layOut(world: World): void {
	for (const each of [...world.entities.values()]) if (each.alive) world.kill(each, undefined, false, 'removed')
	plant(world, trees())
	;[UNIT.footman, UNIT.footman, UNIT.knight, UNIT.archer].forEach((type, i) =>
		world.spawn(type, { at: { x: BENDS[0].x + 2 - Math.floor(i / 2) * 1.5, z: BENDS[0].z - 0.7 + (i % 2) * 1.4 }, owner: PLAYER })
	)
	for (let i = 0; i < 3; i++) world.spawn(UNIT.footman, { at: { x: CLEARING.x, z: CLEARING.z - 2 + i * 2 }, owner: ENEMY }).order('hold')
}

/** The party walks along the path to its end */
export const walkPath = defineCommand('mechanics.walkPath', {}, (world, player) => {
	const ids = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player).map((unit) => unit.id)
	BENDS.slice(1).forEach((point, i) => world.issue({ type: 'order', player, entities: ids, order: { type: 'move', point }, queue: i > 0 }))
})

/** The trees between the path and the clearing fall */
export const fellTrees = defineCommand('mechanics.fellTrees', {}, (world) => {
	for (const each of [...world.entities.values()]) {
		const { x, z } = each.pos
		if (each.def.id === TREE && each.alive && x > BETWEEN.x0 && x < BETWEEN.x1 && z > BETWEEN.z0 && z < BETWEEN.z1)
			world.kill(each, undefined, false, 'felled')
	}
})

export const resetWood = defineCommand('mechanics.resetWood', {}, (world) => layOut(world))

export const woodPath: ExampleDef = {
	id: 'mechanics-wood-path',
	category: 'mechanics',
	title: 'A path through a wood',
	summary:
		'Nobody sees through a wood: the path lights up as a path, and what lies behind the trees stays dark. Walk past a camp you cannot see, then fell the trees between you.',
	tags: ['fog', 'fog of war', 'sight', 'vision', 'trees', 'wood', 'line of sight', 'path'],
	map: woodMap,
	reveal: false,
	start: (world) => layOut(world),
	source: ['examples/mechanics/woodPath.ts', 'examples/mechanics/looks.ts', 'rules.ts']
}
