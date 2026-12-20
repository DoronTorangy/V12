/**
 * I.1 The First Ship, `b1-01-firstship`, 128×96 (`campaign.md` Part 4): the Sundered Sea off the Caul's mouth in a
 * night storm. The bar in the south where the _Patience_ struck, with the twenty boats in the water beside it; the
 * Spire's shoals between the bar and the shore, drowned towers just under the surface (`shoalA`–`F`: water at high
 * tide, rock at low, turned in order as the sea goes out); the channel the boats take between them; the salt flats of the
 * Reach along the north shore where the boats land (`flats`), and the dunes north-east with the riders' torches along
 * them (`dunes`), where a boat that lands is stood round.
 *
 * North is the top of the map (z grows up it). The boats start by the bar, where the first camera looks
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ENEMY, PLAYER, UNIT } from '../../src/ids'
import {
	camera,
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
	shoreOf,
	sky,
	water
} from './lib'
import { windowOf } from './lowmarch'

const WIDTH = 128
const DEPTH = 96
/** Where the sea meets the flats: Year 0's low water (`design/shore.md`) */
const SHORE = shoreOf('b1-01-firstship').low
/** Where the dunes start, east along the shore */
const DUNES_WEST = 92

/** The drowned towers just under the sea, between the bar and the shore: each a shoal of the tide */
const SHOALS: [string, number, number, number, number][] = [
	['shoalA', 28, 22, 46, 30],
	['shoalB', 76, 22, 94, 31],
	['shoalC', 34, 36, 52, 44],
	['shoalD', 80, 37, 98, 46],
	['shoalE', 38, 50, 56, 57],
	['shoalF', 72, 49, 88, 58]
]

/** The way the sea leaves open between the shoals: the bar to the flats */
const CHANNEL = [
	{ x: 64, z: 18 },
	{ x: 60, z: 28 },
	{ x: 66, z: 36 },
	{ x: 64, z: 47 },
	{ x: 62, z: 56 },
	{ x: 64, z: 64 }
]

const firstship: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The First Ship',
		description:
			'Year 0, night: the boats go in from the Patience on the bar, over the Spire’s shoals, to the flats of the Reach. The riders watch from the dunes.',
		width: WIDTH,
		depth: DEPTH,
		height: 1.2,
		tile: 'saltMud',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 44, z: 8 } },
			{ id: ENEMY, name: 'The riders', team: 2, color: [0.6, 0.3, 0.18], controller: 'computer' }
		]
	})
	sky(map, 'reach-storm')

	// ---- the sea, from the bar to the shore
	raise(map, rect(0, 0, WIDTH, SHORE), 0.4)
	water(map, rect(0, 0, WIDTH, SHORE), 2)
	water(map, rect(0, SHORE - 3, WIDTH, SHORE), 1)
	paint(map, rect(0, 0, WIDTH, SHORE), 'sand')

	// ---- the bar: a long low spit of sand out of the sea, the ship on it
	const bar = polygon([
		{ x: 22, z: 6 },
		{ x: 60, z: 4 },
		{ x: 104, z: 7 },
		{ x: 100, z: 11 },
		{ x: 62, z: 10 },
		{ x: 26, z: 11 }
	])
	water(map, bar, 0)
	raise(map, bar, 1.1)
	paint(map, bar, 'sand')

	// ---- the shoals: under the water, a tower's roof of rock each
	for (const [name, x0, z0, x1, z1] of SHOALS) {
		paint(map, rect(x0, z0, x1, z1), 'torStone')
		region(map, name, rect(x0, z0, x1, z1))
	}

	// ---- the land: the flats along the shore, the dunes north-east, the turf beyond
	const rough = noise(11, 8)
	raise(map, rect(0, SHORE, WIDTH, DEPTH), (x, z) => 1 + (z - SHORE) * 0.02 + (rough(x, z) - 0.5) * 0.3)
	paint(map, rect(0, SHORE, WIDTH, SHORE + 12), 'saltMud')
	paintWhere(map, rect(0, SHORE + 4, WIDTH, SHORE + 14), 'saltCrust', (x, z) => rough(x * 2, z * 2) > 0.6)
	paint(map, rect(0, SHORE + 12, WIDTH, DEPTH), 'meadow')
	paintWhere(map, rect(0, SHORE + 16, WIDTH, DEPTH), 'hillTurf', (x, z) => rough(x, z) > 0.55)
	const dunes = rect(DUNES_WEST, SHORE, WIDTH, DEPTH)
	paint(map, dunes, 'sand')
	raise(map, dunes, (x, z, was) => was + 1.2 + Math.sin(x * 0.4) * 0.5 + (rough(x * 1.5, z * 1.5) - 0.5) * 0.8)

	// ---- the regions the rules watch
	region(map, 'flats', rect(6, SHORE - 4, DUNES_WEST - 2, SHORE + 8))
	region(map, 'dunes', rect(DUNES_WEST, SHORE - 4, WIDTH - 2, SHORE + 8))
	region(map, 'bar', bar)

	// ---- the points and the path
	path(map, 'channel', CHANNEL, 6)
	point(map, 'rider', { x: 108, z: 82 }, Math.PI)
	for (let i = 0; i < 8; i++) point(map, `torch${String(i + 1).padStart(2, '0')}`, { x: DUNES_WEST + 3 + i * 4, z: 78 + (i % 2) * 2 }, Math.PI)
	point(map, 'landing', { x: 50, z: 70 })
	camera(map, 'start', { x: 64, z: 14, distance: 30, yaw: 0, pitch: 0.85 })
	camera(map, 'deck', { x: 60, z: 8, distance: 12, yaw: 0.4, pitch: 0.45 })
	camera(map, 'dunes', { x: 108, z: 76, distance: 24, yaw: -0.6, pitch: 0.5 })
	camera(map, 'shore', { x: 50, z: 70, distance: 26, yaw: 0.2, pitch: 0.6 })

	// ---- the ship on the bar, the boats in the water beside it, the heroes on the bar to go down into theirs
	place(map, UNIT.patienceWreck, 0, { x: 62, z: 8 }, { name: 'patience' })
	const named = ['edrinBoat', 'annethBoat', 'tomasBoat']
	for (let i = 0; i < 20; i++) {
		const row = Math.floor(i / 10)
		const x = 36 + (i % 10) * 6 + row * 3
		const z = 15 + row * 4
		const name = i < 3 ? named[i] : `boat${String(i - 2).padStart(2, '0')}`
		place(map, UNIT.rowboat, PLAYER, { x, z }, { name, facing: 0 })
	}
	place(map, UNIT.edrin, PLAYER, { x: 52, z: 9 }, { name: 'edrin', level: 1 })
	place(map, UNIT.anneth, PLAYER, { x: 56, z: 9 }, { name: 'anneth', level: 1 })
	place(map, UNIT.tomas, PLAYER, { x: 68, z: 9 }, { name: 'tomas', level: 1 })
	place(map, UNIT.halvan, PLAYER, { x: 54, z: 8 }, { name: 'halvan' })
	place(map, UNIT.sera, PLAYER, { x: 70, z: 8 }, { name: 'sera' })

	expectNames(map, MISSION_NAMES['b1-01-firstship'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-01-firstship'))
}
export default firstship
