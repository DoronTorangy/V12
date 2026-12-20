/**
 * II.3 The Third Ship, `b2-03-thirdship`, 128×128, Year 5 (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): the
 * sea south of the hummock, off the Reach's new quay. The land along the top to the Year 5 shore (the sheet's, row 80);
 * Sera's quay half-built out into the water with Anneth's tower at its end and Halvan's chair; the open sea below, deep,
 * where Cassandrel's galleys keep their loops (`galley1..3`, Vey's own); the Spire's shoals east of the quay, lower now,
 * more rock than water, the shallows round them a galley draws too much for (`shallows`) and the channel the Resolve
 * can take through them at Anneth's reading (`channel`); the rock the Ivory will run onto (`ivoryRock`); fog banks drifting
 * on the water (`fogBanks`); the Resolve's place at the map's foot (`resolve`)
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, ENEMY, LAYER, PLAYER, UNIT } from '../../src/ids'
import {
	band,
	camera,
	cells,
	circle,
	dress,
	dressAll,
	drawSheet,
	expectNames,
	frame,
	fresh,
	life,
	type MapScript,
	noise,
	paint,
	path,
	place,
	point,
	raise,
	rect,
	region,
	sky,
	water
} from './lib'
import { windowOf } from './lowmarch'

const WINDOW = windowOf('b2-03-thirdship')
const SHORE = 80
const QUAY = { x: 48, z: 68 }
/** The channel through the shoals, from the open sea to the quay's end */
const CHANNEL = [
	{ x: 64, z: 2 },
	{ x: 70, z: 20 },
	{ x: 80, z: 36 },
	{ x: 76, z: 50 },
	{ x: 62, z: 60 },
	{ x: 50, z: 66 }
]
/** The galleys' loops in the deep water, and Vey's */
const LOOPS: Record<string, { x: number; z: number }[]> = {
	galley1Loop: [
		{ x: 18, z: 22 },
		{ x: 38, z: 50 },
		{ x: 22, z: 60 },
		{ x: 10, z: 36 }
	],
	galley2Loop: [
		{ x: 40, z: 10 },
		{ x: 96, z: 12 },
		{ x: 90, z: 26 },
		{ x: 46, z: 26 }
	],
	galley3Loop: [
		{ x: 106, z: 10 },
		{ x: 122, z: 22 },
		{ x: 118, z: 40 },
		{ x: 100, z: 28 }
	],
	veyLoop: [
		{ x: 30, z: 40 },
		{ x: 56, z: 38 },
		{ x: 52, z: 18 },
		{ x: 28, z: 18 }
	]
}
const IVORY_ROCK = { x: 100, z: 58 }

