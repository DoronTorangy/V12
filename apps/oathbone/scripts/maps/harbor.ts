/**
 * Mission II, "Lantern Harbor": a walled fishing town on a bay, and Fusewick's powder camp on the headland across it. The sea lies south.
 *
 *	town      inside its walls: the west gate the band came in by (mission I ends there), the hall in the north-west, houses along the south
 *	          and the east, one straight street from the west gate over the market to the sea gate
 *	lamp      the lighthouse on its rock before the south shore, a causeway its one way in
 *	north     an open gate, and the road that forks: up to the upper kilns, round the bay to the camp
 *	bay       between the sea wall and the headland; the net-menders' island in it, waded to from the north
 *	headland  the camp on a shelf of rock, its front to the road; under the cliff a strip of beach goes round to its back, past a wreck
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { RAID } from '../../src/game/missions/harbor/places'
import { STREET as UNLIT } from '../../src/game/missions/harbor/town'
import '../../src/game/missions/harbor/types'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	along,
	around,
	base,
	beside,
	both,
	box,
	camera,
	circle,
	cliff,
	disc,
	distanceToLine,
	doodad,
	type DoodadOptions,
	eachCell,
	ease,
	either,
	type Field,
	finish,
	flatten,
	fresh,
	heightAt,
	keep,
	light,
	neutral,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	point,
	raise,
	ramp,
	rect,
	region,
	road,
	rough,
	scatter,
	sculpt,
	sea,
	shape,
	sow,
	STYLE,
	times,
	wearDown,
	wood
} from './lib'

/** Where the sea stands, the town's ground over it, and the quay's edge to the east, where the sea wall is */
const SEA = 1
const TOWN = 2.8
const QUAY = 105

const at = (x: number, z: number): Vec2 => ({ x, z })

const WEST_GATE = at(42, 80)
const NORTH_GATE = at(90, 126)
const SEA_GATE = at(QUAY, 80)
const HALL = at(68, 100)
const MARKET = at(91, 80)
const LAMP = at(60, 48)
const ISLAND = at(124, 92)
const FORK = at(100, 143)
const STONE = at(112, 155)
const CAMP = at(168, 92)
const STORE = at(173, 80)
const UPPER = at(156, 156)
const WRECK = at(151, 63)

const STREET = [at(-20, 80), at(20, 81), WEST_GATE, at(60, 80), MARKET, at(101, 80)]
const NORTH_STREET = [MARKET, at(90, 96), at(90, 112), NORTH_GATE]
const NORTH_ROAD = [NORTH_GATE, at(91, 134), FORK, at(118, 148), at(136, 153), at(150, 157)]
const BAY_ROAD = [FORK, at(114, 134), at(128, 130), at(142, 122), at(152, 115), at(158, 106), at(163, 98)]
const LINK = [at(136, 153), at(145, 140), at(147, 119)]
const BEACH = [at(144, 121), at(146, 108), at(144, 94), at(143, 80), at(147, 69), at(160, 64), at(171, 66), at(172, 77)]
const FORD = [at(126, 128), at(127, 114), at(125, 98)]
const WAYS = [STREET, NORTH_ROAD, BAY_ROAD, LINK, BEACH]

/** Where the ground opens beside the ways: how wide, from each middle */
const POCKETS: [Vec2, number][] = [
	[FORK, 9],
	[STONE, 8],
	[at(128, 134), 7],
	[at(146, 128), 8],
	[CAMP, 22],
	[UPPER, 22],
	[WRECK, 6],
	[at(116, 142), 6]
]

/** The top of the beach, from the west to the east; the sea is on its south */
const COAST = [
	at(-40, 58),
	at(10, 62),
	at(40, 62),
	at(60, 62),
	at(88, 62),
	at(104, 62),
	at(QUAY, 66),
	at(QUAY, 118),
	at(110, 123),
	at(120, 125),
	at(132, 121),
	at(139, 111),
	at(139, 96),
	at(137, 80),
	at(141, 66),
	at(151, 57),
	at(166, 57),
	at(182, 61),
	at(204, 62),
	at(270, 66)
]

const harrowfell = (name: string) => `harrowfell/${name}`
const inTown = box(41, 61, 107, 128, 2)

export default function harbor(): GameMap {
	const map = fresh({
		id: 'harbor',
		name: 'Lantern Harbor',
		description: 'One lamp left on the coast. Everyone can see it',
		played: { width: 158, depth: 150 },
		margin: 32,
		tile: 'meadow',
		height: 3.4,
		environment: environments.harbor,
		seats: [
			{ id: PLAYER, name: 'Brinehold', team: 1, color: [0.2, 0.45, 0.9], controller: 'person', start: HALL, resources: { gold: 450, lumber: 180 } },
			{ id: ALLY, name: 'Lantern Harbor', team: 1, color: [0.35, 0.72, 0.72], controller: 'nobody', start: MARKET },
			{
				id: ENEMY,
				name: 'The upper kilns',
				team: 3,
				color: [0.86, 0.3, 0.16],
				controller: 'computer',
				start: UPPER,
				resources: { gold: 500, lumber: 200 }
			},
			{ id: RIVAL, name: 'Fusewick', team: 3, color: [0.95, 0.62, 0.14], controller: 'computer', start: CAMP, resources: { gold: 500, lumber: 200 } },
			{ id: RAID, name: 'Raiders', team: 3, color: [0.78, 0.2, 0.12], controller: 'nobody', start: at(150, 157) }
		]
	})
	// (the town and the raiders have none: a seat with a race is given a hall to begin with)
	for (const seat of map.players) if (seat.controller !== 'nobody') seat.race = seat.team === 1 ? 'brinehold' : 'coldforge'
	// (nor have the raiders a start: with nothing standing there, they would be given a hall and workers of their own)
	map.players = map.players.map((seat) => (seat.id === RAID ? { ...seat, start: undefined } : seat))

	const land = shapeLand(map)
	const ways = layRoads(map)
	// (gold for a second army: whoever loses the first at the camp is not at the end of the evening)
	base(map, { name: 'home', at: HALL, back: 315, wood: 'shore', radius: 14, gold: 26000 })
	base(map, { name: 'camp', at: CAMP, back: 45, wood: 'burnt', radius: 14 })
	base(map, { name: 'upper', at: UPPER, back: 30, wood: 'burnt', radius: 14 })
	shelve(map, land)
	digHarbour(map)
	keepPlaces(map)
	paintLand(map, land, ways)
	growLand(map, land, ways)

	buildWalls(map)
	buildTown(map)
	dressMarket(map)
	dressQuays(map)
	dressLamp(map)
	dressRoads(map, ways)
	dressIsland(map)
	dressBeach(map)
	dressCamp(map)
	dressUpper(map)
	dressSea(map)
	settle(map)
	namePlaces(map)
	return finish(map, {
		names: [
			'home',
			'camp',
			'upper',
			'northRoad',
			'bayRoad',
			'beach',
			'orsen',
			'harrow',
			'patience',
			'market',
			'seaGate',
			'breach',
			'island',
			'wreck',
			'fuse',
			'vaela'
		],
		apart: ['lamp', 'rafts', 'seaGate-out', 'vaela-sea']
	})
}

