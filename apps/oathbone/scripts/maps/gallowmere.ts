/**
 * Chapter 4, "The Black Accord": Gallowmere, the fortress on Brinehold's border. What is where is told in `missions/gallowmere/places.ts`. It is
 * seen by the play camera from the south, so it goes up northwards: the field, the wall, the roofs of the town, the inner wall, and over it all the
 * chapel. Everything of the town has a name, since all of it can fall: `wall-w6`, `gate`, `tower-1`, `west-house-4`, `inner-e2`, `chapel`
 */
import { GRASS } from '../../src/game/plants'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ALLY, ENEMY, PEOPLES, PLAYER, RIVAL } from '../../src/ids'
import '../../src/game/missions/gallowmere'
import {
	at,
	BANK,
	CAMP,
	CHAPEL,
	CROSSING,
	DEPTH,
	DREAD_CAMP,
	EAST_END,
	FLOOR,
	FURNACES,
	GATE,
	GATE_HALF,
	GRAVES,
	ALTAR,
	GREAT_GATE,
	HALL,
	HARBOR_GATE,
	HARBOR_ROAD,
	INNER_BACK,
	INNER_EAST,
	INNER_PIECES,
	INNER_WEST,
	INNER_Z,
	MARGIN,
	NURSERY,
	OUT,
	OUTER_Z,
	PIECE,
	piece,
	PIECES,
	QUARTERS,
	ROAD_X,
	SOUTH_DOOR,
	SQUARE,
	TOWERS,
	TOWN,
	WARD,
	WAY_OUT,
	WEAK,
	WEST_END,
	WIDTH
} from '../../src/game/missions/gallowmere/places'
import { hashOf } from '../../src/look/noise'
import { environments } from '../../src/look/environments'
import {
	alive,
	along,
	around,
	base,
	beside,
	both,
	box,
	camera,
	circle,
	disc,
	doodad,
	type DoodadOptions,
	ease,
	effect,
	either,
	type Field,
	finish,
	flatten,
	fresh,
	keep,
	light,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	placesAlong,
	point,
	raise,
	rect,
	region,
	road,
	rough,
	sculpt,
	setDown,
	sow,
	STYLE,
	wander,
	wood
} from './lib'

const SOUTH = Math.PI
const WEST = -Math.PI / 2
const EAST = Math.PI / 2
type Rgb = [number, number, number]
type Thing = [name: string, x: number, z: number, yaw?: number, options?: DoodadOptions]
/** Things put down by hand, by their cells in the played part; which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, x, z, yaw = 0, options = {}] of things) {
		const tint = tintOf(name)
		doodad(map, `harrowfell/${name}`, at(x, z), { yaw: (yaw * Math.PI) / 180, ...(tint && { tint }), ...options })
	}
}
/** What was made for sunnier maps, without its brightness */
function tintOf(name: string): Rgb | undefined {
	if (/^(hay_|cart|fence|palisade|spikes|crates|crate_|barrel|stakes|bell_post)/.test(name)) return [0.6, 0.6, 0.66]
	if (/^(tent_|storm_tent)/.test(name)) return [0.62, 0.52, 0.5]
	return undefined
}
const EMBERS = { height: 1.5, color: [1, 0.5, 0.2] as Rgb, range: 7.5, intensity: 1.5, flicker: 0.45, when: 'always' as const }
const WINDOW = { height: 2.2, color: [1, 0.64, 0.32] as Rgb, range: 6.5, intensity: 1.1, flicker: 0.12, when: 'always' as const }
/** The black stone of the fortress is the town's too; what is lower and older is of daub, and as dark */
const SOOT: Rgb = [0.56, 0.56, 0.62]

/** The road the siege has come by, and the streets of the town */
const ROAD = [at(108, -12), at(108, 20), at(107, 50), at(108, 72), at(108, 90)]
const DREAD_ROAD = [at(42, 40), at(54, 58), at(63, 72), at(63.7, 80)]
const EAST_WAY = [at(100, 40), at(124, 54), at(140, 68), at(146.3, 80)]
const HIGH_STREET = [at(108, 88), at(108, 122), at(108, 151)]
const CROSS_STREET = [at(24, 122.5), at(64, 122), at(108, 122.5), at(152, 123), at(204, 122.5)]
/** Behind the bank, from one end of the wall to the other; under the inner wall; and the lanes between them */
const WALL_LANE = [at(24, 99), at(60, 100), at(108, 99), at(150, 100), at(192, 99)]
const UPPER_LANE = [at(24, 147.5), at(66, 148), at(108, 147.5), at(150, 148), at(192, 147.5)]
const LANES = [
	[at(63.7, 88), at(63, 100), at(60, 112), at(60, 122), at(58, 136), at(60, 148)],
	[at(36, 99), at(37, 122), at(35, 147)],
	[at(146.3, 88), at(147, 98), at(156, 106), at(157, 122), at(158, 136), at(156, 148)],
	[at(176.3, 88), at(176, 104), at(178, 122), at(176, 147)]
]
const WIDE = { street: 8, lane: 5 } as const

/** Trenches of this siege and of older ones, along the wall and out of its bows' reach */
const TRENCHES = [
	[at(14, 60), at(34, 63), at(52, 61)],
	[at(74, 63), at(88, 60), at(101, 62)],
	[at(115, 61), at(130, 59), at(134, 60)],
	[at(150, 60), at(166, 57), at(174, 58)],
	[at(118, 45), at(140, 41), at(162, 43)]
]
/** What was farmed here in the last quiet years, burnt since: Hangman's Row by the east way, two more */
const FARMS = [at(150, 28), at(168, 32), at(134, 24), at(18, 48), at(190, 24)]

/** What was thrown from the wall and at it has left holes, and the rain stands in them */
const CRATERS = [
	[99, 74, 2.1],
	[118, 70, 1.6],
	[126, 66.5, 2.4],
	[138, 73, 1.8],
	[149, 69, 2.2],
	[157, 77, 1.5],
	[170, 70, 2],
	[86, 71, 1.8],
	[72, 69, 2.3],
	[57, 74, 1.7],
	[45, 68, 2.1],
	[29, 66, 1.6],
	[95, 49, 1.5],
	[122, 52, 1.9],
	[145, 50, 1.6]
].map(([x, z, wide]) => ({ ...at(x, z), wide }))
/** The ways the last assaults went, each to where somebody hoped to get over */
const ASSAULTS = [
	[at(106, 50), at(124, 62), at(140, 72), at(146, 81)],
	[at(102, 54), at(88, 66), at(80, 80)],
	[at(60, 54), at(64, 68), at(63, 81)],
	[at(150, 44), at(158, 62), at(176, 76)]
]