const thirdship: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Third Ship',
		description: 'Year 5: the Resolve with two hundred of the Culling’s last, the Queen’s galleys across the way in, fog on the water.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: QUAY.x, z: SHORE + 6 } },
			{ id: ENEMY, name: 'Cassandrel', team: 2, color: [0.2, 0.45, 0.32], controller: 'computer' },
			{ id: ALLY, name: 'The Resolve', team: 1, color: [0.5, 0.52, 0.56], controller: 'computer' }
		]
	})
	drawSheet(map, WINDOW)
	sky(map, 'reach-dawn', { fog: { start: 30, end: 140, color: [0.72, 0.74, 0.76] }, mist: { ground: { base: 0, top: 2.2, density: 0.45 } } })

	// ---- the sea: deep below the shoals, the shoals' rocks out of it, the shallows round them and the channel through
	water(map, rect(0, 0, WINDOW.width, SHORE - 1), 2)
	const rough = noise(53, 5)
	const shoals = circle(88, 60, 26)
	water(map, shoals, 1)
	for (let z = 36; z < SHORE - 2; z++)
		for (let x = 62; x < 120; x++) {
			if (Math.hypot(x - 88, z - 60) > 24 || rough(x, z) < 0.68) continue
			water(map, rect(x, z, x + 1, z + 1), 0)
			paint(map, rect(x, z, x + 1, z + 1), 'scree')
		}
	water(map, band(CHANNEL, 7), 1)
	path(map, 'channel', CHANNEL, 7)
	cells(map, LAYER.channel, band(CHANNEL, 9))
	cells(map, LAYER.shallows, shoals)
	cells(map, LAYER.shallows, band(CHANNEL.slice(2), 9))
	// the Ivory's rock, standing out of the shallows
	water(map, circle(IVORY_ROCK.x, IVORY_ROCK.z, 3), 0)
	paint(map, circle(IVORY_ROCK.x, IVORY_ROCK.z, 3), 'scree')
	raise(map, circle(IVORY_ROCK.x, IVORY_ROCK.z, 2.5), (_x, _z, was) => was + 0.6)

	// ---- the shore and the quay: the beach, the pier out into the water, the tower at its end
	paint(map, rect(0, SHORE - 1, WINDOW.width, SHORE + 3), 'sand')
	paint(map, rect(QUAY.x - 2, QUAY.z + 2, QUAY.x + 2, SHORE + 2), 'cobble')
	water(map, rect(QUAY.x - 2, QUAY.z + 2, QUAY.x + 2, SHORE + 2), 0)
	place(map, UNIT.quay, PLAYER, { x: QUAY.x, z: SHORE - 2 }, { name: 'quayPier' })
	place(map, UNIT.quayTower, PLAYER, { x: QUAY.x - 3, z: QUAY.z + 5 }, { name: 'tower' })
	place(map, UNIT.halvan, PLAYER, { x: QUAY.x + 1, z: QUAY.z + 4 }, { name: 'halvan' })
	for (const [x, z] of [
		[QUAY.x + 5, SHORE - 4],
		[QUAY.x - 6, SHORE - 3],
		[QUAY.x + 9, SHORE - 5],
		[QUAY.x - 10, SHORE - 5],
		[QUAY.x + 13, SHORE - 4],
		[QUAY.x - 14, SHORE - 4]
	])
		place(map, UNIT.rowboat, PLAYER, { x, z }, { facing: Math.PI })
	paint(map, rect(0, SHORE + 3, WINDOW.width, WINDOW.depth), 'field')
	for (const [x, z] of [
		[30, 96],
		[38, 104],
		[62, 98],
		[70, 108],
		[22, 110]
	])
		place(map, UNIT.house, PLAYER, { x, z })

	// ---- the Reach's people on the shore
	place(map, UNIT.anneth, PLAYER, { x: QUAY.x - 4, z: QUAY.z + 8 }, { name: 'anneth', level: 9 })
	place(map, UNIT.edrin, PLAYER, { x: QUAY.x + 3, z: SHORE + 4 }, { name: 'edrin', level: 10 })
	place(map, UNIT.sera, PLAYER, { x: QUAY.x - 3, z: SHORE + 5 }, { name: 'sera', level: 8 })
	place(map, UNIT.tomas, PLAYER, { x: QUAY.x + 7, z: SHORE + 6 }, { name: 'tomas', level: 7 })
	for (let i = 0; i < 12; i++) place(map, UNIT.kinsman, PLAYER, { x: QUAY.x - 10 + (i % 6) * 3.5, z: SHORE + 8 + Math.floor(i / 6) * 3 })

	// ---- the Queen's galleys on their loops, Vey's, the Ivory; the Resolve at the map's foot
	for (const [i, name] of ['galley1Loop', 'galley2Loop', 'galley3Loop'].entries())
		place(map, UNIT.galley, ENEMY, LOOPS[name][0], { name: `galley${i + 1}` })
	place(map, UNIT.vey, ENEMY, LOOPS.veyLoop[0], { name: 'vey' })
	place(map, UNIT.galley, ENEMY, { x: 118, z: 70 }, { name: 'ivory' })
	for (const [name, points] of Object.entries(LOOPS)) path(map, name, points, 2)

	// ---- what the rules watch
	point(map, 'resolve', CHANNEL[0])
	point(map, 'quay', QUAY)
	point(map, 'quayLanding', { x: QUAY.x, z: SHORE + 6 })
	point(map, 'ivoryRock', IVORY_ROCK)
	region(map, 'shoals', circle(88, 60, 20))
	region(map, 'fogBanks', rect(10, 10, 118, 56))
	camera(map, 'quay', { x: QUAY.x, z: QUAY.z, distance: 24, yaw: 3.0, pitch: 0.5 })
	camera(map, 'sea', { x: 64, z: 34, distance: 60, yaw: 0, pitch: 0.95 })

	expectNames(map, MISSION_NAMES['b2-03-thirdship'] ?? [])
	// the shore's strip of the Reach, dressed thick: thorn windbreaks by the houses, the beach's driftwood
	dress(map, rect(0, SHORE - 1, WINDOW.width, WINDOW.depth), 'reach', { density: 1.6 })
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default thirdship
