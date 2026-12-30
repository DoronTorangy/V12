/**
 * Chapter 2, "The Uncharted Wood": a moth wood nobody has mapped, with the leaves still on its trees in the middle of winter. What can be
 * seen from above is what the chapter is about:
 *
 *	snow        the west: the road Coldforge came on, wagons, the last bare trees
 *	camp        the first ground inside the wood's edge, a vein of gold behind it, axes everywhere
 *	clearings   four stands of old timber, each at the end of a way between dense trees; what is felled there stays felled
 *	stream      from the still water by the street down to a spring in the south, where eleven went and did not come back
 *	great trees four that are older than the rest, lit from within: what one steers by, and what is burnt at the end
 *	street      in the north-east, behind a curtain of silk: houses, lamps, a white hall. Seen last
 *
 * To the south of every place where one stays grow only bushes, stumps and stones: the play camera looks from there. Set apart in the
 * south margin, where that camera never looks: the nursery in the mountain, for the first film
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import '../../src/game/missions/wood'
import {
	CAMP,
	CLEARINGS,
	CURTAIN,
	FELLED,
	FLOOR,
	GREAT_TREES,
	HALL,
	MARGIN,
	MERE,
	NURSERY,
	ROAD_END,
	SILK_ROOM,
	SPRING,
	STREET
} from '../../src/game/missions/wood/places'
import type { LandTile } from '../../src/game/tiles'
import { ALLY, ENEMY, PEOPLES, PLAYER } from '../../src/ids'
import { environments } from '../../src/look/environments'
import { greatLook } from '../../src/look/greatLook'
import { LEAVES, treeLook } from '../../src/look/trees'
import {
	alive,
	along,
	base,
	beside,
	blob,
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
	everywhere,
	type Field,
	finish,
	flatten,
	fresh,
	fromWater,
	grow,
	hashOf,
	keep,
	light,
	neutral,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	placesAlong,
	type Plant,
	point,
	pond,
	raise,
	rect,
	region,
	road,
	roomOf,
	rough,
	scatter,
	sow,
	STYLE,
	wander,
	wearDown,
	wood
} from './lib'

const WIDTH = 214
const DEPTH = 190
const SOUTH = Math.PI
/** A place by the played part's own corner */
const at = (x: number, z: number): Vec2 => ({ x: MARGIN + x, z: MARGIN + z })
const near = ({ x, z }: Vec2, dx: number, dz: number): Vec2 => ({ x: x + dx, z: z + dz })

type Rgb = [number, number, number]
/** Their lamps are the one warm thing here before the fire is */
const LAMP: Rgb = [1, 0.74, 0.42]
const PALE: Rgb = [0.62, 0.86, 0.8]
const FIRE = { height: 0.9, color: [1, 0.5, 0.2] as Rgb, range: 6.5, intensity: 0.55, flicker: 0.45, when: 'always' as const }

const models = join(import.meta.dirname, '../../public/models/harrowfell')
/** The first of these models that is there: what is still being made stands in for by what is */
const ready = (...names: string[]) => names.find((name) => existsSync(join(models, `${name}.glb`)))
type Thing = [name: string | undefined, where: Vec2, yaw?: number, options?: DoodadOptions]
/** A field that remembers what it has said of a cell: these are asked again and again */
function once(field: Field): Field {
	const known = new Map<number, number>()
	return (x, z) => {
		const key = x * 4096 + z
		let value = known.get(key)
		if (value === undefined) known.set(key, (value = field(x, z)))
		return value
	}
}
/** Things put down by hand: name, place, which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, where, yaw = 0, options = {}] of things)
		if (name) doodad(map, `harrowfell/${name}`, where, { yaw: (yaw * Math.PI) / 180, ...options })
}

const [FIRST, NORTH, MIDDLE, EAST] = CLEARINGS
const [NEAR_TREE, NORTH_TREE, MERE_TREE, EAST_TREE] = GREAT_TREES

interface Way {
	through: Vec2[]
	width: number
	wander?: number
}
/** The ways between the trees. The road is Coldforge's; the rest were there, and nobody asked who had walked them */
const WAYS: Record<string, Way> = {
	road: { through: [at(-32, 50), at(-8, 55), ROAD_END, at(22, 60), at(38, 60)], width: 6 },
	'to-first': { through: [at(62, 58), at(76, 50), at(90, 49), FIRST], width: 4.5 },
	'to-north': { through: [at(36, 72), at(34, 86), at(44, 100), at(55, 110), NORTH], width: 4 },
	'to-middle': { through: [near(FIRST, 0, 4), at(104, 66), at(96, 78), at(99, 90), MIDDLE], width: 4.5 },
	'to-east': { through: [near(FIRST, 6, 1), at(120, 53), at(134, 57), at(149, 53), EAST], width: 4.5 },
	'north-to-middle': { through: [near(NORTH, 4, -2), at(76, 113), at(92, 108), MIDDLE], width: 4 },
	'to-near-tree': { through: [at(97, 80), at(92, 86), NEAR_TREE], width: 4 },
	'to-north-tree': { through: [near(NORTH, 2, 6), at(68, 136), at(82, 146), NORTH_TREE], width: 4 },
	'north-tree-to-street': { through: [NORTH_TREE, at(112, 146), at(122, 141), CURTAIN], width: 4 },
	'to-curtain': { through: [near(MIDDLE, 2, 6), at(118, 120), at(122, 132), CURTAIN], width: 4.5 },
	'to-mere-tree': { through: [near(MIDDLE, 6, 0), at(126, 98), at(140, 103), MERE_TREE], width: 4 },
	'mere-tree-to-east': { through: [MERE_TREE, at(160, 88), at(157, 74), EAST], width: 4 },
	'to-east-tree': { through: [near(EAST, 6, 4), at(180, 68), at(190, 76), EAST_TREE], width: 4 },
	'east-tree-to-street': { through: [EAST_TREE, at(195, 102), at(188, 120), at(190, 136), at(180, 147)], width: 4 },
	'to-spring': { through: [near(FIRST, 4, -8), at(110, 34), at(118, 26), SPRING], width: 3.2 },
	street: { through: [CURTAIN, STREET.from, at(148, 149), at(164, 150), STREET.to, at(188, 152)], width: 7, wander: 0.6 }
}