// ---- the land's shape

interface Land {
	/** How far a place is from a way or an open place, ragged */
	off: Field
	water: Field
	shelf: Field
}

const uneven = rough(14, 18, 3)

function shapeLand(map: GameMap): Land {
	const hills = rough(28, 46, 4)
	const away: Field = (x, z) =>
		inTown(x, z) > 0
			? 0
			: Math.min(
					...WAYS.map((way) => distanceToLine(way, { x, z })),
					...POCKETS.map(([middle, wide]) => Math.max(0, Math.hypot(x - middle.x, z - middle.z) - wide)),
					townAway(x, z)
				)
	const off: Field = (x, z) => away(x, z) + (uneven(x, z) - 0.5) * 8
	sculpt(
		map,
		() => 1,
		(x, z) => 3.2 + (uneven(x * 1.6, z * 1.6) - 0.5) * 0.7
	)
	raise(
		map,
		(x, z) => ease(8, 24, off(x, z)),
		(x, z) => 1.4 + hills(x, z) * 3
	)
	raise(
		map,
		(x, z) => ease(24, 80, away(x, z)),
		(x, z) => 4 + hills(x * 1.4 + 50, z * 1.4) * 20
	)
	// the upper kilns look down on all of it
	raise(map, disc(UPPER.x, UPPER.z, 44, 26), 3.2)

	const wobble = rough(51, 13, 3)
	const outer = shape({ kind: 'polygon', x: 0, z: 0, points: [...COAST, at(270, -40), at(-40, -40)] }, 12)
	const loose: Field = (x, z) => ease(2, 12, townAway(x, z)) * 6
	const water: Field = (x, z) => outer(x + (wobble(x, z) - 0.5) * loose(x, z), z + (wobble(x + 200, z) - 0.5) * loose(x, z))
	sea(map, water, SEA, { deepFrom: 0.84 })

	// what stands out of it
	for (const [middle, radius, top] of [
		[LAMP, 12, 3.6],
		[ISLAND, 11, 2.6]
	] as const) {
		const rock = disc(middle.x, middle.z, radius, 5)
		sculpt(map, rock, (x, z) => top + (uneven(x * 2, z * 2) - 0.5) * 0.7)
		drain(map, (x, z) => ease(0.15, 0.3, rock(x, z)))
	}
	sculpt(map, both(along(FORD, 5, 3), times(water, 3)), SEA + 0.18)
	wade(map, along(FORD, 5, 1))
	return { off, water, shelf: both(disc(CAMP.x, CAMP.z, 20.5, 1.5), (x) => ease(148.5, 150, x)) }
}

/** How far a place is from the town's walls: 0 inside */
const townAway: Field = (x, z) => Math.hypot(Math.max(41 - x, 0, x - 107), Math.max(61 - z, 0, z - 128))

function layRoads(map: GameMap): Record<'north' | 'bay' | 'beach' | 'link', Vec2[]> {
	flatten(map, UPPER, 16, { edge: 10 })
	sculpt(map, inTown, (x, z) => TOWN + (uneven(x * 1.5, z * 1.5) - 0.5) * 0.25)
	const worn = {
		width: 4,
		wander: 1.6,
		grade: 0.3,
		others: [
			['shingle', 0.2, 4],
			['meadow', 0.1, 4]
		] as [['shingle', number, number], ['meadow', number, number]]
	}
	const north = road(map, NORTH_ROAD, { ...worn, name: 'northRoad', seed: 6 })
	const bay = road(map, BAY_ROAD, { ...worn, name: 'bayRoad', seed: 9 })
	const link = road(map, LINK, { ...worn, width: 3, seed: 12 })
	const beach = road(map, BEACH, {
		name: 'beach',
		width: 4,
		wander: 0.6,
		tile: 'wetSand',
		others: [
			['shingle', 0.35, 4],
			['seaSand', 0.2, 4]
		],
		grade: 0.3,
		seed: 4
	})
	return { north, bay, link, beach }
}

/** The two ways up to the camp: from the road, and at its back */
const RAMPS = [
	[at(153, 112), at(161, 101)],
	[at(171.5, 67), at(172, 77)]
]

/** The headland's shelf of rock the camp stands on */
function shelve(map: GameMap, { shelf, off, water }: Land): void {
	cliff(map, shelf, 1)
	for (const up of RAMPS) ramp(map, along(up, 5, 0.5))
	const inland: Field = (x, z) => (water(x, z) > 0 ? 0 : ease(11.5, 12.5, off(x, z)))
	cliff(map, both(inland, not(disc(CAMP.x, CAMP.z, 30, 1)), not(disc(UPPER.x, UPPER.z, 30, 1))), 1)
}

