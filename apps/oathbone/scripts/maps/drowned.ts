/**
 * Mission I, "The Drowned Road": the old kings' causeway along the salt coast, from a camp in the north-west down and along to
 * Lantern Harbor's west gate. The sea lies west and south, chalk cliffs and wind-bent pines stand inland. In order along the road:
 *
 *	camp        a beach under a wreck's ribs, where the band has slept
 *	boats       raiders of the Coldforge burn fishing boats to warm their hands
 *	weir        a fisher house under the cliff: the first family
 *	corner      the road turns east and shows the bay; the causeway over it is broken
 *	village     Low Haven, half under water at the head of the bay: the second family, and a dock out to the bell on its skerry
 *	kings       a headland with the old kings' statues: dry, and the whole way behind can be seen from it
 *	wreck       the last ship, and Harrow
 *	pans        salt pans, flat and low, where the road goes a long way round: the race. A salter's hut with the third family
 *	yard        the ground before the harbour gate, full of powder
 *
 * What lies under `TIDE` drowns once the sea comes (`src/game/lib/tide.ts`): all of the road but the kings' headland and the yard's middle
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ALLY, PLAYER } from '../../src/ids'
import { environments } from '../../src/look/environments'
import { SEA, TIDE } from '../../src/game/missions/drowned/places'
import '../../src/game/missions/harbor/types'
import {
	along,
	around,
	beside,
	both,
	camera,
	circle,
	cliff,
	disc,
	distanceToLine,
	doodad,
	type DoodadOptions,
	ease,
	either,
	type Field,
	finish,
	flatten,
	fresh,
	heightAt,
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

/** The road's height along the shore: over the sea, under the tide */
const LOW = 1.7

const at = (x: number, z: number): Vec2 => ({ x, z })

/** The places of the mission along the road */
const CAMP = at(47, 142)
const BOATS = at(47, 110)
const WEIR = at(63, 91)
const CORNER = at(60, 58)
const VILLAGE = at(96, 74)
const LOFT = at(107, 81)
const SKERRY = at(98, 34)
const KINGS = at(127, 45)
const WRECK = at(147, 50)
const HUT = at(166, 98)
const YARD = at(190, 60)
const GATE = at(202, 60)
const LIGHTHOUSE = at(219, 34)

const ROAD = [
	CAMP,
	at(50, 128),
	at(48, 112),
	at(54, 93),
	at(52, 75),
	CORNER,
	at(74, 54),
	at(84, 63),
	at(94, 73),
	at(108, 70),
	at(116, 57),
	KINGS,
	at(138, 50),
	at(146, 58),
	at(146, 70),
	at(152, 82),
	at(164, 87),
	at(176, 81),
	at(181, 68),
	YARD,
	GATE,
	at(212, 60),
	at(240, 60)
]

/** A stump of chalk over the yard, which nobody can climb */
const LEDGE = at(193, 71)
/** Fusewick's stacks: singly in the yard, and three at the wall that he means it for */
const POWDER = [
	[186, 57],
	[189, 66],
	[193, 55],
	[195, 64],
	[187.5, 61.5],
	[199, 67],
	[200, 70],
	[198.5, 72.5]
] as const

/** Where the ground opens beside the road: how wide, from each middle */
const POCKETS: [Vec2, number][] = [
	[CAMP, 5],
	[WEIR, 4],
	[at(98, 76), 9],
	[LOFT, 5],
	[KINGS, 5],
	[at(148, 54), 5],
	[HUT, 5],
	[YARD, 8],
	[at(170, 78), 6],
	[at(222, 66), 14]
]

/** The top of the beach, from the north-west along the coast to the east; the sea is on its outer side */
const COAST = [
	at(40, 214),
	at(40, 150),
	at(42, 130),
	at(39, 112),
	at(46, 94),
	at(43, 76),
	at(50, 53),
	at(66, 43),
	at(77, 45),
	at(82, 54),
	at(88, 62),
	at(96, 68),
	at(105, 65),
	at(111, 55),
	at(113, 43),
	at(118, 33),
	at(128, 31),
	at(138, 39),
	at(143, 45),
	at(151, 50),
	at(152, 60),
	at(156, 71),
	at(163, 79),
	at(170, 77),
	at(175, 69),
	at(177, 57),
	at(180, 47),
	at(196, 46),
	at(204, 44),
	at(260, 40)
]

const harrowfell = (name: string) => `harrowfell/${name}`

