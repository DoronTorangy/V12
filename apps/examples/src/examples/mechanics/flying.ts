/**
 * Flying units: a unit type with `flying: true` goes straight over cliffs, trees and buildings, and is hit only by
 * attacks that name the air in their `targets`. A ridge cuts the field in two, with one gap at its far end: walkers go
 * round by the gap, the gryphon flies over. A footman's sword cannot reach a flyer; a crossbow can
 */
import { createMap, defineCommand, type GameMap, type UnitTypeDef, type World } from '@v12-engine/engine'
import { ENEMY, PLAYER, UNIT } from '../common/units'
import { type ExampleDef, tiles } from '../define'

/** A gryphon rider: it flies, and its bolts hit the ground and the air */
export const gryphon: UnitTypeDef = {
	id: 'mechanicsGryphon',
	name: 'Gryphon Rider',
	kind: 'unit',
	radius: 0.6,
	flying: true,
	stats: { health: 500, attackDamage: 22, attackSpeed: 0.8, attackRange: 4.5, armor: 10, moveSpeed: 5 },
	sight: 12,
	turnRate: 6,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 14, targets: ['ground', 'air'] }]
}

/** A crossbowman: an archer whose bolts reach the air as well as the ground. The shared archer's reach the ground alone */
export const crossbowman: UnitTypeDef = {
	id: 'mechanicsCrossbowman',
	name: 'Crossbowman',
	kind: 'unit',
	radius: 0.42,
	stats: { health: 300, attackDamage: 16, attackSpeed: 1, attackRange: 7, moveSpeed: 4.2 },
	sight: 11,
	attacks: [{ damagePoint: 0.5, acquisitionRange: 8, projectileSpeed: 26, targets: ['ground', 'air'] }]
}

const SIZE = 40
/** The ridge: the cells between these, all the way down the field but for the gap at its far end */
const RIDGE = { x0: 18, x1: 22, gapZ0: 33, gapZ1: 37 }
const WEST = { x: 8, z: 10 }
const EAST = { x: 32, z: 10 }

/** A field cut by a rocky ridge one level up, its faces cliffs, with a gap through it at the far end */
function ridgeMap(): GameMap {
	const map = createMap({ name: 'Ridge', width: SIZE, depth: SIZE, players: 2, game: 'examples', tileset: tiles.map((each) => each.id) })
	map.tiles.fill(map.tileset.indexOf('grass') + 1)
	const rock = map.tileset.indexOf('rock') + 1
	for (let z = 0; z < SIZE; z++) {
		if (z >= RIDGE.gapZ0 && z < RIDGE.gapZ1) continue
		for (let x = RIDGE.x0; x < RIDGE.x1; x++) {
			map.levels[z * SIZE + x] = 1
			map.tiles[z * SIZE + x] = rock
		}
	}
	map.players[0].start = { x: 20, z: 14 }
	map.players[1].start = EAST
	return map
}

/** The player's three on the west side, the enemy's taken away */
function layOut(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.alive) world.kill(unit, undefined, false, 'removed')
	world.spawn(UNIT.footman, { at: { x: WEST.x, z: WEST.z - 1.5 }, owner: PLAYER })
	world.spawn(crossbowman.id, { at: { x: WEST.x, z: WEST.z }, owner: PLAYER })
	world.spawn(gryphon.id, { at: { x: WEST.x, z: WEST.z + 1.5 }, owner: PLAYER })
}

/** All three go to the other side of the ridge, or back: each by its own way */
export const cross = defineCommand('mechanics.cross', {}, (world, player) => {
	for (const unit of world.units.values()) {
		if (!unit.alive || unit.owner !== player) continue
		const to = unit.pos.x < SIZE / 2 ? EAST : WEST
		unit.order('move', { x: to.x, z: to.z + (unit.def.id === UNIT.footman ? -1.5 : unit.def.id === gryphon.id ? 1.5 : 0) })
	}
})

/** Two enemy gryphons fly in at the player's units: the footman can only watch them */
export const flyIn = defineCommand('mechanics.flyIn', {}, (world, player) => {
	const mine = [...world.units.values()].find((unit) => unit.alive && unit.owner === player)
	const at = mine?.pos ?? WEST
	for (let i = 0; i < 2; i++) world.spawn(gryphon.id, { at: { x: at.x + 10, z: at.z + 14 + i * 2 }, owner: ENEMY }).order('attackMove', at)
})

export const resetFlying = defineCommand('mechanics.resetFlying', {}, (world) => layOut(world))

export const flying: ExampleDef = {
	id: 'mechanics-flying',
	category: 'mechanics',
	title: 'Flying units',
	summary:
		'A gryphon flies straight over the ridge while the footman and the crossbowman walk round by its gap. Send enemy flyers: the footman cannot hit them, the crossbowman and the gryphon can.',
	tags: ['flying', 'air', 'flyer', 'anti-air', 'cliff', 'targets'],
	map: ridgeMap,
	start: (world) => layOut(world),
	source: ['examples/mechanics/flying.ts', 'examples/mechanics/looks.ts']
}
