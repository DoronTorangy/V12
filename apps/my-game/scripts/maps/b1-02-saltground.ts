/**
 * I.2 Salt Ground, `b1-02-saltground`, 128×128 (`campaign.md` Part 4): the Reach. The Sundered Sea along the south;
 * the salt flats the tide covers twice a day over the lower half of the map, in three bands the Ebb gives up in turn
 * (`flatsA` the highest to `flatsC` by the sea); the Caul down the west side, its reed bank on the east bank (Timber);
 * the Spire's rubble on the shoal by the sea (Stone at low tide); the hummock of dry ground where the Hearth is lit; the
 * old wall under the mud where Sera stakes the dyke (`dykeLine`), and the pump site by the river; the Headland Road from
 * Fort Ascar in the north-west; the salt meadow east, past the dyke line, where the cattle come at the end.
 *
 * North is the top of the map (z grows up it). The Aldaren start on the hummock, where the first camera looks
 */
import {
	band,
	camera,
	circle,
	dressAll,
	expectNames,
	frame,
	fresh,
	level,
	life,
	type MapScript,
	noise,
	paint,
	paintWhere,
	path,
	place,
	point,
	raise,
	rect,
	region,
	shoreOf,
	sky,
	water
} from './lib'
import { windowOf } from './lowmarch'
import { MISSION_NAMES } from '../../src/game/missions'
import { CORVANE, PLAYER, UNIT } from '../../src/ids'

const SIZE = 128
/** The sea's edge, the flats' top, and the bands between */
const SEA = shoreOf('b1-02-saltground').low
const FLATS_TOP = 64
/** The river's east bank, the reed bank's, and where the flats start */
const RIVER_EAST = 27
const FLATS_WEST = 30
/** Where the salt meadow starts, past the flats */
const MEADOW_WEST = 100
/** The old wall the dyke is staked along: where the high water comes to (`design/shore.md`) */
const DYKE_Z = shoreOf('b1-02-saltground').high

/** The Caul's course, from the north edge to the sea: a line it winds along */
const CAUL = [
	{ x: 14, z: 128 },
	{ x: 16, z: 110 },
	{ x: 12, z: 92 },
	{ x: 18, z: 76 },
	{ x: 21, z: 60 },
	{ x: 20, z: 40 },
	{ x: 22, z: 20 },
	{ x: 20, z: 0 }
]