/** The quays are cut straight: deep water right under the wall and along the docks */
function digHarbour(map: GameMap): void {
	const cut: Field = either(box(QUAY + 1, 58, QUAY + 7, 116, 0.5), box(72, 44, QUAY + 7, 61, 0.5))
	// (as low as `sea` lays its cells, no lower: water at two heights has a fall between)
	sculpt(map, cut, SEA + 0.18)
	eachCell(map, (cell, x, z) => {
		if (cut(x, z) > 0.5 && x < 160) map.water[cell] = 2
	})
	// the foot of a wall is stone, not water: a cell that climbs from the sea to the town would pour down it
	eachCell(map, (cell, x, z) => {
		if ([-0.5, 0.5].some((dx) => [-0.5, 0.5].some((dz) => heightAt(map, x + dx, z + dz) > SEA + 0.7))) map.water[cell] = 0
	})
	const causeway = along([at(60, 63), LAMP], 5, 1)
	sculpt(map, causeway, (_x, z) => 2.6 + ease(58, 48, z))
	drain(map, causeway)
	flatten(map, LAMP, 7, { edge: 3, height: 3.6 })
	flatten(map, ISLAND, 5, { edge: 4, height: 2.6 })
	wearDown(map, disc(ISLAND.x, ISLAND.z, 14, 3), 1)
}

/** The sea's water taken off what stands out of it */
function drain(map: GameMap, field: Field): void {
	eachCell(map, (cell, x, z) => {
		if (field(x, z) > 0.5) map.water[cell] = 0
	})
}

/** Shallow, where it was deep */
function wade(map: GameMap, field: Field): void {
	eachCell(map, (cell, x, z) => {
		if (field(x, z) > 0.5 && map.water[cell]) map.water[cell] = 1
	})
}

/** Ground that fights and people need free */
function keepPlaces(map: GameMap): void {
	const open: [Vec2, number][] = [
		[MARKET, 7],
		[at(90, 120), 6],
		[at(91, 134), 7],
		[FORK, 8],
		[STONE, 6],
		[at(128, 134), 6],
		[at(146, 126), 6],
		[ISLAND, 6],
		[WRECK, 5],
		[at(101, 90), 4]
	]
	for (const [middle, radius] of open) keep(map, disc(middle.x, middle.z, radius, 1), 'open')
	for (const way of [STREET, NORTH_STREET]) keep(map, along(way, way === STREET ? 15 : 5, 0.5), 'open')
	// the town's own ground is dressed by hand
	keep(map, both(inTown, not(disc(HALL.x, HALL.z, 26, 1))), 'open')
}

// ---- what it is painted with, and what grows

type Ways = ReturnType<typeof layRoads>

function paintLand(map: GameMap, { off, water, shelf }: Land, ways: Ways): void {
	const beach: Field = (x, z) => ease(SEA + 1.9, SEA + 0.8, heightAt(map, x, z)) * ease(0, 0.12, water(x, z))
	const onRoad = either(...Object.values(ways).map((way) => along(way, 3.4, 2)))
	const heights: Field = (x, z) => ease(10, 18, off(x, z)) * (water(x, z) > 0.1 ? 0 : 1)
	const streets = either(
		along(STREET.slice(2), 5, 1.5),
		along(NORTH_STREET, 4, 1.5),
		disc(MARKET.x, MARKET.z, 9, 2),
		box(99, 62, 108, 124, 1.5),
		box(44, 60, 106, 66, 1.5)
	)
	paint(map, both(not(onRoad), not(inTown)), 'meadow', ['lushGrass', 0.35], ['goldGrass', 0.2, 9], ['seaSand', 0.1])
	paint(map, both(heights, not(shelf)), 'lushGrass', ['meadow', 0.4], ['shingle', 0.1])
	paint(map, times(water, 2), 'seaSand', ['shingle', 0.3], ['wetSand', 0.2])
	paint(map, beach, 'wetSand', ['seaSand', 0.4], ['shingle', 0.2])
	paint(map, inTown, 'path', ['seaSand', 0.35, 6], ['meadow', 0.32, 6], ['saltFlags', 0.14, 4])
	paint(map, both(streets, inTown), 'saltFlags', ['shingle', 0.14, 4], ['path', 0.1, 3])
	// the quay's edge is laid of stone all along: what tells its wall from a cliff (`environments.ts`)
	paint(map, either(box(101, 60, QUAY + 4, 124, 0.5), box(66, 57, QUAY + 4, 64, 0.5)), 'saltFlags')
	paint(map, disc(LAMP.x, LAMP.z, 11, 4), 'shingle', ['saltFlags', 0.35, 4], ['meadow', 0.2, 5])
	paint(map, disc(LAMP.x, LAMP.z, 6.5, 1.5), 'saltFlags')
	paint(map, along([at(60, 64), LAMP], 3.6, 1), 'saltFlags')
	paint(map, disc(ISLAND.x, ISLAND.z, 9, 4), 'meadow', ['seaSand', 0.35, 4], ['lushGrass', 0.2, 4])
	// the kilns have burnt the ground they stand on
	for (const [middle, radius] of [
		[CAMP, 23],
		[UPPER, 24]
	] as const) {
		paint(
			map,
			both(disc(middle.x, middle.z, radius, 9), not(onRoad), not(times(water, 3))),
			'ash',
			['cinder', 0.35, 6],
			['meadow', 0.12, 5],
			['scree', 0.14, 5]
		)
		paint(map, disc(middle.x, middle.z, 9, 4), 'cinder', ['ash', 0.3, 5])
	}
	paintSteep(map, both(not(onRoad), not(inTown)), 0.9, 'shingle')
}

