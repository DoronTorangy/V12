/**
 * I.8 The Water Compact, `b1-08-compact`, 128×128 (`campaign.md` Part 4): the Caul's ford at low summer water. The river
 * down the middle of the map, north to south, shallow at the ford and deep above and below it; a gravel island in the
 * river where the parley stands (the pavilion, the stone); the gravel the party walks to it (`gravel`); the Reach's bank
 * on the west with the Aldaren party, the east bank with Harrow's riders; reed beds in the shallows upstream (`reedsUp`,
 * where Brannoc's sixty hide) and downstream (`reedsDown`, where Tomas has put men he pretends Edrin did not see);
 * Kesh's bone-white awning on the island's downstream end, with his legion in squares round it.
 *
 * North is the top of the map (z grows up it). The Aldaren start on the Reach's bank, west of the ford
 */
import { MISSION_NAMES } from '../../src/game/missions'
import { CORVANE, LAYER, PLAYER, UNIT } from '../../src/ids'
import {
	band,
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
	water
} from './lib'
import { windowOf } from './lowmarch'

const SIZE = 128
/** The river's middle, north to south */
const CAUL = [
	{ x: 60, z: 128 },
	{ x: 64, z: 100 },
	{ x: 63, z: 64 },
	{ x: 66, z: 30 },
	{ x: 62, z: 0 }
]
/** The island at the ford */
const ISLAND = { x: 63, z: 64, rx: 6, rz: 9 }

