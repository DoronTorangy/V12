/**
 * The Tithefield in plain blocks (`design/red-centuries/plan.md`, 3): three lanes, a river across the middle, a jungle on each side. The sworn's home is in
 * the south-west and the forsworn's in the north-east. One half is the other with x and z changed about, so every lane is as long for both, and every
 * camp as far. Written with the sworn at the far end of z and turned over at the end (`upright`). Everything is bent and
 * rounded: nothing here has a ruler's edge. What is not opened is a bank nobody walks on and no look goes through.
 *
 * This is the land as the rules have it, bare: quick to make, for tests and for computers alone. What is played on is the same land painted, planted
 * and built over (`scripts/maps/tithefield.ts`, written to `tithefield.vgmap.json`, fetched by `dressed.ts`): after a change here, write it again
 * with `npm run maps -w oathbone -- tithefield`, or `tests/centuriesField.test.ts` says so
 */
import { BLOCKS_WALK, createMap, type GameMap, LANE_SPAWNERS, MAP_NEUTRAL, type Vec2 } from '@v12-engine/engine'
import { type CampKind, CAMPS } from '../jungle'
import type { GroundTile } from '../ground'
import { SIDE_IDS, SIDES, type Side } from '../numbers'
import { GRASS, TALL_OF, tiles } from '../tiles'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'
import { seated } from './lane'

export const TITHEFIELD = 'The Tithefield'
/** The part that is played, each way, in cells */
export const SIZE = 128
/** The land round it that nobody walks on, so that nobody sees an end of it. Every place of the map is so much further in than it is written here */
export const MARGIN = 36
/** The middle of the map, each way: what lies over it in z is toward the forsworn's Salt Road, as it is seen */
export const MIDDLE = MARGIN + SIZE / 2
const between = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
const far = (a: Vec2, b: Vec2): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)
const turned = ({ x, z }: Vec2): Vec2 => ({ x: z, z: x })
const of = (side: Side, point: Vec2): Vec2 => (side === 'sworn' ? point : turned(point))

const HOME: Vec2 = { x: 14, z: 114 }