function growLand(map: GameMap, { off, water, shelf }: Land, ways: Ways): void {
	const onRoad = either(...Object.values(ways).map((way) => along(way, 4.5, 2)), ...RAMPS.map((up) => along(up, 6, 1)))
	const burnt = either(disc(CAMP.x, CAMP.z, 27, 8), disc(UPPER.x, UPPER.z, 30, 10))
	const dry = both(not(onRoad), not(times(water, 2.5)), not(inTown))
	const green = both(dry, not(burnt))
	sow(map, both(green, patches(5, 9, 0.75)), STYLE.meadow)
	sow(map, both(green, patches(8, 7, 0.4)), STYLE.saltGrass)
	sow(map, both(inTown, patches(9, 5, 0.35)), STYLE.saltGrass)
	sow(map, both(disc(ISLAND.x, ISLAND.z, 9, 2)), STYLE.saltGrass)
	wood(
		map,
		both((x, z) => ease(7, 15, off(x, z)), not(times(water, 5)), not(burnt), not(times(inTown, 9)), patches(15, 20, 0.86, 0.3)),
		'shore',
		{ density: 1.1 }
	)
	wood(
		map,
		both((x, z) => ease(5, 12, off(x, z)), burnt, not(shelf), not(onRoad), not(times(water, 5)), patches(19, 14, 0.7, 0.3)),
		'burnt'
	)
	scatter(
		map,
		both((x, z) => ease(7, 11, off(x, z)) * ease(18, 13, off(x, z)), dry),
		'paleBoulders',
		{ density: 0.07 }
	)
	scatter(
		map,
		both(green, (x, z) => ease(9, 5, off(x, z))),
		'meadow',
		{ density: 0.12 }
	)
	scatter(
		map,
		both(times(water, 6), not(inTown), (x, z) => ease(0.6, 0.45, water(x, z))),
		'beach',
		{ density: 0.18 }
	)
	scatter(map, both(burnt, not(onRoad), not(times(water, 4))), 'cinders', { density: 0.12 })
	scatter(map, either(disc(LAMP.x, LAMP.z, 11, 2), disc(ISLAND.x, ISLAND.z, 10, 2)), 'beach', { density: 0.12 })
}

// ---- the town

type Thing = [name: string, x: number, z: number, yaw?: number, options?: DoodadOptions]
/** Things put down by hand: name, place, which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, x, z, yaw = 0, options = {}] of things) doodad(map, harrowfell(name), { x, z }, { yaw: (yaw * Math.PI) / 180, ...options })
}

const LANTERN = { height: 2.7, color: [1, 0.66, 0.32] as [number, number, number], range: 9, intensity: 2, flicker: 0.15, when: 'always' as const }
/** What falls out of a house's windows and its door */
const WINDOW = { ...LANTERN, height: 1.9, range: 7, intensity: 1.4, flicker: 0.05 }
const EMBERS = { when: 'always' as const, height: 0.9, color: [1, 0.45, 0.15] as [number, number, number], range: 9, intensity: 2.4, flicker: 0.45 }

function lampAt(map: GameMap, x: number, z: number, yaw = 180): void {
	put(map, ['lamp_post', x, z, yaw, { animation: 'swing' }])
	light(map, { x, z }, { ...LANTERN, name: UNLIT })
}

function fire(map: GameMap, x: number, z: number, model = 'campfire', yaw = 0): void {
	put(map, [model, x, z, yaw])
	light(map, { x, z }, EMBERS)
}

function gate(map: GameMap, where: Vec2, yaw: number, name: string): void {
	put(map, ['harbor_gate', where.x, where.z, yaw, { name }])
	Object.assign(map.doodads[map.doodads.length - 1], { gate: true, radius: 2.4 })
}

function buildWalls(map: GameMap): void {
	const wall = { blocks: 3.1 }
	gate(map, WEST_GATE, 270, 'west-gate')
	for (const z of [72, 66]) put(map, ['harbor_wall', 42, z, 270, wall])
	put(map, ['harbor_wall_broken', 42, 88, 270, wall])
	for (let z = 94; z <= 124; z += 6) put(map, ['harbor_wall', 42, z, 270, wall])
	for (let x = 45; x <= 81; x += 6) put(map, ['harbor_wall', x, 126, 0, wall])
	put(
		map,
		['harbor_wall_broken', 84.5, 126, 0, { blocks: 2.6 }],
		['harbor_wall_broken', 95.5, 126, 180, { blocks: 2.6 }],
		['harbor_wall', 101, 126, 0, wall],
		['harbor_wall', QUAY, 124, 90, wall],
		['harbor_wall', QUAY, 118, 90, wall]
	)
	gate(map, SEA_GATE, 90, 'sea-gate')
	for (const z of [112, 66]) put(map, ['harbor_wall', QUAY, z, 90, wall])
	// what the band put before the broken stretch, and what the town put into its north gate
	put(map, ['crates', 44.6, 86, 80], ['palisade', 45, 89.5, 90, { blocks: 1.4 }], ['cart', 46, 92.5, 40, { blocks: 1.2 }])
	put(
		map,
		['spikes', 85, 130, 10, { blocks: 1 }],
		['spikes', 96, 130.5, 350, { blocks: 1 }],
		['palisade_broken', 83, 128.5, 8],
		['banner_salt', 86, 123.6, 0],
		['banner_salt', 94.5, 123.6, 0],
		['fallen_arms_2', 88, 129]
	)
	for (const [x, z] of [
		[86.4, 121.5],
		[94, 121.5]
	] as const)
		lampAt(map, x, z)
	for (const side of [-1, 1]) {
		put(map, ['banner_salt', 44.5, 80 + side * 6.4, 90], ['banner_salt', QUAY - 2.4, 80 + side * 6.4, 270])
		lampAt(map, 45.4, 80 + side * 4.2, 90)
		lampAt(map, QUAY - 3, 80 + side * 4.4, 270)
	}
	// outside the west gate: the road they came by, as mission I leaves it
	put(
		map,
		['burnt_cart', 31, 86, 50],
		['crab_pots_1', 38, 72],
		['crab_pots_2', 38.6, 90],
		['banner_salt', 40, 73.6, 270],
		['banner_salt', 40, 86.4, 270],
		['siege_debris', 27, 72],
		['driftwood_1', 34, 76, 20],
		['driftwood_2', 30, 82, 110],
		['kelp_1', 36, 83],
		['kelp_1', 32, 77]
	)
	for (const side of [-1, 1]) lampAt(map, 39, 80 + side * 4.2, 270)
}

const HOUSES = ['fisher_house_1', 'fisher_house_2', 'fisher_house_3', 'net_loft']
/** The houses: where, and which way each looks */
const PLOTS: [x: number, z: number, yaw: number][] = [
	[50, 73, 5],
	[58, 73.5, 355],
	[66, 73, 8],
	[74, 73.5, 0],
	[81.5, 72, 20],
	[97, 71, 300],
	[97.5, 64.8, 280],
	[49, 66, 185],
	[57, 67, 170],
	[67, 66.5, 178],
	[75, 67, 190],
	[84, 66, 184],
	[98, 91, 262],
	[98.5, 98.5, 275],
	[98, 106, 265],
	[98.5, 113.5, 280],
	[98, 120.5, 250],
	[83.4, 90, 95],
	[84.5, 117.5, 90],
	[76, 121, 180],
	[49.5, 87, 100],
	[48, 95, 85]
]