export default function drowned(): GameMap {
	const map = fresh({
		id: 'drowned',
		name: 'The Drowned Road',
		description: 'The sea has stopped keeping to its side',
		played: { width: 180, depth: 124 },
		tile: 'seaSand',
		height: 3,
		environment: environments.drowned
	})
	map.players[0].start = CAMP
	map.players = [
		{ ...map.players[0], name: 'Brinehold' },
		{ id: 2, name: 'The road', team: 1, color: [0.35, 0.72, 0.72], controller: 'nobody' },
		{ ...map.players[1], id: 3, name: 'Coldforge', start: undefined },
		{ id: 4, name: 'Powder', team: 3, color: [0.6, 0.5, 0.4], controller: 'nobody' }
	]

	// ---- the land's shape

	const uneven = rough(4, 18, 3)
	const hills = rough(8, 46, 4)
	/** How far a place is from the road or a pocket's edge, in cells */
	const off: Field = (x, z) =>
		Math.min(distanceToLine(ROAD, { x, z }), ...POCKETS.map(([middle, wide]) => Math.max(0, Math.hypot(x - middle.x, z - middle.z) - wide)))
	const ragged: Field = (x, z) => off(x, z) + (uneven(x, z) - 0.5) * 9
	sculpt(
		map,
		() => 1,
		(x, z) => LOW + 0.1 + (uneven(x * 1.6, z * 1.6) - 0.5) * 0.5
	)
	raise(
		map,
		(x, z) => ease(9, 24, ragged(x, z)),
		(x, z) => 1.6 + hills(x, z) * 3
	)
	raise(
		map,
		(x, z) => ease(26, 90, off(x, z)),
		(x, z) => 4 + hills(x * 1.4 + 50, z * 1.4) * 22
	)

	const wobble = rough(31, 13, 3)
	const outer = shape({ kind: 'polygon', x: 0, z: 0, points: [...COAST, at(260, -40), at(-40, -40), at(-40, 214)] }, 12)
	const water: Field = (x, z) => outer(x + (wobble(x, z) - 0.5) * 6, z + (wobble(x + 200, z) - 0.5) * 6)
	sea(map, water, SEA, { deepFrom: 0.86 })

	// what stands out of it: the kings' headland, the bell's skerry, the lighthouse's rock
	const headland = both(disc(KINGS.x, KINGS.z - 1, 13, 7), not(times(water, 1.6)))
	sculpt(map, headland, (x, z) => 6.2 + (uneven(x, z) - 0.5) * 0.6)
	const skerry = disc(SKERRY.x, SKERRY.z, 9.5, 5)
	const lampRock = disc(LIGHTHOUSE.x, LIGHTHOUSE.z, 11, 6)
	for (const [rock, top] of [
		[skerry, 3.4],
		[lampRock, 4.6]
	] as const) {
		sculpt(map, rock, (x, z) => top + (uneven(x * 2, z * 2) - 0.5))
		drain(map, (x, z) => ease(0.15, 0.3, rock(x, z)))
	}
	// the way out to the bell: a bar of shingle from the village's foot, waded where it dips, and wide enough for one of the big crabs
	const bar = [at(92, 62), at(90, 52), at(95, 43), SKERRY]
	sculpt(map, both(along(bar, 5.5, 3), not(skerry)), SEA + 0.3)
	drain(map, along(bar, 4.5, 0.5))
	// Low Haven: the lanes between its houses stand under water already
	const lanes = both(disc(VILLAGE.x + 3, VILLAGE.z, 13, 4), patches(12, 9, 0.5))
	const shallows: Field = both(lanes, not(along(ROAD, 3.5, 1)))
	sculpt(map, times(shallows, 1.4), SEA + 0.18)
	wet(map, shallows)

	flatten(map, YARD, 7, { edge: 5, height: TIDE + 0.45 })
	flatten(map, at(224, 64), 16, { edge: 10, height: TIDE + 0.7 })

	const way = road(map, ROAD, {
		name: 'road',
		width: 4,
		wander: 1.4,
		tile: 'saltFlags',
		others: [
			['wetSand', 0.22, 5],
			['tidalMud', 0.12, 4]
		],
		grade: 0.3,
		seed: 6
	})
	path(map, 'tide', [at(28, 196), at(38, 168), ...way.slice(0, -4)], 4)
	path(map, 'bar', bar, 3)
	const byRoad = along(way, 4, 2)
	wearDown(map, both(along(bar, 5, 3)), 1)

	// chalk cliffs shut the shelf off from the hills
	const inland: Field = (x, z) => (water(x, z) > 0 ? 0 : ease(11.5, 12.5, ragged(x, z)))
	cliff(map, both(inland, not(headland), not(disc(224, 64, 20, 2))), 1)
	cliff(map, disc(LEDGE.x, LEDGE.z, 2.6, 0.4), 1)

	keepPlaces(map)
	keep(map, either(along(bar, 2.6, 1), along([at(94, 70), bar[0]], 2.6, 1)), 'open')

	// ---- what it is painted with

	const beach: Field = (x, z) => ease(SEA + 2, SEA + 0.8, heightAt(map, x, z)) * ease(0, 0.12, water(x, z))
	const heights: Field = (x, z) => ease(11, 17, ragged(x, z)) * (water(x, z) > 0.1 ? 0 : 1)
	const pans = both((x, z) => ease(62, 74, z) * ease(146, 152, x) * ease(186, 180, x), not(heights))
	paint(map, () => 1, 'seaSand', ['shingle', 0.3], ['meadow', 0.22, 9])
	paint(map, heights, 'meadow', ['lushGrass', 0.3], ['shingle', 0.15])
	paint(map, pans, 'tidalMud', ['wetSand', 0.4], ['shingle', 0.12])
	paint(map, headland, 'meadow', ['lushGrass', 0.25], ['saltFlags', 0.18, 4])
	paint(map, beach, 'wetSand', ['shingle', 0.25], ['seaSand', 0.2])
	paint(map, both(disc(VILLAGE.x + 2, VILLAGE.z, 15, 5), not(shallows)), 'wetSand', ['saltFlags', 0.35, 4], ['tidalMud', 0.25])
	paint(map, either(skerry, lampRock), 'shingle', ['saltFlags', 0.2, 4], ['meadow', 0.2])
	paint(map, byRoad, 'saltFlags', ['wetSand', 0.2, 4], ['shingle', 0.12, 4])
	paint(map, disc(YARD.x, YARD.z, 9.5, 3), 'saltFlags', ['shingle', 0.2, 4], ['cinder', 0.14, 4])
	paint(map, disc(224, 64, 19, 4), 'saltFlags', ['seaSand', 0.2])
	paintSteep(map, not(byRoad), 0.85, 'shingle')
	for (const burnt of [BOATS, at(77, 55), at(150, 56), at(153, 82)]) paint(map, disc(burnt.x, burnt.z, 3.2, 2), 'ash', ['cinder', 0.4, 3])

	// ---- what grows, and what the sea has left

	const open = both(not(byRoad), not(times(beach, 1.5)))
	sow(map, both(open, heights), STYLE.saltGrass)
	sow(map, both(open, headland), STYLE.saltGrass)
	sow(map, both(open, not(heights), not(pans), patches(5, 7, 0.45)), STYLE.saltGrass)
	wood(
		map,
		both((x, z) => ease(15, 26, ragged(x, z)), not(times(water, 4)), not(disc(224, 64, 24, 4)), patches(15, 20, 0.78, 0.3)),
		'shore'
	)
	scatter(map, both(heights, not(headland)), 'paleBoulders', { density: 0.03 })
	scatter(map, (x, z) => ease(8, 11, ragged(x, z)) * ease(16, 13, ragged(x, z)) * (water(x, z) > 0 ? 0 : 1), 'paleBoulders', { density: 0.09 })
	scatter(map, both(beach, not(byRoad)), 'beach', { density: 0.2 })
	scatter(map, both(open, not(heights)), 'beach', { density: 0.12 })
	scatter(map, either(skerry, lampRock), 'paleBoulders', { density: 0.05 })
	scatter(map, times(shallows, 0.7), 'bank', { density: 0.3 })

	dressRoad(map, way)
	dressCamp(map)
	dressBoats(map)
	dressWeir(map)
	dressBay(map)
	dressVillage(map)
	dressSkerry(map)
	dressKings(map)
	dressWreck(map)
	dressPans(map, way)
	dressHarbour(map)
	dressSea(map)
	namePlaces(map)

	const names = [
		'road',
		'tide',
		'camp',
		'patience',
		'boats',
		'weir',
		'corner',
		'village',
		'loft',
		'bell',
		'kings',
		'wreck',
		'pans',
		'hut',
		'gate',
		'boss',
		'harrow',
		'claw',
		'stand-aside',
		'stop-weir',
		'stop-loft',
		'stop-wreck',
		'stop-yard'
	]
	return finish(map, { names, apart: ['town', 'lamp', 'ledge'] })
}

