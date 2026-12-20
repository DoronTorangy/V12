/**
 * I.3 The Herd on the Fields, `b1-03-kraal`, 128×128 (`campaign.md` Part 4): the Reach's fields and its dyke on the west;
 * a stream down the middle with a ford; the salt meadow east with Clan Harrow's spring kraal on it (turf walls, the gate
 * toward the ford, the guest-fire, the huts, the chief's hall, the beacon unlit); the Harrow Hills rising in the north.
 * The cattle are in the barley at dawn. The kraal's people are nobody's to order (`MAP_NEUTRAL`): Tarin, Mael, Ysolt,
 * Pell, the herder with the crushed hand, the herders and their cattle. Brannoc rides in from the east at noon (`brannoc`).
 *
 * North is the top of the map (z grows up it). Edrin, Anneth and Tomas's twenty start at the dyke, by the fields
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { PLAYER, UNIT } from '../../src/ids'
import {
	band,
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
/** The dyke the fields lie behind */
const DYKE_X = 46
/** The kraal's middle, and how far its walls are from it */
const KRAAL = { x: 96, z: 58, radius: 14 }

/** The stream's course, north to south, and the ford on it */
const STREAM = [
	{ x: 62, z: 128 },
	{ x: 58, z: 104 },
	{ x: 62, z: 84 },
	{ x: 58, z: 60 },
	{ x: 61, z: 36 },
	{ x: 57, z: 0 }
]
const FORD = { x: 58.5, z: 60 }

