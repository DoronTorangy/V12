/**
 * I.6 The Queen's Gift, `b1-06-queensgift`, 128×128 (`campaign.md` Part 4): the Reach in winter sleet. The great dyke
 * along the sea in the south, two miles of it, with twelve sluices (`sluice01`–`12`), each the gate of a field behind it
 * (`fields01`–`12`, an enclosure of the tide's between cross-dykes: the midnight tide floods every field whose sluice
 * stands open); reeds along the dyke's inner foot and the river's bank, where Pell's six agents hide; the Hearth-hall in
 * the north where the envoy is lodged; the envoy's galley at the Caul's mouth in the west.
 *
 * North is the top of the map (z grows up it). The hunters start at the hall
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ENEMY, LAYER, PLAYER, UNIT } from '../../src/ids'
import {
	camera,
	cells,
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
	shoreOf,
	water
} from './lib'
import { windowOf } from './lowmarch'

const SIZE = 128
/** The great dyke's row, and the fields' depth behind it */
const DYKE_Z = shoreOf('b1-06-queensgift').low
const FIELDS_TOP = 50
/** The fields between the river and the east: twelve, each with its sluice in the dyke */
const FIELDS_WEST = 14
const FIELD_WIDTH = 9

const queensgift: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Queen’s Gift',
		description: 'Year 2, winter: a queen’s envoy in the Hearth-hall, and the sea-sluices of the great dyke opened one by one in the sleet.',
		width: SIZE,
		depth: SIZE,
		height: 1.3,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 64, z: 92 } },
			{ id: ENEMY, name: 'The envoy’s servants', team: 2, color: [0.2, 0.45, 0.32], controller: 'computer' }
		],
		environment: 'reach-sleet'
	})

	// ---- the sea in the south, the river's mouth in the west
	raise(map, rect(0, 0, SIZE, DYKE_Z), 0.5)
	water(map, rect(0, 0, SIZE, DYKE_Z), 2)
	paint(map, rect(0, 0, SIZE, DYKE_Z), 'sand')
	water(map, rect(0, 0, 10, SIZE), 1)
	water(map, rect(0, 0, 6, SIZE), 2)
	paint(map, rect(0, DYKE_Z, 12, SIZE), 'bog')

	// ---- the fields behind the dyke, white with frost; the land north of them to the hall
	const rough = noise(31, 7)
	paint(map, rect(FIELDS_WEST, DYKE_Z + 1, FIELDS_WEST + FIELD_WIDTH * 12, FIELDS_TOP), 'field')
	paintWhere(map, rect(FIELDS_WEST, DYKE_Z + 1, FIELDS_WEST + FIELD_WIDTH * 12, FIELDS_TOP), 'snow', (x, z) => rough(x * 2, z * 2) > 0.55)
	paintWhere(map, rect(12, FIELDS_TOP, SIZE, SIZE), 'snow', (x, z) => rough(x, z) > 0.62)
	paint(map, circle(64, 88, 12), 'hillTurf')
	raise(map, circle(64, 88, 14), (x, z, was) => Math.max(was, 1.9 - Math.hypot(x - 64, z - 88) * 0.04))

	// ---- the great dyke, its twelve sluices, the cross-dykes between the fields; the dyke road on it
	for (let x = FIELDS_WEST - 2; x < FIELDS_WEST + FIELD_WIDTH * 12 + 2; x++) {
		const field = Math.floor((x - FIELDS_WEST) / FIELD_WIDTH)
		const middle = FIELDS_WEST + field * FIELD_WIDTH + Math.floor(FIELD_WIDTH / 2)
		const isSluice = field >= 0 && field < 12 && x === middle
		place(
			map,
			isSluice ? UNIT.sluice : UNIT.dyke,
			PLAYER,
			{ x: x + 0.5, z: DYKE_Z + 0.5 },
			isSluice ? { name: `sluice${String(field + 1).padStart(2, '0')}` } : {}
		)
	}
	for (let i = 0; i <= 12; i++) {
		const x = FIELDS_WEST + i * FIELD_WIDTH - (i === 12 ? 0 : 0)
		for (let z = DYKE_Z + 1; z < FIELDS_TOP; z++) place(map, UNIT.dyke, PLAYER, { x: x - 0.5, z: z + 0.5 })
	}
	paint(map, rect(FIELDS_WEST - 2, DYKE_Z, FIELDS_WEST + FIELD_WIDTH * 12 + 2, DYKE_Z + 1), 'dykeStone')
	path(
		map,
		'dyke',
		[
			{ x: FIELDS_WEST - 2, z: DYKE_Z + 2 },
			{ x: FIELDS_WEST + FIELD_WIDTH * 12 + 2, z: DYKE_Z + 2 }
		],
		2
	)
	for (let i = 0; i < 12; i++)
		region(
			map,
			`fields${String(i + 1).padStart(2, '0')}`,
			rect(FIELDS_WEST + i * FIELD_WIDTH, DYKE_Z, FIELDS_WEST + (i + 1) * FIELD_WIDTH - 1, FIELDS_TOP)
		)

	// ---- the reeds: along the dyke's inner foot, and the river's bank; they hide
	cells(map, LAYER.reeds, rect(FIELDS_WEST, DYKE_Z + 1, FIELDS_WEST + FIELD_WIDTH * 12, DYKE_Z + 4))
	cells(map, LAYER.reeds, rect(9, DYKE_Z, 14, 80))
	region(map, 'reeds', rect(9, DYKE_Z, 14, 80))

	// ---- the hall, the envoy at his wine in it; the galley at the river's mouth
	place(map, UNIT.hearth, PLAYER, { x: 58, z: 88 }, { name: 'hearth' })
	place(map, UNIT.hall, PLAYER, { x: 66, z: 90 }, { name: 'hall' })
	for (const [x, z] of [
		[52, 96],
		[74, 96],
		[50, 82],
		[76, 82]
	])
		place(map, UNIT.house, PLAYER, { x, z })
	place(map, UNIT.envoy, 0, { x: 66, z: 85 }, { name: 'pell' })
	place(map, UNIT.galley, 0, { x: 5, z: 8 }, { name: 'galley' })
	point(map, 'gangplank', { x: 10, z: 14 })

	// ---- the agents at their work along the dyke, three sluices open already
	for (let i = 0; i < 6; i++)
		place(
			map,
			UNIT.agent,
			ENEMY,
			{ x: FIELDS_WEST + (i * 2 + 1) * FIELD_WIDTH + 2.5, z: DYKE_Z + 2.5 },
			{ name: `agent${String(i + 1).padStart(2, '0')}` }
		)

	// ---- the hunters: Edrin, Sera, Anneth, Tomas and his twenty Wardens at the hall, and the Wick farm's two dogs
	place(map, UNIT.edrin, PLAYER, { x: 62, z: 82 }, { name: 'edrin', level: 6 })
	place(map, UNIT.sera, PLAYER, { x: 64, z: 81 }, { name: 'sera', level: 4 })
	place(map, UNIT.anneth, PLAYER, { x: 60, z: 81 }, { name: 'anneth', level: 5 })
	place(map, UNIT.tomas, PLAYER, { x: 68, z: 80 }, { name: 'tomas', level: 4 })
	for (let i = 0; i < 20; i++) place(map, UNIT.warden, PLAYER, { x: 56 + (i % 10) * 1.3, z: 76 - Math.floor(i / 10) * 1.3 })
	place(map, UNIT.dog, PLAYER, { x: 70, z: 78 }, { name: 'wickDogs' })
	place(map, UNIT.dog, PLAYER, { x: 71, z: 77 }, { name: 'wickDog2' })

	// ---- what the rules watch
	region(map, 'hallYard', circle(64, 88, 12))
	region(map, 'sea', rect(0, 0, SIZE, DYKE_Z))
	camera(map, 'hall', { x: 64, z: 88, distance: 16, yaw: 0.2, pitch: 0.5 })
	camera(map, 'dyke', { x: 64, z: 22, distance: 34, yaw: 0, pitch: 0.55 })
	camera(map, 'galley', { x: 8, z: 12, distance: 22, yaw: 0.8, pitch: 0.5 })

	expectNames(map, MISSION_NAMES['b1-06-queensgift'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-06-queensgift'))
}
export default queensgift