/** The sea's water taken off a rock that stands out of it */
function drain(map: GameMap, field: Field): void {
	for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) if (field(x + 0.5, z + 0.5) > 0.5) map.water[z * map.width + x] = 0
}

/** Shallow water where a field is */
function wet(map: GameMap, field: Field): void {
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) if (field(x + 0.5, z + 0.5) > 0.55 && !map.water[z * map.width + x]) map.water[z * map.width + x] = 1
}

/** Ground that fights and people need free */
function keepPlaces(map: GameMap): void {
	for (const [place, radius] of [
		[CAMP, 6],
		[BOATS, 6],
		[at(58, 88), 5],
		[CORNER, 6],
		[VILLAGE, 7],
		[KINGS, 6],
		[at(147, 56), 6],
		[at(162, 92), 5],
		[YARD, 10],
		[SKERRY, 5]
	] as const)
		keep(map, disc(place.x, place.z, radius, 1), 'open')
}

type Thing = [name: string, x: number, z: number, yaw?: number, options?: DoodadOptions]
/** Things put down by hand: name, place, which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, x, z, yaw = 0, options = {}] of things) doodad(map, harrowfell(name), { x, z }, { yaw: (yaw * Math.PI) / 180, ...options })
}

/** The light of a house's window */
const WINDOW = { color: [1, 0.6, 0.26] as [number, number, number], range: 9, intensity: 1.8, flicker: 0.2 }
const LAMP = { height: 2.7, color: [1, 0.6, 0.26] as [number, number, number], range: 9, intensity: 3.4, flicker: 0.2 }
const EMBERS = { height: 0.9, color: [1, 0.45, 0.15] as [number, number, number], range: 9, intensity: 3.6, flicker: 0.45 }

