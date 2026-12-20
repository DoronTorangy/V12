/**
 * The MOBA examples' maps, made in code: a field of two sides (blue, the player, and red), and on it one lane with a
 * spawner at each end, or camps of creeps in a jungle. The engine alone
 */
import { createMap, type GameMap, LANE_SPAWNERS, type Vec2 } from '@v12-engine/engine'
import { tiles } from '../define'

/** The two sides: the player's (blue) and the one it plays against (red), as the shared units say them */
export const BLUE = 1
export const RED = 2

/**
 * A field of two sides, painted grass, each side a team of its own with gold to spend and a home (`home.<team>`, where
 * a hero comes back after it falls)
 */
export function mobaField(options: { name: string; width: number; depth: number; blue: Vec2; red: Vec2; gold?: number }): GameMap {
	const { name, width, depth, blue, red, gold = 0 } = options
	const map = createMap({ name, width, depth, players: 2, game: 'examples', tileset: tiles.map((each) => each.id) })
	map.tiles.fill(map.tileset.indexOf('grass') + 1)
	const sides = [
		{ at: blue, name: 'Blue', color: [0.2, 0.45, 0.95] as [number, number, number] },
		{ at: red, name: 'Red', color: [0.9, 0.2, 0.18] as [number, number, number] }
	]
	sides.forEach((side, i) => {
		map.players[i] = { ...map.players[i], name: side.name, team: i + 1, color: side.color, start: side.at, resources: { gold } }
		map.points.push({ id: 900 + i, name: `home.${i + 1}`, x: side.at.x, z: side.at.z, facing: 0 })
	})
	return map
}

/** The lane: west (blue) to east (red), along the middle of a long field */
export const LANE = { width: 72, depth: 28, from: { x: 5, z: 14 }, to: { x: 67, z: 14 } }

/** Where the lane's towers stand, a side's first: two a side, beside the lane, the outer one nearer the middle */
export const TOWERS = {
	blue: [
		{ x: 16.5, z: 16.5 },
		{ x: 27.5, z: 11.5 }
	],
	red: [
		{ x: 55.5, z: 11.5 },
		{ x: 44.5, z: 16.5 }
	]
}

/**
 * One lane between the two sides: a path painted as a road, a spawner at each end (`LANE_SPAWNERS`: whose waves, which
 * lane), and the heroes' homes behind the spawners
 */
export function laneMap(): GameMap {
	const map = mobaField({ name: 'One lane', width: LANE.width, depth: LANE.depth, blue: { x: 3, z: 14 }, red: { x: 69, z: 14 }, gold: 500 })
	const lane = 100
	map.paths.push({ id: lane, name: 'mid', points: [LANE.from, { x: 36, z: 14 }, LANE.to], width: 4, paint: 'road' })
	map.data[LANE_SPAWNERS] = [
		{ id: 200, x: LANE.from.x, z: LANE.from.z, data: { player: BLUE, lane } },
		{ id: 201, x: LANE.to.x, z: LANE.to.z, data: { player: RED, lane } }
	]
	return map
}

/** A jungle between two lanes' worth of field: camps of creeps that come back a while after they are cleared */
export function jungleMap(): GameMap {
	const map = mobaField({ name: 'Jungle', width: 48, depth: 48, blue: { x: 6, z: 6 }, red: { x: 42, z: 42 }, gold: 500 })
	map.camps.push(
		{ id: 400, x: 18, z: 24, units: ['mobaRaider', 'mobaRaider', 'mobaRaider'], name: 'Raiders', respawn: 20 },
		{ id: 401, x: 30, z: 20, units: ['mobaBrute'], name: 'Brute', respawn: 30 }
	)
	return map
}
