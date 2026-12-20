/**
 * I.5 The First Fire, `b1-05-firstfire`, 128×128 (`campaign.md` Part 4): the Reach at night, Year 1, the night of the
 * first frost. The settlement round its Hearth on the west (the Hearth-hall, the Granary by the dyke's water, homes),
 * the fields south-west of it; the dyke along the east with its ditch of water, crossed at two causeways, and the dyke
 * road inside it running north to the Wick farm at the dyke's far end (the house, the byre, its granary), already burning
 * as it starts; the salt meadow east of the dyke, dark, where Brannoc's riders come out of it.
 *
 * North is the top of the map (z grows up it). Tomas starts at the hall with the Kinsmen; Edrin at the Wick farm
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ENEMY, PLAYER, UNIT } from '../../src/ids'
import {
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
	raise,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'

const SIZE = 128
/** The dyke's line, its ditch west of it, and where it is crossed */
const DYKE_X = 69
const DITCH = [66, 68]
const CROSSINGS = [
	[61, 67],
	[27, 33]
]
/** The settlement's middle, where the Hearth burns */
const HEARTH = { x: 52, z: 64 }
/** The Wick farm, at the dyke's far end */
const WICK = { x: 61, z: 110 }

const firstfire: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The First Fire',
		description: 'Year 1, the night of the first frost: the Wick farm burns on the far dyke, and forty riders are between it and the Hearth.',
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
				start: { x: 56, z: 62 },
				resources: { grain: 200, timber: 150, stone: 80 }
			},
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' }
		],
		environment: 'tor-night'
	})

	// ---- the ground: the Reach west of the dyke, the meadow east, a little higher
	const rough = noise(17, 8)
	paint(map, rect(0, 0, DYKE_X, SIZE), 'wetEarth')
	paint(map, rect(8, 18, 48, 56), 'field')
	paintWhere(map, rect(8, 18, 48, 56), 'stubble', (x, z) => rough(x * 2, z * 2) > 0.66)
	paint(map, circle(HEARTH.x, HEARTH.z, 12), 'hillTurf')
	raise(map, circle(HEARTH.x, HEARTH.z, 14), (x, z, was) => Math.max(was, 1.8 - Math.hypot(x - HEARTH.x, z - HEARTH.z) * 0.04))
	paint(map, rect(DYKE_X + 1, 0, SIZE, SIZE), 'meadow')
	paintWhere(map, rect(DYKE_X + 4, 0, SIZE, SIZE), 'heather', (x, z) => rough(x, z) > 0.62)
	raise(map, rect(DYKE_X + 1, 0, SIZE, SIZE), (x, z) => 1.5 + (rough(x, z) - 0.5) * 0.6)

	// ---- the dyke's ditch of water, the causeways over it, the dyke itself, the road inside it
	water(map, rect(DITCH[0], 4, DITCH[1] + 1, 120), 1)
	const road = [
		{ x: 60, z: 70 },
		{ x: 63, z: 80 },
		{ x: 63, z: 100 },
		{ x: WICK.x + 2, z: WICK.z - 4 }
	]
	path(map, 'dykeRoad', road, 3, 'dykeStone')
	for (let z = 4; z < 120; z++) {
		if (CROSSINGS.some(([from, to]) => z >= from && z <= to)) continue
		place(map, UNIT.dyke, PLAYER, { x: DYKE_X + 0.5, z: z + 0.5 })
	}
	for (const [from, to] of CROSSINGS) paint(map, rect(DITCH[0], from, DYKE_X + 1, to + 1), 'dykeStone')

	// ---- the settlement round its Hearth: the hall, the Granary by the water, the homes
	place(map, UNIT.hearth, PLAYER, HEARTH, { name: 'hearth' })
	place(map, UNIT.hall, PLAYER, { x: 58, z: 66 }, { name: 'hall' })
	place(map, UNIT.granary, PLAYER, { x: 61.5, z: 74.5 }, { name: 'granary' })
	for (const [x, z] of [
		[46, 70],
		[44, 62],
		[48, 56],
		[54, 56],
		[46, 76]
	])
		place(map, UNIT.house, PLAYER, { x, z })
	for (const [x, z] of [
		[42, 68],
		[50, 74],
		[56, 54]
	])
		place(map, UNIT.tent, PLAYER, { x, z })
	for (let i = 0; i < 18; i++) place(map, UNIT.field, 0, { x: 12 + (i % 6) * 6, z: 22 + Math.floor(i / 6) * 10 })

	// ---- the Wick farm, the house and the byre and their granary, and the six Wicks in them
	place(map, UNIT.house, PLAYER, WICK, { name: 'wickHouse' })
	place(map, UNIT.byre, PLAYER, { x: WICK.x - 6.5, z: WICK.z + 3 }, { name: 'byre' })
	place(map, UNIT.granary, PLAYER, { x: WICK.x + 4.5, z: WICK.z + 3.5 }, { name: 'wickGranary' })
	for (let i = 0; i < 6; i++) {
		const inByre = i >= 4
		place(map, UNIT.civilian, PLAYER, inByre ? { x: WICK.x - 6.5 + (i - 4) * 1.2, z: WICK.z + 0.5 } : { x: WICK.x - 1.5 + i, z: WICK.z - 2 }, {
			name: `wick${String(i + 1).padStart(2, '0')}`
		})
	}

	// ---- the people: Tomas and the Kinsmen at the hall, Sera with them, Edrin at the Wick farm with his bag
	place(map, UNIT.tomas, PLAYER, { x: 56, z: 61 }, { name: 'tomas', level: 3 })
	place(map, UNIT.sera, PLAYER, { x: 54, z: 60 }, { name: 'sera', level: 3 })
	place(map, UNIT.edrin, PLAYER, { x: WICK.x + 1, z: WICK.z - 4 }, { name: 'edrin', level: 5 })
	for (let i = 0; i < 50; i++) place(map, UNIT.kinsman, PLAYER, { x: 50 + (i % 10) * 1.1, z: 58 - Math.floor(i / 10) * 1.1 - 1 })

	// ---- what the rules watch
	region(map, 'wickFarm', circle(WICK.x, WICK.z + 1, 10))
	region(map, 'atHall', circle(58, 64, 9))
	region(map, 'meadow', rect(DYKE_X + 2, 2, SIZE - 2, SIZE - 2))
	region(map, 'dyke', rect(DITCH[0], 4, DYKE_X + 1, 120))
	region(map, 'fields', rect(8, 18, 48, 56))
	region(map, 'chase', rect(96, 40, 126, 90))
	point(map, 'brannoc', { x: 112, z: 70 }, Math.PI)
	point(map, 'ridersNorth', { x: 104, z: 108 }, Math.PI)
	point(map, 'ridersEast', { x: 120, z: 64 }, Math.PI)
	point(map, 'ridersSouth', { x: 104, z: 22 }, Math.PI)
	point(map, 'archers', { x: 84, z: 76 }, Math.PI)
	point(map, 'dawn', { x: 127, z: 60 })
	point(map, 'horses', { x: 48, z: 66 })
	point(map, 'cade', { x: 116, z: 58 })
	camera(map, 'hall', { x: 58, z: 60, distance: 22, yaw: 0.3, pitch: 0.6 })
	camera(map, 'wick', { x: WICK.x, z: WICK.z, distance: 18, yaw: -0.3, pitch: 0.55 })
	camera(map, 'meadow', { x: 96, z: 66, distance: 30, yaw: -1.4, pitch: 0.45 })

	expectNames(map, MISSION_NAMES['b1-05-firstfire'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-05-firstfire'))
}
export default firstfire
