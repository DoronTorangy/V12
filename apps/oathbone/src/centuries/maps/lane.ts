/**
 * One lane in plain blocks: where the heroes and the delay are tried, one against one. The sworn are in the west and the forsworn in the east.
 * From each end: the home, the core with its two towers, the gatehouse, and two towers on the way
 */
import { createMap, type GameMap, LANE_SPAWNERS, type MapObject, type Vec2 } from '@v12-engine/engine'
import { SIDE_IDS, SIDES, type Side } from '../numbers'
import { tiles } from '../tiles'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'

export const LANE_MAP = 'The Drove'
const [WIDTH, DEPTH, MIDDLE] = [112, 44, 22]
/** How high the land beside the lane is: nobody walks there */
const BANK = 1

const COLORS: Record<Side, [number, number, number][]> = {
	sworn: [
		[0.25, 0.55, 0.95],
		[0.3, 0.8, 0.9],
		[0.45, 0.65, 1],
		[0.2, 0.7, 0.75],
		[0.55, 0.75, 0.95]
	],
	forsworn: [
		[0.95, 0.3, 0.2],
		[0.95, 0.55, 0.2],
		[0.85, 0.25, 0.4],
		[0.9, 0.7, 0.3],
		[0.8, 0.4, 0.25]
	]
}

/** The players of a match on any of the mode's maps: who sits on each side, and who each side's waves and towers belong to */
export function seated(map: GameMap, perSide: number, home: (side: Side, i: number) => Vec2): void {
	map.players = SIDE_IDS.flatMap((side) => {
		const { team, seats, keeper } = SIDES[side]
		const name = side === 'sworn' ? 'Sworn' : 'Forsworn'
		const slot = { team, race: undefined, resources: { gold: 0 } }
		return [
			...seats.slice(0, perSide).map((id, i) => ({ ...slot, id, name: `${name} ${i + 1}`, color: COLORS[side][i], start: home(side, i) })),
			{ ...slot, id: keeper, name, color: COLORS[side][0] }
		]
	})
}

export function laneMap(): GameMap {
	const map = createMap({ name: LANE_MAP, width: WIDTH, depth: DEPTH, players: 2, tileset: tiles.map(({ id }) => id), game: 'red-centuries' })
	const paint = (id: string) => 1 + tiles.findIndex((tile) => tile.id === id)
	for (let z = 0; z < DEPTH; z++)
		for (let x = 0; x < WIDTH; x++) {
			const cell = z * WIDTH + x
			const off = Math.abs(z + 0.5 - MIDDLE)
			const atHome = x < 24 || x >= WIDTH - 24
			const open = off < (atHome ? 15 : 9)
			if (!open) map.levels[cell] = BANK
			map.tiles[cell] = paint(!open ? 'rc.bank' : off < 2.5 ? 'rc.road' : atHome ? 'rc.yard' : 'rc.meadow')
		}
	/** So far from a side's own end, and so far across */
	const at = (side: Side, along: number, across = 0): Vec2 => ({ x: side === 'sworn' ? along : WIDTH - along, z: MIDDLE + across })
	seated(map, 1, (side) => at(side, 8))
	let id = 1
	const put = (type: string, owner: number, where: Vec2, name?: string) => {
		const object: MapObject = { id: id++, type, owner, x: where.x, z: where.z, facing: 0, scale: 1, ...(name && { name }) }
		map.objects.push(object)
	}
	for (const side of SIDE_IDS) {
		const { keeper, team } = SIDES[side]
		put(CORE, keeper, at(side, 15))
		for (const across of [-4, 4]) put(CORE_TOWER, keeper, at(side, 20, across))
		put(GATEHOUSE, keeper, at(side, 27.5, 3.5), `${side}.middle.gate`)
		put(TOWER, keeper, at(side, 34, 4), `${side}.middle.inner`)
		put(TOWER, keeper, at(side, 46, 4), `${side}.middle.outer`)
		put(SHOP, keeper, at(side, 6, -4))
		map.points.push({ id: 300 + team, name: `home.${team}`, ...at(side, 8), facing: 0 })
	}
	const ends = [at('sworn', 22), at('forsworn', 22)]
	map.paths.push({ id: 100, name: 'middle', points: ends, width: 4 })
	map.data[LANE_SPAWNERS] = SIDE_IDS.map((side, i) => ({ id: 200 + i, ...ends[i], data: { player: SIDES[side].keeper, lane: 100 } }))
	return map
}
