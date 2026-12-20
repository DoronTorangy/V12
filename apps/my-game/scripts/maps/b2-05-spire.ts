/**
 * II.5 The Spire, `b2-05-spire`, 128×160, Year 6 (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): Caer
 * Aldermere's spire clear of the water for good, a tower and its lower halls in a shallow lagoon at the Year 6 shore (the
 * sheet's `spireShoal`), a causeway the Ebb left to each side of it: the Reach's from the west (`causewayW`), the
 * meadow's from the east (`causewayE`). Inside, cut out of the tower's stone: the west hall with the healers' tower of
 * I.4 above it (`healersTower`), the east hall, the iron's hall between them (`iron`, the cold shaft); south of them the
 * drowned throne-hall (`throneHall`), sealed from the iron's hall by an iron door (`ironDoor`), reached by the glyph door
 * from the west hall (`glyphDoor`: the library's book opens it) or the long way from the east hall through the flooded
 * deep hall (`deepHall`), which Sera's Pump at its site (`pumpSite`) drains. Alcoves in the halls' corners where the
 * agents hide; their way out to the lagoon (`agentsExit`)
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
	level,
	life,
	type MapScript,
	paint,
	place,
	point,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'

const WINDOW = windowOf('b2-05-spire')
const SPIRE = { x: 64, z: 76 }
/** The tower's stone, and the rooms cut out of it, each a level-0 floor */
const TOWER = rect(40, 50, 90, 106)
const ROOMS = {
	doorW: rect(40, 74, 50, 80),
	westHall: rect(50, 66, 60, 90),
	healersTower: rect(46, 90, 60, 104),
	ironHall: rect(60, 72, 70, 82),
	eastHall: rect(70, 66, 80, 90),
	doorE: rect(80, 74, 90, 80),
	throneHall: rect(48, 52, 66, 64),
	deepHall: rect(66, 52, 86, 62),
	longWay: rect(76, 62, 80, 66)
}

const spire: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Spire',
		description: 'Year 6: the spire of Caer Aldermere clear of the water, two parties on its causeways, Cassandrel already inside.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 18, z: 78 } },
			{ id: ENEMY, name: 'Cassandrel', team: 2, color: [0.2, 0.45, 0.32], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 3, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'reach-dawn'
	})
	drawSheet(map, WINDOW)

	// ---- the lagoon round the spire, shallow; the causeways the Ebb left, west and east
	water(map, circle(SPIRE.x, SPIRE.z, 40), 1)
	paint(map, circle(SPIRE.x, SPIRE.z, 40), 'sand')
	const causewayW = [
		{ x: 6, z: 82 },
		{ x: 24, z: 80 },
		{ x: 40, z: 77 }
	]
	const causewayE = [
		{ x: 90, z: 77 },
		{ x: 106, z: 80 },
		{ x: 124, z: 84 }
	]
	for (const way of [causewayW, causewayE]) {
		water(map, band(way, 5), 0)
		paint(map, band(way, 5), 'scree')
	}

	// ---- the tower: its stone a cliff over everything, the halls cut down out of it
	water(map, TOWER, 0)
	level(map, TOWER, 1)
	paint(map, TOWER, 'torStone')
	for (const room of Object.values(ROOMS)) {
		level(map, room, 0)
		paint(map, room, 'marble')
	}
	paint(map, ROOMS.healersTower, 'cobble')
	// the drowned throne-hall and the deep hall: the water stands in them (the mission keeps it there)
	paint(map, ROOMS.throneHall, 'dykeStone')
	paint(map, ROOMS.deepHall, 'dykeStone')
	// the doors: the iron one between the iron's hall and the throne-hall, the glyph door from the west hall
	level(map, rect(62, 64, 66, 72), 0)
	paint(map, rect(62, 64, 66, 72), 'marble')
	place(map, UNIT.door, 0, { x: 64.5, z: 66.5 }, { name: 'ironDoor' })
	place(map, UNIT.door, 0, { x: 54.5, z: 64.5 }, { name: 'glyphDoor' })
	level(map, rect(52, 63, 57, 67), 0)
	paint(map, rect(52, 63, 57, 67), 'marble')

	// ---- the drowned king's chair in the throne-hall; the iron in its hall
	place(map, UNIT.drownedTable, 0, { x: 56.5, z: 56 }, { name: 'throne' })

	// ---- the Reach's party on the west causeway; Harrow's on the east
	place(map, UNIT.edrin, PLAYER, { x: 18, z: 80 }, { name: 'edrin', level: 11 })
	place(map, UNIT.sera, PLAYER, { x: 16, z: 82 }, { name: 'sera', level: 8 })
	place(map, UNIT.anneth, PLAYER, { x: 16, z: 78 }, { name: 'anneth', level: 10 })
	for (let i = 0; i < 10; i++) place(map, UNIT.warden, PLAYER, { x: 6 + (i % 5) * 2, z: 79 + Math.floor(i / 5) * 2.4 })
	place(map, UNIT.tarin, ALLY, { x: 112, z: 82 }, { name: 'tarin', level: 6 })
	place(map, UNIT.ysolt, ALLY, { x: 114, z: 84 }, { name: 'ysolt' })
	for (let i = 0; i < 10; i++) place(map, UNIT.spearman, ALLY, { x: 116 + (i % 5) * 2, z: 80 + Math.floor(i / 5) * 2.4 })

	// ---- what the rules watch
	for (const [name, room] of Object.entries(ROOMS)) region(map, name, room)
	region(map, 'spire', TOWER)
	region(map, 'pumpSite', rect(76, 62, 80, 66))
	region(map, 'lagoon', circle(SPIRE.x, SPIRE.z, 40))
	point(map, 'causewayW', causewayW[1])
	point(map, 'causewayE', causewayE[1])
	point(map, 'iron', { x: 65, z: 77 })
	point(map, 'eastHallMiddle', { x: 75, z: 78 })
	point(map, 'westHallMiddle', { x: 55, z: 78 })
	point(map, 'agentsExit', { x: 85, z: 56 })
	for (const [i, [x, z]] of [
		[51.5, 88.5],
		[58.5, 67.5],
		[71.5, 88.5],
		[78.5, 67.5],
		[48, 101],
		[84, 54]
	].entries())
		point(map, `alcove${i + 1}`, { x, z })
	camera(map, 'causeway', { x: 30, z: 79, distance: 26, yaw: -1.4, pitch: 0.45 })
	camera(map, 'spire', { x: 64, z: 76, distance: 50, yaw: 0, pitch: 0.95 })

	expectNames(map, MISSION_NAMES['b2-05-spire'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default spire