export default function gallowmere(): GameMap {
	const map = fresh({
		id: 'gallowmere',
		name: 'The Black Accord',
		description: "Gallowmere, the fortress on Brinehold's border, and who has come to help take it",
		played: { width: WIDTH, depth: DEPTH },
		margin: MARGIN,
		tile: 'poorGrass',
		height: FLOOR,
		environment: environments.gallowmere
	})
	const nobody = { controller: 'nobody' as const }
	map.players = [
		{ ...map.players[0], ...PEOPLES.coldforge, race: 'coldforge', start: CAMP, resources: { gold: 900, lumber: 900 } },
		{ id: ALLY, ...PEOPLES.dreadmarrow, race: 'dreadmarrow', team: 1, ...nobody },
		{ id: ENEMY, ...PEOPLES.brinehold, race: 'brinehold', team: 2, ...nobody },
		{ id: RIVAL, name: 'Those who gave up', color: [0.62, 0.6, 0.52], team: 3, ...nobody }
	]

	theLand(map)
	const { bare } = painted(map)
	theWalls(map)
	theTown(map)
	theWard(map)
	theField(map)
	coldforge(map)
	dreadmarrow(map)
	theWayOut(map)
	growth(map, bare)
	nursery(map)
	furnaces(map)
	graves(map)
	inside(map)
	map.doodads = map.doodads.filter(({ model }) => !/fern|mud_1/.test(model))
	// (nothing grows in the rooms of the films: what the wood has put there goes again)
	const rooms = [NURSERY, FURNACES, GRAVES, ALTAR]
	const grass = map.cells?.[GRASS]
	for (const { x, z } of rooms)
		for (let cz = Math.max(z - 11, 0); cz < z + 12; cz++) for (let cx = x - 21; cx < x + 21; cx++) if (grass) grass[cz * map.width + cx] = 0
	map.doodads = map.doodads.filter(({ model, x, z }) =>
		model.startsWith('harrowfell/') && !/tree_|stump|grass|branch|log_/.test(model)
			? true
			: !rooms.some((room) => Math.abs(x - room.x) < 21 && Math.abs(z - room.z) < 11.5)
	)
	alive(map, box(at(20, 0).x, at(0, 6).z, at(196, 0).x, at(0, 78).z, 8), 'ground-mist', { every: 30, most: 9, params: { opacity: 0.12 } })
	namePlaces(map)
	return finish(map, {
		names: ['road', 'dread-road', 'east-way', 'way-out', 'camp', 'dread-camp', 'gate', 'south-door', 'crossing', 'ward', 'chapel'],
		apart: [
			'altar',
			'nursery',
			'furnaces',
			'graves',
			'harbor-road',
			'out',
			'ward',
			'square',
			'chapel',
			'crossing',
			'inside-door',
			...[1, 2, 3, 4].map((k) => `tower-${k}`)
		]
	})
}

// ---- the land's shape

/** Where the wall's bank is left out: who comes through there has to walk on */
const throughWall: Field = (x) =>
	Math.max(...[GATE.x, WEAK.west.x, WEAK.east.x, SOUTH_DOOR.x].map((middle, i) => ease(i ? 14 : 17, i ? 7.5 : 9, Math.abs(x - middle))))
const inTown: Field = box(WEST_END, OUTER_Z + 1.4, EAST_END, INNER_Z, 0.8)
const inWard: Field = box(INNER_WEST, INNER_Z + 1, INNER_EAST, INNER_BACK, 0.8)
/** Rock on both sides of the town, and between the inner wall's sides and the edge */
const crags: Field = (x, z) => {
	const side = Math.max(ease(WEST_END - 2, WEST_END - 9, x), ease(EAST_END + 2, EAST_END + 9, x)) * ease(OUTER_Z - 8, OUTER_Z + 4, z)
	const upper = Math.max(ease(INNER_WEST - 2, INNER_WEST - 8, x), ease(INNER_EAST + 2, INNER_EAST + 8, x)) * ease(INNER_Z - 1, INNER_Z + 6, z)
	const back = ease(INNER_BACK + 2, INNER_BACK + 9, z)
	return Math.max(side, upper, back)
}
const harborRoad: Field = along([HARBOR_GATE, HARBOR_ROAD, at(240, 126)], 9, 4)

function theLand(map: GameMap): void {
	const swells = rough(7, 30, 3)
	const hills = rough(19, 38, 4)
	raise(
		map,
		() => 1,
		(x, z) => (swells(x, z) - 0.5) * 1.3
	)
	// bare hills round the field, too steep to walk
	const past: Field = (x, z) => ease(9, -16, Math.min(x - MARGIN, z - MARGIN, MARGIN + WIDTH - x))
	const ways = either(along(ROAD, 9, 9), along([...WAY_OUT], 7, 7))
	raise(map, both(past, not(ways)), (x, z) => 2 + hills(x, z) * 11)
	raise(map, both(crags, not(harborRoad)), (x, z) => 5 + hills(x, z) * 11)

	sculpt(map, inTown, (x, z) => TOWN + (swells(x, z) - 0.5) * 0.3)
	// the bank: from it one looks over the merlons, and goes down into the town
	const bank: Field = (x, z) => Math.min(ease(OUTER_Z + 1.3, OUTER_Z + 1.9, z), ease(OUTER_Z + 13, OUTER_Z + 5.4, z)) * inTown(x, z)
	raise(map, both(bank, not(throughWall)), BANK)
	// the ward is one floor over the town, and its gate has a ramp behind it
	sculpt(map, inWard, WARD)
	sculpt(
		map,
		box(GREAT_GATE.x - 5, INNER_Z - 1, GREAT_GATE.x + 5, INNER_Z + 14, 0.4),
		(_x, z) => TOWN + (WARD - TOWN) * ease(INNER_Z + 1, INNER_Z + 14, z)
	)
	sculpt(map, harborRoad, TOWN)
	sculpt(map, disc(CAMP.x, CAMP.z, 26, 12), FLOOR + 0.3)
	sculpt(map, disc(DREAD_CAMP.x, DREAD_CAMP.z, 18, 12), FLOOR)

	for (const line of TRENCHES) raise(map, along(wander(line, 1.4, 70), 1.8, 1.6), -0.9)
	// (a bowl with a lip of earth round it)
	for (const { x, z, wide } of CRATERS) {
		raise(map, disc(x, z, wide + 0.5, 1.2), 0.22)
		raise(map, disc(x, z, wide * 0.4, wide * 0.7), -0.8)
	}
	road(map, ROAD, { name: 'road', width: 7, wander: 0.4, tile: 'mudWay', grade: 0.3, seed: 50 })
	road(map, DREAD_ROAD, { name: 'dread-road', width: 7, wander: 1.4, tile: 'mudWay', grade: 0.3, seed: 51 })
	road(map, EAST_WAY, { name: 'east-way', width: 5, wander: 1.8, tile: 'mudWay', grade: 0.3, seed: 52 })
	road(map, [...WAY_OUT], { name: 'way-out', width: 5, wander: 1, tile: 'mudWay', grade: 0.3, seed: 53 })
	base(map, { name: 'camp', at: CAMP, back: 180, wood: 'dead', radius: 14, gold: 14000 })
}

