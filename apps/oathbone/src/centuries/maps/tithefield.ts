/**
 * The Tithefield in plain blocks (`design/red-centuries/plan.md`, 3): three lanes, a river across the middle, a jungle on each side. The sworn's home is in
 * the south-west and the forsworn's in the north-east. One half is the other with x and z changed about, so every lane is as long for both, and every
 * camp as far. Written with the sworn at the far end of z and turned over at the end (`upright`). All that is not opened here is a bank nobody walks on.
 *
 * This is the land as the rules have it, bare: quick to make, for tests and for computers alone. What is played on is the same land painted, planted
 * and built over (`scripts/maps/tithefield.ts`, written to `tithefield.vgmap.json`, fetched by `dressed.ts`): after a change here, write it again
 * with `npm run maps -w oathbone -- tithefield`, or `tests/centuriesField.test.ts` says so
 */
import { createMap, type GameMap, LANE_SPAWNERS, MAP_NEUTRAL, type Vec2 } from '@v12-engine/engine'
import { type CampKind, CAMPS } from '../jungle'
import { SIDE_IDS, SIDES, type Side } from '../numbers'
import { GRASS, tiles } from '../tiles'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'
import { seated } from './lane'

export const TITHEFIELD = 'The Tithefield'
/** The part that is played, each way, in cells */
export const SIZE = 128
/** The land round it that nobody walks on, so that nobody sees an end of it. Every place of the map is so much further in than it is written here */
export const MARGIN = 36
/** The middle of the map, each way: what lies over it in z is toward the forsworn's Salt Road, as it is seen */
export const MIDDLE = MARGIN + SIZE / 2
const BANK = 1
/** A bank is as high as a person: enough that nobody walks up it or sees over it, and not so much that it is a wall from edge to edge */
const BANK_HEIGHT = 1.7

const turned = ({ x, z }: Vec2): Vec2 => ({ x: z, z: x })
const of = (side: Side, point: Vec2): Vec2 => (side === 'sworn' ? point : turned(point))

const HOME: Vec2 = { x: 13, z: 115 }
/** The lanes from the sworn's end: with x and z changed about, each is itself from the other end */
export const LANES: Record<'salt' | 'gallows' | 'ash', Vec2[]> = {
	salt: [
		{ x: 13, z: 98 },
		{ x: 13, z: 24 },
		{ x: 24, z: 13 },
		{ x: 98, z: 13 }
	],
	gallows: [
		{ x: 26, z: 102 },
		{ x: 102, z: 26 }
	],
	ash: [
		{ x: 30, z: 115 },
		{ x: 104, z: 115 },
		{ x: 115, z: 104 },
		{ x: 115, z: 30 }
	]
}
const LANE_NAMES = Object.keys(LANES) as (keyof typeof LANES)[]
/** How far along its lane, from its own end, each side's gatehouse and towers stand, and which way off it */
const STANDS: Record<keyof typeof LANES, { gate: number; inner: number; outer: number; off: 1 | -1 }> = {
	salt: { gate: 3, inner: 26, outer: 52, off: -1 },
	gallows: { gate: 3, inner: 19, outer: 35, off: 1 },
	ash: { gate: 3, inner: 26, outer: 52, off: 1 }
}
/** How far beside the middle of the lane they stand */
const BESIDE = 4

/** The river, from corner to corner, and its two pits */
const RIVER: Vec2[] = [
	{ x: 20, z: 20 },
	{ x: 108, z: 108 }
]
export const PITS: Vec2[] = [
	{ x: 41, z: 41 },
	{ x: 87, z: 87 }
]

/** How far apart the arches of the Last Door stand, each way */
const ARCHES = 2.8