const saltground: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'Salt Ground',
		description:
			'The Reach, Year 0: the salt flats the tide covers twice a day, a hummock of dry ground for the Hearth, the Caul and its reeds, the Spire’s rubble on the shoal.',
		width: SIZE,
		depth: SIZE,
		height: 1.2,
		tile: 'meadow',
		players: [
			{
				id: PLAYER,
				name: 'The Aldaren',
				team: 1,
				color: [0.36, 0.45, 0.58],
				controller: 'person',
				start: { x: 52, z: 80 },
				resources: { grain: 0, timber: 200, stone: 100 }
			},
			{ id: CORVANE, name: 'Corvane', team: 4, color: [0.92, 0.9, 0.84], controller: 'computer' }
		]
	})
	sky(map, 'reach-dawn')

	// ---- the ground: the land north, low and grassy, rough with the hills' turf; the flats lower, the sea lowest
	const rough = noise(2, 9)
	paintWhere(map, rect(0, FLATS_TOP, SIZE, SIZE), 'hillTurf', (x, z) => rough(x, z) > 0.62 && z > 80)
	raise(map, rect(0, 0, SIZE, SIZE), (x, z, was) => was + (z > FLATS_TOP ? (rough(x, z) - 0.5) * 0.6 : 0))
	raise(map, rect(FLATS_WEST - 1, SEA, MEADOW_WEST + 1, FLATS_TOP), (x, z) => 0.8 + (z - SEA) * 0.004 + (rough(x, z) - 0.5) * 0.1)
	paint(map, rect(FLATS_WEST, SEA, MEADOW_WEST, FLATS_TOP), 'saltMud')
	paintWhere(map, rect(FLATS_WEST, SEA + 6, MEADOW_WEST, FLATS_TOP), 'saltCrust', (x, z) => rough(x * 1.7, z * 1.7) > 0.72 && z > 50)
	// the beach along the sea, and the sea
	paint(map, rect(0, SEA - 2, SIZE, SEA + 2), 'sand')
	raise(map, rect(0, 0, SIZE, SEA + 1), 0.6)
	water(map, rect(0, 0, SIZE, SEA), 2)

	// ---- the hummock: a rise of dry turf where the Hearth is lit
	raise(map, circle(52, 80, 15), (x, z, was) => Math.max(was, 2.6 - Math.hypot(x - 52, z - 80) * 0.09))
	paint(map, circle(52, 80, 12), 'hillTurf')

	// ---- the Caul and its reed bank
	water(map, band(CAUL, 12), 1)
	water(map, band(CAUL, 8), 2)
	paint(map, rect(RIVER_EAST, SEA, FLATS_WEST, 96), 'bog')
	water(map, rect(RIVER_EAST - 6, SEA, RIVER_EAST + 1, 96), 1)
	water(map, rect(RIVER_EAST - 12, 0, RIVER_EAST - 4, 96), 2)
	level(map, rect(0, 0, SIZE, SIZE), 0)

	// ---- the salt meadow east, past the flats: dry, the herds' grazing
	paint(map, rect(MEADOW_WEST, SEA + 2, SIZE, 96), 'meadow')
	raise(map, rect(MEADOW_WEST, SEA + 1, SIZE, FLATS_TOP), 1.1)

	// ---- the Headland Road from Fort Ascar, north-west, down to the hummock
	const road = [
		{ x: 2, z: 126 },
		{ x: 22, z: 116 },
		{ x: 34, z: 104 },
		{ x: 46, z: 94 }
	]
	paint(map, band(road, 3), 'corvaneRoad')

	// ---- the regions the rules watch
	region(map, 'flatsA', rect(FLATS_WEST, 48, MEADOW_WEST, FLATS_TOP))
	region(map, 'flatsB', rect(FLATS_WEST, 30, MEADOW_WEST, 48))
	region(map, 'flatsC', rect(FLATS_WEST, SEA, MEADOW_WEST, 30))
	region(map, 'hummock', circle(52, 80, 12))
	region(map, 'reedBank', rect(RIVER_EAST, 40, FLATS_WEST, 92))
	region(
		map,
		'river',
		band(
			CAUL.map(({ x, z }) => ({ x, z: Math.min(Math.max(z, 2), SIZE - 2) })),
			10
		)
	)
	region(map, 'shoalRubble', circle(72, 20, 7))
	region(map, 'saltMeadow', rect(MEADOW_WEST + 2, 24, SIZE - 2, 92))
	region(map, 'fields', rect(FLATS_WEST, DYKE_Z, MEADOW_WEST, FLATS_TOP))

	// ---- the points and paths
	point(map, 'hearth', { x: 52, z: 80 })
	point(map, 'pumpSite', { x: 31, z: 54 })
	point(map, 'clerk', { x: 4, z: 124 })
	point(map, 'cattle', { x: 114, z: 58 })
	point(map, 'people', { x: 56, z: 76 })
	path(map, 'headlandRoad', road, 3)
	path(
		map,
		'dykeLine',
		[
			{ x: FLATS_WEST + 0.5, z: DYKE_Z + 0.5 },
			{ x: MEADOW_WEST - 0.5, z: DYKE_Z + 0.5 }
		],
		1
	)
	path(
		map,
		'patrol',
		[
			{ x: 46, z: 94 },
			{ x: 46, z: 58 },
			{ x: 92, z: 54 },
			{ x: 104, z: 70 }
		],
		2
	)
	camera(map, 'start', { x: 52, z: 74, distance: 34, yaw: 0, pitch: 0.95 })
	camera(map, 'flats', { x: 64, z: 40, distance: 60, yaw: 0, pitch: 0.9 })
	camera(map, 'road', { x: 30, z: 106, distance: 30, yaw: -0.6, pitch: 0.8 })

	// ---- what is gathered: the reeds on the bank, the rubble on the shoal
	for (let z = 42; z < 92; z += 3) place(map, UNIT.reeds, 0, { x: 28.5, z: z + 0.5 })
	for (let z = 43; z < 92; z += 6) place(map, UNIT.reeds, 0, { x: 29.5, z: z + 0.5 })
	for (const [x, z] of [
		[68, 18],
		[72, 22],
		[76, 17],
		[70, 14],
		[75, 24]
	])
		place(map, UNIT.rubble, 0, { x, z })

	// ---- the heroes, on the hummock
	place(map, UNIT.edrin, PLAYER, { x: 50, z: 78 }, { name: 'edrin', level: 2 })
	place(map, UNIT.anneth, PLAYER, { x: 54, z: 78 }, { name: 'anneth', level: 2 })
	place(map, UNIT.sera, PLAYER, { x: 52, z: 76 }, { name: 'sera' })
	place(map, UNIT.halvan, PLAYER, { x: 52, z: 82 }, { name: 'halvan' })

	expectNames(map, MISSION_NAMES['b1-02-saltground'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-02-saltground'))
}
export default saltground