/** Where one steps out of each: its people come and go there */
const DOORS = PLOTS.map(([x, z, yaw]) => {
	const turn = (yaw * Math.PI) / 180
	return at(x + Math.sin(turn) * 3.6, z + Math.cos(turn) * 3.6)
})

function buildTown(map: GameMap): void {
	for (const [i, [x, z, yaw]] of PLOTS.entries()) {
		put(map, [HOUSES[(i * 3) % 4], x, z, yaw, { blocks: 2.7, scale: 0.95 + ((i * 7) % 5) / 40 }])
		const door = DOORS[i]
		light(map, { x: (x + door.x * 2) / 3, z: (z + door.z * 2) / 3 }, { ...WINDOW, name: UNLIT })
	}
	for (const [i, door] of DOORS.entries()) point(map, `door-${i + 1}`, door, (PLOTS[i][2] * Math.PI) / 180)
	around(
		map,
		DOORS,
		['barrels', 'barrel_1', 'crates', 'crab_pots_1', 'crab_pots_2', 'rope_coil', 'crate_1', 'cart_wheel', 'fish_rack'].map(harrowfell),
		{
			count: 3,
			from: 1.2,
			to: 2.8,
			seed: 21
		}
	)
	put(
		map,
		['fence', 53.6, 73, 0],
		['fence', 62.2, 73.2, 0],
		['net_rack', 62, 67, 90],
		['net_rack', 71, 66.4, 80],
		['net_rack', 79.5, 67, 100],
		['fish_rack', 53, 66.5, 90],
		['cart', 88, 70, 200, { blocks: 1.2 }],
		['hay_1', 80, 118],
		['hay_1', 78.4, 116.6, 40],
		['rowboat', 93, 66.5, 30],
		['rowboat_broken', 53.5, 91, 70]
	)
	for (const [x, z] of [
		[54, 77.4],
		[70, 77.3],
		[78, 82.8],
		[62, 82.8],
		[54, 69.8],
		[71, 69.7],
		[88, 100],
		[92.4, 108],
		[101.6, 95],
		[101.6, 104],
		[101.6, 112],
		[87.6, 114]
	] as const)
		lampAt(map, x, z)
}

function dressMarket(map: GameMap): void {
	const { x, z } = MARKET
	put(
		map,
		['bell_post', x + 1.5, z + 7.6, 180, { scale: 1.2, blocks: 0.8, name: 'bell' }],
		['old_king_1', x - 7, z + 8, 200, { blocks: 1.6, scale: 0.8 }]
	)
	put(
		map,
		['fish_rack', x - 5, z - 5.4, 10],
		['fish_rack', x - 1.6, z - 5.8, 355],
		['net_rack', x + 6, z + 6.6, 60],
		['cart', x - 6.4, z + 4.2, 120, { blocks: 1.2 }],
		['barrels', x + 3, z - 6.2],
		['crates', x + 5, z - 5.4, 30],
		['cook_pot', x + 5.4, z + 3.8],
		['crate_1', x - 4, z + 6.4, 20],
		['signpost', x - 3.6, z + 3.8, 160],
		['shell_2', x - 5.8, z + 6.6],
		['rope_coil', x + 1, z - 5.4]
	)
	light(map, { x: x + 5.4, z: z + 3.8 }, EMBERS)
	for (const [px, pz] of [
		[x - 8, z - 4],
		[x + 7.4, z - 3.6],
		[x + 7.6, z + 8]
	] as const)
		lampAt(map, px, pz)
}

function dressQuays(map: GameMap): void {
	const pier = { y: 0.8, scale: 1 }
	for (const x of [52, 72, 82, 92, 100])
		for (let i = 0; i < 3; i++) put(map, [i === 2 ? 'dock_end' : i % 2 ? 'dock_worn' : 'dock_straight', x, 59.4 - i * 4, 90, pier])
	put(
		map,
		['dock_stairs', 77, 60, 0],
		['dock_stairs', QUAY + 3.4, 80, 90, { scale: 1.6 }],
		['dock_straight', QUAY + 6.4, 80, 0, pier],
		['dock_end', QUAY + 10.4, 80, 0, pier]
	)
	put(
		map,
		['rowboat', 69.4, 54, 5],
		['rowboat', 75, 55, 170],
		['rowboat', 79.2, 57, 95],
		['rowboat', 85, 53, 10],
		['rowboat', 95, 56, 355],
		['rowboat', 89.4, 50, 20],
		['rowboat_broken', 97, 51.5, 60],
		['rowboat', 49, 55, 40],
		['wreck_stern', 81, 42, 240, { y: -2.4 }],
		['buoy', 88, 44, 0, { animation: 'rock' }],
		['buoy', 104, 48, 0, { animation: 'rock' }],
		['buoy', 114, 70, 0, { animation: 'rock' }]
	)
	beside(map, [at(46, 62.4), at(56, 62.4)], [harrowfell('mooring_post_1'), harrowfell('mooring_post_2')], { every: 4, aside: 0, seed: 3 })
	beside(map, [at(66, 62.4), at(103, 62.4)], [harrowfell('mooring_post_1'), harrowfell('mooring_post_2')], { every: 4, aside: 0, seed: 5 })
	const goods = ['crab_pots_1', 'crab_pots_2', 'barrels', 'crates', 'rope_coil', 'net_rack', 'barrel_1', 'fish_rack'].map(harrowfell)
	beside(map, [at(66, 63.6), at(102, 63.6)], goods, { every: 3.2, aside: 0, share: 0.7, uneven: 0.5, seed: 7 })
	beside(map, [at(102.6, 88), at(102.6, 122)], goods, { every: 3.6, aside: 0, share: 0.6, uneven: 0.4, seed: 9 })
	for (const x of [48, 70, 80, 90, 101]) lampAt(map, x, 61.8)
}

