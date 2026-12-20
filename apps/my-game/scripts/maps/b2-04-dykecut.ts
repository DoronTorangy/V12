/**
 * II.4 The Dyke Cut, `b2-04-dykecut`, 160×128, Year 5, a night in autumn (`campaign.md` Part 4, Book II; `book-two.md`
 * §4, §10): the great dyke's seaward face, I.6's window wider and the sea ten cells further out. The dyke along row 34
 * from the Caul's mouth east (the sheet's `greatDyke`), its two sluices, the two places it will be cut (`cut1` east of
 * the sluices, `cut2` west by the old one); before it the surf on the sand (`surf`) and the Spire's shoal standing out
 * of the water at its east end (`shoal`); behind it two hundred fields in their second crop (`fields`), the hummock at
 * the top; Harrow's spring kraal past the meadow north-east (`kraal`), where Tarin's riders come from
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, ENEMY, PLAYER, UNIT } from '../../src/ids'
import {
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
	place,
	point,
	raise,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'
import { fields, kraal, reach } from './places'

const WINDOW = windowOf('b2-04-dykecut')
const HEARTH = { x: 70, z: 104 }
const DYKE = 34
const SHORE = 16
/** The dyke's span, from the Caul's east bank to the meadow */
const WEST = 42
const EAST = 136
const SLUICES = [62, 98]
const CUT1 = 108
const CUT2 = 56
const SHOAL = { x: 124, z: 22 }
const KRAAL = { x: 150, z: 92 }

const dykecut: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Dyke Cut',
		description: 'Year 5, a night in autumn: picks on the great dyke, the sea behind them, two hundred fields in their second crop.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 80, z: 44 } },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 1, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'reach-dusk'
	})
	drawSheet(map, WINDOW)

	// ---- behind the dyke: the fields, the Reach on its hummock at the top
	const keep = (x: number, z: number) => Math.hypot(x - HEARTH.x, z - HEARTH.z) < 15
	fields(map, { x0: WEST, z0: DYKE + 3, x1: 122, z1: 100 }, 200, PLAYER, { x: 84, z: 60 }, keep)
	for (const z of [50, 66, 82]) paint(map, rect(WEST, z, EAST - 4, z + 1), 'track')
	reach(map, HEARTH, { owner: PLAYER, year: 5, houses: 10 })

	// ---- the dyke, its sluices, the two pieces that will be cut, named
	paint(map, rect(WEST - 2, DYKE - 1, EAST, DYKE + 2), 'dykeStone')
	water(map, rect(WEST - 2, DYKE - 1, EAST, DYKE + 2), 0)
	for (let x = WEST; x < EAST; x++) {
		const at = { x: x + 0.5, z: DYKE + 0.5 }
		if (SLUICES.includes(x)) place(map, UNIT.sluice, PLAYER, at, { name: x === SLUICES[0] ? 'oldSluice' : 'newSluice' })
		else place(map, UNIT.dyke, PLAYER, at, x === CUT1 ? { name: 'cut1' } : x === CUT2 ? { name: 'cut2' } : {})
	}

	// ---- before it: the sand and the surf, the shoal's rock standing out at the east end
	paint(map, rect(WEST, SHORE + 1, EAST, DYKE - 1), 'sand')
	water(map, rect(WEST, SHORE + 1, EAST, DYKE - 1), 0)
	paint(map, circle(SHOAL.x, SHOAL.z, 7), 'scree')
	water(map, circle(SHOAL.x, SHOAL.z, 7), 0)
	raise(map, circle(SHOAL.x, SHOAL.z, 6), (_x, _z, was) => was + 0.5)
	for (const [x, z] of [
		[120, 20],
		[127, 25],
		[123, 27]
	])
		place(map, UNIT.reeds, 0, { x, z })

	// ---- Harrow's spring kraal past the meadow
	kraal(map, KRAAL, { radius: 8, owner: ALLY, gate: Math.PI * 1.1, huts: 6 })

	// ---- the night's people: Caddoc's forty on the dyke's top, the Reach's heroes, Dredgers and Wardens behind it
	place(map, UNIT.caddoc, PLAYER, { x: 92, z: DYKE + 2 }, { name: 'caddoc', level: 5 })
	for (let i = 0; i < 40; i++) place(map, UNIT.watchman, PLAYER, { x: WEST + 6 + (i % 20) * 4.2, z: DYKE + 2 + Math.floor(i / 20) * 1.3 })
	place(map, UNIT.edrin, PLAYER, { x: 80, z: 46 }, { name: 'edrin', level: 10 })
	place(map, UNIT.anneth, PLAYER, { x: 84, z: 46 }, { name: 'anneth', level: 9 })
	place(map, UNIT.sera, PLAYER, { x: 76, z: 46 }, { name: 'sera', level: 8 })
	place(map, UNIT.tomas, PLAYER, { x: 72, z: 50 }, { name: 'tomas', level: 7 })
	for (let i = 0; i < 12; i++) place(map, UNIT.dredger, PLAYER, { x: 70 + (i % 6) * 2, z: 52 + Math.floor(i / 6) * 2 })
	for (let i = 0; i < 20; i++) place(map, UNIT.warden, PLAYER, { x: 84 + (i % 5) * 1.6, z: 52 + Math.floor(i / 5) * 1.6 })

	// ---- what the rules watch
	// west of the meadow's stream: the sea through a cut goes no farther than the fields
	region(map, 'fields', rect(WEST - 2, DYKE + 1, 124, 102))
	region(map, 'dyke', rect(WEST, DYKE - 1, EAST, DYKE + 2))
	region(map, 'surf', rect(WEST, SHORE + 2, SHOAL.x - 8, DYKE - 1))
	region(map, 'shoal', circle(SHOAL.x, SHOAL.z, 6))
	region(map, 'sluices', rect(SLUICES[0] - 3, DYKE - 2, SLUICES[1] + 3, DYKE + 3))
	region(map, 'kraal', circle(KRAAL.x, KRAAL.z, 9))
	point(map, 'riders', { x: 150, z: SHORE + 6 })
	point(map, 'brannoc', { x: 152, z: SHORE + 3 })
	point(map, 'tarinRiders', { x: KRAAL.x - 10, z: KRAAL.z - 6 })
	point(map, 'away', { x: 158, z: SHORE + 4 })
	point(map, 'shoalTop', SHOAL)
	camera(map, 'dyke', { x: 90, z: DYKE, distance: 34, yaw: 2.9, pitch: 0.6 })
	camera(map, 'fields', { x: 88, z: 64, distance: 40, yaw: 0, pitch: 0.9 })

	// night, the clock still: the dawn is the outro's
	map.day = { start: 23, still: true }
	expectNames(map, MISSION_NAMES['b2-04-dykecut'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default dykecut