/** A fire somebody has lit: what burns, its light and its smoke */
function fire(map: GameMap, x: number, z: number, model = 'campfire', yaw = 0): void {
	put(map, [model, x, z, yaw])
	light(map, { x, z }, EMBERS)
}

/** The kings' stones along the road, its lamps, and what has washed up on it */
function dressRoad(map: GameMap, way: Vec2[]): void {
	beside(map, way, harrowfell('lamp_post'), { every: 21, aside: 3.1, share: 0.75, uneven: 0.25, lamp: LAMP, animation: 'swing', seed: 3 })
	beside(map, way, harrowfell('milestone'), { every: 33, aside: -3, uneven: 0.4, seed: 5 })
	beside(map, way, [harrowfell('mooring_post_1'), harrowfell('mooring_post_2'), harrowfell('ruin_column_broken')], {
		every: 7,
		aside: 2.9,
		sides: 2,
		share: 0.35,
		uneven: 0.5,
		seed: 8
	})
	const wrack = [
		'driftwood_1',
		'driftwood_2',
		'driftwood_3',
		'kelp_1',
		'shell_1',
		'shell_2',
		'shell_3',
		'rope_coil',
		'crab_pots_1',
		'barrel_1',
		'crate_1'
	].map(harrowfell)
	beside(map, way, wrack, { every: 3.4, aside: 4.6, sides: 2, share: 0.6, uneven: 3, scale: [0.8, 1.2], seed: 11 })
	beside(map, way, [harrowfell('wind_pine_1'), harrowfell('wind_pine_2'), harrowfell('wind_pine_3')], {
		every: 9,
		aside: 9.5,
		share: 0.55,
		uneven: 3,
		blocks: 0.4,
		scale: [0.9, 1.4],
		seed: 13
	})
}

function dressCamp(map: GameMap): void {
	put(
		map,
		['wreck_ribs', 41, 146, 70, { blocks: 2 }],
		['wreck_mast', 44, 151, 20],
		['tent_1', 53, 146, 215, { blocks: 1.3 }],
		['tent_2', 55, 140, 260, { blocks: 1.3 }]
	)
	put(
		map,
		['cook_pot', 49.5, 144.5],
		['banner_salt', 50.5, 148, 200],
		['fallen_arms_1', 52, 143, 40],
		['crates', 54, 149, 20],
		['barrels', 51.5, 150, 100],
		['rowboat', 42.5, 140.5, 150],
		['milestone', 38.6, 135.6, 90, { y: -0.5, scale: 1.5 }]
	)
	put(map, ['net_rack', 56, 135, 80], ['old_king_3', 38, 125, 120, { y: -0.6, roll: 0.3 }], ['signpost', 52, 133, 160])
	fire(map, 48.5, 143.5)
}

function dressBoats(map: GameMap): void {
	put(
		map,
		['rowboat', 43, 116, 60],
		['rowboat_broken', 50.5, 116, 10],
		['net_rack', 53, 109, 90],
		['fish_rack', 53.5, 113, 80],
		['crab_pots_1', 43, 105],
		['crab_pots_2', 44, 103],
		['dock_worn', 38, 109, 90],
		['dock_end', 34, 109, 90]
	)
	fire(map, 45, 110, 'rowboat_broken', 35)
	fire(map, 49, 106.5, 'burnt_cart', 120)
}

