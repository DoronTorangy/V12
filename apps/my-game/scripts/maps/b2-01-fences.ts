/**
 * II.1 Fences, `b2-01-fences`, 160×128, Year 3 (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): the Reach at two
 * hundred fields behind the great dyke, the Compact's line north to south across the meadow at the fields' eastern edge
 * (the sheet's `compactLine`), fenced along its length but for its gaps (`fence01..10`), the Year 3 mud between the dyke
 * and the sea inside it (`flatsIn`) and the new land past it by the shore (`newLand`); the stream and its ford with the
 * Compact's tithe-stone; Harrow's summer kraal up the meadow, the herds on it; Redhand's camp at the moors' edge.
 *
 * A window on the Lowmarch's sheet (`design/lowmarch.md`): the land is the sheet's, the mission's things are put on it
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, ENEMY, PLAYER, UNIT } from '../../src/ids'
import {
	band,
	camera,
	circle,
	dressAll,
	drawSheet,
	expectNames,
	frame,
	fresh,
	life,
	type MapScript,
	paint,
	path,
	place,
	point,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'
import { camp, fields, greatDyke, kraal, reach } from './places'

const WINDOW = windowOf('b2-01-fences')
/** The hummock (the sheet's), the great dyke's row, the Year 3 shore's, the line's x down its southern half */
const HEARTH = { x: 44, z: 84 }
const DYKE = 18
const SHORE = 8
const LINE = [
	{ x: 96, z: 2 },
	{ x: 96, z: 64 },
	{ x: 92, z: 124 },
	{ x: 91.5, z: 127 }
]
/** The line's x at a row */
const lineAt = (z: number) => (z <= 64 ? 96 : 96 - ((z - 64) / 60) * 4)
/** The gaps in the fence the herds come through, by row */
const GAPS = [28, 38, 48, 58, 68, 78, 88, 98, 108, 118]
const KRAAL = { x: 134, z: 112 }
const REDHAND = { x: 150, z: 36 }
const FORD = { x: 105, z: 72 }