// ---- what it is painted with

/** An edge that somebody's feet have made, and not a ruler */
function ragged(field: Field, seed: number): Field {
	const bites = rough(seed, 5, 2)
	return (x, z) => {
		const here = field(x, z)
		return here <= 0 || here >= 1 ? here : ease(0.35, 0.65, here + (bites(x, z) - 0.5) * 1.3)
	}
}

/** Fields of the burnt farms, in strips side by side, nothing sown */
const STRIPS: Field[] = FARMS.slice(0, 4).flatMap(({ x, z }, i) =>
	[0, 1, 2, 3].map((k) => ragged(box(x - 13 + k * 6.4, z + 5 - (i % 2) * 2, x - 8.4 + k * 6.4, z + 17 + ((k + i) % 3), 0.8), 60 + k + i * 5))
)

function painted(map: GameMap): { bare: Field } {
	const land = (x: number, z: number) => 1 - Math.max(inTown(x, z), inWard(x, z))
	paint(map, land, 'poorGrass', ['stubble', 0.26, 17])
	for (const strip of STRIPS) paint(map, strip, 'plough', ['fenMud', 0.3, 4])
	paintSteep(map, crags, 0.7, 'scree', ['fenMud', 0.3])
	// what lies right before the wall has been fought over every other year
	paint(map, ragged(box(WEST_END, OUTER_Z - 17, EAST_END, OUTER_Z + 1, 6), 33), 'fenMud', ['deadLand', 0.2, 6], ['cinder', 0.12, 4])
	for (const line of TRENCHES) paint(map, along(wander(line, 1.4, 70), 3, 1.6), 'fenMud', ['mudWay', 0.3, 4])

	for (const [i, line] of ASSAULTS.entries()) paint(map, ragged(along(wander(line, 2, 80 + i), 3.4, 3), 81 + i), 'mudWay', ['fenMud', 0.3, 5])
	for (const { x, z, wide } of CRATERS) paint(map, ragged(disc(x, z, wide + 1, 1.6), 88), 'mudWay', ['fenMud', 0.3, 3])

	const ways = either(
		ragged(along(ROAD, 5, 5), 41),
		ragged(along(DREAD_ROAD, 5, 5), 42),
		ragged(along(EAST_WAY, 3, 4), 43),
		ragged(along([...WAY_OUT], 3, 3), 44)
	)
	paint(map, ways, 'mudWay', ['fenMud', 0.28, 4])
	const camp = ragged(disc(CAMP.x, CAMP.z, 20, 7), 45)
	paint(map, camp, 'mudWay', ['fenMud', 0.3, 6], ['cinder', 0.1, 4])
	// (the grass has died under those on the other side of the road, and goes on dying)
	const dead = ragged(disc(DREAD_CAMP.x, DREAD_CAMP.z, 19, 9), 46)
	paint(map, dead, 'deadLand', ['deadAsh', 0.34, 6])

	// the town: mud in its yards, flags in its streets
	paint(map, inTown, 'fenMud', ['mudWay', 0.4, 6], ['poorGrass', 0.12, 5])
	paint(
		map,
		both(inTown, (_x, z) => ease(OUTER_Z + 12, OUTER_Z + 9, z)),
		'poorGrass',
		['fenMud', 0.4, 5]
	)
	const streets = either(along(HIGH_STREET, WIDE.street, 1), along(CROSS_STREET, WIDE.street, 1), disc(CROSSING.x, CROSSING.z, 9, 2))
	const lanes = either(...[WALL_LANE, UPPER_LANE, ...LANES].map((line) => along(line, WIDE.lane - 1, 1.6)))
	paint(map, ragged(lanes, 47), 'mudWay', ['wetFlags', 0.3, 4])
	paint(map, streets, 'wetFlags', ['mudWay', 0.2, 5])
	paint(
		map,
		both(harborRoad, (x) => ease(EAST_END, EAST_END + 2, x)),
		'mudWay',
		['wetFlags', 0.3, 5]
	)
	for (const { x, z } of TOWERS) paint(map, ragged(disc(x, z, 7.5, 2.5), 48), 'wetFlags', ['mudWay', 0.25, 4])
	paint(map, inWard, 'wetFlags', ['fenMud', 0.2, 6], ['mudWay', 0.12, 5])
	paint(map, box(GREAT_GATE.x - 4, INNER_Z, GREAT_GATE.x + 4, INNER_Z + 15, 0.5), 'wetFlags', ['mudWay', 0.2, 4])
	return { bare: either(ways, camp, dead, inTown, inWard, harborRoad, ...STRIPS) }
}

// ---- stone

