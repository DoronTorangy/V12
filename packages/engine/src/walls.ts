import type { Rect, Vec2 } from './math'
import type { GamePack } from './packs/pack'
import type { Entity } from './entity'
import { defineEngineEvent } from './events'
import { bool, id, ids, optional, point, string } from './fields'
import { defineCommand } from './commands'
import { defineComponent } from './components'
import { defineHook } from './hooks'
import { constructionSite } from './systems/construction'
import { createOrder, giveOrder } from './orders/queue'
import type { World } from './world'

/*
 * Walls (master plan OH9): pieces of a wall type (a building of one cell, `UnitTypeDef.wall: { family }`) join with the
 * pieces of their family next to them. Each piece's shape (`single`, `end`, `straight`, `corner`, `tee`, `cross`) and
 * which way it faces follow from its neighbours as pieces come and go, as its `look` (the model its type draws it with,
 * `UnitLook.looks`), and `wallJoined` says so. A line of them is laid along a drag (`wallLine`): by the editor's wall
 * tool on a map, by a builder's orders in a game (`buildLineCommand`)
 */

/**
 * What a piece of wall is, among its family's: its shape, by the pieces of its family beside it
 *
 * @beta
 */
export type WallShape = 'single' | 'end' | 'straight' | 'corner' | 'tee' | 'cross'

/**
 * A piece of wall took another shape, or turned: a piece came or went beside it
 *
 * @beta
 */
export const wallJoined = defineEngineEvent<{ entity: number; shape: WallShape; facing: number }>({ id: 'core.wallJoined', replicate: 'everyone' })

/** The four sides, as the cell beside and the facing toward it */
const SIDES = [
	{ dx: 1, dz: 0, facing: 0 },
	{ dx: 0, dz: 1, facing: Math.PI / 2 },
	{ dx: -1, dz: 0, facing: Math.PI },
	{ dx: 0, dz: -1, facing: -Math.PI / 2 }
] as const

const near: Entity[] = []

/** The live piece of a family standing on the cell of this point: by its footprint, a gate wider than a cell too */
function pieceAt(world: World, family: string, x: number, z: number): Entity | undefined {
	const cx = Math.floor(x) + 0.5
	const cz = Math.floor(z) + 0.5
	for (const other of world.spatial.query(cx, cz, 2, near)) {
		if (!other.alive || other.def.wall?.family !== family) continue
		const rect = other.rect
		if (Math.abs(cx - rect.x) < rect.hw && Math.abs(cz - rect.z) < rect.hd) return other
	}
	return undefined
}

/** The cell just past a piece's side: the next cell for a piece of one, past its footprint for a wider one (a gate) */
const besideOf = (rect: Rect, dx: number, dz: number): Vec2 => ({ x: rect.x + dx * (rect.hw + 0.5), z: rect.z + dz * (rect.hd + 0.5) })

/**
 * The shape of a piece by the sides it has a piece of its family on (east, north, west, south), and which way it faces:
 * an end toward its one neighbour, a straight piece along its line, a corner toward the first of its two sides, a tee
 * toward the side it has none on
 *
 * @internal
 */
export function wallShapeOf(sides: readonly [boolean, boolean, boolean, boolean]): { shape: WallShape; facing: number } {
	const count = sides.filter(Boolean).length
	if (count === 0) return { shape: 'single', facing: 0 }
	if (count === 4) return { shape: 'cross', facing: 0 }
	if (count === 1) return { shape: 'end', facing: SIDES[sides.indexOf(true)].facing }
	if (count === 3) return { shape: 'tee', facing: SIDES[(sides.indexOf(false) + 2) % 4].facing }
	// two: across from each other, or a corner
	if (sides[0] === sides[2]) return { shape: 'straight', facing: sides[0] ? 0 : Math.PI / 2 }
	const first = sides[0] && sides[1] ? 0 : sides[1] && sides[2] ? 1 : sides[2] && sides[3] ? 2 : 3
	return { shape: 'corner', facing: SIDES[first].facing }
}

/** Works out a piece's shape from its neighbours again, and says so where it changed */
function reshape(world: World, piece: Entity): void {
	const family = piece.def.wall?.family
	if (!family || !piece.alive) return
	const rect = piece.rect
	const sides = SIDES.map(({ dx, dz }) => {
		const beside = besideOf(rect, dx, dz)
		return !!pieceAt(world, family, beside.x, beside.z)
	}) as unknown as [
		boolean,
		boolean,
		boolean,
		boolean
	]
	const { shape, facing } = wallShapeOf(sides)
	// a gate turns along its line, and keeps its look: open or shut
	const look = piece.def.wall?.gate ? piece.look : shape
	if (piece.look === look && piece.facing === facing) return
	piece.look = look
	piece.facing = facing
	world.events.emit(wallJoined, { entity: piece.id, shape, facing })
}

/** A piece and the pieces of its family beside it, shaped again: one came, or went */
function reshapeAround(world: World, rect: Rect, family: string, self?: Entity): void {
	if (self) reshape(world, self)
	for (const { dx, dz } of SIDES) {
		const beside = besideOf(rect, dx, dz)
		const other = pieceAt(world, family, beside.x, beside.z)
		if (other && other !== self) reshape(world, other)
	}
}

/**
 * The cells of a wall along a drag, as the genre lays one: along the longer of its two directions first, then the
 * other, a cell's middle each (`x + 0.5`), from where it started to where it ended, each once
 *
 * @beta
 */