function dressLamp(map: GameMap): void {
	const { x, z } = LAMP
	put(
		map,
		['fisher_house_3', x + 7.6, z + 3.6, 210, { blocks: 2.2, scale: 0.8 }],
		['crates', x - 6.6, z + 5, 20],
		['barrels', x - 7.6, z + 2.4],
		['rope_coil', x + 5.8, z - 6],
		['rowboat', x + 10.6, z - 4.6, 20],
		['old_king_3', x - 9.4, z - 5, 120, { y: -0.5 }],
		['ruin_column_broken', x - 3, z + 9.4],
		['ruin_column', x + 3.2, z + 9.4]
	)
	beside(map, [at(60, 62), at(60, 55)], harrowfell('mooring_post_1'), { every: 2.6, aside: 2.3, sides: 2, seed: 4 })
	lampAt(map, x - 2.6, 62.6)
	lampAt(map, x + 2.8, 55)
}

// ---- outside the walls

function dressRoads(map: GameMap, ways: Ways): void {
	beside(map, ways.north.slice(6), harrowfell('lamp_post'), { every: 19, aside: 3, lamp: LANTERN, animation: 'swing', uneven: 0.2, seed: 2 })
	beside(map, ways.bay, harrowfell('milestone'), { every: 24, aside: -3, uneven: 0.4, seed: 5 })
	beside(map, ways.north, [harrowfell('fence'), harrowfell('old_king_3'), harrowfell('ruin_column_broken'), harrowfell('cairn_1')], {
		every: 10,
		aside: 4.4,
		sides: 2,
		share: 0.35,
		uneven: 1,
		seed: 8
	})
	const war = ['fallen_arms_1', 'fallen_arms_2', 'fallen_arms_3', 'arrows_1', 'arrows_2', 'shards_1', 'bones_1', 'siege_debris', 'cart_wheel'].map(
		harrowfell
	)
	for (const way of [ways.north, ways.bay]) beside(map, way, war, { every: 8, aside: 3.6, sides: 2, share: 0.4, uneven: 1.4, seed: way.length })
	const pines = ['wind_pine_1', 'wind_pine_2', 'wind_pine_3'].map(harrowfell)
	for (const way of [ways.north, ways.bay, ways.link])
		beside(map, way, pines, { every: 9, aside: 7, sides: 2, share: 0.5, uneven: 2.5, blocks: 0.4, scale: [0.9, 1.4], seed: 13 + way.length })
	put(
		map,
		['signpost', FORK.x + 2, FORK.z + 4, 200],
		['burnt_cart', FORK.x - 5, FORK.z + 3, 60, { blocks: 1.2 }],
		['old_king_2', FORK.x - 8, FORK.z - 2, 130, { blocks: 1.6 }]
	)
	// a farmhouse the raids have been through, and the stone behind it
	put(
		map,
		['fisher_house_2', STONE.x - 9, STONE.z - 2, 120, { blocks: 2.6, light: { on: false } }],
		['fence', STONE.x - 5, STONE.z - 7, 20],
		['fence', STONE.x - 1.6, STONE.z - 7.4, 350],
		['hay_1', STONE.x - 6, STONE.z + 5],
		['ruin_wall', STONE.x + 5, STONE.z + 5, 200, { blocks: 1.4 }],
		['ruin_column', STONE.x - 3, STONE.z + 6, 0, { blocks: 0.6 }],
		['ruin_column_fallen', STONE.x + 6, STONE.z - 1, 70]
	)
	fire(map, 128, 137, 'campfire')
	put(map, ['tent_1', 131.5, 139, 210, { blocks: 1.4 }], ['banner_kiln', 125, 138, 200], ['crates', 127, 140, 30], ['spikes', 124, 134, 70])
}

function dressIsland(map: GameMap): void {
	const { x, z } = ISLAND
	put(
		map,
		['net_loft', x - 4, z + 4.4, 160, { blocks: 2.4 }],
		['fisher_house_1', x + 5, z + 4, 205, { blocks: 2.4 }],
		['net_rack', x - 6, z - 1, 70],
		['net_rack', x - 4.6, z - 4.6, 40],
		['net_rack', x + 5.6, z - 3.6, 120],
		['fish_rack', x + 1, z - 6.4, 0],
		['rowboat', x - 9.6, z - 3, 60],
		['rowboat', x + 8.4, z - 7, 130],
		['crab_pots_1', x + 7, z],
		['crab_pots_2', x - 7.4, z + 2],
		['banner_kiln', x + 1.6, z + 5.4, 180],
		['wind_pine_2', x - 1, z + 7, 0, { blocks: 0.4 }],
		['wind_pine_1', x + 8.4, z + 1.6, 0, { blocks: 0.4 }]
	)
	fire(map, x + 0.6, z + 1.4)
	light(map, { x: x - 3, z: z + 1.6 }, { ...WINDOW, when: 'always' })
	for (let i = 0; i < 6; i++) put(map, [i % 2 ? 'mooring_post_1' : 'mooring_post_2', 122.6 + i * 0.5 + (i % 2) * 5, 103 + i * 3.4])
}

/** The strip under the cliff: where the rafts are loaded, and past them the wreck and the way to the camp's back */
function dressBeach(map: GameMap): void {
	const { x, z } = WRECK
	for (const pz of [84, 76]) put(map, ['dock_straight', 139.4, pz, 0, { y: 0.4 }], ['dock_end', 135.4, pz, 0, { y: 0.4 }])
	put(
		map,
		['crates', 141, 88, 80],
		['barrels', 141.4, 80, 10],
		['banner_kiln', 140.6, 91, 270],
		['pot_1', 146.4, 86],
		['pot_2', 146.8, 84.4],
		['slag_heap_1', 147, 97, 80],
		['crate_1', 141, 73.6],
		['brazier', 141.6, 82],
		['brazier', 146.2, 74]
	)
	for (const [lx, lz] of [
		[141.6, 82],
		[146.2, 74]
	] as const)
		light(map, { x: lx, z: lz }, EMBERS)
	put(
		map,
		['wreck_bow', x - 4, z - 3.4, 60, { blocks: 2.6 }],
		['wreck_ribs', x + 4, z - 5, 100, { blocks: 2 }],
		['wreck_mast', x + 8, z - 2, 40],
		['wreck_stern', x + 13, z - 7, 110, { y: -0.6 }],
		['chest', x - 0.4, z - 1.4, 200, { name: 'wreck-chest' }],
		['chest', x + 1, z - 2.2, 160],
		['barrels', x + 2.6, z + 2.6],
		['driftwood_1', x - 2, z + 4, 40],
		['driftwood_3', x + 6, z + 1.6, 100],
		['whale_ribs', 163, 58, 30, { y: 0.2 }]
	)
	put(
		map,
		['sea_arch', 134, 60, 60, { y: -0.4 }],
		['old_king_3', 142, 101, 260, { y: -0.4 }],
		['driftwood_2', 142, 112, 80],
		['crab_pots_1', 141.5, 107]
	)
}

