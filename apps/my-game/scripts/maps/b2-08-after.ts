/**
 * II.8 After, `b2-08-after`, 96×96, Year 8, the day after (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): the
 * hummock close (the sheet's), the circle of unburnt ground round the Hearth-hall exactly the size of its light, the hall
 * full of the hurt, the Granary a shell with Tomas at its door, the fields black all round, the Ascar road coming down
 * from the ridge in the north-west (`ascarRoad`, a rail) where the legion stands, the way to the quay south
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, CORVANE, PLAYER, UNIT } from '../../src/ids'
import {
	band,
	camera,
	circle,
	doodad,
	dressAll,
	drawSheet,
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
	placeEffect,
	point,
	rect,
	region
} from './lib'
import { windowOf } from './lowmarch'
import { reach } from './places'

const WINDOW = windowOf('b2-08-after')
const HEARTH = { x: 48, z: 48 }
/** The light's reach the morning after: the circle of unburnt ground */
const LIGHT = 20
const ROAD = [
	{ x: 0, z: 94 },
	{ x: 18, z: 82 },
	{ x: 34, z: 68 },
	{ x: 44, z: 56 }
]

const after: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'After',
		description: 'Year 8, the day after: the circle of unburnt ground, the hall full of the hurt, the fields black all round.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: HEARTH },
			{ id: CORVANE, name: 'Corvane', team: 4, color: [0.92, 0.9, 0.84], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 1, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'reach-dawn'
	})
	drawSheet(map, WINDOW)

	// ---- the black fields all round, and the circle the light kept
	const rough = noise(71, 4)
	paintWhere(map, rect(0, 0, WINDOW.width, WINDOW.depth), 'scree', (x, z) => Math.hypot(x - HEARTH.x, z - HEARTH.z) > LIGHT && rough(x, z) > 0.35)
	paintWhere(map, rect(0, 0, WINDOW.width, WINDOW.depth), 'stubble', (x, z) => Math.hypot(x - HEARTH.x, z - HEARTH.z) > LIGHT && rough(x, z) <= 0.35)
	paint(map, circle(HEARTH.x, HEARTH.z, LIGHT), 'meadow')
	paint(map, band(ROAD, 3), 'track')
	path(map, 'ascarRoad', ROAD, 3)
	// what the fire left in the fields: beams and rubble where barns and ricks stood, burnt hurdles, smoke still rising
	const remains = ['charredBeams', 'rubbleHeap', 'haystack', 'hurdles', 'barrels']
	for (let i = 0; i < 160; i++) {
		const turn = i * 2.39996
		const far = LIGHT + 3 + ((i * 7) % 30)
		const at = { x: HEARTH.x + Math.cos(turn) * far, z: HEARTH.z + Math.sin(turn) * far }
		if (at.x < 2 || at.z < 2 || at.x > WINDOW.width - 2 || at.z > WINDOW.depth - 2) continue
		if (map.water[Math.floor(at.z) * map.width + Math.floor(at.x)] !== 0) continue
		doodad(map, `doodads/${remains[i % remains.length]}.glb`, at, { yaw: turn, scale: 0.8 + (i % 4) * 0.15 })
		if (i % 12 === 0) placeEffect(map, 'smoke', at, { scale: 1.2 })
	}

	// ---- the Reach on its hummock: the hall standing, the Granary a shell, Tomas at its door
	const placed = reach(map, HEARTH, { owner: PLAYER, year: 8, houses: 8 })
	map.objects = map.objects.filter((each) => each.name !== 'granary')
	doodad(map, 'doodads/charredBeams.glb', placed.granary, { yaw: 0.3 })
	doodad(map, 'doodads/rubbleHeap.glb', { x: placed.granary.x + 1.5, z: placed.granary.z - 1 })
	place(map, UNIT.body, PLAYER, { x: placed.granary.x + 2, z: placed.granary.z - 3 }, { name: 'tomasBody' })

	// ---- the people: Anneth with the Ledger, Caddoc, the Reach's two other healers, the Kinsmen who knew the dead
	place(map, UNIT.anneth, PLAYER, { x: HEARTH.x + 3, z: HEARTH.z - 3 }, { name: 'anneth', level: 12 })
	place(map, UNIT.caddoc, PLAYER, { x: HEARTH.x - 4, z: HEARTH.z - 6 }, { name: 'caddoc', level: 8 })
	place(map, UNIT.surgeon, PLAYER, { x: HEARTH.x + 9, z: HEARTH.z + 1 })
	place(map, UNIT.surgeon, PLAYER, { x: HEARTH.x + 9, z: HEARTH.z + 4 })
	place(map, UNIT.kinsman, PLAYER, { x: HEARTH.x - 12, z: HEARTH.z + 8 }, { name: 'wick' })
	place(map, UNIT.kinswoman, PLAYER, { x: HEARTH.x - 6, z: HEARTH.z + 10 }, { name: 'teacher' })
	for (let i = 0; i < 16; i++)
		place(map, i % 2 ? UNIT.kinswoman : UNIT.kinsman, PLAYER, { x: HEARTH.x - 14 + (i % 8) * 4, z: HEARTH.z - 14 + Math.floor(i / 8) * 26 })
	for (let i = 0; i < 6; i++) place(map, UNIT.watchman, PLAYER, { x: HEARTH.x - 2 + (i % 3) * 2, z: HEARTH.z - 10 - Math.floor(i / 3) * 2 })

	// ---- what the rules watch
	region(map, 'circle', circle(HEARTH.x, HEARTH.z, LIGHT))
	region(map, 'hallFloor', circle(HEARTH.x + 8, HEARTH.z + 2, 8))
	region(map, 'burnt', circle(HEARTH.x, HEARTH.z, LIGHT + 22))
	region(map, 'legion', circle(30, 72, 6))
	point(map, 'ridge', ROAD[0])
	point(map, 'legionPoint', { x: 30, z: 72 })
	point(map, 'tarinRiders', { x: 92, z: 70 })
	point(map, 'quay', { x: 48, z: 2 })
	camera(map, 'circle', { x: HEARTH.x, z: HEARTH.z, distance: 46, yaw: 0, pitch: 0.95 })

	map.day = { start: 8, still: true }
	expectNames(map, MISSION_NAMES['b2-08-after'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default after