const compact: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Water Compact',
		description:
			'Year 2, midsummer: the Caul’s ford at low water, the parley on its gravel island, Kesh under his awning, and the reeds that move against the wind.',
		width: SIZE,
		depth: SIZE,
		height: 1.6,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 40, z: 64 } },
			{ id: 2, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: 3, name: 'Clan Harrow', team: 1, color: [0.6, 0.3, 0.18], controller: 'computer' },
			{ id: CORVANE, name: 'Corvane', team: 4, color: [0.92, 0.9, 0.84], controller: 'computer' }
		],
		environment: 'reach-noon'
	})

	// ---- the banks: the Reach's fields west, the meadow and the hills east
	const rough = noise(23, 9)
	paint(map, rect(0, 0, 44, SIZE), 'field')
	paintWhere(map, rect(0, 0, 44, SIZE), 'stubble', (x, z) => rough(x * 2, z * 2) > 0.62)
	paintWhere(map, rect(84, 0, SIZE, SIZE), 'hillTurf', (x, z) => rough(x, z) > 0.5)
	raise(map, rect(84, 0, SIZE, SIZE), (x, z, was) => was + (x - 84) * 0.02 + (rough(x, z) - 0.5) * 0.6)

	// ---- the river: wide and shallow over the ford, deep above and below; the island out of it at the middle
	water(map, band(CAUL, 26), 1)
	water(map, band(CAUL.slice(0, 2), 10), 2)
	water(map, band(CAUL.slice(3), 10), 2)
	paint(map, band(CAUL, 26), 'sand')
	const island = {
		kind: 'polygon' as const,
		x: ISLAND.x,
		z: ISLAND.z,
		points: Array.from({ length: 16 }, (_, i) => ({
			x: Math.cos((i / 16) * Math.PI * 2) * ISLAND.rx,
			z: Math.sin((i / 16) * Math.PI * 2) * ISLAND.rz
		}))
	}
	water(map, island, 0)
	raise(map, island, 1.7)
	paint(map, island, 'scree')

	// ---- the gravel over the shallows, bank to island to bank
	const gravel = [
		{ x: 44, z: 64 },
		{ x: 52, z: 62 },
		{ x: ISLAND.x - 3, z: ISLAND.z },
		{ x: ISLAND.x + 3, z: ISLAND.z + 1 },
		{ x: 74, z: 66 },
		{ x: 84, z: 66 }
	]
	paint(map, band(gravel, 3), 'scree')
	path(map, 'gravel', gravel, 3)

	// ---- the reed beds, up and down the river, in its shallows: they hide
	const reedsUp = rect(48, 84, 80, 100)
	const reedsDown = rect(46, 28, 80, 44)
	for (const reeds of [reedsUp, reedsDown]) cells(map, LAYER.reeds, reeds)

	// ---- the parley on the island, Kesh's awning on its downstream end, the legion in squares round it
	place(map, UNIT.pavilion, PLAYER, { x: ISLAND.x + 0.5, z: ISLAND.z + 4.5 }, { name: 'pavilion' })
	place(map, UNIT.compactStone, PLAYER, { x: ISLAND.x - 2, z: ISLAND.z + 1 }, { name: 'stone' })
	place(map, UNIT.awning, CORVANE, { x: ISLAND.x, z: ISLAND.z - 6 }, { name: 'keshAwning' })
	place(map, UNIT.kesh, CORVANE, { x: ISLAND.x + 0.5, z: ISLAND.z - 6 }, { name: 'kesh' })
	place(map, UNIT.prefect, CORVANE, { x: ISLAND.x - 1.5, z: ISLAND.z - 5 }, { name: 'prefect' })
	for (const side of [-1, 1])
		for (let i = 0; i < 9; i++)
			place(map, UNIT.legionary, CORVANE, { x: ISLAND.x + side * 3.4 + ((i % 3) - 1) * 0.9 * side, z: ISLAND.z - 8 + Math.floor(i / 3) * 0.95 })

	// ---- the parties on their banks: Tarin and his riders east; Edrin, Halvan, Anneth, Sera, Tomas and his thirty west
	place(map, UNIT.tarin, 3, { x: 80, z: 66 }, { name: 'tarin', level: 6 })
	for (let i = 0; i < 12; i++) place(map, UNIT.oathRider, 3, { x: 84 + (i % 4) * 2, z: 60 + Math.floor(i / 4) * 3 })
	place(map, UNIT.edrin, PLAYER, { x: 42, z: 63 }, { name: 'edrin', level: 8 })
	place(map, UNIT.anneth, PLAYER, { x: 42, z: 66 }, { name: 'anneth', level: 7 })
	place(map, UNIT.tomas, PLAYER, { x: 38, z: 61 }, { name: 'tomas', level: 5 })
	place(map, UNIT.sera, PLAYER, { x: 40, z: 67 }, { name: 'sera', level: 6 })
	place(map, UNIT.halvan, PLAYER, { x: 40, z: 64 }, { name: 'halvan' })
	for (let i = 0; i < 30; i++) place(map, UNIT.warden, PLAYER, { x: 28 + (i % 6) * 1.4, z: 58 + Math.floor(i / 6) * 1.4 })

	// ---- what the rules watch
	region(map, 'island', island)
	region(map, 'reachBank', rect(30, 52, 46, 76))
	region(map, 'eastBank', rect(80, 52, 96, 76))
	region(map, 'reedsUp', reedsUp)
	region(map, 'reedsDown', reedsDown)
	region(map, 'tomasReeds', rect(50, 30, 62, 40))
	region(map, 'legion', circle(ISLAND.x, ISLAND.z - 6, 5))
	point(map, 'brannoc', { x: 64, z: 96 }, -Math.PI / 2)
	point(map, 'riders', { x: 62, z: 92 }, -Math.PI / 2)
	point(map, 'garrick', { x: 70, z: 88 }, -Math.PI / 2)
	point(map, 'retreat', { x: 64, z: 127 })
	point(map, 'headlandRoad', { x: 4, z: 124 })
	camera(map, 'island', { x: ISLAND.x, z: ISLAND.z, distance: 22, yaw: 0.2, pitch: 0.6 })
	camera(map, 'stone', { x: ISLAND.x - 2, z: ISLAND.z + 1, distance: 9, yaw: 0.5, pitch: 0.4 })
	camera(map, 'awning', { x: ISLAND.x, z: ISLAND.z - 6, distance: 11, yaw: -0.4, pitch: 0.45 })
	camera(map, 'reedsUp', { x: 64, z: 92, distance: 26, yaw: 3.1, pitch: 0.5 })

	expectNames(map, MISSION_NAMES['b1-08-compact'] ?? [])
	// dressed and alive (`book-two.md` §4 "Detail"), then framed last: the land past the play area, from the sheet
	dressAll(map)
	life(map)
	frame(map, windowOf('b1-08-compact'))
}
export default compact
