/**
 * Finding the way: crates stacked into a maze, and units sent from its one corner to the other.
 * Each crate is a building of one cell, so it shuts its cell to walkers; the engine finds a path round them all, and
 * cuts the ground's paths anew where crates are taken away or put down while the game runs
 */
import { defineCommand, number, type UnitTypeDef, type World } from '@v12-engine/engine'
import { PLAYER, UNIT } from '../common/units'
import { type ExampleDef, exampleField } from '../define'

/** A crate: a building of one cell that nobody fights, and that cannot be hurt. A maze is made of them */
export const crate: UnitTypeDef = {
	id: 'mechanicsCrate',
	name: 'Crate',
	kind: 'building',
	radius: 0.5,
	footprint: { w: 1, d: 1 },
	stats: { health: 100 },
	sight: 0,
	invulnerable: true,
	ignored: true
}

/** Rooms of the maze a side, each two cells wide with a cell of wall between: wide enough to walk at full speed */
const ROOMS = 7
/** The cell the maze starts at, both ways: the field is 32 a side and the maze 22 */
const AT = 5
/** Cells of the maze a side, its outer wall too: shut all round, so that the only way is through */
const SIDE = ROOMS * 3 + 1
/** Where the runners start, in the first room of the maze (its south-west corner), and where they go, the last room */
const FROM = { x: AT + 2, z: AT + 2 }
const TO = { x: AT + SIDE - 2, z: AT + SIDE - 2 }

/**
 * The walls of a maze of `ROOMS` by `ROOMS` rooms, a passage dug from each room to one it had not reached yet (a
 * depth-first walk), drawn from `seed`: true for a cell that is wall. The same seed is the same maze
 */
export function mazeWalls(seed: number): boolean[] {
	let state = (seed * 2654435761) >>> 0 || 1
	const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296
	const wall = new Array<boolean>(SIDE * SIDE).fill(true)
	const dig = (x: number, z: number) => {
		wall[z * SIDE + x] = false
		wall[z * SIDE + x + 1] = false
		wall[(z + 1) * SIDE + x] = false
		wall[(z + 1) * SIDE + x + 1] = false
	}
	const seen = new Set<number>()
	const stack = [0]
	seen.add(0)
	dig(1, 1)
	while (stack.length) {
		const room = stack[stack.length - 1]
		const rx = room % ROOMS
		const rz = Math.floor(room / ROOMS)
		const next = [
			[rx + 1, rz],
			[rx - 1, rz],
			[rx, rz + 1],
			[rx, rz - 1]
		].filter(([x, z]) => x >= 0 && z >= 0 && x < ROOMS && z < ROOMS && !seen.has(z * ROOMS + x))
		if (!next.length) {
			stack.pop()
			continue
		}
		const [nx, nz] = next[Math.floor(random() * next.length)]
		// the room, and the wall between the two: two cells from the nearer room's inner half into the wall
		dig(nx * 3 + 1, nz * 3 + 1)
		if (nx !== rx) dig(Math.min(rx, nx) * 3 + 2, rz * 3 + 1)
		else dig(rx * 3 + 1, Math.min(rz, nz) * 3 + 2)
		seen.add(nz * ROOMS + nx)
		stack.push(nz * ROOMS + nx)
	}
	return wall
}

/** Takes every crate away and stacks a maze of `seed` */
function buildMaze(world: World, seed: number): void {
	// of every entity: a crate is no player's and only stands there, scenery, which `world.units` (the entities that act) leaves out
	for (const entity of [...world.entities.values()]) if (entity.alive && entity.def.id === crate.id) world.kill(entity, undefined, false, 'removed')
	const walls = mazeWalls(seed)
	for (let z = 0; z < SIDE; z++)
		for (let x = 0; x < SIDE; x++) if (walls[z * SIDE + x]) world.spawn(crate.id, { at: { x: AT + x + 0.5, z: AT + z + 0.5 }, owner: 0 })
}

/** The three runners in the first room: a footman, an archer and the knight, each finding its own way */
function runners(world: World): void {
	for (const unit of [...world.units.values()]) if (unit.owner === PLAYER) world.kill(unit, undefined, false, 'removed')
	;[UNIT.footman, UNIT.archer, UNIT.knight].forEach((type, i) =>
		world.spawn(type, { at: { x: FROM.x + (i % 2) * 0.9 - 0.45, z: FROM.z + (i - 1) * 0.7 }, owner: PLAYER })
	)
}

/** Sends the runners through: to the far corner, or back to the first when they stand past the middle */
export const run = defineCommand('mechanics.run', {}, (world, player) => {
	const units = [...world.units.values()].filter((unit) => unit.alive && unit.owner === player)
	const past = units.some((unit) => unit.pos.x > AT + SIDE / 2)
	world.issue({ type: 'order', player, entities: units.map((unit) => unit.id), order: { type: 'move', point: past ? FROM : TO } })
})

/** A new maze of the seed, the runners back in the first room */
export const newMaze = defineCommand('mechanics.maze', { seed: number }, (world, _player, { seed }) => {
	buildMaze(world, seed)
	runners(world)
})

export const maze: ExampleDef = {
	id: 'mechanics-maze',
	category: 'mechanics',
	title: 'Paths through a maze',
	summary:
		'A maze of crates, and three units in its corner that find their own way to the far one. Press Run, or right-click anywhere in it; New maze stacks another, and the paths are cut again at once.',
	tags: ['pathfinding', 'path', 'navigation', 'maze', 'obstacles', 'walls'],
	map: () => exampleField({ name: 'Maze', size: 32, tile: 'dirt' }),
	start: (world) => {
		buildMaze(world, 1)
		runners(world)
	},
	source: ['examples/mechanics/maze.ts', 'examples/mechanics/looks.ts']
}