/** What grows no taller than a man */
const UNDERWOOD: Plant[] = [
	...[1, 2, 3].map((n) => ({ model: `moth/bush_${n}`, scale: [0.8, 1.4] as [number, number], room: 0.6, weight: 1.6 })),
	{ model: 'forest/plant_1_big', scale: [0.8, 1.4], steepest: 1.1 },
	...[1, 2].map((n) => ({ model: `harrowfell/fern_${n}`, scale: [0.8, 1.5] as [number, number], steepest: 1.1, weight: 2 })),
	...[1, 2, 3].map((n) => ({
		model: `forest/rock_medium_${n}`,
		scale: [0.7, 1.3] as [number, number],
		room: 0.8,
		blocks: 0.6,
		steepest: 2,
		weight: 0.5
	})),
	...[1, 2].map((n) => ({ model: `wilds/stump_${n}`, scale: [0.9, 1.5] as [number, number], room: 0.8, blocks: 0.5, weight: 0.4 }))
]
type Span = [number, number]
const numbered = (model: string, count: number, plant: Omit<Plant, 'model'>): Plant[] =>
	Array.from({ length: count }, (_, i) => ({ ...plant, model: `${model}_${i + 1}` }))
/** What nobody has ever cut: trunks like towers with their crowns above the picture, dead ones among them, and hardly a round one */
const OLD_WOOD: Plant[] = [
	...numbered('harrowfell/tree_old', 3, { scale: [0.75, 1.1] as Span, blocks: 0.9, room: 1.5, steepest: 1.5, leans: 0.05, weight: 3 }),
	...numbered('harrowfell/tree_old_dead', 2, { scale: [0.75, 1.15] as Span, blocks: 0.9, room: 1.5, steepest: 1.5, leans: 0.1, weight: 2 }),
	...numbered('moth/bare_tree', 4, { scale: [1.5, 2.6] as Span, blocks: 0.4, room: 1, steepest: 1.5, weight: 0.9 }),
	...numbered('moth/oak_dusk', 4, { scale: [1.2, 1.7] as Span, blocks: 0.4, room: 1.2, steepest: 1.2, weight: 0.1 })
]
/** What lies between them: what has come down in some storm, and never been carried away */
const FALLEN: Plant[] = [
	{ model: 'harrowfell/log_old', scale: [0.6, 1.05], room: 1.7, blocks: 0.8, steepest: 0.8, weight: 3 },
	...numbered('wilds/log', 3, { scale: [1, 1.6] as Span, room: 1, steepest: 1, weight: 0.6 }),
	...numbered('wilds/branch', 3, { scale: [1, 1.8] as Span, steepest: 1.3, weight: 1.4 }),
	...numbered('harrowfell/fern', 2, { scale: [0.9, 1.7] as Span, steepest: 1.3, weight: 2 })
]
/** On the near side of a way: trunks without a crown, few, and none taller than what one sees over from the play camera */
const BARE: Plant[] = [
	...numbered('harrowfell/tree_old_dead', 2, { scale: [0.38, 0.6] as Span, blocks: 0.5, room: 1.2, steepest: 1.5, leans: 0.16 }),
	{ model: 'harrowfell/log_old', scale: [0.55, 0.9], room: 1.6, blocks: 0.8, steepest: 0.8, weight: 2.4 }
]
/** Where the winter stops: the first trees have died of it, and nothing behind them has */
const FROZEN: Plant[] = [
	...numbered('harrowfell/frozen_tree', 3, { scale: [0.8, 1.3] as Span, blocks: 0.4, room: 1.2, steepest: 1.2, weight: 2 }),
	{ model: 'harrowfell/icicles', scale: [0.6, 1], blocks: 1, room: 1.6, steepest: 1.2, weight: 0.8 },
	...numbered('harrowfell/snow_drift', 2, { scale: [0.6, 1.1] as Span, room: 1, weight: 1.6 }),
	...numbered('wilds/bare_tree_snowy', 2, { scale: [1, 1.7] as Span, blocks: 0.4, room: 1, weight: 1.2 })
]
/** What shines in this wood shines low */
const GLOWING: Plant[] = ['glow_plant_1', 'glow_plant_2', 'glow_plant_3'].map((name) => ({
	model: `harrowfell/${name}`,
	scale: [0.7, 1.2],
	tint: [0.42, 0.44, 0.4]
}))
/** What is felled in the clearings: old timber, tall and thick */
const TIMBER = [
	{ model: 'harrowfell/tree_old', count: 3, scale: 0.68 },
	{ model: 'harrowfell/tree_old', count: 3, scale: 0.78 },
	{ model: 'moth/bare_tree', count: 4, scale: 1.9 }
]
const BARE_TIMBER = [
	{ model: 'harrowfell/tree_old_dead', count: 2, scale: 0.62 },
	{ model: 'moth/bare_tree', count: 4, scale: 1.5 }
]

/** What each way is trodden into: the road is snow and mud by now, and along the street nothing is bright but the lamps */
const treadOf = (name: string): LandTile => (name === 'road' ? 'dullPatches' : name === 'street' ? 'mudWay' : 'path')

