/**
 * The Tithefield in plain blocks (`design/red-centuries/plan.md`, 3): three lanes, a river across the middle with a pit on either side of it, a walled
 * home in two corners and a jungle between them: open ground with islands of rock in it, and paths that wind between those. Written as it is seen: x to
 * the right, z up the screen, the sworn's home in the south-west. The forsworn's half is the sworn's turned half about (`turned`), so that whoever looks
 * from their own home sees the same land. Everything is bent and rounded: nothing here has a ruler's edge. What is rock nobody walks on, and no look goes
 * through it.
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
import { TRADER } from '../traders'
import { CORE, CORE_TOWER, GATEHOUSE, SHOP, TOWER } from '../units'
import { seated } from './lane'

export const TITHEFIELD = 'The Tithefield'
/** The part that is played, each way, in cells */
export const SIZE = 144
/** The land round it that nobody walks on, so that nobody sees an end of it. Every place of the map is so much further in than it is written here */
export const MARGIN = 36
/** The middle of the map, each way */
export const MIDDLE = MARGIN + SIZE / 2
const between = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t })
const far = (a: Vec2, b: Vec2): number => Math.sqrt((a.x - b.x) ** 2 + (a.z - b.z) ** 2)
/** The same place of the other half */
const turned = ({ x, z }: Vec2): Vec2 => ({ x: SIZE - x, z: SIZE - z })
/** The same place beyond the river, as in a mirror: both ends of a lane are alike */
const mirrored = ({ x, z }: Vec2): Vec2 => ({ x: SIZE - z, z: SIZE - x })
/** With x and z changed about: the bottom lane is the top one so */
const flipped = ({ x, z }: Vec2): Vec2 => ({ x: z, z: x })
const of = (side: Side, point: Vec2): Vec2 => (side === 'sworn' ? point : turned(point))

const HOME: Vec2 = { x: 12.5, z: 12.5 }

/** A curve through places, a point every few cells: what the lanes and the rocks are bent along */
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
const lane = (half: readonly Vec2[]): Vec2[] => curve([...half, ...half.slice(0, -1).reverse().map(mirrored)], 6)
const SALT: Vec2[] = [
	{ x: 15, z: 29 },
	{ x: 13.2, z: 44 },
	{ x: 12.7, z: 62 },
	{ x: 13.2, z: 82 },
	{ x: 12.8, z: 100 },
	{ x: 15.4, z: 113.4 },
	{ x: 23.4, z: 120.6 }
]
/** The lanes from the sworn's end. The Ash Road is the Salt Road with x and z changed about */
export const LANES: Record<'salt' | 'gallows' | 'ash', Vec2[]> = {
	salt: lane(SALT),
	gallows: lane([
		{ x: 27, z: 27 },
		{ x: 42, z: 42 },
		{ x: 57, z: 57 },
		{ x: 72, z: 72 }
	]),
	ash: lane(SALT.map(flipped))
}
const LANE_NAMES = Object.keys(LANES) as (keyof typeof LANES)[]
/** Where the sworn's gatehouses and towers stand: the three of a lane are far apart, and each a little off its middle, now on one hand and now on the other */
const SALT_STANDS = { gate: { x: 10.2, z: 35 }, base: { x: 16.4, z: 45 }, inner: { x: 16.4, z: 67 }, outer: { x: 9.6, z: 101 } }
type Stands = Record<'gate' | 'base' | 'inner' | 'outer', Vec2>
const STANDS: Record<keyof typeof LANES, Stands> = {
	salt: SALT_STANDS,
	gallows: { gate: { x: 28.5, z: 35.5 }, base: { x: 38.6, z: 34 }, inner: { x: 51.6, z: 46.8 }, outer: { x: 56, z: 60.8 } },
	ash: Object.fromEntries(Object.entries(SALT_STANDS).map(([place, at]) => [place, flipped(at)])) as Stands
}

/** The river, from corner to corner; and its two pits, each beside it on another half */
export const RIVER: Vec2[] = [
	{ x: 21, z: 123 },
	{ x: 123, z: 21 }
]
/** How high the river stands (`look/river.ts` draws it): its bed and its banks are shaped about that (`scripts/maps/tithefield.ts`) */
export const RIVER_LEVEL = -0.4
const PIT: Vec2 = { x: 50, z: 101 }
export const PITS: Vec2[] = [PIT, turned(PIT)]