function dressWeir(map: GameMap): void {
	put(
		map,
		['fisher_house_1', 65, 93, 215, { blocks: 2.6, light: WINDOW }],
		['net_loft', 58, 98, 190, { blocks: 2.4 }],
		['fence', 60, 95, 20],
		['net_rack', 68, 88, 110],
		['rowboat', 59.5, 84.5, 40],
		['fish_rack', 62, 97, 10]
	)
	put(
		map,
		['crates', 60.5, 92, 30],
		['barrels', 68, 91],
		['crab_pots_1', 62.5, 88.5],
		['cart', 58, 90, 70, { blocks: 1.2 }],
		['fallen_arms_2', 57, 87]
	)
	// the weir itself, out in the shallows
	for (let i = 0; i < 7; i++) put(map, [i % 2 ? 'mooring_post_1' : 'mooring_post_2', 43 - i * 1.6, 88 - i * 0.7])
	put(map, ['old_king_2', 35, 98, 90, { y: -1 }])
}

/** The bay's mouth: the causeway over it, broken in its middle, and what the kings left there */
function dressBay(map: GameMap): void {
	const over = [at(70, 53), at(78, 49), at(108, 47), at(118, 47)]
	// (what has sunk in the middle lies under the bar to the bell, and is walked over)
	for (const [i, { x, z, facing }] of placesAlong(over, 4).entries()) {
		const gap = x > 87 && x < 101
		const model = gap ? (i % 2 ? 'causeway_sunk' : undefined) : x > 83 && x < 105 ? 'causeway_broken' : i % 2 ? 'causeway_1' : 'causeway_2'
		if (model && (x > 77 || x < 74))
			doodad(map, harrowfell(model), { x, z }, { yaw: facing - Math.PI / 2, ...(gap ? { y: 0.2, blocks: 0 } : { y: 0.75, blocks: 2 }) })
	}
	put(
		map,
		['old_king_1', 74, 43, 20, { y: -0.4, blocks: 1.8 }],
		['signpost', 66, 60, 200],
		['ruin_arch', 78, 60, 75, { blocks: 0 }],
		['burnt_cart', 76, 57, 30],
		['spikes', 71, 57.5, 80]
	)
}

function dressVillage(map: GameMap): void {
	const { x, z } = VILLAGE
	put(
		map,
		['fisher_house_1', x - 6, z + 9, 170, { blocks: 2.6, y: -0.5 }],
		['fisher_house_2', x + 4, z + 11, 185, { blocks: 2.6, y: -0.6, roll: 0.05 }],
		['fisher_house_3', x + 9, z - 9, 330, { blocks: 2.6, y: -0.9, pitch: 0.07 }],
		['fisher_house_2', x - 9, z + 2, 100, { blocks: 2.6, y: -0.5 }],
		['fisher_house_3', x + 5, z - 17, 10, { blocks: 2.6, y: -1.2, roll: -0.08 }],
		['net_loft', LOFT.x + 2, LOFT.z + 2, 215, { blocks: 2.6, y: -0.2, light: WINDOW }],
		['net_loft', x + 16, z - 3, 260, { blocks: 2.4, y: -0.4 }]
	)
	put(
		map,
		['dock_straight', x - 3, z + 5, 0, { blocks: 1.3 }],
		['dock_worn', x + 1, z + 5, 0, { blocks: 1.3 }],
		['dock_stairs', x + 4, z + 5, 0],
		['dock_straight', x + 5, z - 5, 90, { blocks: 1.3 }],
		['dock_end', x + 5, z - 9, 90, { blocks: 1.3 }],
		['dock_corner', x - 6, z + 5, 0, { blocks: 1 }]
	)
	put(
		map,
		['rowboat', x + 2, z - 5, 75],
		['rowboat', x - 5, z - 4, 160, { y: 0.25 }],
		['rowboat_broken', x + 12, z + 3, 20],
		['buoy', x - 11, z - 25, 0, { animation: 'rock' }],
		['crab_pots_1', x + 8, z + 6],
		['crab_pots_2', x - 4, z + 6.5],
		['barrels', x + 11, z + 8],
		['crates', x - 8, z + 6],
		['net_rack', x + 14, z + 7, 120],
		['fish_rack', x - 10, z - 3, 60],
		['kelp_2', x, z + 2],
		['kelp_2', x + 7, z - 1],
		['kelp_2', x - 4, z - 7]
	)
	for (const [px, pz] of [
		[x - 2, z + 8],
		[x + 8, z + 3],
		[x + 14, z]
	] as const) {
		put(map, ['lamp_post', px, pz, 180, { animation: 'swing' }])
		light(map, { x: px, z: pz }, LAMP)
	}
}