export default function wildWood(): GameMap {
	const map = fresh({
		id: 'wood',
		name: 'The Uncharted Wood',
		description: 'A wood that is on no map, with the leaves still on its trees in the middle of winter',
		played: { width: WIDTH, depth: DEPTH },
		margin: MARGIN,
		tile: 'forestFloor',
		height: FLOOR,
		environment: environments.wood
	})
	map.players = [
		{ ...map.players[0], ...PEOPLES.coldforge, race: 'coldforge', start: undefined },
		{ id: ALLY, name: 'The loggers', team: 1, color: [0.62, 0.44, 0.3], controller: 'nobody' },
		{ ...map.players[1], id: ENEMY, ...PEOPLES.mothveil, race: 'mothveil', start: undefined }
	]

	// ---- what is open, and what is wood

	/** The snow country, before the wood's edge: ragged, with a tongue of it along the road */
	const edge = rough(71, 24, 3)
	const fromSnow = (x: number, z: number) => x - MARGIN + (edge(x, z) - 0.5) * 26 - 8 * ease(14, 4, Math.abs(z - at(0, 58).z))
	const snowy: Field = (x, z) => ease(30, 20, fromSnow(x, z))
	/** As far as the cold comes into the wood, thinner and thinner, and no further */
	const frost: Field = (x, z) => ease(62, 26, fromSnow(x, z))
	const camp = blob(CAMP.x, CAMP.z, 19, { ragged: 0.12 })
	const glades = either(
		camp,
		...CLEARINGS.map(({ x, z }) => blob(x, z, FELLED + 3, { ragged: 0.18 })),
		...GREAT_TREES.map(({ x, z }) => blob(x, z, 9.5, { ragged: 0.2 })),
		blob(SPRING.x, SPRING.z, 9, { ragged: 0.2 }),
		blob(MERE.x, MERE.z, 14, { ragged: 0.16 }),
		blob(CURTAIN.x, CURTAIN.z, 6, { ragged: 0.2 }),
		along([STREET.from, STREET.to], 17, 4),
		disc(HALL.x, HALL.z - 3, 13, 4)
	)
	const low = once(either(glades, snowy, ...Object.values(WAYS).map(({ through, width }) => along(through, width + 1.6, 4))))
	const inside = both(everywhere, not(snowy))
	const stream = wander([near(MERE, -8, -4), at(143, 112), at(136, 97), at(141, 80), at(134, 58), at(126, 40), near(SPRING, 1, 3)], 2, 91)
	const outflow = wander([near(SPRING, 2, 0), at(131, 6), at(126, -8), at(128, -32)], 1.6, 92)
	/** The stream has made its own low ground: it runs over nothing */
	const valley = either(along(stream, 7, 7), along(outflow, 7, 7))
	const sets = either(box(NURSERY.x - 17, NURSERY.z - 10, NURSERY.x + 17, NURSERY.z + 11), disc(SILK_ROOM.x, SILK_ROOM.z, 11))
	/** How much of a way or a glade lies within so many cells to the north: the play camera looks there and down */
	const southOf = (cells: number, of = low, wide = 0): Field =>
		once((x, z) => {
			let most = 0
			for (const aside of wide ? [0, -wide, wide] : [0])
				for (let north = 0; north <= cells && most < 1; north++) most = Math.max(most, of(x + aside, z + north))
			return most
		})
	const [byBushes, byTrees] = [southOf(4), southOf(10)]
	/** So far a crown of the tall ones reaches over what lies north of it, as the play camera looks */
	const byCrowns = southOf(20, low, 5)
	/** Where hundreds sleep who have no roof: north of the road, before the first trees; and south of it, those who do not wake */
	const [tents, graves] = [box(at(4, 0).x, at(0, 65).z, at(31, 0).x, at(0, 90).z), box(at(6, 0).x, at(0, 36).z, at(30, 0).x, at(0, 48).z)]

	// ---- the land: banks of root and earth between the ways, the higher the further from any

	const hills = rough(5, 26, 4)
	raise(map, everywhere, (x, z) => (hills(x, z) - 0.5) * 1.4 * (1 - valley(x, z)))
	raise(
		map,
		both(not(low), not(valley)),
		(x, z) => 2.2 + hills(x + 60, z * 1.3) * 1.2 + (1 - ease(0, 0.6, byTrees(x, z))) * (0.8 + hills(x + 60, z * 1.3) * 3.4)
	)
	const past: Field = (x, z) => ease(8, -14, Math.min(z - MARGIN, MARGIN + WIDTH - x, MARGIN + DEPTH - z))
	raise(map, both(past, not(valley)), (x, z) => 2 + hills(x * 0.8, z * 0.8 + 40) * 7)
	// (the snow lies on long low backs, that go up to the west where the mountain is)
	raise(map, both(snowy, not(along(WAYS.road.through, 9, 8))), (x, z) => (hills(x * 0.9, z * 1.4 + 90) - 0.35) * 3 + ease(MARGIN + 6, 0, x) * 5)

	const lines = Object.fromEntries(
		Object.entries(WAYS).map(([name, { through, width, wander = 1.6 }], i) => [
			name,
			road(map, through, { name, width, wander, tile: treadOf(name), seed: 40 + i })
		])
	)
	const worn = either(...Object.entries(lines).map(([name, line]) => along(line, WAYS[name].width, 1.5)))

	for (const middle of CLEARINGS) flatten(map, middle, FELLED + 1, { edge: 6 })
	for (const middle of GREAT_TREES) flatten(map, middle, 6, { edge: 4 })
	flatten(map, { x: (STREET.from.x + STREET.to.x) / 2, z: STREET.from.z + 2 }, 9, { edge: 10, height: FLOOR + 0.2 })
	flatten(map, near(HALL, 0, -3), 13, { edge: 5, height: FLOOR + 0.6 })

	// ---- water: the mere before the street, the stream out of it, the spring it ends in

	const mere = blob(MERE.x, MERE.z, 9.5, { ragged: 0.2, edge: 3 })
	pond(map, mere, { deep: true })
	pond(map, blob(SPRING.x + 2, SPRING.z + 1, 4.6, { ragged: 0.25, edge: 3 }))
	pond(map, along(stream, 3.2, 1.6))
	pond(map, along(outflow, 3.6, 1.6))
	// (banks, and nowhere a wall one cell high)
	wearDown(map, both(inside, not(either(mere, along(stream, 4, 1)))), 3)

	// ---- the camp

	base(map, { name: 'camp', at: CAMP, back: 0, radius: 16, gold: 9000, wood: 'moth' })
	put(
		map,
		['banner_kiln', near(CAMP, -17, -5), 200, { blocks: 0.4 }],
		['banner_kiln', near(CAMP, -17, 3), 200, { blocks: 0.4 }],
		['tent_1', near(CAMP, -14, -10), 215, { blocks: 1.4 }],
		['tent_2', near(CAMP, -9, -13), 190, { blocks: 1.4 }],
		['campfire', near(CAMP, -8, -8.6), 0, { blocks: 0.6 }],
		['crates', near(CAMP, -15.5, 7), 120, { blocks: 0.8 }],
		['barrels', near(CAMP, -13.6, 8.6), 30, { blocks: 0.7 }]
	)
	light(map, near(CAMP, -8, -8.6), FIRE)
	effect(map, 'campfire', near(CAMP, -8, -8.6))

	keepPlaces(map)
	nursery(map)
	silkRoom(map)
	fell(map)

	// ---- what it is painted with: three grounds, each where something made it so

	const water = fromWater(map)
	paint(map, inside, 'forestFloor', ['mudWay', 0.12, 9], ['poorGrass', 0.2, 12])
	paint(map, both(glades, inside), 'poorGrass', ['forestFloor', 0.4, 8])
	paint(map, either(along([STREET.from, STREET.to], 30, 4), disc(HALL.x, HALL.z - 3, 12, 3)), 'mudWay', ['poorGrass', 0.4, 6])
	paintSteep(map, inside, 0.8, 'forestFloor', ['mudWay', 0.2])
	paint(map, (x, z) => ease(2.4, 0.8, water(x, z)), 'fenMud', ['poorGrass', 0.35])
	// (the wood's edge: snow that has blown in under the first trees, then rime in the hollows, then nothing)
	paint(map, both(frost, not(sets)), 'dullPatches', ['forestFloor', 0.3, 4])
	paint(map, (x, z) => ease(44, 24, fromSnow(x, z)), 'dullSnow', ['dullPatches', 0.5, 5])
	paint(map, snowy, 'dullSnow', ['dullPatches', 0.36, 6], ['mudWay', 0.1, 5])
	paint(map, disc(CAMP.x, CAMP.z, 15, 7), 'mudWay', ['forestFloor', 0.3, 5], ['dullPatches', 0.42, 2.5])
	paint(map, both(tents, patches(17, 5, 0.6)), 'dullPatches', ['mudWay', 0.45, 4])
	for (const [name, { width }] of Object.entries(WAYS))
		paint(map, along(lines[name], width - 0.4, 1.1), treadOf(name), ['mudWay', name === 'road' ? 0.55 : 0.3, 5])
	paint(map, along([STREET.from, at(148, 149), at(164, 150), STREET.to, near(HALL, 0, -8)], 4.4, 0.8), 'wetFlags', ['mudWay', 0.2, 3])
	paint(map, disc(HALL.x, HALL.z - 7, 5, 1), 'wetFlags', ['mudWay', 0.16, 3])

	// ---- what grows

	paint(map, box(NURSERY.x - 17, NURSERY.z - 12, NURSERY.x + 17, NURSERY.z + 12), 'wetFlags')
	paint(map, disc(SILK_ROOM.x, SILK_ROOM.z, 12), 'wetPlanks')

	const open = both(low, inside, not(sets), not(worn), not(disc(CAMP.x, CAMP.z, 17, 2)))
	sow(map, both(open, patches(4, 9, 0.4)), STYLE.stormGrass)
	sow(map, both(not(low), inside, not(sets), patches(5, 10, 0.65)), STYLE.stormGrass)
	sow(
		map,
		both(either(...GREAT_TREES.map(({ x, z }) => disc(x, z, 9, 3)), along([STREET.from, STREET.to], 16, 4)), not(worn), patches(8, 5, 0.5)),
		STYLE.duskPlants
	)
	const behind = both(not(low), not(past), inside, not(sets))
	grow(
		map,
		both(inside, not(low), (x, z) => frost(x, z) * ease(0.9, 0.4, byBushes(x, z))),
		FROZEN,
		{ density: 0.14, clumps: 0.4, seed: 47 }
	)
	const tall = both(behind, not(byCrowns))
	grow(map, tall, OLD_WOOD, { density: 0.42, clumps: 0.15, size: 8, seed: 44 })
	grow(map, tall, FALLEN, { density: 0.12, clumps: 0.6, onKept: true, seed: 45 })
	grow(map, both(behind, byCrowns, not(byBushes)), BARE, { density: 0.035, clumps: 0.4, size: 6, seed: 42 })
	grow(map, both(behind, byCrowns), UNDERWOOD, { density: 0.26, clumps: 0.45, size: 5, seed: 41 })
	const beyond = both(past, inside, not(sets), not(byCrowns))
	grow(map, beyond, OLD_WOOD, { density: 0.34, clumps: 0.15, size: 8, seed: 46 })
	grow(map, both(past, inside, not(sets), byCrowns), UNDERWOOD, { density: 0.22, clumps: 0.45, size: 5, seed: 48 })
	grow(map, both(open, patches(9, 7, 0.5)), UNDERWOOD.slice(3, 6), { density: 0.08, onKept: true, seed: 43 })
	grow(
		map,
		both(open, (x, z) => ease(26, 14, Math.min(...GREAT_TREES.map((tree) => Math.hypot(tree.x - x, tree.z - z))))),
		GLOWING,
		{ density: 0.1, onKept: true, clumps: 0.8 }
	)
	scatter(
		map,
		both(inside, (x, z) => ease(3, 1, water(x, z))),
		'bank',
		{ density: 0.4 }
	)
	wood(
		map,
		both(
			snowy,
			not(tents),
			not(graves),
			not(disc(at(20, 0).x, at(0, 50).z, 13, 3)),
			not(along(WAYS.road.through, 12, 5)),
			patches(63, 15, 0.42, 0.3)
		),
		'snow',
		{
			density: 0.5,
			glades: 0.6
		}
	)
	// (whatever stood near the road is under the kettles by now)
	const cut = box(at(20, 0).x, at(0, 40).z, at(42, 0).x, at(0, 86).z, 4)
	grow(
		map,
		both(cut, not(worn), not(tents), not(disc(CAMP.x, CAMP.z, 15, 2))),
		[{ model: 'wilds/stump_snowy', scale: [1.1, 1.9], room: 0.9, blocks: 0.5 }],
		{
			density: 0.09,
			clumps: 0.5,
			seed: 49
		}
	)
	ofThisWood(map, frost)

	greatTrees(map)
	street(map)
	dressRoad(map, lines.road)
	thoseWhoFreeze(map)
	dressWays(map, lines)
	dressSpring(map)
	liveliness(map, low, inside, both(behind, not(byBushes)))
	namePlaces(map)
	const overWays = southOf(14, once(either(...Object.values(WAYS).map(({ through, width }) => along(through, width, 1)))), 4)
	map.objects = map.objects.filter((one) => one.type !== 'tree' || one.look?.endsWith('-wan') || overWays(one.x, one.z) < 0.3)
	for (const one of map.objects) {
		if (one.type !== 'tree' || one.look?.endsWith('-wan')) continue
		// (what stands behind the camp is as old as the rest)
		const old = one.look?.includes('oak') && hashOf(one.x, one.z, 12) < 0.7
		if (old) one.scale = Math.round((one.scale ?? 2) * 34) / 100
		one.look = `${old ? `harrowfell-tree_old_${1 + Math.floor(hashOf(one.x, one.z, 13) * 3)}` : one.look}-wan`
	}
	return finish(map, {
		names: [...Object.keys(WAYS), 'camp', 'street', 'curtain', 'spring', 'road-end', 'hall'],
		apart: ['altar', 'above-street']
	})
}