/** How far apart the arches of the Last Door stand, each way */
const ARCHES = 2.8

/** The sworn's half of the jungle: who sits where, and which way their ring of rock is open (degrees from up the screen, clockwise) and how wide */
const JUNGLE: { kind: CampKind; at: Vec2; open: number; wide: number }[] = [
	{ kind: 'lampHermit', at: { x: 33, z: 77 }, open: 60, wide: 130 },
	{ kind: 'hangingWood', at: { x: 34.5, z: 58 }, open: 45, wide: 150 },
	{ kind: 'choir', at: { x: 50, z: 73 }, open: 225, wide: 150 },
	{ kind: 'kilnNest', at: { x: 68, z: 45 }, open: 200, wide: 150 },
	{ kind: 'gateEater', at: { x: 76, z: 28.6 }, open: 320, wide: 130 }
]
const DIGGER: Vec2 = { x: 35, z: 109 }
const DIGGERS: Vec2[] = [DIGGER, turned(DIGGER)]
/** The sworn's half of the traders' places: one on each side of the middle lane, and which way it is open */
const TRADING: { at: Vec2; open: number; wide: number }[] = [
	{ at: { x: 29.5, z: 94 }, open: 110, wide: 150 },
	{ at: { x: 57, z: 29 }, open: 20, wide: 150 }
]
/** Where the traders stand, as the map is seen: `trader.0` and `.1` on the sworn's half, `.2` and `.3` on the forsworn's */
const TRADERS = [...TRADING, ...TRADING.map(({ at, open, wide }) => ({ at: turned(at), open: open + 180, wide }))]

/** How far before a stall its guards stand */
const TOLL = 4

/** A piece of rock: along a line, so far out on either side */
interface Rock {
	line: Vec2[]
	wide: number
}
const rock = (wide: number, ...points: [x: number, z: number][]): Rock => ({
	wide,
	line: curve(
		points.map(([x, z]) => ({ x, z })),
		2
	)
})
/** A ring of rock round a place, but for its opening */
function ring(at: Vec2, radius: number, wide: number, open: number, gap: number): Rock {
	const line: Vec2[] = []
	const all = 360 - gap
	const steps = Math.ceil((all * radius) / 90)
	for (let i = 0; i <= steps; i++) {
		const angle = ((open + gap / 2 + (all * i) / steps) * Math.PI) / 180
		line.push({ x: at.x + Math.sin(angle) * radius, z: at.z + Math.cos(angle) * radius })
	}
	return { line, wide }
}
/** The islands of the sworn's half, beside the rings */
const ISLANDS: Rock[] = [
	// along the Salt Road, and the river's bank above the Gallows Road
	rock(1.9, [24.4, 66.4], [24.6, 68.6]),
	rock(1.9, [46, 86], [42.5, 89]),
	// the river's bank below it
	rock(1.9, [76.5, 56.5], [80.5, 54]),
	// along the Ash Road
	rock(1.8, [66.4, 22.6], [67.6, 22.6]),
	rock(1.7, [90, 24], [99, 24.4], [105, 27])
]
/** How far the pit's rock goes round it: open toward the river */
const PIT_ROCK = ring(PIT, 11, 2, 225, 128)
/** Where the grass stands high: by the pits, where the ways into the jungle begin, and along the lanes' outer walls */
const TALL: { at: Vec2; reach: number }[] = [
	{ at: { x: 7, z: 86 }, reach: 2.4 },
	{ at: { x: 7, z: 78 }, reach: 2 },
	{ at: { x: 23.6, z: 63.4 }, reach: 2 },
	{ at: { x: 22.6, z: 105.4 }, reach: 2.8 },
	{ at: { x: 41.6, z: 68.4 }, reach: 2.4 },
	{ at: { x: 51.4, z: 84 }, reach: 2.4 },
	{ at: { x: 58.6, z: 79.8 }, reach: 2.4 },
	{ at: { x: 86, z: 7 }, reach: 2.4 },
	{ at: { x: 78, z: 7 }, reach: 2 },
	{ at: { x: 70, z: 22.6 }, reach: 2 },
	{ at: { x: 77.6, z: 45 }, reach: 2.3 },
	{ at: { x: 81.4, z: 58 }, reach: 2.4 },
	{ at: { x: 108.6, z: 30.4 }, reach: 2.6 }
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
/** The lesser of two, rounded where they meet: rock runs out into rock without a corner */
function least(a: number, b: number, round = 1.4): number {
	const h = Math.max(round - Math.abs(a - b), 0) / round
	return Math.min(a, b) - (h * h * round) / 4
}

/** So wide is a lane, from its middle to where the rock may begin; the river; a pit, a camp and a trader's place within their rings; and a home */
const WIDE = { lane: 7.8, river: 6.4, pit: 9.1, camp: 4.9, home: 42 } as const
/** The middle of a home's round wall, and how thick that is */
const WALL = { at: { x: 6, z: 6 }, wide: 1.5 } as const

const HALF: Rock[] = [
	...ISLANDS,
	...JUNGLE.map(({ at, open, wide }) => ring(at, WIDE.camp + 1.5, 1.5, open, wide)),
	...TRADING.map(({ at, open, wide }) => ring(at, WIDE.camp + 0.9, 1.5, open, wide))
]
/** Every island and ring of rock: the line it is set along, and how far out it goes on either side. Written as the layout is, without the margin */
export const ROCKS = [
	...HALF,
	...HALF.map(({ line, wide }) => ({ line: line.map(turned), wide })),
	PIT_ROCK,
	{ ...PIT_ROCK, line: PIT_ROCK.line.map(turned) }
].map(({ line, wide }) => {
	const [xs, zs] = [line.map(({ x }) => x), line.map(({ z }) => z)]
	return { line, wide, box: [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)] }
})