function dressSkerry(map: GameMap): void {
	const { x, z } = SKERRY
	put(
		map,
		['bell_post', x, z + 1, 180, { scale: 1.5, blocks: 0.9, name: 'bell' }],
		['ruin_floor', x, z + 1, 10, { y: 0.02 }],
		['ruin_column', x - 4, z - 2, 20, { blocks: 0.6 }],
		['ruin_column_broken', x + 4, z + 3, 60, { blocks: 0.6 }],
		['ruin_column_fallen', x + 3, z - 4, 130],
		['whale_skull', x - 5, z + 4, 140],
		['whale_ribs', x - 11, z + 9, 60, { y: 0.4 }],
		['coral_1', x + 6, z - 1],
		['coral_2', x - 6, z - 4],
		['coral_3', x + 1, z - 6],
		['shell_1', x + 3, z + 5]
	)
	light(map, { x, z: z + 1 }, { ...LAMP, color: [0.5, 0.95, 0.85], intensity: 1.4 })
}

/** Those who built the road, in a half ring on their headland, looking back along it; the last of them has Orsen's face */
function dressKings(map: GameMap): void {
	const { x, z } = KINGS
	put(
		map,
		['old_king_1', x + 1, z - 6.5, 215, { blocks: 1.8, name: 'orsens-king' }],
		['old_king_1', x - 7, z - 6, 290, { blocks: 1.8, tint: [0.86, 0.9, 0.88] }],
		['old_king_2', x - 10, z + 3, 280, { blocks: 1.8 }],
		['old_king_3', x + 8, z + 6, 250, { blocks: 1.2 }],
		['old_king_2', x + 12, z - 16, 200, { y: -1 }]
	)
	put(
		map,
		['ruin_stairs', x - 9, z + 8, 215],
		['ruin_floor', x - 1, z - 3, 20, { y: 0.02 }],
		['ruin_column_fallen', x + 5, z - 4, 60],
		['ruin_column', x + 7, z - 3, 0, { blocks: 0.6 }],
		['ruin_wall', x + 3, z + 8, 15, { blocks: 1 }],
		['cairn_1', x - 4, z + 5],
		['grave_1', x + 5, z + 5, 170],
		['grave_2', x + 6.6, z + 5.4, 185],
		['wind_pine_3', x + 9, z + 1, 0, { blocks: 0.4 }],
		['candles', x + 0.5, z - 4.6]
	)
	light(map, { x: x + 0.5, z: z - 4.6 }, { ...LAMP, height: 0.8, range: 6 })
}

function dressWreck(map: GameMap): void {
	const { x, z } = WRECK
	put(
		map,
		['wreck_bow', x + 1, z - 1, 35, { blocks: 3, name: 'last-ship' }],
		['wreck_stern', x + 11, z - 7, 65, { y: -0.8 }],
		['wreck_ribs', x + 7, z + 1, 50, { blocks: 2 }],
		['wreck_mast', x - 6, z + 4, 110],
		['banner_salt', x - 3, z + 1, 190],
		['standard_torn_1', x + 5, z + 6, 160]
	)
	put(
		map,
		['crates', x - 4, z + 7, 20],
		['barrels', x + 6, z + 9],
		['crate_1', x - 1, z + 4],
		['rope_coil', x + 3, z + 4],
		['fallen_arms_1', x + 2, z + 8, 60],
		['fallen_arms_3', x - 3, z + 10],
		['arrows_1', x + 1, z + 5],
		['palisade_broken', x - 5, z + 14, 80],
		['spikes', x + 5, z + 13, 20],
		['siege_debris', x + 4, z + 11]
	)
	fire(map, x + 5, z + 5)
}

/** Shallow squares of brine between low banks, and the causeway through them */
function dressPans(map: GameMap, way: Vec2[]): void {
	const flat = way.filter(({ x, z }) => x > 146 && x < 182 && z > 68)
	for (const { x, z, facing } of placesAlong(flat, 4)) doodad(map, harrowfell('causeway_1'), { x, z }, { yaw: facing - Math.PI / 2, y: -1.17 })
	put(
		map,
		['fisher_house_3', HUT.x + 1, HUT.z + 3, 190, { blocks: 2.6 }],
		['fence', HUT.x - 4, HUT.z, 100],
		['fish_rack', HUT.x + 5, HUT.z - 1, 40],
		['cart_wheel', HUT.x - 3, HUT.z + 3],
		['hay_1', HUT.x + 5, HUT.z + 3]
	)
	put(
		map,
		['burnt_cart', 154.5, 81, 60, { blocks: 1.2 }],
		['spikes', 150.5, 85, 110, { blocks: 1 }],
		['old_king_3', 171, 79, 230, { y: -0.4 }],
		['sea_arch', 163, 64, 30, { y: -0.5 }],
		['palisade_broken', 176, 85, 40, { blocks: 1.4 }],
		['crates', 178, 77, 20],
		['wreck_mast', 158, 91, 70]
	)
	for (const [x, z] of [
		[158, 84],
		[160, 79],
		[168, 83],
		[171, 91],
		[156, 90],
		[178, 88]
	] as const)
		put(map, ['net_rack', x, z, x * 7], ['sea_grass_1', x + 2, z + 1], ['sea_grass_2', x - 1, z + 2])
	fire(map, HUT.x - 1.5, HUT.z - 1, 'campfire')
	fire(map, 155, 84, 'rowboat_broken', 20)
}