function theWalls(map: GameMap): void {
	for (const side of ['w', 'e'] as const)
		for (let k = 0; k < PIECES; k++) {
			const here = piece(side, k)
			const name = `wall-${side}${k}`
			if (side === 'e' && k === 10) continue
			const weak = here.x === WEAK.west.x || here.x === WEAK.east.x
			setDown(map, weak ? 'gallow_wall_broken' : 'gallow_wall', here, { yaw: SOUTH, name })
		}
	// where it was broken before: stakes and carts in the gap, and nobody trusts it
	for (const [side, { x, z }] of Object.entries(WEAK)) {
		doodad(map, 'harrowfell/palisade', { x, z: z + 0.5 }, { yaw: SOUTH, scale: 1.1, tint: [0.5, 0.5, 0.56], blocks: 2.2, name: `patch-${side}` })
		doodad(map, 'harrowfell/spikes', { x: x - 1, z: z - 3.4 }, { yaw: SOUTH, tint: [0.6, 0.6, 0.66] })
	}
	setDown(map, 'gallow_gate', GATE, { yaw: SOUTH, name: 'gate' })
	setDown(map, 'gallow_gate', SOUTH_DOOR, { yaw: SOUTH, name: 'south-door', scale: 0.74 })
	// (shut until somebody opens it from inside)
	Object.assign(map.doodads.at(-1)!, { gate: true, radius: 1.9 })
	// up both sides to the rock, a stump of some older tower at each corner
	for (let k = 0; k < 11; k++) {
		const z = OUTER_Z + PIECE * (k + 0.5)
		setDown(map, 'gallow_wall', { x: WEST_END, z }, { yaw: WEST, name: `side-w${k}` })
		if (Math.abs(z - HARBOR_GATE.z) > 5) setDown(map, 'gallow_wall', { x: EAST_END, z }, { yaw: EAST, name: `side-e${k}` })
	}
	setDown(map, 'gallow_gate', HARBOR_GATE, { yaw: EAST, name: 'harbor-gate' })
	for (const x of [WEST_END, EAST_END]) setDown(map, 'gallow_tower_2_broken', { x, z: OUTER_Z }, { yaw: SOUTH, scale: 0.85, tint: [0.8, 0.8, 0.84] })

	// the inner wall: its front, its sides, its back
	setDown(map, 'gallow_gate', GREAT_GATE, { yaw: SOUTH, name: 'great-gate' })
	for (let k = 0; k < INNER_PIECES; k++) {
		const far = GATE_HALF + PIECE * (k + 0.5)
		setDown(map, 'gallow_wall', { x: GREAT_GATE.x - far, z: INNER_Z }, { yaw: SOUTH, name: `inner-w${k}` })
		setDown(map, 'gallow_wall', { x: GREAT_GATE.x + far, z: INNER_Z }, { yaw: SOUTH, name: `inner-e${k}` })
	}
	for (let k = 0; k < 8; k++) {
		const z = INNER_Z + PIECE * (k + 0.5)
		setDown(map, 'gallow_wall', { x: INNER_WEST, z }, { yaw: WEST, name: `ward-w${k}` })
		setDown(map, 'gallow_wall', { x: INNER_EAST, z }, { yaw: EAST, name: `ward-e${k}` })
	}
	const back = Math.round((INNER_EAST - INNER_WEST) / PIECE)
	for (let k = 0; k < back; k++) setDown(map, 'gallow_wall', { x: INNER_WEST + PIECE * (k + 0.5), z: INNER_BACK }, { yaw: 0, name: `ward-n${k}` })

	for (const [k, tower] of TOWERS.entries()) {
		setDown(map, k % 2 ? 'gallow_tower_2' : 'gallow_tower_1', tower, { yaw: SOUTH, name: `tower-${k + 1}` })
		light(map, { x: tower.x, z: tower.z - 5 }, { ...WINDOW, height: 5, range: 11, intensity: 1.5 })
	}
	for (const { x, z } of [GATE, GREAT_GATE])
		for (const side of [-1, 1]) {
			doodad(map, 'harrowfell/brazier', { x: x + side * 6.4, z: z - 4.4 })
			light(map, { x: x + side * 6.4, z: z - 4.4 }, EMBERS)
			effect(map, 'torch', { x: x + side * 6.4, z: z - 4.4 }, { height: 1.2 })
		}
}

// ---- the town

/** How a row of houses goes: which street or lane it looks at */
const ROWS = [
	{ z: 102.6, faces: SOUTH },
	{ z: 109, faces: SOUTH },
	{ z: 115.4, faces: 0 },
	{ z: 129.8, faces: SOUTH },
	{ z: 136.4, faces: 0 },
	{ z: 143, faces: 0 }
] as const
const HIGH_HOUSES = ['gallow_house_1', 'gallow_house_2', 'gallow_house_1', 'farmhouse_2', 'gallow_house_2'] as const
const LOW_HOUSES = ['farmhouse_1', 'gallow_house_1', 'farmhouse_3', 'farmhouse_1'] as const