/** Bricks nobody has fired for years: grey, and cold to the hand */
const STONE = { tint: [0.46, 0.56, 0.7] as [number, number, number] }
/**
 * Set apart, for the first film: a vault cut into the mountain, 18 long from west to east, children's beds down both its sides, and at its end an
 * oven that is nearly out
 */
function nursery(map: GameMap): void {
	const { x, z } = NURSERY
	flatten(map, NURSERY, 16, { edge: 5, height: FLOOR })
	keep(map, box(x - 17, z - 12, x + 17, z + 12), 'open')
	for (let k = 0; k < 6; k++) put(map, ['tunnel_arch', at(x - MARGIN - 7.5 + 3 * k, z - MARGIN), 90, STONE])
	for (const k of [-1, 0, 1])
		put(map, ['brick_wall', { x: x + 10, z: z + 3.6 * k }, 90, STONE], ['brick_wall', { x: x + 10, z: z + 3.6 * k }, 90, { ...STONE, y: 3 }])
	// (rock at both sides, and darkness behind the door: nothing of the wood is seen from in here)
	for (const side of [-4.3, 4.3])
		for (let k = -4; k <= 4; k++)
			put(
				map,
				['brick_wall', { x: x + 3.7 * k, z: z + side }, side < 0 ? 0 : 180, STONE],
				['brick_wall', { x: x + 3.7 * k, z: z + side }, side < 0 ? 0 : 180, { ...STONE, y: 3 }]
			)
	for (const k of [-1, 0, 1])
		put(map, ['brick_wall', { x: x - 13, z: z + 3.6 * k }, 90, STONE], ['brick_wall', { x: x - 13, z: z + 3.6 * k }, 90, { ...STONE, y: 3 }])
	put(map, ['kiln_vent', { x: x + 8, z }, 90])
	light(map, { x: x + 6.4, z }, { ...FIRE, height: 1, range: 11, intensity: 1.5 })
	const beds = ready('nursery_beds')
	for (const [side, yaw] of [
		[2.15, 180],
		[-2.15, 0]
	])
		for (const along of [-6, 0, 6]) {
			if (beds) put(map, [beds, { x: x + along, z: z + side }, yaw])
			else for (const k of [-2.25, -0.75, 0.75, 2.25]) put(map, ['board_l', { x: x + along + k, z: z + side }, 90])
		}
	for (const [along, side] of [
		[-4.5, 2.7],
		[1.5, -2.7],
		[4.5, 2.7]
	]) {
		put(map, ['candles', { x: x + along, z: z + side }, 0])
		light(map, { x: x + along, z: z + side * 0.8 }, { color: [1, 0.72, 0.42], range: 7, intensity: 1.1, height: 1.5, when: 'always', flicker: 0.2 })
	}
}