/** Fusewick's camp: his flues and pots, and powder wherever there was room */
function dressCamp(map: GameMap): void {
	const { x, z } = CAMP
	put(
		map,
		['kiln_chimney_1', x + 14, z - 2, 250, { blocks: 1.6 }],
		['kiln_chimney_2', x - 14.6, z - 5, 120, { blocks: 1.4 }],
		['dead_kiln', x - 11, z - 13, 40, { blocks: 2.2 }],
		['slag_heap_1', x + 16, z - 9, 10, { blocks: 1.6 }],
		['slag_heap_2', x - 16, z + 2, 60, { blocks: 1.4 }]
	)
	put(
		map,
		['brick_wall', 150.6, 103.2, 55, { blocks: 2 }],
		['brick_wall_broken', 162.6, 111, 35, { blocks: 2 }],
		['brick_wall', 153.4, 86, 95, { blocks: 2 }],
		['brick_wall_broken', 153.6, 78, 100, { blocks: 2 }],
		['banner_kiln', 154.6, 104, 230],
		['banner_kiln', 163.6, 107, 230],
		['spikes', 152, 116, 220, { blocks: 1 }],
		['spikes', 159, 113, 200, { blocks: 1 }]
	)
	put(
		map,
		['pot_1', x - 6, z - 12.6],
		['pot_2', x - 4.6, z - 13.4],
		['pot_3', x + 9, z + 7],
		['minecart', x + 3, z + 13, 40],
		['old_bellows', x - 12, z + 6, 100],
		['anvil', x - 9.6, z + 8],
		['tent_2', x - 11.4, z + 1, 80, { blocks: 1.3 }],
		['tent_1', x + 12.6, z + 4.4, 250, { blocks: 1.3 }],
		['crates', x - 8.6, z - 10],
		['barrels', x + 11, z + 1]
	)
	for (const [bx, bz] of [
		[158, 103],
		[163.4, 103.4],
		[x - 9, z - 6],
		[x + 9.6, z - 5],
		[170, 71.4]
	] as const)
		fire(map, bx, bz, 'brazier')
}

function dressUpper(map: GameMap): void {
	const { x, z } = UPPER
	put(
		map,
		['kiln_chimney_1', x - 14, z + 8, 140, { blocks: 1.6 }],
		['kiln_chimney_1', x + 14.6, z - 4, 250, { blocks: 1.6, scale: 1.2 }],
		['kiln_chimney_2', x + 13, z - 9, 280, { blocks: 1.4 }],
		['dead_kiln', x - 12, z - 11, 40, { blocks: 2.2 }],
		['slag_heap_1', x - 16, z + 1, 10, { blocks: 1.6 }],
		['slag_heap_2', x + 4, z - 16, 60, { blocks: 1.4 }],
		['brick_gate', x - 14.5, z - 1.2, 250],
		['brick_wall', x - 15, z + 5.6, 80, { blocks: 2 }],
		['brick_wall_broken', x - 13, z - 7.6, 60, { blocks: 2 }],
		['banner_kiln', x - 16.6, z + 3, 260],
		['banner_kiln', x - 15.4, z - 5, 260],
		['minecart', x + 5, z - 11, 100],
		['pot_1', x + 8, z - 10],
		['pot_3', x - 9, z + 9],
		['tent_2', x - 10, z - 6, 60, { blocks: 1.3 }]
	)
	for (const [bx, bz] of [
		[x - 13.4, z + 2.4],
		[x - 12.4, z - 4.4],
		[x + 9, z - 6]
	] as const)
		fire(map, bx, bz, 'brazier')
}

/** What stands in the water, out to where the haze takes it */
function dressSea(map: GameMap): void {
	const stacks: [number, number, number][] = [
		[24, 46, 2],
		[34, 34, 1],
		[12, 30, 3],
		[46, 22, 2],
		[78, 26, 3],
		[96, 20, 1],
		[116, 34, 2],
		[122, 52, 3],
		[128, 24, 1],
		[148, 38, 2],
		[164, 30, 1],
		[186, 44, 3],
		[200, 34, 1],
		[60, 8, 1],
		[110, 6, 2],
		[180, 12, 2]
	]
	for (const [i, [x, z, kind]] of stacks.entries()) put(map, [`sea_stack_${kind}`, x, z, i * 71, { y: -0.6, scale: 0.9 + ((i * 13) % 7) / 10 }])
	put(
		map,
		['sea_arch', 104, 28, 20, { y: -0.6, scale: 1.3 }],
		['old_king_2', 124, 70, 280, { y: -0.6 }],
		['old_king_1', 30, 54, 150, { y: -1.6 }],
		['causeway_sunk', 66, 38, 60, { y: -0.4 }],
		['causeway_broken', 70, 35, 60, { y: -0.6 }]
	)
}

// ---- who and what is there