const fences: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'Fences',
		description: 'Year 3: two hundred fields behind the great dyke, the Compact’s line across the meadow, Harrow’s herds on the other side of it.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: HEARTH },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 3, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'reach-noon'
	})
	drawSheet(map, WINDOW)

	// ---- the Reach: its settlement on the hummock, two hundred fields to the line, the great dyke, the new mud below it
	const keep = (x: number, z: number) => Math.hypot(x - HEARTH.x, z - HEARTH.z) < 15
	fields(map, { x0: 14, z0: DYKE + 3, x1: 90, z1: 104 }, 200, PLAYER, HEARTH, keep)
	for (const z of [40, 60, 80, 100]) paint(map, rect(14, z, 90, z + 1), 'track')
	paint(
		map,
		band(
			[
				{ x: HEARTH.x, z: HEARTH.z - 12 },
				{ x: HEARTH.x, z: DYKE + 2 }
			],
			2
		),
		'track'
	)
	reach(map, HEARTH, { owner: PLAYER, year: 3, houses: 12 })
	greatDyke(map, DYKE, 10, 96, PLAYER)
	paint(map, rect(10, SHORE + 1, 96, DYKE - 1), 'saltMud')
	water(map, rect(10, SHORE + 1, 96, DYKE - 1), 0)
	paint(map, rect(98, SHORE + 1, 150, 30), 'saltMud')
	water(map, rect(98, SHORE + 1, 150, 30), 0)

	// ---- the Compact's line: a lime line north to south, fenced but for its gaps
	path(map, 'line', LINE, 1)
	for (let z = DYKE + 2; z < 126; z++) {
		if (GAPS.some((gap) => Math.abs(z - gap) <= 1)) continue
		place(map, UNIT.fence, PLAYER, { x: Math.floor(lineAt(z)) + 0.5, z: z + 0.5 })
	}
	GAPS.forEach((gap, i) =>
		region(map, `fence${String(i + 1).padStart(2, '0')}`, rect(Math.floor(lineAt(gap)) - 1, gap - 1.5, Math.floor(lineAt(gap)) + 2, gap + 1.5))
	)

	// ---- the stream down the meadow, shallow at summer's end: the herds wade it anywhere; its ford gravelled, the
	// Compact's stone on Harrow's bank, the steward by it
	water(
		map,
		band(
			[
				{ x: 106, z: 128 },
				{ x: 104, z: 84 },
				{ x: 105, z: 44 },
				{ x: 104, z: 0 }
			],
			6
		),
		1
	)
	paint(map, rect(FORD.x - 4, FORD.z - 2, FORD.x + 4, FORD.z + 2), 'scree')
	water(map, rect(FORD.x - 4, FORD.z - 2, FORD.x + 4, FORD.z + 2), 1)
	place(map, UNIT.compactStone, PLAYER, { x: FORD.x + 7, z: FORD.z + 1 }, { name: 'stoneMarker' })
	point(map, 'ford', FORD)
	point(map, 'stone', { x: FORD.x + 7, z: FORD.z - 2 })
	place(map, UNIT.steward, ALLY, { x: FORD.x + 9, z: FORD.z - 1 }, { name: 'steward' })

	// ---- Harrow's summer kraal up the meadow, Tarin there; the herds and their herders on the meadow
	kraal(map, KRAAL, { radius: 9, owner: ALLY, gate: Math.PI * 1.15, huts: 7, fire: 'kraalFire' })
	place(map, UNIT.tarin, ALLY, { x: KRAAL.x - 2, z: KRAAL.z - 2 }, { name: 'tarin', level: 5 })
	place(map, UNIT.ysolt, ALLY, { x: KRAAL.x + 3, z: KRAAL.z - 3 }, { name: 'ysolt' })
	for (let i = 0; i < 8; i++) place(map, UNIT.herder, ALLY, { x: 112 + (i % 4) * 9, z: 40 + Math.floor(i / 4) * 30 })
	for (let i = 0; i < 60; i++) place(map, UNIT.cow, ALLY, { x: 108 + (i % 10) * 3.4, z: 34 + Math.floor(i / 10) * 9 + (i % 3) })

	// ---- Redhand's camp at the moors' edge: tents round a fire, the boy among them
	camp(map, REDHAND, ENEMY, 7, 'redhandFire')
	place(map, UNIT.fenn, ENEMY, { x: REDHAND.x - 3, z: REDHAND.z + 2 }, { name: 'fenn' })
	for (let i = 0; i < 6; i++) place(map, UNIT.spearman, ENEMY, { x: REDHAND.x - 6 + (i % 3) * 3, z: REDHAND.z - 8 + Math.floor(i / 3) * 2 })
	for (let i = 0; i < 20; i++) place(map, UNIT.cow, ENEMY, { x: REDHAND.x - 10 + (i % 5) * 2.4, z: REDHAND.z + 8 + Math.floor(i / 5) * 2.2 })

	// ---- the Reach's people
	place(map, UNIT.edrin, PLAYER, { x: HEARTH.x + 4, z: HEARTH.z - 5 }, { name: 'edrin', level: 8 })
	place(map, UNIT.anneth, PLAYER, { x: HEARTH.x - 4, z: HEARTH.z - 5 }, { name: 'anneth', level: 7 })
	place(map, UNIT.tomas, PLAYER, { x: HEARTH.x + 8, z: HEARTH.z - 9 }, { name: 'tomas', level: 6 })
	place(map, UNIT.sera, PLAYER, { x: HEARTH.x - 8, z: HEARTH.z - 9 }, { name: 'sera', level: 7 })
	for (let i = 0; i < 60; i++) place(map, i % 2 ? UNIT.kinswoman : UNIT.kinsman, PLAYER, { x: 18 + (i % 15) * 4.8, z: 26 + Math.floor(i / 15) * 13 })
	for (let i = 0; i < 10; i++) place(map, UNIT.dredger, PLAYER, { x: 20 + i * 6, z: DYKE + 3 })
	for (let i = 0; i < 20; i++) place(map, UNIT.warden, PLAYER, { x: 84 + (i % 4) * 1.6, z: 50 + Math.floor(i / 4) * 2.2 })

	// ---- what the rules watch
	region(map, 'flatsIn', rect(10, SHORE + 1, 96, DYKE - 1))
	region(map, 'newLand', rect(98, SHORE + 1, 150, 30))
	region(map, 'kraal', circle(KRAAL.x, KRAAL.z, 10))
	region(map, 'redhandTents', circle(REDHAND.x, REDHAND.z, 10))
	region(map, 'meadow', rect(100, 30, 156, 104))
	point(map, 'redhandCamp', REDHAND)
	point(map, 'fennStart', { x: 118, z: 88 })
	point(map, 'watchman', { x: Math.floor(lineAt(88)) - 3, z: 88 })
	point(map, 'kraalGate', { x: KRAAL.x - 5, z: KRAAL.z - 2 })
	camera(map, 'reach', { x: HEARTH.x, z: HEARTH.z - 10, distance: 34, yaw: 0.3, pitch: 0.8 })
	camera(map, 'line', { x: 96, z: 70, distance: 30, yaw: -0.5, pitch: 0.6 })
	camera(map, 'kraal', { x: KRAAL.x, z: KRAAL.z, distance: 24, yaw: 0.4, pitch: 0.6 })

	// the day runs from six in the morning: night falls at minute seventeen, the shot is at two in the morning
	map.day = { start: 6 }
	expectNames(map, MISSION_NAMES['b2-01-fences'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default fences