/** Three rows in each quarter, every other house with its end to the street, so close that the roofs run together; none on a lane, none round a tower */
function theTown(map: GameMap): void {
	const streets = either(along(HIGH_STREET, WIDE.street, 0.1), ...LANES.map((line) => along(line, WIDE.lane, 0.1)))
	for (const { name, x0, x1, z0, z1 } of QUARTERS) {
		let count = 0
		for (const row of ROWS) {
			const z = row.z + MARGIN
			if (z < z0 || z > z1) continue
			for (let x = x0; x < x1 - 2;) {
				// (who stands south of a street is low, so that the street behind is seen)
				const low = row.z === 115.4 || row.z === 143
				const list = low ? LOW_HOUSES : HIGH_HOUSES
				const model = list[Math.floor(hashOf(x, z, 3) * list.length)]
				const scale = 0.86 + hashOf(x, z, 8) * 0.12
				const across = !low && hashOf(x, z, 11) < 0.5
				const wide = (across ? 5.4 : 7.4) * scale
				const here: Vec2 = { x: x + wide / 2, z: z + (hashOf(x, z, 5) - 0.5) * 1.2 }
				const free = [-wide / 2, 0, wide / 2].every((dx) => streets(here.x + dx, here.z) < 0.2)
				const far = Math.min(...TOWERS.map((tower) => Math.hypot(tower.x - here.x, tower.z - here.z)))
				if (!free || far < 9.6) {
					x += 0.7
					continue
				}
				count++
				setDown(map, model, here, {
					yaw: row.faces + (across ? Math.PI / 2 : 0) + (hashOf(x, z, 6) - 0.5) * 0.12,
					name: `${name}-house-${count}`,
					scale,
					...(model.startsWith('farm') && { tint: SOOT })
				})
				if (hashOf(x, z, 7) < 0.34) light(map, { x: here.x, z: here.z + (row.faces === 0 ? 3.6 : -3.6) }, WINDOW)
				if (hashOf(x, z, 9) < 0.36)
					effect(map, 'smoke', { x: here.x - 2, z: here.z }, { height: 8.4, params: { size: 1.1, darkness: 0.35, rate: 4 } })
				// (now and then a yard is left)
				x += wide + 0.5 + (hashOf(x, z, 10) < 0.14 ? 3.4 : 0)
			}
		}
	}
	// what stands about in yards and against walls
	const yards = [106, 112, 133, 139.8].flatMap((z) => Array.from({ length: 21 }, (_, k) => at(28 + k * 8, z)))
	around(
		map,
		yards.filter(({ x, z }) => streets(x, z) < 0.1 && TOWERS.every((tower) => Math.hypot(tower.x - x, tower.z - z) > 9)),
		['crates', 'barrels', 'hay_1', 'cart', 'crate_1', 'barrel_1', 'fence', 'net_rack'].map((name) => `harrowfell/${name}`),
		{ count: 2, from: 0.3, to: 2.6, share: 0.6, tint: [0.6, 0.6, 0.66], seed: 81 }
	)
	for (const [i, line] of [HIGH_STREET, CROSS_STREET].entries())
		for (const [k, spot] of placesAlong(line, 17, 4.6).entries()) {
			if (Math.hypot(spot.x - CROSSING.x, spot.z - CROSSING.z) < 7) continue
			doodad(map, 'harrowfell/lamp_post', spot, { yaw: spot.facing + (k + i) })
			light(map, spot, { ...WINDOW, height: 2.7, range: 8, intensity: 1.4 })
		}
	// chimneys that smoke over a fire somebody cooks on; washing between the houses; those who fled to the town before the siege, under the inner wall
	for (const [i, [x, z]] of [
		[93, 112.4],
		[121, 112.4],
		[128, 133],
		[90, 133],
		[153, 112],
		[62, 133.2],
		[166, 133]
	].entries())
		doodad(map, 'harrowfell/hanging_silk', at(x, z), { yaw: (i % 2) * 0.5 - 0.2, tint: [0.86, 0.84, 0.78], scale: 0.9 })
	put(
		map,
		['refugee_camp_1', 97, 147.2, 200, { blocks: 1 }],
		['refugee_camp_2', 90, 147, 160, { blocks: 1 }],
		['refugee_camp_3', 120, 147.2, 190, { blocks: 1 }],
		['refugee_camp_1', 127, 147, 170, { blocks: 1 }],
		['cook_pot', 93.6, 145.4, 0, { blocks: 0.5 }],
		['cook_pot', 123.4, 145.6, 0, { blocks: 0.5 }],
		['cart_baggage', 84, 146.6, 80, { blocks: 1.2 }],
		['stray_cart_3', 133.5, 146.6, 100, { blocks: 1 }],
		// the market, on the west side of the crossing and down the cross street
		['dusk_silk_1', 98.6, 126.6, 180, { tint: [0.7, 0.72, 0.7], blocks: 0.5 }],
		['dusk_silk_2', 94.2, 126.8, 175, { tint: [0.7, 0.72, 0.7], blocks: 0.5 }],
		['net_rack', 90, 126.6, 180, { blocks: 0.5 }],
		['fish_rack', 86.4, 126.6, 180, { blocks: 0.5 }],
		['crab_pots_1', 97, 118.8, 30, { blocks: 0.5 }],
		['barrels', 93, 118.6, 60, { blocks: 0.7 }],
		['stray_cart_1', 121.4, 126.4, 95, { blocks: 1 }],
		['hay_2', 125, 118.6, 20, { blocks: 0.7 }],
		['chest', 118.8, 118.8, 160]
	)
	for (const [x, z] of [
		[93.6, 145.4],
		[123.4, 145.6]
	]) {
		light(map, at(x, z), EMBERS)
		effect(map, 'smoke', at(x, z), { height: 1.2, params: { size: 0.9, darkness: 0.3, rate: 3 } })
	}
	// the crossing: where they hang people, and sell fish
	put(
		map,
		['gallows_2', 100.5, 129, 160, { blocks: 1.4, name: 'crossing-gallows' }],
		['stray_cart_1', 114.5, 117.5, 40, { blocks: 1 }],
		['fish_rack', 116.5, 126.5, 200],
		['crates', 115.2, 129, 20, { blocks: 0.8 }],
		['bell_post', 100.6, 117, 180, { blocks: 0.5, name: 'crossing-bell' }],
		['banner_salt', 103.4, 95, 180, { scale: 1.2 }],
		['banner_salt', 112.6, 95, 180, { scale: 1.2 }],
		['banner_salt', 102, 146, 180, { scale: 1.2 }],
		['banner_salt', 114, 146, 180, { scale: 1.2 }]
	)
	keep(map, either(along(HIGH_STREET, WIDE.street, 0.4), along(CROSS_STREET, WIDE.street, 0.4)), 'open')
}

function theWard(map: GameMap): void {
	setDown(map, 'gallow_hall', HALL, { yaw: EAST, name: 'hall' })
	setDown(map, 'gallow_chapel', CHAPEL, { yaw: SOUTH, name: 'chapel' })
	setDown(map, 'gallow_hall', { x: at(133, 0).x, z: HALL.z }, { yaw: WEST, name: 'barracks' })
	setDown(map, 'gallow_house_2', at(92, 193), { yaw: SOUTH, name: 'ward-house-1' })
	setDown(map, 'gallow_house_1', at(124, 193), { yaw: SOUTH, name: 'ward-house-2' })
	setDown(map, 'gallow_house_1', at(74, 160), { yaw: 0, name: 'ward-house-3' })
	setDown(map, 'gallow_house_2', at(142, 160), { yaw: 0, name: 'ward-house-4' })
	light(map, { x: CHAPEL.x, z: CHAPEL.z - 6 }, { height: 3.4, color: [0.7, 0.5, 1], range: 11, intensity: 1.5, flicker: 0.1, when: 'always' })
	put(
		map,
		['gallows_2', 96, 172, 140, { blocks: 1.4 }],
		['gallows_1', 121, 170, 210, { blocks: 0.6 }],
		['gibbet_1', 101, 181, 170, { blocks: 0.4 }],
		['gibbet_2', 115, 181, 200, { blocks: 0.4 }],
		['breaking_wheel', 119, 177, 200, { blocks: 0.8 }],
		['stakes_1', 90, 166, 180],
		['grave_row_1', 101, 195, 180],
		['grave_row_2', 116, 196, 180],
		['banner_salt', 103.5, 183, 180, { scale: 1.3 }],
		['banner_salt', 112.5, 183, 180, { scale: 1.3 }],
		['crates', 127, 170, 30, { blocks: 0.9 }],
		['barrels', 90, 184, 70, { blocks: 0.9 }],
		['bell_post', 117, 186, 180, { blocks: 0.5, name: 'chapel-bell' }],
		// (people were put up here who had fled before the siege: beds of straw, what they had saved, a fire between them)
		['refugee_camp_1', 85, 176, 80, { blocks: 1.2 }],
		['refugee_camp_2', 86, 168, 120, { blocks: 1.2 }],
		['refugee_camp_3', 129, 180, 250, { blocks: 1.2 }],
		['refugee_camp_1', 130, 163, 300, { blocks: 1.2 }],
		['campfire', 88.5, 172, 0, { blocks: 0.6 }],
		['campfire', 127, 175, 0, { blocks: 0.6 }],
		['cart_baggage', 95, 163, 40, { blocks: 1.2 }],
		['cart', 122, 161, 300, { blocks: 1.1 }],
		['hay_1', 90, 160, 30, { blocks: 1 }],
		['siege_debris', 113, 165, 60],
		// (what the garrison has built across it: one goes round, and not in a line)
		['nursery_table', 103, 165.4, 12, { blocks: 1.6 }],
		['cart', 100.4, 168.2, 75, { blocks: 1.1 }],
		['spikes', 104, 163.2, 180],
		['nursery_table', 114.6, 169.4, 168, { blocks: 1.6 }],
		['barrels', 117.6, 168, 40, { blocks: 0.8 }],
		['spikes', 114.2, 167, 184],
		['timber_wagon', 96, 186, 60, { blocks: 1.5 }],
		['crates', 92, 180, 10, { blocks: 0.9 }],
		// the wounded, a kitchen, graves that were dug in a hurry
		['refugee_camp_2', 124, 185, 260, { blocks: 1.1 }],
		['cook_pot', 125.4, 178.6, 0, { blocks: 0.5 }],
		['chest', 88.6, 186.4, 100, { blocks: 0.4 }],
		['grave_open', 98.4, 197, 184],
		['grave_open', 95.4, 197.4, 176],
		['mass_grave', 131.6, 170.4, 80, { blocks: 1.8 }]
	)
	keep(map, disc(SQUARE.x, SQUARE.z, 8, 1), 'open')
}