/** The buildings and people that are there as it begins, each side's */
function settle(map: GameMap): void {
	const front = Math.PI
	place(map, 'tidehold', PLAYER, HALL, { facing: front, name: 'hall' })
	for (const spot of [at(78, 109), at(82, 106), at(82, 111), at(78, 113.4)]) place(map, 'saltinghouse', PLAYER, spot, { facing: front })
	place(map, 'kingsgrave', PLAYER, at(80, 95.5), { facing: front, name: 'altar' })
	place(map, 'bloodpool', PLAYER, at(75, 88), { facing: front, name: 'bloodpool' })
	for (let i = 0; i < 5; i++) place(map, 'netmender', PLAYER, at(63.5 + i * 1.2, 94.6 - (i % 2)), { facing: front })
	place(map, 'tidesworn', PLAYER, at(66, 87), { facing: front, name: 'orsen' })
	place(map, 'whalebane', PLAYER, at(69.4, 86.4), { facing: front, name: 'harrow' })
	place(map, 'harborshell', ALLY, at(72.4, 85), { facing: front, name: 'patience' })
	place(map, 'greatlamp', ALLY, LAMP, { facing: front, name: 'great-lamp' })
	for (const [i, z] of [72, 88, 94, 100, 106].entries()) place(map, 'seawall', ALLY, at(QUAY, z), { facing: Math.PI / 2, name: `seawall-${i + 1}` })

	// Fusewick: his powder runs from the store to the camp's back, where the beach comes up, and between everything he has built
	place(map, 'ironhearth', RIVAL, CAMP, { facing: front, name: 'camp-hall' })
	place(map, 'powderstore', RIVAL, STORE, { facing: front, name: 'store' })
	for (const [type, x, z] of [
		['slagpit', 159, 89],
		['smeltyard', 160, 82],
		['cinderstore', 166, 82],
		['cinderstore', 180, 86],
		['slagspout', 157, 100],
		['slagspout', 165, 104],
		['quenchworks', 179, 95]
	] as const)
		place(map, type, RIVAL, at(x, z), { facing: front })
	const fuse = [
		at(172, 70.4),
		at(172.2, 73.4),
		at(172, 76.4),
		at(168.6, 78.8),
		at(164, 79.4),
		at(163, 85.2),
		at(168.6, 84.4),
		at(163.6, 91),
		at(177, 81.6),
		at(178.6, 90.6),
		at(175.4, 87)
	]
	for (const [i, spot] of fuse.entries()) place(map, 'campkeg', RIVAL, spot, { facing: i, name: `keg-${i + 1}` })
	for (let i = 0; i < 5; i++) place(map, 'ashraker', RIVAL, at(170 + i, 97 + (i % 2)), { facing: 0 })

	place(map, 'ashhall', ENEMY, UPPER, { facing: front, name: 'upper-hall' })
	for (const [type, x, z] of [
		['slagpit', 147, 151],
		['cinderstore', 150, 145],
		['cinderstore', 162, 146],
		['pyreofnames', 147, 162],
		['slagspout', 143, 158]
	] as const)
		place(map, type, ENEMY, at(x, z), { facing: front })
	for (let i = 0; i < 5; i++) place(map, 'ashraker', ENEMY, at(158 + i, 161 + (i % 2)), { facing: 0 })

	neutral(map, 'markstone', STONE, 'farmstone')
}

/** What the mission's rules and films read by name */
function namePlaces(map: GameMap): void {
	const south = Math.PI
	point(map, 'orsen', at(66, 88), south)
	point(map, 'harrow', at(69, 87), south)
	point(map, 'patience', at(73, 84.6), south)
	point(map, 'guard', at(71, 84), south)
	point(map, 'market', MARKET, south)
	point(map, 'northGate', at(90, 121), 0)
	point(map, 'seaGate', at(99, 80), Math.PI / 2)
	point(map, 'seaGate-out', at(110, 80), Math.PI / 2)
	point(map, 'breach', at(99, 97), Math.PI / 2)
	point(map, 'causeway', at(60, 60), 0)
	point(map, 'lamp', LAMP)
	point(map, 'vaela', at(100, 82), -Math.PI / 2)
	point(map, 'vaela-sea', at(116, 82), -Math.PI / 2)
	point(map, 'rafts', at(131, 74), -Math.PI / 2)
	point(map, 'fork', FORK, south)
	point(map, 'island', ISLAND, south)
	point(map, 'wreck', at(WRECK.x, WRECK.z + 1), south)
	point(map, 'loading', at(143.6, 82), -Math.PI / 2)
	point(map, 'fuse', at(171.6, 67.4), 0)
	point(map, 'upperRoad', at(140, 152), -Math.PI / 2)
	const toLamp = [NORTH_GATE, at(90, 112), at(90, 86), at(72, 80), at(60, 78.6), at(60, 66)]
	path(map, 'raidNorth', [at(142, 154.6), at(136, 153), at(118, 148), FORK, at(91, 134), ...toLamp], 4)
	path(map, 'raidBay', [at(157, 107), at(152, 115), at(142, 122), at(128, 130), at(114, 134), FORK, at(91, 134), ...toLamp], 4)
	path(map, 'raidSky', [at(146, 90), at(122, 82), at(100, 74), at(66, 58)], 4)
	path(map, 'raidSea', [at(100, 97), at(98, 84), at(72, 80), at(60, 78.6), at(60, 66)], 4)
	path(map, 'round', [at(56, 80), at(80, 80), MARKET, at(100.6, 84), at(100.6, 118), at(90, 119), at(90, 96), MARKET], 2)
	path(map, 'quay', [at(48, 64.6), at(64, 64.6), at(82, 64.6), at(101, 65), at(101, 76)], 2)
	path(map, 'keepers', [at(88, 84), at(72, 80), at(60, 78.6), at(60, 70), at(60, 60), at(60, 55)], 2)
	path(map, 'patrol', [at(150, 156), at(136, 153), at(146, 128), at(128, 133), at(108, 144)], 2)
	region(map, 'town', rect(74, 94, 64, 66))
	region(map, 'seaGateNear', circle(99, 80, 4))
	region(map, 'gateOutside', circle(91, 136, 9))
	region(map, 'islandNear', circle(ISLAND.x, ISLAND.z, 9))
	region(map, 'wreckNear', circle(WRECK.x, WRECK.z + 1, 4.5))
	region(map, 'campNear', circle(157, 108, 9))
	region(map, 'fuseNear', circle(171, 66, 7))
	camera(map, 'opening', { x: 46, z: 80, distance: 11, yaw: 1.2, pitch: 0.12 })
}