/** The harbour's west wall and gate, what Fusewick has set against it, and the town behind */
function dressHarbour(map: GameMap): void {
	const facing = 270
	for (let i = 0; i < 6; i++) {
		put(map, ['harbor_wall', GATE.x, GATE.z - 8 - i * 6, facing + 0, { blocks: 3.1 }])
		put(map, [i === 0 ? 'harbor_wall_broken' : 'harbor_wall', GATE.x, GATE.z + 8 + i * 6, facing, { blocks: 3.1 }])
	}
	doodad(map, harrowfell('harbor_gate'), GATE, { yaw: (facing * Math.PI) / 180, name: 'harbor-gate' })
	const gate = map.doodads[map.doodads.length - 1]
	Object.assign(gate, { gate: true, radius: 2.4 })
	for (const side of [-1, 1]) {
		put(map, ['lamp_post', GATE.x - 3, GATE.z + side * 4.2, 270, { animation: 'swing' }], ['banner_salt', GATE.x - 2, GATE.z + side * 6.4, 270])
		light(map, { x: GATE.x - 3, z: GATE.z + side * 4.2 }, LAMP)
	}
	put(
		map,
		['burnt_cart', YARD.x - 7, YARD.z + 7, 50, { blocks: 1.2 }],
		['crab_pots_1', GATE.x - 5, GATE.z - 8],
		['crab_pots_2', GATE.x - 4, GATE.z + 9],
		['banner_kiln', YARD.x + 3, YARD.z + 9, 250],
		['banner_kiln', YARD.x + 2, YARD.z - 8, 290],
		['siege_debris', YARD.x - 3, YARD.z - 9],
		['shards_1', YARD.x + 5, YARD.z + 6],
		['fallen_arms_1', YARD.x - 5, YARD.z - 6]
	)
	fire(map, YARD.x - 1, YARD.z + 9.5)
	// (mission II's own, which stands there dark until it is lit)
	place(map, 'greatlamp', ALLY, LIGHTHOUSE, { facing: (300 * Math.PI) / 180, name: 'great-lamp' })
	const houses = ['fisher_house_1', 'fisher_house_2', 'fisher_house_3', 'net_loft']
	for (const [i, [x, z]] of (
		[
			[212, 68],
			[219, 71],
			[226, 68],
			[233, 72],
			[211, 77],
			[218, 80],
			[226, 78],
			[234, 81],
			[214, 52],
			[222, 50],
			[230, 53],
			[237, 60],
			[213, 89],
			[222, 90],
			[231, 91]
		] as const
	).entries()) {
		put(map, [houses[i % 4], x, z, 180 + ((i * 47) % 60) - 30, { light: WINDOW }])
	}
	around(map, [at(211, 63), at(222, 60), at(217, 76)], ['crates', 'barrels', 'crab_pots_1', 'net_rack', 'rope_coil'].map(harrowfell), {
		count: 6,
		from: 2,
		to: 5
	})
}

/** What stands in the water, out to where the haze takes it */
function dressSea(map: GameMap): void {
	const stacks: [number, number, number][] = [
		[26, 160, 1],
		[30, 118, 2],
		[22, 90, 1],
		[33, 66, 3],
		[40, 38, 2],
		[52, 28, 1],
		[66, 30, 3],
		[84, 22, 2],
		[118, 20, 1],
		[140, 24, 2],
		[164, 38, 3],
		[170, 28, 1],
		[190, 30, 2],
		[206, 16, 1],
		[232, 20, 2],
		[12, 130, 2],
		[8, 60, 1],
		[100, 8, 1],
		[150, 8, 3]
	]
	for (const [i, [x, z, kind]] of stacks.entries()) put(map, [`sea_stack_${kind}`, x, z, i * 71, { y: -0.6, scale: 0.9 + ((i * 13) % 7) / 10 }])
	put(
		map,
		['sea_arch', 36, 52, 40, { y: -0.6 }],
		['sea_arch', 130, 18, 100, { y: -0.6, scale: 1.3 }],
		['old_king_2', 88, 40, 330, { y: -0.6 }],
		['old_king_3', 158, 48, 10, { y: -0.5 }],
		['wreck_stern', 27, 104, 130, { y: -1 }]
	)
	for (const [x, z] of [
		[36, 80],
		[58, 38],
		[86, 32],
		[112, 28],
		[162, 56],
		[186, 38]
	] as const)
		put(map, ['buoy', x, z, 0, { animation: 'rock' }])
}