// ---- before the wall

function theField(map: GameMap): void {
	const spoils = ['fallen_arms_1', 'fallen_arms_2', 'fallen_arms_3', 'arrows_1', 'arrows_2', 'bones_1', 'cart_wheel'].map(
		(name) => `harrowfell/${name}`
	)
	for (const [i, line] of TRENCHES.entries()) {
		beside(map, line, 'harrowfell/spikes', { every: 7, aside: 3.4, share: 0.55, uneven: 0.4, tint: [0.56, 0.56, 0.62], seed: 71 + i })
		around(map, placesAlong(line, 8), spoils, { count: 4, from: 1, to: 6, share: 0.6, seed: 75 + i })
	}
	// the wall's own welcome: gallows and wheels on both sides of the road, the nearer the thicker
	put(
		map,
		['gallows_1', 101, 40, 160, { blocks: 0.5 }],
		['gibbet_1', 114.5, 47, 200, { blocks: 0.4 }],
		['gallows_2', 99.5, 55, 150, { blocks: 1 }],
		['breaking_wheel', 115.5, 57, 190, { blocks: 0.6 }],
		['gallows_1', 116.5, 67, 205, { blocks: 0.5 }],
		['gibbet_2', 100.5, 68, 170, { blocks: 0.4 }],
		['gallows_tree', 126, 70, 180, { blocks: 0.7 }],
		['stakes_1', 101.5, 76, 180],
		['stakes_2', 114.8, 76, 180],
		['siege_wreck_1', 88, 74, 130, { blocks: 1.8 }],
		['siege_wreck_2', 128, 76, 30, { blocks: 1.8 }],
		['siege_wreck_3', 160, 72, 220, { blocks: 1.8 }],
		['siege_wreck_1', 36, 72, 70, { blocks: 1.8 }],
		['siege_ladder', 94, 80.4, 10],
		['siege_ladder', 135, 80.2, 350],
		['siege_debris', 121, 73],
		['siege_debris', 74, 76],
		['dead_giant', 80, 68, 60, { blocks: 2 }],
		['mass_grave', 24, 74, 20, { blocks: 2 }],
		['burnt_cart', 112.6, 53, 40, { blocks: 1 }],
		['standard_torn_1', 92, 66, 200],
		['standard_torn_2', 132, 65, 160],
		['banner_fallen_kiln', 118, 78, 60],
		['banner_fallen_wind', 84, 78, 120],
		['old_king_2', 188, 70, 200, { blocks: 1.6 }],
		['tree_old_dead_1', 14, 66, 40, { scale: 0.5, blocks: 0.6 }],
		['tree_old_dead_2', 184, 44, 80, { scale: 0.46, blocks: 0.6 }]
	)
	around(map, [at(95, 78), at(122, 79), at(146, 78), at(64, 78), at(108, 64), at(156, 66), at(80, 72)], spoils, {
		count: 7,
		from: 1,
		to: 8,
		share: 0.7,
		seed: 90
	})
	for (const [i, { x, z, wide }] of CRATERS.entries()) {
		doodad(map, `harrowfell/puddle_${1 + (i % 2)}`, { x, z }, { yaw: i * 2.1, scale: wide * 0.5 })
		if (i % 3 === 0) doodad(map, 'harrowfell/stakes_1', { x: x + wide + 1, z: z + 0.8 }, { yaw: SOUTH + 0.4 })
	}
	for (const [i, line] of ASSAULTS.entries()) {
		around(map, placesAlong(line, 6), [...spoils, 'harrowfell/standard_torn_1', 'harrowfell/wheel_tracks_1'], {
			count: 3,
			from: 0.4,
			to: 3.2,
			share: 0.55,
			seed: 110 + i
		})
	}
	// the farms: Hangman's Row, a barn, one that stood by itself
	const ruins = ['farmhouse_1_ruin', 'farmhouse_2_ruin', 'farmhouse_3_ruin', 'farmhouse_1_ruin', 'farmhouse_2_ruin']
	for (const [i, { x, z }] of FARMS.entries()) {
		setDown(map, ruins[i], { x, z }, { yaw: SOUTH + (i - 2) * 0.24, tint: SOOT, name: `farm-${i + 1}` })
		around(
			map,
			[{ x: x + 5, z: z - 4 }],
			['cart_wheel', 'bones_2', 'fence', 'barrel_1', 'hay_2'].map((name) => `harrowfell/${name}`),
			{
				count: 5,
				from: 1,
				to: 5,
				share: 0.8,
				tint: [0.5, 0.5, 0.55],
				seed: 92 + i
			}
		)
	}
	put(
		map,
		['gallows_2', 158, 24, 170, { blocks: 1 }],
		['grave_row_3', 144, 20, 170],
		['dead_cow', 161, 38, 50],
		['refugee_camp_2', 176, 24, 200, { blocks: 1 }]
	)
}