/** Set apart, for the last film: a room of silk seen from within, with nothing behind its wall but the light */
function silkRoom(map: GameMap): void {
	flatten(map, SILK_ROOM, 12, { edge: 4, height: FLOOR })
	keep(map, disc(SILK_ROOM.x, SILK_ROOM.z, 12), 'open')
	for (const [i, across] of [-4.6, -1.6, 1.4, 4.4].entries())
		put(
			map,
			['dusk_silk_1', near(SILK_ROOM, across, 3.4 - Math.abs(across) * 0.3), 180 + across * 6],
			['web', near(SILK_ROOM, across + 1.4, 4.2 + (i % 2) * 0.4), 180]
		)
	put(
		map,
		[ready('nursery_bed_1', 'crate_1'), near(SILK_ROOM, 0.6, 1.2), 90, { name: 'silk bed' }],
		['wind_chimes', near(SILK_ROOM, -3.6, 1.6), 200],
		['pot_1', near(SILK_ROOM, 3, 2.2), 30]
	)
	light(map, near(SILK_ROOM, 0, 6), { color: [1, 0.45, 0.14], range: 16, intensity: 3.4, height: 3, flicker: 0.5, when: 'always' })
}

/** Kept free of what blocks the way: where the crews gather, where the wagons stand and turn, where one fights */
function keepPlaces(map: GameMap): void {
	for (const middle of CLEARINGS) keep(map, disc(middle.x, middle.z - 6, 9, 1), 'open')
	for (const middle of GREAT_TREES) keep(map, disc(middle.x, middle.z, 8, 1), 'open')
	keep(map, disc(CURTAIN.x, CURTAIN.z, 5, 1), 'open')
	keep(map, along([STREET.from, STREET.to], 8, 1), 'open')
	keep(map, disc(HALL.x, HALL.z - 8, 9, 1), 'open')
	keep(map, disc(SPRING.x - 4, SPRING.z, 6, 1), 'open')
}