export function wallLine(from: Vec2, to: Vec2): Vec2[] {
	const x0 = Math.floor(from.x)
	const z0 = Math.floor(from.z)
	const x1 = Math.floor(to.x)
	const z1 = Math.floor(to.z)
	const cells: Vec2[] = []
	const stepX = Math.sign(x1 - x0)
	const stepZ = Math.sign(z1 - z0)
	const alongX = Math.abs(x1 - x0) >= Math.abs(z1 - z0)
	let x = x0
	let z = z0
	cells.push({ x: x + 0.5, z: z + 0.5 })
	const walk = (axis: 'x' | 'z') => {
		if (axis === 'x')
			while (x !== x1) {
				x += stepX
				cells.push({ x: x + 0.5, z: z + 0.5 })
			}
		else
			while (z !== z1) {
				z += stepZ
				cells.push({ x: x + 0.5, z: z + 0.5 })
			}
	}
	walk(alongX ? 'x' : 'z')
	walk(alongX ? 'z' : 'x')
	return cells
}

/**
 * Lays a wall along a drag with the player's builders: a build order for each cell of the line (`wallLine`), queued
 * after one another (after what they were doing, with `queue`), for the first builder of theirs among the ids that can
 * build the type. What cannot be built where it is (a unit, a tree in the way) is refused there as one built by hand is
 *
 * @beta
 */
export const buildLineCommand = defineCommand(
	'buildLine',
	{ entities: ids, unitType: string, from: point, to: point, queue: optional(bool) },
	(world, player, command) => {
		if (!world.registry.units.has(command.unitType)) return
		const builder = command.entities
			.map((id) => world.get(id))
			.find((entity) => entity?.alive && entity.owner === player && entity.def.builds?.includes(command.unitType))
		if (!builder) return
		wallLine(command.from, command.to).forEach((cell, index) => {
			giveOrder(world, builder, createOrder(world, { type: 'build', unitType: command.unitType, point: cell }), index > 0 || !!command.queue)
		})
	}
)

/**
 * A gate of a wall (`UnitTypeDef.wall.gate`): whether it stands open, every screen told. Open, it is in nobody's way,
 * whoever walks; shut, it is a piece of the wall. Its owner opens and shuts it (`wallGateCommand`, `setWallGate`)
 *
 * @beta
 */
export const wallGate = defineComponent<{ open: boolean }>({ id: 'walls.gate', replicate: 'everyone',
	// put up shut
	onSpawn(entity) {
		if (!entity.def.wall?.gate) return
		entity.set(wallGate, { open: false })
		entity.look = 'shut'
	},
	passable: (gate) => gate.open })

/**
 * A gate of a wall opened or shut (`setWallGate`)
 *
 * @beta
 */
export const wallGateChanged = defineEngineEvent<{ entity: number; open: boolean }>({ id: 'core.wallGateChanged', replicate: 'everyone' })

/**
 * Opens or shuts a gate of a wall, for everyone: open, what walks goes through its cell, whoever's; shut, around it.
 * Its look is `open` or `shut`. False for what is no gate, or one still going up
 *
 * @beta
 */
export function setWallGate(world: World, gate: Entity, open: boolean): boolean {
	const now = gate.get(wallGate)
	if (!now || !gate.alive || gate.has(constructionSite)) return false
	if (now.open === open) return true
	gate.set(wallGate, { open })
	gate.look = open ? 'open' : 'shut'
	if (open) world.nav.removeObstacle(gate.id)
	else if (!world.nav.addObstacle(gate.id, gate.rect))
		world.log.warn('navigation', `There is no room for another obstacle: the gate ${gate.id} does not block the way`, { entity: gate.id })
	world.events.emit(wallGateChanged, { entity: gate.id, open })
	return true
}

/**
 * Its owner opens or shuts a gate of a wall (`setWallGate`), for everyone
 *
 * @beta
 */
export const wallGateCommand = defineCommand('wallGate', { entity: id, open: bool }, (world, player, command) => {
	const gate = world.get(command.entity)
	if (gate?.owner === player) setWallGate(world, gate, command.open)
})

/**
 * Walls for a game: its pieces (types with `wall: { family }`) join with their neighbours as they are put down and
 * taken away, and a builder lays a line of them (`buildLineCommand`). A game's pieces draw by their shape with
 * `UnitLook.looks` (`single`, `end`, `straight`, `corner`, `tee`, `cross`); its gates (`wall.gate`) by `open` and `shut`,
 * opened and shut by their owner (`wallGateCommand`)
 *
 * @beta
 */
export function wallsPack(): GamePack {
	const spawnHook = defineHook({
		hook: 'spawn',
		id: 'core.walls.spawn',
		run(world, entity) {
			const family = entity.def.wall?.family
			if (family) reshapeAround(world, entity.rect, family, entity)
		}
	})
	const removeHook = defineHook({
		hook: 'remove',
		id: 'core.walls.remove',
		run(world, entity) {
			const family = entity.def.wall?.family
			if (family) reshapeAround(world, entity.rect, family)
		}
	})
	return {
		id: 'walls',
		commands: [buildLineCommand, wallGateCommand],
		components: [wallGate],
		events: [wallJoined, wallGateChanged],
		hooks: [spawnHook, removeHook]
	}
}