const kraal: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Herd on the Fields',
		description: 'Year 1, spring: the Reach’s new fields, the stream and its ford, and Clan Harrow’s spring kraal on the salt meadow.',
		width: SIZE,
		depth: SIZE,
		height: 1.4,
		tile: 'meadow',
		players: [{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 40, z: 58 } }],
		environment: 'hills-evening'
	})

	// ---- the ground: the fields west, the meadow east, the hills north
	const rough = noise(5, 10)
	raise(map, rect(0, 96, SIZE, SIZE), (x, z) => 1.4 + (z - 96) * 0.09 + (rough(x, z) - 0.5) * 1.4)
	paint(map, rect(0, 96, SIZE, SIZE), 'hillTurf')
	paintWhere(map, rect(0, 100, SIZE, SIZE), 'heather', (x, z) => rough(x * 1.3, z * 1.3) > 0.58)
	paint(map, rect(4, 18, DYKE_X - 2, 92), 'field')
	paintWhere(map, rect(4, 18, DYKE_X - 2, 92), 'stubble', (x, z) => rough(x * 2, z * 2) > 0.7)
	paint(map, rect(0, 0, DYKE_X, 18), 'saltMud')

	// ---- the stream, and the ford where it runs over gravel
	water(map, band(STREAM, 7), 1)
	water(map, band(STREAM, 3), 2)
	water(map, rect(FORD.x - 5, FORD.z - 3, FORD.x + 5, FORD.z + 3), 1)
	paint(map, rect(FORD.x - 5, FORD.z - 3, FORD.x + 5, FORD.z + 3), 'scree')

	// ---- the kraal: a ring of turf wall, a gate toward the ford, the guest-fire in the middle, huts round it
	paint(map, circle(KRAAL.x, KRAAL.z, KRAAL.radius + 1), 'hillTurf')
	for (let i = 0; i < 64; i++) {
		const turn = (i / 64) * Math.PI * 2
		const x = Math.floor(KRAAL.x + Math.cos(turn) * KRAAL.radius) + 0.5
		const z = Math.floor(KRAAL.z + Math.sin(turn) * KRAAL.radius) + 0.5
		// the gate's gap, west, toward the ford
		if (x < KRAAL.x - KRAAL.radius + 1 && Math.abs(z - KRAAL.z) < 2) continue
		if (map.objects.some((each) => each.x === x && each.z === z)) continue
		place(map, UNIT.kraalWall, 0, { x, z })
	}
	place(map, UNIT.kraalGate, 0, { x: KRAAL.x - KRAAL.radius + 0.5, z: KRAAL.z }, { name: 'gate', facing: Math.PI / 2 })
	place(map, UNIT.kraalFire, 0, { x: KRAAL.x + 0.5, z: KRAAL.z + 0.5 }, { name: 'guestFire' })
	place(map, UNIT.chiefHut, 0, { x: KRAAL.x + 5.5, z: KRAAL.z + 5.5 })
	place(map, UNIT.beacon, 0, { x: KRAAL.x + 7, z: KRAAL.z - 6 }, { name: 'beacon' })
	for (const [x, z] of [
		[89, 66],
		[93, 68],
		[100, 50],
		[94, 48],
		[88, 51],
		[104, 60],
		[86, 60]
	])
		place(map, UNIT.hut, 0, { x, z })
	place(map, UNIT.cattlePen, 0, { x: 104.5, z: 66.5 })

	// ---- the kraal's people
	place(map, UNIT.tarin, 0, { x: 92, z: 58 }, { name: 'tarin', level: 4 })
	place(map, UNIT.mael, 0, { x: 93, z: 60 }, { name: 'mael' })
	place(map, UNIT.ysolt, 0, { x: 99, z: 54 }, { name: 'ysolt' })
	place(map, UNIT.child, 0, { x: 90, z: 64 }, { name: 'pell' })
	place(map, UNIT.herder, 0, { x: 101, z: 61 }, { name: 'herder' })
	for (let i = 0; i < 6; i++) place(map, UNIT.spearman, 0, { x: 85 + (i % 3) * 2, z: 54 + Math.floor(i / 3) * 8 })

	// ---- the cattle in the barley at dawn, and their herders on ponies among them, not looking
	const herd = noise(9, 3)
	let cows = 0
	for (let z = 30; z < 86 && cows < 40; z += 3)
		for (let x = 12; x < 42 && cows < 40; x += 4) {
			if (herd(x, z) < 0.55) continue
			place(map, UNIT.cow, 0, { x: x + 0.5, z: z + 0.5 })
			cows++
		}
	for (const [x, z] of [
		[20, 50],
		[34, 72],
		[26, 36]
	])
		place(map, UNIT.herder, 0, { x, z })

	// ---- the Reach's side: the dyke, Tomas and his Kinsmen holding hoes like spears at it, Edrin and Anneth
	for (let z = 18; z < 92; z++) place(map, UNIT.dyke, PLAYER, { x: DYKE_X + 0.5, z: z + 0.5 })
	place(map, UNIT.edrin, PLAYER, { x: 50, z: 58 }, { name: 'edrin', level: 3 })
	place(map, UNIT.anneth, PLAYER, { x: 50, z: 61 }, { name: 'anneth', level: 3 })
	place(map, UNIT.tomas, PLAYER, { x: 42, z: 60 }, { name: 'tomas', level: 2 })
	for (let i = 0; i < 20; i++) place(map, UNIT.kinsman, PLAYER, { x: 40 + (i % 5) * 1.2, z: 62 + Math.floor(i / 5) * 1.2 })

	// ---- what the rules watch
	region(map, 'fields', rect(4, 18, DYKE_X - 2, 92))
	region(map, 'ford', circle(FORD.x, FORD.z, 6))
	region(map, 'kraal', circle(KRAAL.x, KRAAL.z, KRAAL.radius - 0.5))
	region(map, 'atGate', circle(KRAAL.x - KRAAL.radius - 1, KRAAL.z, 4))
	region(map, 'atYsolt', circle(99, 54, 3))
	region(map, 'atHerder', circle(101, 61, 3))
	region(map, 'atPell', circle(90, 64, 3))
	region(map, 'reach', rect(0, 0, DYKE_X + 4, SIZE))
	point(map, 'brannoc', { x: 126, z: 70 }, Math.PI)
	point(map, 'marketSite', { x: 66, z: 60 })
	point(map, 'bird', { x: 90.5, z: 64.5 })
	path(
		map,
		'dykeLine',
		[
			{ x: DYKE_X + 0.5, z: 18.5 },
			{ x: DYKE_X + 0.5, z: 91.5 }
		],
		1
	)
	path(
		map,
		'fenceLine',
		[
			{ x: DYKE_X - 2.5, z: 18.5 },
			{ x: DYKE_X - 2.5, z: 91.5 }
		],
		1
	)
	camera(map, 'fields', { x: 28, z: 58, distance: 34, yaw: 0.4, pitch: 0.75 })
	camera(map, 'kraal', { x: 92, z: 58, distance: 26, yaw: -0.6, pitch: 0.6 })
	camera(map, 'guestFire', { x: 95, z: 58, distance: 10, yaw: 0.3, pitch: 0.45 })

	expectNames(map, MISSION_NAMES['b1-03-kraal'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-03-kraal'))
}
export default kraal
