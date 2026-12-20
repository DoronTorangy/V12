/**
 * II.7 Harvest, `b2-07-harvest`, 160×160, Year 8, late summer (`campaign.md` Part 4, Book II; `book-two.md` §4, §10):
 * Hollin's Reach at its height, the whole of it from the quay to the moor's edge. The hummock (the sheet's) with the
 * Hearth-hall, its bell tower, the school and the hospital, the Granary; four hundred fields to the great dyke (the
 * sheet's) and past it on the Ebb's new ground; Sera's mill on the Caul; the quay in its basin at the shore; the
 * Compact's line and Harrow's herds on the meadow past it; the moor's edge along the whole east, where the riders come
 * from (`moorEdge`, `riders1..6`); Tarin's way in from the north-east (`tarinRiders`)
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, ENEMY, PLAYER, UNIT } from '../../src/ids'
import { camera, dressAll, drawSheet, expectNames, frame, fresh, life, type MapScript, paint, path, place, point, rect, region, water } from './lib'
import { windowOf } from './lowmarch'
import { fields, greatDyke, reach } from './places'

const WINDOW = windowOf('b2-07-harvest')
const HEARTH = { x: 38, z: 100 }
const DYKE = 34
const QUAY = { x: 42, z: 8 }

const harvest: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'Harvest',
		description: 'Year 8, late summer: four hundred fields, the bell tower finished, the moor’s edge beyond the eastern fields.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: HEARTH },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 1, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'reach-noon'
	})
	drawSheet(map, WINDOW)

	// ---- the fields: four hundred, from under the hummock to the dyke and past it on the new ground
	const keep = (x: number, z: number) => Math.hypot(x - HEARTH.x, z - HEARTH.z) < 18 || (x > 28 && x < 56 && z < 20)
	fields(map, { x0: 8, z0: DYKE + 3, x1: 86, z1: 128 }, 300, PLAYER, HEARTH, keep)
	fields(map, { x0: 8, z0: 14, x1: 86, z1: DYKE - 2 }, 100, PLAYER, { x: 46, z: 24 }, keep)
	greatDyke(map, DYKE, 6, 100, PLAYER)

	// ---- the Reach on its hummock: the hall and its bell tower, the school, the hospital, the Granary, the houses
	reach(map, HEARTH, { owner: PLAYER, year: 8, houses: 16 })
	place(map, UNIT.mill, PLAYER, { x: 12.5, z: 72.5 }, { name: 'mill' })
	place(map, UNIT.house, PLAYER, { x: 22, z: 120 })
	place(map, UNIT.house, PLAYER, { x: 60, z: 118 })

	// ---- the quay in its basin at the shore, the tower at its end; a ship of the Return at it
	water(map, rect(28, 0, 58, 14), 1)
	paint(map, rect(28, 0, 58, 14), 'sand')
	paint(map, rect(QUAY.x - 2, QUAY.z, QUAY.x + 2, 16), 'cobble')
	water(map, rect(QUAY.x - 2, QUAY.z, QUAY.x + 2, 16), 0)
	place(map, UNIT.quay, PLAYER, { x: QUAY.x, z: 12 }, { name: 'quayPier' })
	place(map, UNIT.quayTower, PLAYER, { x: QUAY.x - 3, z: QUAY.z + 1 })

	// ---- the meadow past the line, Harrow's herds on it; the market at its northern end
	path(
		map,
		'line',
		[
			{ x: 90, z: 20 },
			{ x: 90, z: 140 },
			{ x: 86, z: 160 }
		],
		1
	)
	for (let i = 0; i < 30; i++) place(map, UNIT.cow, ALLY, { x: 104 + (i % 6) * 6, z: 50 + Math.floor(i / 6) * 12 })
	for (let i = 0; i < 4; i++) place(map, UNIT.herder, ALLY, { x: 110 + i * 8, z: 60 + i * 10 })
	place(map, UNIT.market, ALLY, { x: 100, z: 146 })

	// ---- the people: Kinsmen in the fields, the people of the houses, the children at school
	for (let i = 0; i < 60; i++) place(map, i % 2 ? UNIT.kinswoman : UNIT.kinsman, PLAYER, { x: 12 + (i % 15) * 5, z: 40 + Math.floor(i / 15) * 18 })
	for (let i = 0; i < 12; i++) place(map, UNIT.civilian, PLAYER, { x: 14 + (i % 6) * 12, z: 52 + Math.floor(i / 6) * 40 })
	place(map, UNIT.anneth, PLAYER, { x: HEARTH.x + 3, z: HEARTH.z - 4 }, { name: 'anneth', level: 12 })
	place(map, UNIT.edrin, PLAYER, { x: HEARTH.x - 3, z: HEARTH.z - 4 }, { name: 'edrin', level: 13 })
	place(map, UNIT.tomas, PLAYER, { x: HEARTH.x - 9, z: HEARTH.z - 9 }, { name: 'tomas', level: 9 })
	place(map, UNIT.sera, PLAYER, { x: 16, z: 70 }, { name: 'sera', level: 10 })
	place(map, UNIT.child, PLAYER, { x: HEARTH.x + 1, z: HEARTH.z - 2 }, { name: 'lira' })
	place(map, UNIT.caddoc, PLAYER, { x: QUAY.x + 3, z: 18 }, { name: 'caddoc', level: 7 })
	for (let i = 0; i < 20; i++) place(map, UNIT.watchman, PLAYER, { x: QUAY.x - 8 + (i % 10) * 1.8, z: 20 + Math.floor(i / 10) * 1.8 })
	// Wren and Mael at the market: they come to the Hearth to buy bread
	place(map, UNIT.child, ALLY, { x: 98, z: 142 }, { name: 'wren' })
	place(map, UNIT.mael, ALLY, { x: 99, z: 141 }, { name: 'mael' })

	// ---- what the rules watch
	region(map, 'fields', rect(6, 14, 88, 130))
	region(map, 'dyke', rect(6, DYKE - 1, 100, DYKE + 2))
	region(map, 'moorEdge', rect(150, 8, 160, 152))
	region(map, 'quay', rect(28, 0, 58, 22))
	for (let i = 0; i < 6; i++) point(map, `riders${i + 1}`, { x: 156, z: 20 + i * 24 })
	point(map, 'brannoc', { x: 156, z: 84 })
	point(map, 'tarinRiders', { x: 150, z: 156 })
	point(map, 'ship', { x: QUAY.x + 6, z: 4 })
	point(map, 'quayLanding', { x: QUAY.x, z: 20 })
	point(map, 'riderAway', { x: 159, z: 80 })
	camera(map, 'bellTower', { x: HEARTH.x + 4, z: HEARTH.z + 8, distance: 40, yaw: 2.6, pitch: 0.45 })
	camera(map, 'moorEdge', { x: 140, z: 80, distance: 50, yaw: -1.6, pitch: 0.5 })

	// the day held still: the harvest by daylight, the riders at the next dawn (the mission turns the hour)
	map.day = { start: 7, still: true }
	expectNames(map, MISSION_NAMES['b2-07-harvest'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default harvest