/**
 * How far a place is inside the land one walks on: more than 0 is walked, less is rock, about a cell each. It runs on smoothly into the rock: its slopes
 * are made of it
 */
function inside(at: Vec2): number {
	// (worked out on one half and read on both: they are the same to the last bit)
	const { x, z } = at.x + at.z <= SIZE ? at : turned(at)
	const here = { x, z }
	// the field's own edge, its corners round
	const round = 20
	const [cx, cz] = [Math.abs(x - SIZE / 2), Math.abs(z - SIZE / 2)].map((each) => Math.max(each - (SIZE / 2 - 4.4 - round), 0))
	let open = round - Math.sqrt(cx * cx + cz * cz) + wobble(x, z, 8, 13) * 0.5
	const rough = wobble(x, z, 5, 3) * 0.5 + wobble(x, z, 2.5, 5) * 0.25
	for (const { line, wide, box } of ROCKS) {
		// (one that is too far off to matter is not measured)
		const off = Math.max(box[0] - x, x - box[1], box[2] - z, z - box[3])
		if (off - wide < open + 2) open = least(open, offLine(line, here) - wide + rough)
	}
	// the home's wall, but for the three gates
	const road = Math.min(...LANE_NAMES.map((name) => offLine(LANES[name], here)))
	const wall = Math.max(Math.abs(far(WALL.at, here) - WIDE.home) - WALL.wide, WIDE.lane - 2.2 - road)
	return Math.min(open, wall)
}
/** The same of a place as the map has it, its margin counted: for whoever shapes the land and paints it */
export const walkedAt = (x: number, z: number): number => inside({ x: x - MARGIN, z: z - MARGIN })

/** A place as the map has it, its margin counted */
export const upright = <T extends Vec2>(at: T): T => ({ ...at, x: at.x + MARGIN, z: at.z + MARGIN })

