/** What a mission needs kept free of scenery: `open` lets small things grow and nothing solid, `bare` lets nothing */
import type { GameMap } from '@v12-engine/engine'
import type { Field } from './fields'
import { eachCell } from './land'

export type Kept = 'free' | 'open' | 'bare'
const VALUE: Record<Kept, number> = { free: 0, open: 1, bare: 2 }

const kept = new WeakMap<GameMap, Uint8Array>()

/** How much of each cell is kept free of what grows on it */
export function keptOf(map: GameMap): Uint8Array {
	let cells = kept.get(map)
	if (!cells) kept.set(map, (cells = new Uint8Array(map.width * map.depth)))
	return cells
}

/** Keeps the place of a field free. Before anything is grown there: what stands already stays */
export function keep(map: GameMap, field: Field, how: 'open' | 'bare' = 'open'): void {
	const cells = keptOf(map)
	eachCell(map, (cell, x, z) => {
		if (field(x, z) > 0.4) cells[cell] = Math.max(cells[cell], VALUE[how])
	})
}

/** The room things take from each other: a tree's crown, a rock. Kept in squares of a few cells, so asking is quick */
const SQUARE = 4
class Room {
	private readonly squares = new Map<number, { x: number; z: number; radius: number }[]>()

	fits(x: number, z: number, radius: number): boolean {
		const [sx, sz] = [Math.floor(x / SQUARE), Math.floor(z / SQUARE)]
		const reach = Math.ceil((radius + 5) / SQUARE)
		for (let dz = -reach; dz <= reach; dz++)
			for (let dx = -reach; dx <= reach; dx++)
				for (const each of this.squares.get((sz + dz) * 4096 + sx + dx) ?? [])
					if (Math.hypot(each.x - x, each.z - z) < each.radius + radius) return false
		return true
	}

	take(x: number, z: number, radius: number): void {
		const key = Math.floor(z / SQUARE) * 4096 + Math.floor(x / SQUARE)
		const square = this.squares.get(key)
		if (square) square.push({ x, z, radius })
		else this.squares.set(key, [{ x, z, radius }])
	}
}

const rooms = new WeakMap<GameMap, Room>()
export function roomOf(map: GameMap): Room {
	let room = rooms.get(map)
	if (!room) rooms.set(map, (room = new Room()))
	return room
}