/** The sworn's half of the jungle */
const JUNGLE: { kind: CampKind; at: Vec2 }[] = [
	{ kind: 'gateEater', at: { x: 28, z: 52 } },
	{ kind: 'hangingWood', at: { x: 28, z: 76 } },
	{ kind: 'choir', at: { x: 46, z: 64 } },
	{ kind: 'lampHermit', at: { x: 78, z: 99 } },
	{ kind: 'kilnNest', at: { x: 54, z: 99 } }
]
const DIGGERS: Vec2[] = [
	{ x: 29, z: 29 },
	{ x: 99, z: 99 }
]
/** The ways between the camps, the lanes and the river, on the sworn's half */
const WAYS: Vec2[][] = [
	[
		{ x: 13, z: 64 },
		{ x: 28, z: 64 }
	],
	[
		{ x: 28, z: 40 },
		{ x: 28, z: 90 },
		{ x: 38, z: 90 }
	],
	[
		{ x: 28, z: 40 },
		{ x: 35, z: 35 }
	],
	[
		{ x: 28, z: 64 },
		{ x: 46, z: 64 },
		{ x: 55, z: 55 }
	],
	[
		{ x: 46, z: 64 },
		{ x: 50, z: 78 }
	],
	[
		{ x: 54, z: 115 },
		{ x: 54, z: 90 },
		{ x: 46, z: 82 }
	],
	[
		{ x: 54, z: 99 },
		{ x: 78, z: 99 },
		{ x: 92, z: 92 }
	],
	[
		{ x: 78, z: 115 },
		{ x: 78, z: 90 },
		{ x: 72, z: 72 }
	]
]
/** Where the grass stands high: by the pits, where the ways into the jungle begin, and in the lanes' corners */
const TALL: { at: Vec2; reach: number }[] = [
	{ at: { x: 28, z: 42 }, reach: 2.6 },
	{ at: { x: 21, z: 64 }, reach: 2.6 },
	{ at: { x: 37, z: 64 }, reach: 2.6 },
	{ at: { x: 54, z: 107 }, reach: 2.6 },
	{ at: { x: 78, z: 107 }, reach: 2.6 },
	{ at: { x: 86, z: 96 }, reach: 2.6 },
	{ at: { x: 49, z: 73 }, reach: 2.4 },
	{ at: { x: 50, z: 50 }, reach: 2.8 },
	{ at: { x: 78, z: 78 }, reach: 2.8 }
]

const between = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
const far = (a: Vec2, b: Vec2): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)

/** How far a place is from a line of points */
function offLine(line: readonly Vec2[], at: Vec2): number {
	let best = Infinity
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1], line[i]]
		const length = far(a, b) ** 2
		const t = Math.max(0, Math.min(((at.x - a.x) * (b.x - a.x) + (at.z - a.z) * (b.z - a.z)) / length, 1))
		best = Math.min(best, far(at, between(a, b, t)))
	}
	return best
}

/** The place so far along a line, moved so far to its side */
function along(line: readonly Vec2[], distance: number, beside: number): Vec2 {
	let left = distance
	for (let i = 1; i < line.length; i++) {
		const [a, b] = [line[i - 1], line[i]]
		const length = far(a, b)
		if (left > length && i < line.length - 1) {
			left -= length
			continue
		}
		const at = between(a, b, left / length)
		return { x: at.x - ((b.z - a.z) / length) * beside, z: at.z + ((b.x - a.x) / length) * beside }
	}
	return line[0]
}

/** A place as the map is seen: the screen has the far end of z at the top, the sworn start at the bottom, and the margin lies round it all */
export const upright = <T extends Vec2>(at: T): T => ({ ...at, x: at.x + MARGIN, z: MARGIN + SIZE - at.z })

/** Where a side's altar stands, behind the first tower of the middle lane, as the map is seen */
export const altarAt = (side: Side): Vec2 => upright(of(side, along(LANES.gallows, 27, -BESIDE)))