/** The four stands of timber: the rules' own trees, thick to the north, and to the south room for a wagon and those who load it */
function fell(map: GameMap): void {
	for (const [nth, middle] of CLEARINGS.entries()) {
		const stood: Vec2[] = []
		for (let tried = 0; tried < 1400 && stood.length < 26; tried++) {
			const dice = (n: number) => hashOf(tried, nth, 700 + n)
			const [turn, far] = [dice(1) * Math.PI * 2, Math.sqrt(dice(2)) * FELLED]
			const where = near(middle, Math.cos(turn) * far, Math.sin(turn) * far)
			if (where.z < middle.z - 2.5 || !roomOf(map).fits(where.x, where.z, 1)) continue
			// (the ways through it stay ways)
			if (Object.values(WAYS).some(({ through }) => along(through, 3.4, 0.5)(where.x, where.z) > 0.1)) continue
			// (nor does one stand before a way that runs behind it)
			if ([3, 5, 7].some((north) => Object.values(WAYS).some(({ through }) => along(through, 3, 0.5)(where.x, where.z + north) > 0.1))) continue
			const tree = neutral(map, 'tree', where)
			// (nor has one a crown whose top would lie over a way north of it)
			const covers = [6, 9, 12, 15].some((north) =>
				[-4, 0, 4].some((aside) => Object.values(WAYS).some(({ through }) => along(through, 3, 0.5)(where.x + aside, where.z + north) > 0.1))
			)
			const { model, count, scale } = covers ? BARE_TIMBER[Math.floor(dice(3) * 2)] : TIMBER[Math.floor(dice(3) * TIMBER.length)]
			tree.look = treeLook(`${model}_${1 + Math.floor(dice(4) * count)}`, 'wan')
			tree.facing = Math.round(dice(5) * 628) / 100
			tree.scale = Math.round(scale * (1 + dice(6) * 0.4) * 100) / 100
			roomOf(map).take(where.x, where.z, 1)
			stood.push(where)
		}
		region(map, `clearing-${nth + 1}`, circle(middle.x, middle.z, FELLED + 2))
		point(map, `clearing-${nth + 1}`, near(middle, 0, -6), 0)
		point(map, `wagon-${nth + 1}`, near(middle, -4, -7), 0)
	}
}

/** Old silk hangs from them, and there is a light down in the roots that nobody has lit */
function greatTrees(map: GameMap): void {
	for (const [i, where] of GREAT_TREES.entries()) {
		place(map, 'greattree', ENEMY, where, { name: `great-tree-${i + 1}`, facing: [0.4, 2.6, 4.2, 1.2][i], look: greatLook([1, 3, 2, 1][i], 'whole') })
		light(map, near(where, 0, -2.4), { color: PALE, range: 13, intensity: 1.2, height: 2.4, when: 'always', flicker: 0.06 })
		light(map, near(where, 0, 1), { color: PALE, range: 12, intensity: 0.7, height: 9, when: 'always' })
		for (let k = 0; k < 5; k++) {
			const turn = i + (k / 5) * Math.PI * 2
			const foot = near(where, Math.sin(turn) * 6.6, Math.cos(turn) * 6.6)
			// (nothing tall before it)
			if (Math.cos(turn) > -0.4)
				put(map, [
					k % 2 ? `dusk_silk_${1 + (k >> 1)}` : 'stone_moth',
					foot,
					180 + Math.sin(turn) * -40,
					{ blocks: 0.6, ...(k % 2 === 0 && { tint: GREYED }) }
				])
		}
		point(map, `great-tree-${i + 1}`, near(where, 0, -5), 0)
		region(map, `great-tree-${i + 1}-near`, circle(where.x, where.z, 11))
	}
}

/** Silk that has hung in the smoke of lamps for longer than anybody remembers */
const BONE: Rgb = [0.86, 0.76, 0.62]
/** Their hall, the palest thing in the wood: by daylight nearly white, by lamplight old ivory */
const IVORY: Rgb = [0.94, 0.9, 0.82]
/** Grey stone, where it is violet elsewhere */
const GREYED: Rgb = [0.78, 0.76, 0.52]
/** The houses in it; till they are there, what stands in for them has no colour to speak of */
const DARKENED: DoodadOptions = ready('silk_house_1') ? { tint: BONE } : { tint: [0.34, 0.3, 0.42] }

/** Somebody lives here: a row of houses in the trees north of the street, their lamps, their hall */
function street(map: GameMap): void {
	const house = (n: number) => ready(`silk_house_${n}`, 'mushroom_house')
	const homes: [Vec2, number, number][] = [
		[at(138.5, 156), 1, 172],
		[at(150.5, 158), 2, 180],
		[at(162.5, 158.6), 3, 184],
		[at(174, 158.6), 1, 190]
	]
	for (const [i, [where, kind, yaw]] of homes.entries()) {
		put(map, [house(kind), where, yaw, { blocks: 2, name: `house ${i + 1}`, ...DARKENED }])
		light(map, near(where, 0, -3), { color: LAMP, range: 10, intensity: 1.8, height: 3.4, when: 'always', flicker: 0.08 })
	}
	// (what hangs between them moves, and nobody is there to have moved it)
	for (const [x, z, yaw] of [
		[144.6, 154.6, 168],
		[156.2, 157.4, 190],
		[167.6, 157.6, 176],
		[134.6, 151.4, 150]
	])
		put(map, [`dusk_silk_${1 + (Math.round(x) % 2)}`, at(x, z), yaw, { blocks: 0.6 }])
	put(map, [ready('silk_house_2', 'moth_pavilion'), at(183, 161.5), 176, { blocks: 2.4, name: 'house 5', ...DARKENED }])
	light(map, at(183, 158), { color: LAMP, range: 9, intensity: 1.5, height: 2.4, when: 'always', flicker: 0.08 })
	if (ready('silk_walk'))
		for (const [i, x] of [144.5, 156.5, 168.4].entries())
			put(map, ['silk_walk', at(x, 156 + (i ? 1 : 0)), 180, { name: `walk ${i + 1}`, tint: BONE }])
	if (ready('silk_stairs')) put(map, ['silk_stairs', at(179, 156), 180, { name: 'stairs', tint: BONE }])
	// (until the hall itself is made: the widest of the white houses, as large as the ruin that is left of it)
	put(map, [ready('white_hall', 'silk_house_3'), HALL, 180, { blocks: 4, name: 'white hall', scale: ready('white_hall') ? 1 : 1.55, tint: IVORY }])
	light(map, near(HALL, 0, -3), { color: [1, 0.8, 0.54], range: 15, intensity: 0.75, height: 4, when: 'always', flicker: 0.05 })
	for (const { x, z } of placesAlong([at(136, 143), at(150, 145), at(166, 146), at(178, 147)], 8, 0)) {
		put(map, ['dusk_lamps', { x, z }, 0])
		light(map, { x, z }, { color: LAMP, range: 7, intensity: 1.2, height: 2.6, when: 'always', flicker: 0.1 })
	}
	// what they were doing a moment ago
	put(
		map,
		['cook_pot', at(153, 151.6), 20, { blocks: 0.4, name: 'bowl' }],
		['pot_1', at(154.2, 152.4), 0, { scale: 0.5 }],
		['pot_2', at(142.6, 151), 0, { scale: 0.6, tint: [0.6, 0.45, 0.4] }],
		['pot_3', at(163.6, 154), 0, { scale: 0.38, tint: [0.62, 0.52, 0.5] }],
		['crate_1', at(143.4, 150.8), 30, { tint: BONE }],
		['wind_chimes', at(158, 154.4), 180],
		['dusk_silk_1', near(CURTAIN, -2.6, 1.6), 150, { blocks: 0.6 }],
		['dusk_silk_2', near(CURTAIN, 2.4, 3.6), 130, { blocks: 0.6 }],
		['dusk_gate', near(CURTAIN, 2.6, 1.6), 118, { name: 'curtain', tint: [0.66, 0.62, 0.54] }],
		['stone_moth', near(HALL, -6.5, -9), 160, { blocks: 0.9, tint: GREYED }],
		['stone_moth', near(HALL, 6.5, -9), 200, { blocks: 0.9, tint: GREYED }]
	)
}

