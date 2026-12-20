/**
 * II.9 The Watch, `b2-09-watch`, 192×96, Year 8, autumn (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): a strip
 * east from the Reach's black fields over the Salt Meadow, Harrow's Cross at its north-west corner (the sheet's ford),
 * Harrow's summer kraal on the meadow, the moor's edge (`moorEdge`) and the Redhand Moors past it: heather, bog in patches
 * (the `bog` layer), three Redhand kraals on the band's road (`kraal1..3`, each with its beacon), the road itself
 * (`bandPath`) to the bog at the far end the horses will not cross (`bog`) and the far bank beyond it (`farBank`), the
 * drops where the band leaves the taken (`dropped1..3`); the ninety graves at the hummock's edge in the west (`graves`)
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, ENEMY, LAYER, PLAYER, UNIT } from '../../src/ids'
import {
	band,
	camera,
	cells,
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
	point,
	rect,
	region,
	water
} from './lib'
import { windowOf } from './lowmarch'
import { kraal } from './places'

const WINDOW = windowOf('b2-09-watch')
const PATH = [
	{ x: 78, z: 50 },
	{ x: 96, z: 44 },
	{ x: 112, z: 34 },
	{ x: 132, z: 52 },
	{ x: 146, z: 70 },
	{ x: 160, z: 52 },
	{ x: 170, z: 40 },
	{ x: 178, z: 48 },
	{ x: 188, z: 50 }
]
const KRAALS = [
	{ x: 116, z: 22 },
	{ x: 138, z: 78 },
	{ x: 164, z: 26 }
]
const BOG = rect(174, 30, 184, 72)

const watch: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Watch',
		description: 'Year 8, autumn: Caddoc’s hundred after Brannoc’s band, east over the meadow and onto the Redhand Moors.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 12, z: 46 } },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 1, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'hills-evening'
	})
	drawSheet(map, WINDOW)

	// ---- the Reach's black fields at the west edge, the ninety graves on the hummock's rim
	const rough = noise(83, 5)
	paintWhere(map, rect(0, 0, 18, WINDOW.depth), 'scree', (x, z) => rough(x, z) > 0.4)
	for (let i = 0; i < 90; i++) doodad(map, 'doodads/grave.glb', { x: 3 + (i % 6) * 1.6, z: 6 + Math.floor(i / 6) * 1.6 }, { yaw: 0 })

	// ---- the moors past their edge: heather, bog in patches, the bog at the far end the horses will not cross
	paintWhere(map, rect(96, 0, WINDOW.width, WINDOW.depth), 'heather', (x, z) => rough(x * 1.3, z * 1.3) > 0.3)
	for (const [x, z, r] of [
		[104, 60, 6],
		[124, 40, 5],
		[150, 34, 7],
		[156, 62, 5],
		[118, 74, 6]
	] as const) {
		paint(map, circle(x, z, r), 'bog')
		cells(map, LAYER.bog, circle(x, z, r))
	}
	paint(map, BOG, 'bog')
	cells(map, LAYER.bog, BOG)
	water(map, rect(176, 30, 182, 72), 1)

	// ---- the band's road, the three kraals on it with their beacons
	path(map, 'bandPath', PATH, 3)
	paint(map, band(PATH, 2), 'track')
	KRAALS.forEach((at, i) => {
		kraal(map, at, {
			radius: 7,
			owner: ENEMY,
			gate: i === 1 ? -Math.PI / 2 : Math.PI / 2,
			huts: 5,
			beacon: true,
			names: { beacon: `beacon${i + 1}` }
		})
		for (let j = 0; j < 5; j++) place(map, UNIT.spearman, ENEMY, { x: at.x - 3 + j * 1.5, z: at.z + (i === 1 ? -3 : 3) })
		for (let j = 0; j < 2; j++) place(map, UNIT.civilian, ENEMY, { x: at.x - 1 + j * 2, z: at.z })
		for (let j = 0; j < 3; j++) place(map, UNIT.child, ENEMY, { x: at.x + 2 + j, z: at.z - 1 })
	})

	// ---- Harrow's summer kraal on the meadow, Tarin's riders by it
	kraal(map, { x: 60, z: 44 }, { radius: 8, owner: ALLY, gate: Math.PI, huts: 5 })
	place(map, UNIT.tarin, ALLY, { x: 46, z: 40 }, { name: 'tarin', level: 8 })
	for (let i = 0; i < 12; i++) place(map, UNIT.oathRider, ALLY, { x: 40 + (i % 4) * 2.2, z: 32 + Math.floor(i / 4) * 2.2 })

	// ---- the Watch: Caddoc, Hesk, a hundred
	place(map, UNIT.caddoc, PLAYER, { x: 14, z: 46 }, { name: 'caddoc', level: 9 })
	place(map, UNIT.watchRider, PLAYER, { x: 14, z: 49 }, { name: 'hesk' })
	for (let i = 0; i < 99; i++)
		place(map, i < 40 ? UNIT.watchRider : UNIT.watchman, PLAYER, { x: 20 + (i % 11) * 1.8, z: 30 + Math.floor(i / 11) * 2.2 })

	// ---- what the rules watch
	region(map, 'graves', rect(2, 4, 14, 32))
	region(map, 'meadow', rect(22, 0, 96, WINDOW.depth))
	region(map, 'moorEdge', rect(92, 0, 100, WINDOW.depth))
	region(map, 'bog', BOG)
	KRAALS.forEach((at, i) => region(map, `kraal${i + 1}`, circle(at.x, at.z, 9)))
	point(map, 'cross', { x: 10, z: 92 })
	point(map, 'farBank', { x: 190, z: 50 })
	point(map, 'tarinLeaves', { x: 96, z: 92 })
	point(map, 'dropped1', PATH[2])
	point(map, 'dropped2', PATH[4])
	point(map, 'dropped3', PATH[6])
	point(map, 'bandStart', PATH[0])
	camera(map, 'graves', { x: 8, z: 18, distance: 14, yaw: 1.2, pitch: 0.4 })
	camera(map, 'moor', { x: 140, z: 48, distance: 60, yaw: 0, pitch: 0.9 })

	map.day = { start: 12 }
	expectNames(map, MISSION_NAMES['b2-09-watch'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
}
export default watch