/** What stands in the player's camp as the siege begins, from its middle; and round it what a base does not build itself */
const CAMP_BUILDINGS = [
	['blackfurnace', 0, 0],
	['slagpit', 9, 4],
	['slagpit', 12, 0],
	['smeltyard', -9, 4],
	['burningchapel', 9, -4],
	['quenchworks', -9, -4],
	['cinderstore', -12, 9],
	['cinderstore', -9, 11],
	['cinderstore', 12, 9]
] as const
function coldforge(map: GameMap): void {
	place(map, 'cinderhart', PLAYER, { x: CAMP.x + 8.5, z: CAMP.z + 24 }, { name: 'ashka' })
	place(map, 'glazemother', PLAYER, { x: CAMP.x + 11.5, z: CAMP.z + 24 }, { name: 'oma' })
	for (const [type, dx, dz] of CAMP_BUILDINGS) place(map, type, PLAYER, { x: CAMP.x + dx, z: CAMP.z + dz })
	put(
		map,
		['banner_kiln', 99, 41, 180, { scale: 1.2 }],
		['banner_kiln', 78, 45, 180, { scale: 1.2 }],
		['tent_1', 66, 20, 120, { blocks: 1.5 }],
		['tent_2', 65, 28, 100, { blocks: 1.5 }],
		['tent_1', 67, 36, 70, { blocks: 1.5 }],
		['timber_wagon', 101, 16, 100, { blocks: 1.5 }],
		['cart_baggage', 101.4, 23, 80, { blocks: 1.4 }],
		['slag_heap_1', 70, 44, 20, { blocks: 1.4 }],
		['old_bellows', 100, 34, 260, { blocks: 1.2 }],
		['brazier', 80, 43.5],
		['brazier', 97, 39]
	)
	for (const [x, z] of [
		[80, 43.5],
		[97, 39]
	]) {
		light(map, at(x, z), EMBERS)
		effect(map, 'embers', at(x, z))
		effect(map, 'torch', at(x, z), { height: 1.2 })
	}
}

/** Across the road: no fires, no tents. What they need lies about */
function dreadmarrow(map: GameMap): void {
	const { x, z } = { x: DREAD_CAMP.x - MARGIN, z: DREAD_CAMP.z - MARGIN }
	put(
		map,
		['bones_1', x + 4, z + 6, 30],
		['bones_2', x - 6, z + 3, 90],
		['mass_grave', x - 9, z + 9, 40, { blocks: 2 }],
		['grave_open', x + 9, z + 3, 200],
		['grave_open', x + 11.5, z + 3.4, 190],
		['grave_open', x + 14, z + 3.2, 185],
		['dead_ox', x + 3, z - 8, 120],
		['dead_horse', x - 11, z - 3, 20],
		['stakes_2', x + 11, z + 13, 180],
		['stakes_1', x - 2, z + 15, 180],
		['tree_old_dead_2', x - 14, z + 2, 0, { scale: 0.52, blocks: 0.6 }],
		['crows_1', x + 2, z + 4, 0],
		['crows_2', x - 8, z + 7, 0]
	)
	around(
		map,
		[DREAD_CAMP, { x: DREAD_CAMP.x + 9, z: DREAD_CAMP.z + 8 }],
		['bones_1', 'bones_2', 'old_armour_1', 'fallen_arms_2'].map((name) => `harrowfell/${name}`),
		{
			count: 9,
			from: 4,
			to: 13,
			share: 0.8,
			seed: 95
		}
	)
}

function theWayOut(map: GameMap): void {
	put(
		map,
		['stray_cart_2', 184, 60, 130, { blocks: 1 }],
		['refugee_camp_1', 199, 38, 220, { blocks: 1 }],
		['refugee_camp_3', 205, 53, 200, { blocks: 1 }],
		['signpost', 178, 72, 150],
		['cart_wheel', 189, 58, 20]
	)
	keep(map, along([...WAY_OUT], 6, 1), 'open')
}

// ---- what grows

function growth(map: GameMap, bare: Field): void {
	keep(map, either(along(ROAD, 9, 1), along(DREAD_ROAD, 8, 1), along(EAST_WAY, 7, 1)), 'open')
	sow(map, both(not(bare), patches(5, 12, 0.5)), STYLE.stormGrass)
	const open = either(
		bare,
		disc(CAMP.x, CAMP.z + 6, 32, 5),
		disc(DREAD_CAMP.x, DREAD_CAMP.z, 24, 5),
		along(ROAD, 24, 5),
		box(WEST_END - 6, OUTER_Z - 34, EAST_END + 6, OUTER_Z + 2, 4),
		...FARMS.map(({ x, z }) => disc(x, z, 13, 4))
	)
	wood(map, both(not(open), patches(61, 17, 0.6, 0.3)), 'dead', { density: 0.85, glades: 0.4 })
}

// ---- set apart, in the margin

/** Bricks nobody has fired for years: grey, and cold to the hand */
const COLD_STONE = { tint: [0.46, 0.56, 0.7] as Rgb }
const WARM_STONE = { tint: [0.86, 0.72, 0.62] as Rgb }

/** The same vault as in chapter 2: eighteen long from west to east, forty beds, and at its end an oven that is out */
function nursery(map: GameMap): void {
	const { x, z } = NURSERY
	room(map, NURSERY, COLD_STONE)
	const here = (dx: number, dz: number): [number, number] => [x + dx - MARGIN, z + dz - MARGIN]
	put(map, ['kiln_vent', ...here(8, 0), 90, { name: 'nursery-vent' }])
	for (const [side, yaw] of [
		[2.15, 180],
		[-2.15, 0]
	])
		for (const along of [-6, 0, 6]) put(map, ['nursery_beds', ...here(along, side), yaw])
	put(map, ['candles', ...here(-4.5, 2.7)])
	light(map, { x: x - 4.5, z: z + 2.2 }, { color: [0.62, 0.76, 1], range: 8, intensity: 0.8, height: 2.2, when: 'always' })
	light(map, { x: x + 3, z: z - 2 }, { color: [0.55, 0.7, 1], range: 9, intensity: 0.7, height: 2.6, when: 'always' })
}

/** Brick walls three rows high round a floor eighteen by eight, arches over it */
function room(map: GameMap, middle: Vec2, stone: { tint: Rgb }): void {
	const { x, z } = middle
	flatten(map, middle, 16, { edge: 4, height: FLOOR })
	keep(map, box(x - 17, z - 11, x + 17, z + 11), 'open')
	// (flagstones: warm basalt has fire in its cracks, and on the first night nothing burns here)
	paint(map, box(x - 15, z - 8, x + 15, z + 8, 0.5), 'saltFlags', ['ash', 0.16, 4])
	const wall = (dx: number, dz: number, yaw: number) => {
		for (const y of [0, 3, 6]) doodad(map, 'harrowfell/brick_wall', { x: x + dx, z: z + dz }, { yaw, y, ...stone })
	}
	for (let k = 0; k < 6; k++) doodad(map, 'harrowfell/tunnel_arch', { x: x - 7.5 + 3 * k, z }, { yaw: Math.PI / 2, ...stone })
	for (const k of [-1, 0, 1]) {
		wall(10, 3.6 * k, Math.PI / 2)
		wall(-13, 3.6 * k, Math.PI / 2)
	}
	for (const side of [-4.3, 4.3]) for (let k = -4; k <= 4; k++) wall(3.7 * k, side, side < 0 ? 0 : Math.PI)
}