/** What four hundred people bring: wagons in a row, banners, those that did not get so far */
function dressRoad(map: GameMap, line: readonly Vec2[]): void {
	beside(map, line, 'harrowfell/banner_kiln', { every: 22, aside: 4.4, uneven: 0.4, seed: 5 })
	put(
		map,
		['cart_baggage', at(20, 65.6), 80, { blocks: 1.2 }],
		['cart_baggage', at(13, 64.4), 95, { blocks: 1.2 }],
		['cart_baggage', at(26, 54.4), 100, { blocks: 1.2 }],
		['brazier', at(30, 64.6), 0, { blocks: 0.5 }],
		['brazier', at(30, 55.4), 0, { blocks: 0.5 }],
		['signpost', at(8, 52.4), 200],
		['snow_drift_1', at(3, 64), 0, { tint: DULL }],
		['snow_drift_2', at(7, 49), 40, { tint: DULL }],
		['snow_drift_1', at(30, 86), 90, { tint: DULL }],
		[ready('dead_ox'), at(1.6, 61.4), 60]
	)
	for (const where of [at(30, 64.6), at(30, 55.4)]) {
		light(map, where, { ...FIRE, height: 1.6 })
		effect(map, 'torch', where)
	}
}

/** Hundreds, and tents for a few of them: rows of torn canvas, a fire to each row with as many round it as find room, and the graves of nine days */
function thoseWhoFreeze(map: GameMap): void {
	for (const [row, z] of [68.6, 75.2, 81.8].entries())
		for (const [i, x] of [7.5, 13.2, 18.9, 24.6].entries()) {
			if (hashOf(x, z, 9) < 0.1) continue
			const off = (hashOf(x, z, 10) - 0.5) * 1.4
			const sheet = ready(`refugee_camp_${2 + (row % 2)}`)
			if (sheet && (i + row) % 3 === 0) put(map, [sheet, at(x + off, z + off * 0.5), 180 + off * 30, { blocks: 1.6 }])
			else put(map, [`storm_tent_${1 + ((i + row) % 2)}`, at(x + off, z + off * 0.5), 180 + off * 16, { blocks: 1.5, scale: 0.86 }])
		}
	const fires: [Vec2, number][] = [
		[at(10.4, 72), 6],
		[at(21.6, 72.2), 7],
		[at(15.8, 78.6), 6],
		[at(27.6, 78.4), 5],
		[at(20.4, 50.6), 5]
	]
	for (const [i, [where, people]] of fires.entries()) {
		put(map, ['campfire', where, 40 * i, { blocks: 0.5, scale: 0.7 }])
		light(map, where, { ...FIRE, range: 4.6, intensity: 0.24 })
		effect(map, 'campfire', where)
		for (let k = 0; k < people; k++) {
			const turn = i + (k / people) * Math.PI * 2 + (hashOf(k, i, 3) - 0.5) * 0.3
			const far = 1.25 + hashOf(k, i, 4) * 0.35
			const seat = near(where, Math.sin(turn) * far, Math.cos(turn) * far)
			const who = ['coldhand', 'coldmother', 'coldhand', 'coldchild'][(k + i) % 4]
			place(map, who, ALLY, seat, { facing: turn + Math.PI, look: ['Sit_Fire', 'Shiver_Sit', 'Sit_Fire', 'Kneel_Idle'][(k * 3 + i) % 4] })
		}
	}
	put(
		map,
		['grave_row_1', at(12, 44.6), 184],
		['grave_row_2', at(20.4, 44.2), 176],
		['grave_row_3', at(13.6, 40), 180],
		['grave_row_1', at(22.4, 39.4), 178],
		['grave_open', at(27.4, 44.8), 172, { blocks: 1.4 }]
	)
	for (const [x, z] of [
		[27.9, 47.6],
		[24.4, 46.9]
	])
		place(map, 'coldmother', ALLY, at(x, z), { facing: Math.PI, look: 'Kneel_Idle' })
}

/** Along the ways: what is wrong with them. Thread between trunks, old armour the moss has taken, never a stump */
function dressWays(map: GameMap, lines: Record<string, Vec2[]>): void {
	const lamps: [string, number, number][] = [
		['to-first', 0.5, 3.4],
		['to-north', 0.62, -3.2],
		['to-middle', 0.5, 3.4],
		['north-to-middle', 0.45, 3.2],
		['to-east', 0.42, 3.4],
		['to-curtain', 0.35, 3.4]
	]
	for (const [i, [name, share, aside]] of lamps.entries()) {
		const spots = placesAlong(lines[name], 1, aside)
		place(map, 'hanginglamp', ENEMY, spots[Math.floor(spots.length * share)], { name: `lamp-${i + 1}`, facing: 0 })
	}
	const webs: [string, number, number][] = [
		['to-first', 0.6, 4],
		['to-north', 0.5, 4],
		['to-middle', 0.35, 4],
		['to-middle', 0.7, -4.2],
		['to-east', 0.55, 4.2],
		['north-to-middle', 0.5, 4],
		['to-curtain', 0.5, -4.2],
		['to-mere-tree', 0.55, 4],
		['to-north-tree', 0.5, -4],
		['to-east-tree', 0.4, 4]
	]
	for (const [name, share, aside] of webs) {
		const spots = placesAlong(lines[name], 1, aside)
		const spot = spots[Math.floor(spots.length * share)]
		put(map, ['web', spot, 180 + (hashOf(spot.x, spot.z, 3) - 0.5) * 50])
	}
	for (const [i, name] of ['to-north', 'to-middle', 'to-east', 'north-to-middle', 'mere-tree-to-east', 'to-spring'].entries()) {
		const spots = placesAlong(lines[name], 1, i % 2 ? 3 : -3)
		const spot = spots[Math.floor(spots.length * 0.42)]
		put(map, [ready(`old_armour_${1 + (i % 3)}`, 'fallen_arms_1'), spot, 60 * i])
	}
}