/** Where a side's altar stands, behind the first tower of the middle lane, as the map is seen */
export const altarAt = (side: Side): Vec2 => upright(of(side, { x: 46, z: 51.6 }))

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
/** The jungle's traders, as the map is seen, and which way each place is open (radians from up the screen, clockwise) */
export const TRADER_PLACES = TRADERS.map(({ at, open }) => ({ ...upright(at), open: (open * Math.PI) / 180 }))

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
			const cell = (MARGIN + z) * whole + MARGIN + x
			if (!open[z * SIZE + x]) continue
			const at = { x: x + 0.5, z: z + 0.5 }
			shut[cell] = 0
			const lane = Math.min(...LANE_NAMES.map((name) => offLine(LANES[name], at)))
			const home = Math.min(far(WALL.at, at), far(turned(WALL.at), at))
			const river = offLine(RIVER, at)
			const pit = Math.min(...PITS.map((pit) => far(pit, at)))
			const high = lane > 3.5 && home > WIDE.home + 2 && tall.some(({ at: middle, reach }) => far(middle, at) < reach)
			if (high) grass[cell] = at.x + at.z < SIZE ? TALL_OF.sworn : TALL_OF.forsworn
			const ours = at.x + at.z < SIZE
			const ground: GroundTile = high
				? lane < WIDE.lane + 1
					? 'rc.meadow'
					: 'rc.glade'
				: lane < 3
					? ours
						? 'rc.road'
						: 'rc.ashroad'
					: home < WIDE.home
						? ours
							? 'rc.yard'
							: 'rc.coldyard'
						: pit < WIDE.pit || river < WIDE.river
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

	seated(map, 5, (side, i) => of(side, { x: HOME.x - 2 + i, z: HOME.z + 2 - i }))
	let id = 1
	const put = (type: string, owner: number, at: Vec2, name?: string) =>
		map.objects.push({ id: id++, type, owner, x: at.x, z: at.z, facing: 0, scale: 1, ...(name && { name }) })
	for (const side of SIDE_IDS) {
		const { keeper, team } = SIDES[side]
		put(CORE, keeper, of(side, { x: 21, z: 21 }))
		put(CORE_TOWER, keeper, of(side, { x: 20.4, z: 27.6 }))
		put(CORE_TOWER, keeper, of(side, { x: 27.6, z: 20.4 }))
		put(SHOP, keeper, of(side, { x: 9, z: 18.4 }))
		for (const name of LANE_NAMES) {
			for (const [place, at] of Object.entries(STANDS[name]))
				put(place === 'gate' ? GATEHOUSE : TOWER, keeper, of(side, at), `${side}.${name}.${place}`)
		}
		// behind the first tower of the middle lane
		const altar = of(side, { x: 46, z: 51.6 })
		map.points.push({ id: 310 + team, name: `altar.${team}`, ...altar, facing: 0 })
		put('rc.altar', MAP_NEUTRAL, altar)
		map.points.push({ id: 300 + team, name: `home.${team}`, ...of(side, HOME), facing: 0 })
	}
	for (const [i, pit] of PITS.entries()) map.points.push({ id: 320 + i, name: `pit.${i}`, ...pit, facing: 0 })
	// (where the Gaol comes up and goes under: clear of the lanes' corners, where the waves meet)
	for (const [i, end] of RIVER.entries()) map.points.push({ id: 330 + i, name: `river.${i}`, ...between(end, RIVER[1 - i], 0.1), facing: 0 })
	for (const [i, { at }] of TRADERS.entries()) {
		map.points.push({ id: 350 + i, name: `trader.${i}`, ...at, facing: 0 })
		put(TRADER, MAP_NEUTRAL, at, `stall.${i}`)
	}
	// the Last Door: where its arches come up, one for each lane, across the river from the one's side to the other's. Nothing stands there until they do
	for (const [i, name] of LANE_NAMES.entries()) {
		const at = { x: SIZE / 2 + (i - 1) * ARCHES, z: SIZE / 2 - (i - 1) * ARCHES }
		map.points.push({ id: 340 + i, name: `door.${name}`, ...at, facing: 0 })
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
	// who takes the toll stands before the stall, where the rock is open
	for (const [i, { at, open }] of TRADERS.entries()) {
		const way = (open * Math.PI) / 180
		map.camps.push({
			id: camp++,
			name: `trader.${i}`,
			x: at.x + Math.sin(way) * TOLL,
			z: at.z + Math.cos(way) * TOLL,
			units: [...CAMPS.trader]
		})
	}
	map.objects = map.objects.map(upright)
	map.camps = map.camps.map(upright)
	map.points = map.points.map(upright)
	map.paths = map.paths.map((path) => ({ ...path, points: path.points.map(upright) }))
	map.players = map.players.map((player) => ({ ...player, ...(player.start && { start: upright(player.start) }) }))
	map.data[LANE_SPAWNERS] = (map.data[LANE_SPAWNERS] as Vec2[]).map(upright)
	return map
}
