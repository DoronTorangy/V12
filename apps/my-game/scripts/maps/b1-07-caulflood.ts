/**
 * I.7 The Caul in Flood, `b1-07-caulflood`, 160×160 (`campaign.md` Part 4): the Caul's lower valley in spring flood.
 * The river down the middle, out of its banks and rising: the low ground beside it in four bands the water takes hour by
 * hour (`floodH1`–`H4`). On the west bank the Reach: the hummock with the Hearth-hall, the fields behind the great dyke
 * (`reachFields`, a region of the tide the dyke holds the river out of, until it breaches at `breach1`–`3`), the boats
 * at the bank. On the east bank Clan Harrow's spring kraal on the meadow, its herd and its people, on a rise the water
 * makes an island; north-east the tor with Harrow's beacon lit; south-east the high ground where Redhand's riders come to
 * watch (`eastBank`). The Headland Road from the west crosses the river by the stone bridge (`bridgeDeck`), the only way
 * over.
 *
 * North is the top of the map (z grows up it). The Aldaren start on the hummock
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, CORVANE, ENEMY, PLAYER, UNIT } from '../../src/ids'
import {
	band,
	camera,
	circle,
	dressAll,
	expectNames,
	frame,
	fresh,
	life,
	type MapScript,
	noise,
	paint,
	paintWhere,
	path,
	place,
	point,
	polygon,
	raise,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'

const SIZE = 160
/** The river's course, north to south */
const CAUL = [
	{ x: 82, z: 160 },
	{ x: 80, z: 120 },
	{ x: 84, z: 80 },
	{ x: 80, z: 40 },
	{ x: 82, z: 0 }
]
/** The great dyke along the river's west, closing the Reach's fields with its south arm */
const DYKE_X = 66
const FIELDS = { x0: 12, z0: 50, x1: DYKE_X, z1: 150 }
/** The bridge's deck, east to west over the river */
const BRIDGE_Z = 40
/** Harrow's kraal, on its rise */
const KRAAL = { x: 108, z: 84, radius: 9 }
/** The tor */
const TOR = { x: 136, z: 132 }