/** The eleven: ten who hang, one who breathes; their buckets */
function dressSpring(map: GameMap): void {
	const hung = [-7.5, -5, -2.4, 0.2, 2.8, 5.4, 7.6]
	hung.forEach((x, i) =>
		put(map, [
			i % 2 ? 'cocoon_1' : 'cocoon_2',
			near(SPRING, x, 6.4 + Math.abs(x) * -0.22 + (i % 2)),
			180 + x * 4,
			{ blocks: 0.6, ...(i === 1 && { name: 'breathing' }) }
		])
	)
	put(
		map,
		['barrel_1', near(SPRING, -4, 0.4), 40, { roll: 1.5, y: 0.3 }],
		['pot_broken', near(SPRING, -2.6, -1.4), 0],
		['web', near(SPRING, -8.6, 3), 130],
		['web', near(SPRING, 8.8, 2), 230]
	)
	light(map, near(SPRING, 0, 4), { color: PALE, range: 11, intensity: 1.1, height: 2.4, when: 'always' })
}

function liveliness(map: GameMap, low: Field, inside: Field, between: Field): void {
	alive(map, between, 'ground-mist', { every: 13, most: 44, params: { opacity: 0.34 } })
	alive(map, both(low, inside, not(disc(CAMP.x, CAMP.z, 18, 2))), 'ground-mist', { every: 15, most: 34, params: { opacity: 0.2 } })
	// (none where the films talk: one of them always flies through a face)
	const quiet = either(disc(CURTAIN.x + 21, CURTAIN.z + 8, 14, 1), disc(HALL.x, HALL.z - 5, 12, 1))
	alive(map, both(either(...GREAT_TREES.map(({ x, z }) => disc(x, z, 12, 4)), along([STREET.from, STREET.to], 18, 4)), not(quiet)), 'moths', {
		every: 8,
		most: 22
	})
	alive(map, both(low, inside), 'falling-leaves', { every: 24, most: 16, params: { color: '#6f6188', tint: '#4d5c70', rate: 1 } })
	alive(map, (x) => ease(MARGIN + 34, MARGIN + 26, x), 'snow-drift', { every: 15, most: 14 })
}

/** What has snow on it: as dull as the ground's */
const OLD_SNOW = /snow|frozen|icicles/
const DULL: Rgb = [0.6, 0.66, 0.76]
/** Leaves that hang on in winter, gone grey on the bough; what grows under them, hardly green */
const WAN: [RegExp, Rgb][] = [
	[OLD_SNOW, DULL],
	[/^moth\/|moth_sapling|tree_old|log_old/, LEAVES.wan],
	[/plant_|fern/, [0.42, 0.44, 0.46]],
	[/^(forest|wilds)\/(rock|stump|log|branch|pebble)/, [0.62, 0.62, 0.7]]
]
const RIME: Rgb = [0.64, 0.64, 0.64]
/** No mushroom grows here, and nothing in the colours it has elsewhere */
function ofThisWood(map: GameMap, frost: Field): void {
	map.doodads = map.doodads.filter(
		(one) => !one.model.startsWith('wilds/mushroom') && !(/fern|plant_|moth\/bush/.test(one.model) && frost(one.x, one.z) > 0.35)
	)
	for (const one of map.doodads) {
		const [, tint] = WAN.find(([models]) => models.test(one.model)) ?? []
		if (!tint || one.tint) continue
		// (rime on what stands nearest to the snow)
		const cold = OLD_SNOW.test(one.model) ? 0 : ease(0.1, 0.8, frost(one.x, one.z))
		one.tint = tint.map((part, i) => Math.round((part + (RIME[i] - part) * cold) * 100) / 100) as Rgb
	}
}

/** What the mission's rules and films read by name */
function namePlaces(map: GameMap): void {
	place(map, 'cinderhart', PLAYER, near(CAMP, 2, -7), { name: 'ashka', facing: Math.PI / 2 })
	place(map, 'fusewick', PLAYER, near(CAMP, 4.4, -8.4), { name: 'fusewick', facing: Math.PI / 2 })
	point(map, 'road-end', ROAD_END, -Math.PI / 2)
	point(map, 'spring', near(SPRING, -5, -1), 0)
	point(map, 'curtain', near(CURTAIN, -3.6, -2.4), 0.9)
	point(map, 'street', at(156, 149.4), Math.PI / 2)
	point(map, 'hall', near(HALL, 0, -8), 0)
	point(map, 'altar', HALL, SOUTH)
	point(map, 'above-street', at(156, 160))
	const from: Record<string, Vec2> = {
		'raid-1a': at(96, 80),
		'raid-1b': at(127, 55),
		'raid-2a': at(80, 145),
		'raid-2b': at(88, 109),
		'raid-3a': at(121, 128),
		'raid-3b': at(136, 102),
		'raid-4a': at(187, 73),
		'raid-4b': at(159, 84),
		'raid-camp-north': at(35, 90),
		'raid-camp-east': at(84, 49)
	}
	for (const [name, where] of Object.entries(from)) point(map, name, where)
	region(map, 'camp-ground', circle(CAMP.x, CAMP.z, 20))
	region(map, 'spring-near', circle(SPRING.x, SPRING.z, 10))
	region(map, 'out', rect(ROAD_END.x - 2, ROAD_END.z, 14, 26))
	region(map, 'street-near', circle(CURTAIN.x, CURTAIN.z, 8))
	region(map, 'town', rect(at(164, 0).x, at(0, 153).z, 72, 28))
	path(map, 'home', [near(CAMP, -4, -5), at(38, 60), at(22, 60), ROAD_END, at(-2, 56)], 6)
	camera(map, 'opening', { x: CAMP.x, z: CAMP.z, distance: 60, yaw: 0, pitch: 0.9 })
}