/** Under the mountain: three great furnaces in a row, and nothing in the bins between them */
function furnaces(map: GameMap): void {
	const { x, z } = FURNACES
	flatten(map, FURNACES, 20, { edge: 4, height: FLOOR })
	keep(map, box(x - 21, z - 11, x + 21, z + 11), 'open')
	paint(map, box(x - 21, z - 11, x + 21, z + 12, 0.5), 'warmBasalt', ['cinder', 0.24, 4])
	for (const [k, dx] of [-11, 0, 11].entries()) {
		doodad(map, 'harrowfell/great_furnace', { x: x + dx, z: z + 6 }, { yaw: SOUTH, scale: 0.86, name: `furnace-${k + 1}` })
		light(map, { x: x + dx, z: z + 1 }, { color: [1, 0.62, 0.26], range: 12, intensity: 1.7, height: 1.8, when: 'always', flicker: 0.25 })
	}
	for (let k = -5; k <= 5; k++)
		for (const y of [0, 3, 6]) doodad(map, 'harrowfell/brick_wall', { x: x + 3.7 * k, z: z + 10.4 }, { yaw: SOUTH, y, ...WARM_STONE })
	for (const side of [-1, 1]) {
		for (let k = -1; k <= 3; k++)
			for (const y of [0, 3, 6]) doodad(map, 'harrowfell/brick_wall', { x: x + side * 19, z: z + 3.7 * k }, { yaw: Math.PI / 2, y, ...WARM_STONE })
		doodad(map, 'harrowfell/cold_column', { x: x + side * 5.5, z: z + 5 }, { ...WARM_STONE })
	}
}

/** Behind the mountain: the graves of nine winters, open */
function graves(map: GameMap): void {
	const { x, z } = GRAVES
	flatten(map, GRAVES, 18, { edge: 4, height: FLOOR })
	keep(map, box(x - 18, z - 11, x + 18, z + 12), 'open')
	paint(map, disc(x, z, 17, 4), 'dullSnow', ['fenMud', 0.3, 4])
	for (let row = 0; row < 4; row++)
		for (let k = 0; k < 9; k++) doodad(map, 'harrowfell/grave_open', { x: x - 12 + k * 3, z: z - 5 + row * 3.2 }, { yaw: SOUTH })
	// (the mountain's back wall over them: every window has a fire behind it)
	for (let k = -3; k <= 3; k++)
		for (const y of [0, 9.6]) {
			const lit = (k + (y ? 1 : 0)) % 2
			// (a window is 9.6 high and a piece of wall 7.2: two of these, one into the other)
			for (const up of lit ? [0] : [0, 2.4])
				doodad(map, `harrowfell/${lit ? 'cold_window_lit' : 'cold_wall'}`, { x: x + 6 * k, z: z + 12.4 }, { yaw: SOUTH, y: y + up })
		}
}

/** The chapel from within: black stone, wet candles (the film's own), and at its east end the stand on which the bone lay */
function inside(map: GameMap): void {
	const { x, z } = ALTAR
	const black = { tint: [0.4, 0.42, 0.47] as Rgb }
	flatten(map, ALTAR, 16, { edge: 4, height: FLOOR })
	keep(map, box(x - 16, z - 10, x + 16, z + 11), 'open')
	paint(map, box(x - 16, z - 9, x + 16, z + 9, 0.5), 'saltFlags', ['fenMud', 0.14, 4])
	const wall = (dx: number, dz: number, yaw: number) => {
		for (const y of [0, 3, 6, 9]) doodad(map, 'harrowfell/brick_wall', { x: x + dx, z: z + dz }, { yaw, y, ...black })
	}
	for (const side of [-6.4, 6.4]) for (let k = -4; k <= 3; k++) wall(3.7 * k + 1.8, side, side < 0 ? 0 : Math.PI)
	for (const k of [-1.5, 1.5]) wall(12.4, 3 * k, Math.PI / 2)
	doodad(map, 'harrowfell/cold_window', { x: x + 12.8, z }, { yaw: Math.PI / 2, ...black })
	for (const k of [-1.2, 0, 1.2]) wall(-14, 3.7 * k, Math.PI / 2)
	for (const dx of [-8, -1, 6])
		for (const side of [-4.2, 4.2]) doodad(map, 'harrowfell/cold_column', { x: x + dx, z: z + side }, { ...black, scale: 0.7 })
}

// ---- what the rules and the films read by name

function namePlaces(map: GameMap): void {
	point(map, 'dread-camp', DREAD_CAMP, 0)
	point(map, 'gate', { x: GATE.x, z: GATE.z - 9 }, 0)
	point(map, 'south-door', { x: SOUTH_DOOR.x, z: SOUTH_DOOR.z - 6 }, SOUTH)
	point(map, 'inside-door', { x: SOUTH_DOOR.x, z: SOUTH_DOOR.z + 8 }, SOUTH)
	point(map, 'crossing', CROSSING, SOUTH)
	point(map, 'ward', { x: GREAT_GATE.x, z: INNER_Z + 16 }, SOUTH)
	point(map, 'square', SQUARE, SOUTH)
	point(map, 'chapel', { x: CHAPEL.x, z: CHAPEL.z - 8 }, SOUTH)
	point(map, 'harbor-road', HARBOR_ROAD, WEST)
	point(map, 'out', OUT, EAST)
	for (const [k, { x, z }] of TOWERS.entries()) point(map, `tower-${k + 1}`, { x, z: z - 7 }, SOUTH)
	point(map, 'nursery', NURSERY, 0)
	point(map, 'furnaces', FURNACES, 0)
	point(map, 'graves', GRAVES, 0)
	point(map, 'altar', ALTAR, 0)
	path(map, 'high-street', HIGH_STREET, WIDE.street)
	path(map, 'cross-street', CROSS_STREET, WIDE.street)
	for (const { name, x0, x1, z0, z1 } of QUARTERS) region(map, name, rect((x0 + x1) / 2, (z0 + z1) / 2, x1 - x0, z1 - z0))
	region(map, 'town', rect(GATE.x, (OUTER_Z + INNER_Z) / 2, EAST_END - WEST_END, INNER_Z - OUTER_Z))
	region(map, 'ward-ground', rect(GREAT_GATE.x, (INNER_Z + INNER_BACK) / 2 + 2, INNER_EAST - INNER_WEST, INNER_BACK - INNER_Z - 4))
	region(map, 'camp-ground', circle(CAMP.x, CAMP.z, 24))
	region(map, 'before-gate', rect(ROAD_X, OUTER_Z - 10, 30, 18))
	region(map, 'out', circle(OUT.x, OUT.z, 7))
	camera(map, 'opening', { x: GATE.x, z: OUTER_Z + 14, distance: 90, yaw: 0, pitch: 0.42 })
}
