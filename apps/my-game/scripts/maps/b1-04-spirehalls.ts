/**
 * I.4 Fever Tide, `b1-04-spirehalls`, 96×128 (`campaign.md` Part 4): the Spire's shoal at the year's lowest tide, and
 * the drowned upper halls of the healers' tower of Caer Aldermere, open to the air for an hour. A small dungeon: the
 * halls' walls are cliffs, the galleries the corridors between them. In by the door from the shoal (`entry`), up the
 * first gallery and a flooded stair (`stairA`) to the long gallery across (`gallery2`), a collapsed floor in it (`hole`),
 * at its west end a stair (`stairB`) up to the library, at its east end a stair (`stairC`) up to the hall of jars with the
 * healers' table; and from there the east gallery down (`gallery3`) to the way out (`exit`). The clock floods the
 * galleries and the stairs (`missions/b1/fever.ts`). Anneth stands outside on the shoal, by the boats.
 *
 * North is the top of the map (z grows up it)
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { PLAYER, UNIT } from '../../src/ids'
import {
	camera,
	camp,
	circle,
	dressAll,
	expectNames,
	frame,
	fresh,
	level,
	life,
	type MapScript,
	paint,
	place,
	point,
	raise,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'

const WIDTH = 96
const DEPTH = 128
/** The tower's walls round its halls */
const TOWER = rect(12, 34, 86, 106)

/** The rooms and corridors cut out of the tower's stone, each a level-0 floor */
const ROOMS = {
	gallery1: rect(44, 34, 52, 58),
	stairA: rect(44, 58, 52, 64),
	gallery2: rect(18, 64, 80, 72),
	stairB: rect(18, 72, 26, 80),
	library: rect(14, 80, 32, 96),
	stairC: rect(70, 72, 78, 80),
	hallOfJars: rect(60, 80, 84, 102),
	gallery3: rect(76, 34, 84, 80)
}

const spirehalls: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'Fever Tide',
		description:
			'Year 1, the year’s lowest tide: the healers’ tower of Caer Aldermere open to the air for an hour, and salt-willow in its hall of jars.',
		width: WIDTH,
		depth: DEPTH,
		height: 1,
		tile: 'sand',
		players: [{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 48, z: 26 } }],
		environment: 'reach-noon'
	})

	// ---- the sea round it all, the shoal of rock and sand south of the tower, out of the water for the hour
	water(map, rect(0, 0, WIDTH, DEPTH), 2)
	water(map, rect(8, 6, 88, 110), 0)
	water(map, rect(8, 6, 88, 12), 1)
	paint(map, rect(8, 6, 88, 34), 'sand')
	paint(map, circle(30, 20, 9), 'scree')
	paint(map, circle(70, 18, 8), 'scree')
	raise(map, rect(0, 0, WIDTH, 8), 0.4)

	// ---- the tower: its stone a cliff over everything, the rooms and corridors cut down out of it
	level(map, TOWER, 1)
	paint(map, TOWER, 'torStone')
	for (const room of Object.values(ROOMS)) {
		level(map, room, 0)
		paint(map, room, 'cobble')
	}
	// the stairs flooded: the water of the tower's well, up to the knee and over
	for (const stair of [ROOMS.stairA, ROOMS.stairB, ROOMS.stairC]) {
		water(map, stair, 2)
		paint(map, stair, 'dykeStone')
	}
	// the collapsed floor across the long gallery: a gap of black water a pole bridge crosses
	water(map, rect(47, 64, 49, 72), 2)

	// ---- what is in the halls: the healers' table and the jars, the library's books, the drowned things
	place(map, UNIT.drownedTable, 0, { x: 72.5, z: 92 }, { name: 'healersTable' })
	point(map, 'healersPage', { x: 72.5, z: 89 })
	for (let i = 0; i < 6; i++) point(map, `jar${i + 1}`, { x: 70 + (i % 3) * 2.5, z: 95 + Math.floor(i / 3) * 1.5 })
	point(map, 'book', { x: 20, z: 92 })
	camp(map, { x: 48, z: 61 }, [UNIT.eel, UNIT.eel], 'stairEels')
	camp(map, { x: 22, z: 76 }, [UNIT.eel, UNIT.eel, UNIT.eel], 'libraryEels')
	camp(map, { x: 64, z: 68 }, [UNIT.crab, UNIT.crab], 'galleryCrabs')
	camp(map, { x: 80, z: 60 }, [UNIT.crab, UNIT.eel], 'eastCrabs')
	camp(map, { x: 66, z: 84 }, [UNIT.crab], 'jarCrab')

	// ---- the party at the door: Edrin, Sera, six Kinsmen with poles and lanterns; Anneth outside on the shoal
	place(map, UNIT.edrin, PLAYER, { x: 46, z: 28 }, { name: 'edrin', level: 4 })
	place(map, UNIT.sera, PLAYER, { x: 50, z: 28 }, { name: 'sera', level: 2 })
	for (let i = 0; i < 6; i++) place(map, UNIT.kinsman, PLAYER, { x: 44 + i * 1.6, z: 24 }, { name: `pole${i + 1}` })
	place(map, UNIT.anneth, PLAYER, { x: 34, z: 16 }, { name: 'anneth', level: 4 })
	place(map, UNIT.rowboat, PLAYER, { x: 30, z: 4 }, { name: 'boats' })

	// ---- what the rules watch
	region(map, 'shoal', rect(8, 6, 88, 34))
	region(map, 'tower', TOWER)
	region(map, 'entry', rect(44, 34, 52, 40))
	region(map, 'exit', rect(30, 14, 66, 30))
	for (const [name, room] of Object.entries(ROOMS)) region(map, name, room)
	region(map, 'hole', rect(46, 64, 50, 72))
	camera(map, 'shoal', { x: 48, z: 22, distance: 30, yaw: 0, pitch: 0.7 })
	camera(map, 'hallOfJars', { x: 72, z: 90, distance: 14, yaw: 0.3, pitch: 0.65 })
	camera(map, 'tower', { x: 48, z: 70, distance: 60, yaw: 0, pitch: 0.95 })

	expectNames(map, MISSION_NAMES['b1-04-spirehalls'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-04-spirehalls'))
}
export default spirehalls