export function tithefield(): GameMap {
	const whole = SIZE + MARGIN * 2
	const map = createMap({
		name: TITHEFIELD,
		width: whole,
		depth: whole,
		players: 2,
		height: 4,
		tileset: tiles.map(({ id }) => id),
		game: 'red-centuries'
	})
	map.bounds = { x: MARGIN, z: MARGIN, width: SIZE, depth: SIZE }
	map.cliffHeight = BANK_HEIGHT
	map.levels.fill(BANK)
	const paint = (id: string) => 1 + tiles.findIndex((tile) => tile.id === id)
	const ways = WAYS.flatMap((way) => [way, way.map(turned)])
	const camps = [...JUNGLE.flatMap(({ at }) => [at, turned(at)]), ...DIGGERS]
	const homes = [HOME, turned(HOME)]
	const tall = TALL.flatMap(({ at, reach }) => [
		{ at, reach },
		{ at: turned(at), reach }
	])
	map.tiles.fill(paint('stubble'))
	const grass = new Uint8Array(whole * whole)
	for (let z = 0; z < SIZE; z++)
		for (let x = 0; x < SIZE; x++) {
			const cell = (MARGIN + SIZE - 1 - z) * whole + MARGIN + x
			const at = { x: x + 0.5, z: z + 0.5 }
			const edge = Math.min(at.x, at.z, SIZE - at.x, SIZE - at.z)
			const lane = Math.min(...LANE_NAMES.map((name) => offLine(LANES[name], at)))
			const home = Math.min(...homes.map((home) => far(home, at)))
			const river = offLine(RIVER, at)
			const pit = Math.min(...PITS.map((pit) => far(pit, at)))
			const camp = Math.min(...camps.map((camp) => far(camp, at)))
			const way = Math.min(...ways.map((way) => offLine(way, at)))
			const open = edge > 4 && (lane < 6.5 || home < 25 || river < 5.5 || pit < 9 || camp < 5.5 || way < 2.8)
			if (!open) continue
			map.levels[cell] = 0
			const high = lane > 4 && home > 26 && tall.some(({ at: middle, reach }) => far(middle, at) < reach)
			if (high) grass[cell] = 1
			const ground = high
				? 'poorGrass'
				: lane < 2.5
					? 'mudWay'
					: home < 25
						? 'wetFlags'
						: pit < 9 || river < 5.5
							? 'fenMud'
							: lane < 6.5
								? 'poorGrass'
								: 'plough'
			map.tiles[cell] = paint(ground)
		}
	map.cells = { ...map.cells, [GRASS]: grass }

	seated(map, 5, (side, i) => of(side, { x: HOME.x - 3 + i, z: HOME.z + 4 - i }))
	let id = 1
	const put = (type: string, owner: number, at: Vec2, name?: string) =>
		map.objects.push({ id: id++, type, owner, x: at.x, z: at.z, facing: 0, scale: 1, ...(name && { name }) })
	for (const side of SIDE_IDS) {
		const { keeper, team } = SIDES[side]
		put(CORE, keeper, of(side, { x: 20, z: 108 }))
		put(CORE_TOWER, keeper, of(side, { x: 21, z: 102 }))
		put(CORE_TOWER, keeper, of(side, { x: 26, z: 107 }))
		put(SHOP, keeper, of(side, { x: 9, z: 112 }))
		for (const name of LANE_NAMES) {
			const { gate, inner, outer, off } = STANDS[name]
			const stand = (distance: number) => of(side, along(LANES[name], distance, off * BESIDE))
			put(GATEHOUSE, keeper, stand(gate), `${side}.${name}.gate`)
			put(TOWER, keeper, stand(inner), `${side}.${name}.inner`)
			put(TOWER, keeper, stand(outer), `${side}.${name}.outer`)
		}
		// behind the first tower of the middle lane
		const altar = of(side, along(LANES.gallows, 27, -BESIDE))
		map.points.push({ id: 310 + team, name: `altar.${team}`, ...altar, facing: 0 })
		put('rc.altar', MAP_NEUTRAL, altar)
		map.points.push({ id: 300 + team, name: `home.${team}`, ...of(side, HOME), facing: 0 })
	}
	for (const [i, pit] of PITS.entries()) map.points.push({ id: 320 + i, name: `pit.${i}`, ...pit, facing: 0 })
	for (const [i, end] of RIVER.entries()) map.points.push({ id: 330 + i, name: `river.${i}`, ...end, facing: 0 })
	// the Last Door: an arch for each lane, across the river from the one's side to the other's
	for (const [i, name] of LANE_NAMES.entries()) {
		const at = { x: SIZE / 2 + (i - 1) * ARCHES, z: SIZE / 2 + (i - 1) * ARCHES }
		map.points.push({ id: 340 + i, name: `door.${name}`, ...at, facing: 0 })
		put('rc.arch', MAP_NEUTRAL, at)
	}
	for (const [i, name] of LANE_NAMES.entries()) map.paths.push({ id: 100 + i, name, points: LANES[name], width: 5 })
	map.data[LANE_SPAWNERS] = LANE_NAMES.flatMap((name, i) => [
		{ id: 200 + i * 2, ...LANES[name][0], data: { player: SIDES.sworn.keeper, lane: 100 + i } },
		{ id: 201 + i * 2, ...LANES[name].at(-1)!, data: { player: SIDES.forsworn.keeper, lane: 100 + i } }
	])
	let camp = 400
	for (const side of SIDE_IDS)
		for (const { kind, at } of JUNGLE) map.camps.push({ id: camp++, name: `${side}.${kind}`, ...of(side, at), units: [...CAMPS[kind]] })
	for (const [i, at] of DIGGERS.entries()) map.camps.push({ id: camp++, name: `river.${i}`, ...at, units: [...CAMPS.digger] })
	map.objects = map.objects.map(upright)
	map.camps = map.camps.map(upright)
	map.points = map.points.map(upright)
	map.paths = map.paths.map((path) => ({ ...path, points: path.points.map(upright) }))
	map.players = map.players.map((player) => ({ ...player, ...(player.start && { start: upright(player.start) }) }))
	map.data[LANE_SPAWNERS] = (map.data[LANE_SPAWNERS] as Vec2[]).map(upright)
	return map
}