const caulflood: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Caul in Flood',
		description: 'Year 2, spring: the Caul a mile wide and rising a hand an hour, the Reach’s dyke, Harrow’s kraal and its herd, and the one bridge.',
		width: SIZE,
		depth: SIZE,
		height: 1.4,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 34, z: 92 } },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 3, color: [0.62, 0.32, 0.18], controller: 'computer' },
			{ id: CORVANE, name: 'Corvane', team: 4, color: [0.92, 0.9, 0.84], controller: 'computer' }
		],
		environment: 'reach-storm'
	})

	// ---- the valley: the river low in its middle, the land rising to both sides, the tor high in the north-east
	const rough = noise(41, 11)
	raise(map, rect(0, 0, SIZE, SIZE), (x, z) => 1.4 + Math.abs(x - 82) * 0.012 + (rough(x, z) - 0.5) * 0.5)
	raise(map, circle(TOR.x, TOR.z, 22), (x, z, was) => Math.max(was, 6 - Math.hypot(x - TOR.x, z - TOR.z) * 0.22))
	paint(map, circle(TOR.x, TOR.z, 18), 'hillTurf')
	paint(map, circle(TOR.x, TOR.z, 6), 'torStone')
	raise(map, rect(128, 16, SIZE, 64), (x, z, was) => Math.max(was, 3.2 + (rough(x, z) - 0.5)))
	paint(map, rect(128, 16, SIZE, 64), 'heather')

	// ---- the river in flood already, and the four bands it takes as the hours go
	water(map, band(CAUL, 18), 1)
	water(map, band(CAUL, 10), 2)
	paint(map, band(CAUL, 22), 'saltMud')
	const bands = [
		{
			name: 'floodH1',
			shape: band(
				CAUL.map(({ x, z }) => ({ x, z: Math.min(Math.max(z, 1), SIZE - 1) })),
				30
			)
		},
		{
			name: 'floodH2',
			shape: polygon([
				{ x: 90, z: 40 },
				{ x: 100, z: 52 },
				{ x: 128, z: 70 },
				{ x: 128, z: 100 },
				{ x: 96, z: 112 },
				{ x: 90, z: 110 }
			])
		},
		{
			name: 'floodH3',
			shape: polygon([
				{ x: 94, z: 64 },
				{ x: 124, z: 66 },
				{ x: 128, z: 104 },
				{ x: 96, z: 104 }
			])
		},
		{
			name: 'floodH4',
			shape: polygon([
				{ x: 90, z: 20 },
				{ x: 128, z: 30 },
				{ x: 128, z: 64 },
				{ x: 96, z: 56 }
			])
		}
	]
	for (const each of bands) region(map, each.name, each.shape)
	paintWhere(map, rect(90, 40, 128, 112), 'meadow', () => true)

	// ---- Harrow's kraal on its rise, which the water makes an island; the herd and the people in it
	raise(map, circle(KRAAL.x, KRAAL.z, KRAAL.radius + 3), (x, z, was) => Math.max(was, 2.6 - Math.hypot(x - KRAAL.x, z - KRAAL.z) * 0.06))
	paint(map, circle(KRAAL.x, KRAAL.z, KRAAL.radius + 1), 'hillTurf')
	for (const [x, z] of [
		[103, 88],
		[112, 89],
		[104, 79],
		[113, 80]
	])
		place(map, UNIT.hut, ALLY, { x, z })
	place(map, UNIT.chiefHut, ALLY, { x: 108.5, z: 84.5 })
	for (let i = 0; i < 30; i++) place(map, UNIT.cow, ALLY, { x: 101 + (i % 6) * 2.4, z: 92 + Math.floor(i / 6) * 1.6 })
	for (let i = 0; i < 6; i++) place(map, UNIT.herder, ALLY, { x: 100 + i * 3, z: 101 })
	for (let i = 0; i < 6; i++) place(map, UNIT.spearman, ALLY, { x: 102 + i * 2, z: 75 })
	for (let i = 0; i < 4; i++) place(map, UNIT.horseArcher, ALLY, { x: 115, z: 76 + i * 2.5 })
	for (let i = 0; i < 8; i++) place(map, UNIT.child, ALLY, { x: 106 + (i % 4), z: 85 + Math.floor(i / 4) })
	place(map, UNIT.tarin, ALLY, { x: 110, z: 82 }, { name: 'tarin', level: 6 })
	place(map, UNIT.mael, ALLY, { x: 111, z: 85 }, { name: 'mael' })

	// ---- the tor and its beacon, lit
	place(map, UNIT.beacon, ALLY, { x: TOR.x, z: TOR.z }, { name: 'beacon' })

	// ---- the Reach: the hummock with the Hearth-hall, the fields behind the dyke, the dyke itself, the boats at the bank
	raise(map, circle(34, 92, 14), (x, z, was) => Math.max(was, 3 - Math.hypot(x - 34, z - 92) * 0.08))
	paint(map, circle(34, 92, 12), 'hillTurf')
	place(map, UNIT.hearth, PLAYER, { x: 30, z: 92 }, { name: 'hearth' })
	place(map, UNIT.hall, PLAYER, { x: 38, z: 94 }, { name: 'hall' })
	paint(map, rect(FIELDS.x0, FIELDS.z0, FIELDS.x1, FIELDS.z1), 'field')
	paint(map, circle(34, 92, 12), 'hillTurf')
	for (let z = FIELDS.z0; z < FIELDS.z1; z++) place(map, UNIT.dyke, PLAYER, { x: DYKE_X + 0.5, z: z + 0.5 })
	for (let x = FIELDS.x0; x < DYKE_X; x++) place(map, UNIT.dyke, PLAYER, { x: x + 0.5, z: FIELDS.z0 + 0.5 })
	region(map, 'reachFields', rect(FIELDS.x0, FIELDS.z0, DYKE_X + 1, FIELDS.z1))
	for (const [i, z] of [72, 104, 132].entries()) point(map, `breach${i + 1}`, { x: DYKE_X + 0.5, z: z + 0.5 })
	for (let i = 0; i < 6; i++) place(map, UNIT.rowboat, PLAYER, { x: 75, z: 84 + i * 4 })
	point(map, 'boats', { x: 75, z: 92 })

	// ---- the Reach's people: Edrin, Sera, Anneth, Tomas, Dredgers, Kinsmen, and the horses at the hall
	place(map, UNIT.edrin, PLAYER, { x: 34, z: 88 }, { name: 'edrin', level: 7 })
	place(map, UNIT.sera, PLAYER, { x: 36, z: 88 }, { name: 'sera', level: 5 })
	place(map, UNIT.anneth, PLAYER, { x: 32, z: 88 }, { name: 'anneth', level: 6 })
	place(map, UNIT.tomas, PLAYER, { x: 38, z: 86 }, { name: 'tomas', level: 4 })
	for (let i = 0; i < 8; i++) place(map, UNIT.dredger, PLAYER, { x: 44 + (i % 4) * 1.4, z: 96 + Math.floor(i / 4) * 1.4 })
	for (let i = 0; i < 12; i++) place(map, UNIT.kinsman, PLAYER, { x: 26 + (i % 6) * 1.3, z: 98 + Math.floor(i / 6) * 1.3 })

	// ---- the Headland Road and its bridge, the only crossing
	const road = [
		{ x: 0, z: BRIDGE_Z },
		{ x: 66, z: BRIDGE_Z },
		{ x: 98, z: BRIDGE_Z },
		{ x: 128, z: 54 }
	]
	paint(map, band(road, 3), 'corvaneRoad')
	path(map, 'headlandRoad', road, 3)
	const deck = rect(68, BRIDGE_Z - 2, 96, BRIDGE_Z + 2)
	water(map, deck, 0)
	raise(map, deck, 1.8)
	paint(map, deck, 'cobble')
	region(map, 'bridgeDeck', deck)
	place(map, UNIT.bridge, CORVANE, { x: 66.5, z: BRIDGE_Z - 4.5 }, { name: 'bridge' })
	point(map, 'clerk', { x: 2, z: BRIDGE_Z })
	point(map, 'legion', { x: 82, z: BRIDGE_Z })

	// ---- the regions the rules watch
	region(map, 'hummock', circle(34, 92, 12))
	region(map, 'kraal', circle(KRAAL.x, KRAAL.z, KRAAL.radius + 2))
	region(map, 'tor', circle(TOR.x, TOR.z, 12))
	region(map, 'eastBank', rect(130, 18, 158, 62))
	point(map, 'brannoc', { x: 144, z: 40 }, Math.PI)
	point(map, 'herd', { x: 108, z: 96 })
	camera(map, 'valley', { x: 80, z: 90, distance: 70, yaw: 0, pitch: 0.75 })
	camera(map, 'kraal', { x: KRAAL.x, z: KRAAL.z, distance: 24, yaw: -0.5, pitch: 0.55 })
	camera(map, 'tor', { x: TOR.x, z: TOR.z, distance: 26, yaw: 0.6, pitch: 0.5 })
	camera(map, 'bridge', { x: 82, z: BRIDGE_Z, distance: 20, yaw: 0.3, pitch: 0.5 })

	expectNames(map, MISSION_NAMES['b1-07-caulflood'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-07-caulflood'))
}
export default caulflood