/** What the mission's rules and films read by name */
function namePlaces(map: GameMap): void {
	const south = Math.PI
	point(map, 'camp', CAMP, south)
	// (Orsen and his handful stand on the map: a player it places nothing for is given a town)
	place(map, 'tidesworn', PLAYER, at(45.5, 139), { name: 'orsen', facing: south * 0.95 })
	for (const [i, type] of ['shoalguard', 'shoalguard', 'shoalguard', 'barbcaster', 'barbcaster'].entries())
		place(map, type, PLAYER, at(43.5 + (i % 3) * 2.2, 141.4 + Math.floor(i / 3) * 1.8), { facing: south })
	point(map, 'patience', at(50, 138), south)
	point(map, 'boats', BOATS)
	point(map, 'weir', at(62, 89), south * 1.25)
	point(map, 'corner', CORNER, 1.6)
	point(map, 'village', VILLAGE)
	point(map, 'loft', at(LOFT.x, LOFT.z - 1.5), south * 1.2)
	point(map, 'bell', at(SKERRY.x, SKERRY.z + 2.6), 0)
	point(map, 'kings', KINGS, -1.8)
	point(map, 'wreck', at(148, 55), 0)
	point(map, 'pans', at(164, 87), 1.6)
	point(map, 'hut', at(HUT.x, HUT.z - 2), south)
	point(map, 'boss', at(195, 60), -1.6)
	// where Patience stops and stands, along the road
	point(map, 'stop-weir', at(54, 88))
	point(map, 'stop-loft', at(107, 71))
	point(map, 'stop-wreck', at(144, 55))
	point(map, 'stop-yard', at(184, 63))
	point(map, 'harrow', at(150, 57), -1.4)
	point(map, 'claw', at(96, 40), 0.4)
	// who bars the way, looking the way they stand
	point(map, 'raid-boats', at(45, 110), -2.6)
	point(map, 'raid-corner', at(66, 56), -1)
	point(map, 'raid-village', at(95, 72), -2)
	point(map, 'raid-loft', at(105, 77), -1.9)
	point(map, 'raid-bell', at(SKERRY.x, SKERRY.z + 3), -0.4)
	point(map, 'raid-wreck', at(146, 57), 1.4)
	point(map, 'raid-engine', at(147, 66), south)
	point(map, 'raid-west', at(153, 82), -2.4)
	point(map, 'raid-east', at(175, 82), -1.2)
	point(map, 'raid-yard', at(191, 62), -1.4)
	// Fusewick's: his stump of chalk, his great fuse at the foot of the wall, his powder
	point(map, 'ledge', LEDGE, -2)
	point(map, 'stand-aside', at(192, 51), -1)
	point(map, 'great-fuse', at(200, 66))
	for (const [i, [x, z]] of POWDER.entries()) point(map, `powder-${i}`, at(x, z))
	point(map, 'gate', at(198, 60), 1.6)
	point(map, 'town', at(210, 60), 1.6)
	point(map, 'lamp', LIGHTHOUSE)
	region(map, 'boatsNear', circle(48, 118, 9))
	region(map, 'weirNear', circle(56, 92, 9))
	region(map, 'cornerNear', circle(CORNER.x + 1, CORNER.z, 8))
	region(map, 'villageNear', circle(86, 64, 8))
	region(map, 'barNear', circle(91, 57, 6))
	region(map, 'bellNear', circle(SKERRY.x, SKERRY.z + 2, 4))
	region(map, 'kingsNear', circle(KINGS.x, KINGS.z, 6))
	region(map, 'wreckNear', circle(140, 52, 7))
	region(map, 'pansNear', circle(147, 72, 6))
	region(map, 'yardNear', circle(182, 64, 7))
	region(map, 'skerry', circle(SKERRY.x - 2, SKERRY.z + 8, 14))
	region(map, 'gateNear', circle(GATE.x - 4, GATE.z, 4.5))
	camera(map, 'opening', { x: 48, z: 141, distance: 9, yaw: 0.6, pitch: 0.12 })
	camera(map, 'lookBack', { x: 92, z: 66, distance: 44, yaw: -1.2, pitch: 0.3 })
}