/** A curve through places, a point every few cells: what the lanes, the ways and the river's banks are bent along */
function curve(places: readonly Vec2[], every = 5): Vec2[] {
	const out: Vec2[] = []
	for (let i = 0; i + 1 < places.length; i++) {
		const [a, b, c, d] = [places[Math.max(0, i - 1)], places[i], places[i + 1], places[Math.min(places.length - 1, i + 2)]]
		const steps = Math.max(1, Math.round(far(b, c) / every))
		const at = (p: number, q: number, r: number, s: number, t: number) =>
			0.5 * (2 * q + (r - p) * t + (2 * p - 5 * q + 4 * r - s) * t * t + (3 * q - p - 3 * r + s) * t * t * t)
		for (let k = 0; k < steps; k++) out.push({ x: at(a.x, b.x, c.x, d.x, k / steps), z: at(a.z, b.z, c.z, d.z, k / steps) })
	}
	return [...out, places[places.length - 1]]
}
/** A lane by its first half: it bends the same way from both ends, and its middle is on the river */
const lane = (half: readonly Vec2[]): Vec2[] => curve([...half, ...half.slice(0, -1).reverse().map(turned)], 6)
const SALT: Vec2[] = [
	{ x: 13, z: 98 },
	{ x: 13.6, z: 82 },
	{ x: 11.8, z: 66 },
	{ x: 13.4, z: 49 },
	{ x: 13.8, z: 35 },
	{ x: 20.5, z: 20.5 }
]
/** The lanes from the sworn's end: with x and z changed about, each is itself from the other end. The Ash Road is the Salt Road seen from behind */
export const LANES: Record<'salt' | 'gallows' | 'ash', Vec2[]> = {
	salt: lane(SALT),
	gallows: lane([
		{ x: 26, z: 102 },
		{ x: 37, z: 93 },
		{ x: 47.4, z: 83.4 },
		{ x: 54.4, z: 72.6 },
		{ x: 64, z: 64 }
	]),
	ash: lane(SALT.map(({ x, z }) => ({ x: SIZE - z, z: SIZE - x })))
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
export const RIVER: Vec2[] = [
	{ x: 20, z: 20 },
	{ x: 108, z: 108 }
]
/** How high the river stands (`look/river.ts` draws it): its bed and its banks are shaped about that (`scripts/maps/tithefield.ts`) */
export const RIVER_LEVEL = -0.4
export const PITS: Vec2[] = [
	{ x: 41, z: 41 },
	{ x: 87, z: 87 }
]

/** How far apart the arches of the Last Door stand, each way */
const ARCHES = 2.8

/** The sworn's half of the jungle */
const JUNGLE: { kind: CampKind; at: Vec2 }[] = [
	{ kind: 'gateEater', at: { x: 28, z: 53 } },
	{ kind: 'hangingWood', at: { x: 28, z: 76 } },
	{ kind: 'choir', at: { x: 44, z: 62.5 } },
	{ kind: 'lampHermit', at: { x: 75, z: 100 } },
	{ kind: 'kilnNest', at: { x: 52, z: 100 } }
]
const DIGGERS: Vec2[] = [
	{ x: 29, z: 29 },
	{ x: 99, z: 99 }
]
/** The ways between the camps, the lanes and the river, on the sworn's half */
const WAYS: Vec2[][] = [
	[
		{ x: 12, z: 65 },
		{ x: 20, z: 63.4 },
		{ x: 28, z: 65 }
	],
	[
		{ x: 25.6, z: 41 },
		{ x: 27.4, z: 53 },
		{ x: 26.8, z: 64 },
		{ x: 28.4, z: 76 },
		{ x: 29, z: 85 },
		{ x: 38, z: 91.5 }
	],
	[
		{ x: 25.6, z: 41 },
		{ x: 25.8, z: 35.6 },
		{ x: 28.6, z: 30 }
	],
	[
		{ x: 27.6, z: 65 },
		{ x: 36, z: 63.6 },
		{ x: 44, z: 62.5 },
		{ x: 50.4, z: 60 },
		{ x: 56, z: 56 }
	],
	[
		{ x: 44, z: 62.5 },
		{ x: 45, z: 71 },
		{ x: 49.6, z: 79 }
	],
	[
		{ x: 53, z: 115 },
		{ x: 53.6, z: 107 },
		{ x: 52, z: 98 },
		{ x: 51, z: 89 },
		{ x: 46, z: 82 }
	],
	[
		{ x: 52, z: 100 },
		{ x: 63.5, z: 101.4 },
		{ x: 75, z: 100 },
		{ x: 83.4, z: 102.4 },
		{ x: 92, z: 102.4 },
		{ x: 99.4, z: 99.4 }
	],
	[
		{ x: 76, z: 115 },
		{ x: 74.6, z: 107 },
		{ x: 75.6, z: 97 },
		{ x: 75, z: 86 },
		{ x: 71, z: 71 }
	]
]
/** Where the grass stands high: by the pits, where the ways into the jungle begin, and in the lanes' corners */
const TALL: { at: Vec2; reach: number }[] = [
	{ at: { x: 25.6, z: 42 }, reach: 2.7 },
	{ at: { x: 20.2, z: 64 }, reach: 2.6 },
	{ at: { x: 36, z: 63.4 }, reach: 2.6 },
	{ at: { x: 53.4, z: 107.6 }, reach: 2.6 },
	{ at: { x: 74.8, z: 107.6 }, reach: 2.6 },
	{ at: { x: 85.6, z: 102.4 }, reach: 2.7 },
	{ at: { x: 46.4, z: 74 }, reach: 2.6 },
	{ at: { x: 49.4, z: 57.6 }, reach: 2.8 },
	{ at: { x: 70.6, z: 78.6 }, reach: 2.8 }
]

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

// ---- the land's outline

/** Hills of chance, -1 to 1, some `size` cells across: the same on every machine, and the same with x and z changed about */
function wobble(x: number, z: number, size: number, seed: number): number {
	const spot = (ix: number, iz: number) => {
		let n = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(seed, 1274126177)
		n = Math.imul(n ^ (n >>> 13), 1274126177)
		return ((n ^ (n >>> 16)) >>> 0) / 4294967296
	}
	const ease = (t: number) => t * t * (3 - 2 * t)
	const one = (px: number, pz: number) => {
		const [ix, iz] = [Math.floor(px / size), Math.floor(pz / size)]
		const [fx, fz] = [ease(px / size - ix), ease(pz / size - iz)]
		const near = spot(ix, iz) + (spot(ix + 1, iz) - spot(ix, iz)) * fx
		const next = spot(ix, iz + 1) + (spot(ix + 1, iz + 1) - spot(ix, iz + 1)) * fx
		return near + (next - near) * fz
	}
	return one(x, z) * 2 - 1
}
/** The larger of two, rounded where they meet: two ways run into each other without a corner */
function meet(a: number, b: number, round = 1.6): number {
	const h = Math.max(round - Math.abs(a - b), 0) / round
	return Math.max(a, b) + (h * h * round) / 4
}

const CURVED = WAYS.map((way) => curve(way, 3))
const WAYS_ALL = [...CURVED, ...CURVED.map((way) => way.map(turned))].map((line) => {
	const [xs, zs] = [line.map(({ x }) => x), line.map(({ z }) => z)]
	return { line, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }
})
const CAMPS_ALL = [...JUNGLE.flatMap(({ at }) => [at, turned(at)]), ...DIGGERS]
const HOMES = [HOME, turned(HOME)]
/** A tower makes the bank behind it give way: each stands in a bay of its lane */
const BAYS = LANE_NAMES.flatMap((name) => {
	const { inner, outer, off } = STANDS[name]
	return [inner, outer].map((distance) => along(LANES[name], distance, off * (BESIDE + 0.6)))
}).flatMap((at) => [at, turned(at)])
/** How wide each is, from its middle to the bank */
const WIDE = { lane: 6.3, home: 24.6, river: 5.3, door: 9, pit: 9.8, camp: 5.5, way: 3, bay: 2.9 } as const

/**
 * How far a place is inside the land one walks on, as it was laid out (x, and z downward): more than 0 is walked, less is a bank, about a cell each.
 * It runs on smoothly into the banks: their slopes are made of it
 */
function inside(at: Vec2): number {
	// (worked out on one side of the river and read on both: the halves are the same to the last bit)
	const { x, z } = at.x <= at.z ? at : turned(at)
	const here = { x, z }
	let open = -Infinity
	const add = (by: number, round?: number) => (open = open === -Infinity ? by : meet(open, by, round))
	for (const name of LANE_NAMES) add(WIDE.lane - offLine(LANES[name], here))
	for (const bay of BAYS) add(WIDE.bay - far(bay, here))
	add(WIDE.river - offLine(RIVER, here))
	add(WIDE.door - far({ x: SIZE / 2, z: SIZE / 2 }, here))
	for (const camp of CAMPS_ALL) add(WIDE.camp - far(camp, here))
	for (const { line, box } of WAYS_ALL) {
		// (one that is too far off to matter is not measured)
		const off = Math.max(box[0] - x, x - box[1], box[2] - z, z - box[3])
		if (WIDE.way - off > open - 1.6) add(WIDE.way - offLine(line, here))
	}
	open += wobble(x, z, 7, 3) * 0.75 + wobble(x, z, 3, 5) * 0.3
	// (a bowl and a yard are round on purpose: they hardly wander)
	for (const pit of PITS) {
		const off = far(pit, here)
		add(WIDE.pit - off + wobble(x, z, 5, 7) * 0.25)
		// its rim, on both sides of the river: two cells and more of bank, whatever passes behind it
		const rim = 1.5 - Math.max(Math.abs(off - WIDE.pit - 1.5), WIDE.river + 2 - offLine(RIVER, here))
		open = -meet(-open, rim)
	}
	const yard = Math.min(...HOMES.map((home) => far(home, here)))
	add(WIDE.home - yard + wobble(x, z, 9, 11) * 0.8, 3)
	// the field's own edge, its corners round
	const round = 17
	const [cx, cz] = [Math.abs(x - SIZE / 2), Math.abs(z - SIZE / 2)].map((each) => Math.max(each - (SIZE / 2 - 4.4 - round), 0))
	const edge = round - Math.sqrt(cx * cx + cz * cz) + wobble(x, z, 8, 13) * 0.5
	return -meet(-open, -edge, 2)
}
/** The same of a place as the map has it, its margin counted: for whoever shapes the land and paints it */
export const walkedAt = (x: number, z: number): number => inside({ x: x - MARGIN, z: MARGIN + SIZE - z })

/** A place as the map is seen: the screen has the far end of z at the top, the sworn start at the bottom, and the margin lies round it all */
export const upright = <T extends Vec2>(at: T): T => ({ ...at, x: at.x + MARGIN, z: MARGIN + SIZE - at.z })

/** Where a side's altar stands, behind the first tower of the middle lane, as the map is seen */
export const altarAt = (side: Side): Vec2 => upright(of(side, along(LANES.gallows, 27, -BESIDE)))

/** Which of the played cells are walked on, worked out once: every match and every test begins with it */
let opened: Uint8Array | undefined
const openCells = (): Uint8Array =>
	(opened ??= Uint8Array.from({ length: SIZE * SIZE }, (_, cell) =>
		inside({ x: (cell % SIZE) + 0.5, z: Math.floor(cell / SIZE) + 0.5 }) > 0 ? 1 : 0
	))

/** Where the two camps are whose strength one takes along, on both halves, as the map is seen: for the small map's marks */
export const DENS = JUNGLE.filter(({ kind }) => kind === 'lampHermit' || kind === 'gateEater').flatMap(({ kind, at }) =>
	[at, turned(at)].map((each) => ({ kind: kind as 'lampHermit' | 'gateEater', ...upright(each) }))
)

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
	const paint = (id: GroundTile) => 1 + tiles.findIndex((tile) => tile.id === id)
	const tall = TALL.flatMap(({ at, reach }) => [
		{ at, reach },
		{ at: turned(at), reach }
	])
	map.tiles.fill(paint('rc.bank'))
	const grass = new Uint8Array(whole * whole)
	const open = openCells()
	const shut = new Uint8Array(whole * whole).fill(BLOCKS_WALK)
	for (let z = 0; z < SIZE; z++)
		for (let x = 0; x < SIZE; x++) {
			const cell = (MARGIN + SIZE - 1 - z) * whole + MARGIN + x
			if (!open[z * SIZE + x]) continue
			const at = { x: x + 0.5, z: z + 0.5 }
			shut[cell] = 0
			const lane = Math.min(...LANE_NAMES.map((name) => offLine(LANES[name], at)))
			const home = Math.min(...HOMES.map((home) => far(home, at)))
			const river = offLine(RIVER, at)
			const pit = Math.min(...PITS.map((pit) => far(pit, at)))
			const high = lane > 4 && home > 26 && tall.some(({ at: middle, reach }) => far(middle, at) < reach)
			if (high) grass[cell] = at.x < at.z ? TALL_OF.sworn : TALL_OF.forsworn
			const ours = at.x < at.z
			const ground: GroundTile = high
				? lane < WIDE.lane + 1
					? 'rc.meadow'
					: 'rc.glade'
				: lane < 3
					? ours
						? 'rc.road'
						: 'rc.ashroad'
					: home < 24
						? ours
							? 'rc.yard'
							: 'rc.coldyard'
						: pit < 9.4 || river < WIDE.river
							? 'rc.bed'
							: lane < WIDE.lane + 1
								? ours
									? 'rc.meadow'
									: 'rc.dust'
								: ours
									? 'rc.glade'
									: 'rc.blight'
			map.tiles[cell] = paint(ground)
		}
	map.cells = { ...map.cells, [GRASS]: grass }
	map.pathing = shut

	seated(map, 5, (side, i) => of(side, { x: HOME.x - 2 + i, z: HOME.z + 3 - i }))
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
