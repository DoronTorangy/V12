/**
 * II.2 The Well at Harrow's Cross, `b2-02-well`, 128×128, Year 4 (`campaign.md` Part 4, Book II; `book-two.md` §4,
 * §10): the Caul's ford where the Headland Road crosses it (the sheet's, `cross`), the market by it (the mission keeps it
 * only where the herds were traded), the well the Compact dug on the south bank, the Cassandrel trader's camp across the
 * river in the bend (`traderCamp`: wagons, barrels, carters, guards and dogs), the Redhand rider by the well, the Reach's
 * eastern farms down the south-west with the Kinsman who was owed money, Harrow's spring kraal south-east past the
 * stream, the north road out of the top-left corner, the Tor on the skyline north-east.
 *
 * The detailed map (`book-two.md` §11): the ground rolling and painted from pictures, the woods dense with the painted
 * models (`nature.ts`): a mixed wood up the rise to the Tor, pines on the heath east of the stream, broadleaves along
 * the Caul's west bank and in groves about the meadow, stones at the water, logs and bricks and old walls by the farms,
 * the dry grass in the open; and the land past the play area wooded as thick
 */
import type { GameMap } from '@v12-engine/engine'
import { MISSION_NAMES } from '../../src/game/missions'
import { ALLY, CORVANE, ENEMY, LAYER, PLAYER, UNIT, type WardenTile } from '../../src/ids'
import {
	band,
	camera,
	cells,
	circle,
	dressAll,
	drawSheet,
	eachCell,
	expectNames,
	frame,
	fresh,
	life,
	type MapScript,
	noise,
	paint,
	place,
	point,
	raise,
	rect,
	region,
	tileIndex
} from './lib'
import { windowOf } from './lowmarch'
import { grow, natureLook, painted, repaint, roll } from './nature'
import { fields, kraal } from './places'

const WINDOW = windowOf('b2-02-well')
const CROSS = { x: 60, z: 110 }
const WELL = { x: 54, z: 90 }
const CAMP = { x: 34, z: 116 }
const KRAAL = { x: 114, z: 16 }
const RIDER = { x: 60, z: 84 }
const FARMER = { x: 24, z: 30 }

const well: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Well at Harrow’s Cross',
		description: 'Year 4: the well at the Cross salted in the night, the children sick, everybody saying the other.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'meadow',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 46, z: 70 } },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'Clan Harrow', team: 3, color: [0.6, 0.3, 0.18], controller: 'computer' },
			{ id: CORVANE, name: 'Cassandrel', team: 4, color: [0.2, 0.45, 0.32], controller: 'computer' }
		],
		environment: 'reach-dawn'
	})
	drawSheet(map, WINDOW)

	// ---- the Reach's eastern farms down the south-west
	fields(map, { x0: 2, z0: 2, x1: 54, z1: 44 }, 40, PLAYER, { x: 30, z: 22 })
	for (const [x, z] of [
		[14, 50],
		[30, 52],
		[44, 48],
		[8, 38]
	])
		place(map, UNIT.house, PLAYER, { x, z })

	// ---- the Cross: the ford gravelled, the market by it, the well on the south bank, the north road
	paint(map, rect(CROSS.x - 6, CROSS.z - 4, CROSS.x + 6, CROSS.z + 4), 'scree')
	// the ford itself: the Caul shallow where the road crosses it, so the trader's camp across it is walked to
	eachCell(map, circle(CROSS.x, CROSS.z, 8), (cell) => map.water[cell] === 2 && (map.water[cell] = 1))
	paint(map, circle(WELL.x, WELL.z, 4), 'cobble')
	place(map, UNIT.well, ALLY, WELL, { name: 'well' })
	place(map, UNIT.market, ALLY, { x: CROSS.x + 10, z: CROSS.z - 8 }, { name: 'market' })
	paint(
		map,
		band(
			[
				{ x: CROSS.x - 4, z: CROSS.z + 2 },
				{ x: 24, z: 122 },
				{ x: 0, z: 127 }
			],
			3
		),
		'track'
	)

	// ---- the trader's camp in the river's bend: wagons, barrels, the trader and his men, guards and dogs
	paint(map, circle(CAMP.x, CAMP.z, 9), 'meadow')
	for (const [i, [x, z]] of [
		[CAMP.x - 5, CAMP.z + 1],
		[CAMP.x + 1, CAMP.z + 4],
		[CAMP.x + 6, CAMP.z - 1]
	].entries())
		place(map, UNIT.wagon, CORVANE, { x, z }, { name: `wagon${i + 1}` })
	for (const [i, [x, z]] of [
		[CAMP.x - 2, CAMP.z - 3],
		[CAMP.x - 1, CAMP.z - 4],
		[CAMP.x + 3, CAMP.z - 4],
		[CAMP.x + 4, CAMP.z + 1]
	].entries())
		place(map, UNIT.barrel, CORVANE, { x: x + 0.5, z: z + 0.5 }, { name: `barrel${i + 1}` })
	place(map, UNIT.quill, CORVANE, { x: CAMP.x, z: CAMP.z }, { name: 'quill' })
	for (const [x, z] of [
		[CAMP.x - 8, CAMP.z - 6],
		[CAMP.x + 8, CAMP.z - 6],
		[CAMP.x - 8, CAMP.z + 6],
		[CAMP.x + 8, CAMP.z + 6]
	])
		place(map, UNIT.guildGuard, CORVANE, { x, z })
	place(map, UNIT.dog, CORVANE, { x: CAMP.x - 3, z: CAMP.z - 7 })
	place(map, UNIT.dog, CORVANE, { x: CAMP.x + 4, z: CAMP.z + 7 })
	cells(map, LAYER.reeds, rect(CAMP.x + 10, 102, CAMP.x + 22, 108))

	// ---- the Redhand rider at the well; Harrow's sick cattle by it; the Kinsman owed money at the farms
	place(map, UNIT.horseArcher, ENEMY, RIDER, { name: 'rider' })
	for (let i = 0; i < 8; i++) place(map, UNIT.cow, ALLY, { x: WELL.x + 6 + (i % 4) * 2.4, z: WELL.z - 4 + Math.floor(i / 4) * 2.4 })
	place(map, UNIT.kinsman, PLAYER, FARMER, { name: 'farmer' })

	// ---- Harrow's spring kraal past the stream, Tarin at it
	kraal(map, KRAAL, { radius: 9, owner: ALLY, gate: Math.PI * 0.9, huts: 6 })
	place(map, UNIT.tarin, ALLY, { x: KRAAL.x - 3, z: KRAAL.z + 2 }, { name: 'tarin', level: 5 })

	// ---- the Reach's party come up the road
	place(map, UNIT.edrin, PLAYER, { x: 46, z: 70 }, { name: 'edrin', level: 9 })
	place(map, UNIT.anneth, PLAYER, { x: 48, z: 68 }, { name: 'anneth', level: 8 })
	place(map, UNIT.tomas, PLAYER, { x: 44, z: 66 }, { name: 'tomas', level: 6 })
	for (let i = 0; i < 6; i++) place(map, UNIT.warden, PLAYER, { x: 40 + (i % 3) * 1.6, z: 62 + Math.floor(i / 3) * 1.6 })

	// ---- what the rules watch
	point(map, 'cross', CROSS)
	point(map, 'traderCamp', CAMP)
	point(map, 'northRoad', { x: 2, z: 126 })
	point(map, 'redhandRoad', { x: 126, z: 60 })
	point(map, 'tor', { x: 126, z: 126 })
	region(map, 'wagons', circle(CAMP.x, CAMP.z, 10))
	region(map, 'barrels', circle(CAMP.x + 1, CAMP.z - 3, 4))
	region(map, 'riderLead', circle(RIDER.x, RIDER.z, 6))
	region(map, 'farms', circle(FARMER.x, FARMER.z, 7))
	region(map, 'kraal', circle(KRAAL.x, KRAAL.z, 10))
	camera(map, 'well', { x: WELL.x, z: WELL.z, distance: 16, yaw: 0.4, pitch: 0.55 })
	camera(map, 'camp', { x: CAMP.x, z: CAMP.z, distance: 22, yaw: -0.3, pitch: 0.6 })

	expectNames(map, MISSION_NAMES['b2-02-well'] ?? [])
	detail(map)
	dressAll(map)
	painted(map)
	life(map)
	frame(map, WINDOW)
	margin(map)
}

/** The roads, which nothing grows on */
const ROADS = new Set([tileIndex('dirtRoad'), tileIndex('track'), tileIndex('oldCobbles'), tileIndex('scree')])

/** The play area made the detailed map: its ground rolling and painted, its woods and its grass, what lies by the farms */
function detail(map: GameMap): void {
	const open = (x: number, z: number) => !ROADS.has(map.tiles[z * map.width + x])
	const fieldOrRoad = new Set([...ROADS, tileIndex('field'), tileIndex('stubble')])
	const wild = (x: number, z: number) => !fieldOrRoad.has(map.tiles[z * map.width + x])
	// the ground: the meadow grass and patches of earth, the hill turf grass, the heath mossy, the roads earth and old stone
	repaint(map, {
		meadow: ['grass', 'patchyGrass'],
		hillTurf: ['grass', 'mossHeath'],
		heather: ['mossHeath', 'patchyGrass'],
		track: 'dirtRoad',
		cobble: 'oldCobbles'
	})
	// rolling, and rising north-east to the Tor, flat where things stand and the mission looks
	roll(map, { height: 3.2, size: 20, flat: [CROSS, WELL, CAMP, KRAAL, RIDER, FARMER] })
	raise(map, circle(128, 128, 56), (x, z, was) => was + Math.max(0, 1 - Math.hypot(x - 128, z - 128) / 56) ** 2 * 5)
	// the woods: mixed up the rise, pines on the heath, broadleaves on the Caul's west bank and north of the camp
	const wood = (shape: Parameters<typeof grow>[1], kind: Parameters<typeof grow>[2], seed: number, density?: number) => {
		grow(map, shape, kind, { seed, where: wild, ...(density && { density }) })
		grow(map, shape, 'understory', { seed: seed + 1, where: wild })
	}
	wood(rect(86, 90, 128, 128), 'mixedWood', 101)
	wood(rect(90, 30, 128, 88), 'pineWood', 111, 0.32)
	wood(rect(0, 28, 9, 104), 'broadleafWood', 121)
	wood(rect(0, 104, 22, 128), 'broadleafWood', 131, 0.45)
	// the floor of the woods: earth and leaves under the trees
	paintUnder(map, 'nature/', 2.2, ['forestFloor', 'leafLitter'])
	// groves about the meadow between the Cross and the farms, the hedges along the fields' north edge
	grow(map, rect(56, 48, 82, 100), 'grove', { seed: 141, density: 0.12, where: wild })
	grow(map, rect(0, 43, 60, 50), 'woodEdge', { seed: 151, where: wild })
	grow(map, rect(86, 0, 128, 30), 'grove', { seed: 161, density: 0.1, where: wild })
	// stones at the water, rocks on the heath and the rise
	grow(map, rect(0, 0, 128, 128), 'riverStones', { seed: 171, where: (x, z) => open(x, z) && nearWater(map, x, z, 2) })
	grow(map, rect(86, 30, 128, 128), 'rocks', { seed: 181, where: open })
	// what lies about the farms and the market: logs, bricks, old walls
	grow(map, rect(0, 36, 56, 58), 'yard', { seed: 191, density: 0.12, where: open })
	grow(map, rect(CROSS.x, CROSS.z - 16, CROSS.x + 22, CROSS.z), 'yard', { seed: 201, density: 0.1, where: open })
	// the grass in all the open
	grow(map, rect(0, 0, 128, 128), 'meadowCover', { seed: 211, where: open })
	map.environment = {
		...map.environment,
		// the painted scenery drawn lighter by its distance, its shadow a level lighter
		...natureLook(map)
	}
}

/** The land past the play area wooded as thick as the play area's woods, its scenery the painted models */
function margin(map: GameMap): void {
	const play = map.bounds!
	const outside = (x: number, z: number) => x < play.x || z < play.z || x >= play.x + play.width || z >= play.z + play.depth
	map.doodads = map.doodads.filter((each) => !(each.model.startsWith('doodads/') && outside(each.x, each.z)))
	repaint(
		map,
		{ meadow: ['grass', 'patchyGrass'], hillTurf: ['grass', 'mossHeath'], heather: ['mossHeath', 'patchyGrass'], track: 'dirtRoad' },
		{ where: outside }
	)
	const all = rect(0, 0, map.width, map.depth)
	const wild = (x: number, z: number) => outside(x, z) && !ROADS.has(map.tiles[z * map.width + x])
	grow(map, all, 'mixedWood', { seed: 301, where: wild, density: 0.5 })
	grow(map, all, 'understory', { seed: 302, where: wild })
	grow(map, all, 'meadowCover', { seed: 303, where: wild })
	paintUnder(map, 'nature/', 2.2, ['forestFloor', 'leafLitter'], outside)
	map.environment = { ...map.environment, ...natureLook(map) }
}

/** Whether a cell is within `reach` of water */
function nearWater(map: GameMap, x: number, z: number, reach: number): boolean {
	if (map.water[z * map.width + x]) return false
	for (let dz = -reach; dz <= reach; dz++)
		for (let dx = -reach; dx <= reach; dx++) {
			const [cx, cz] = [x + dx, z + dz]
			if (cx >= 0 && cz >= 0 && cx < map.width && cz < map.depth && map.water[cz * map.width + cx]) return true
		}
	return false
}

/** The ground under the trees painted as a wood's floor: within `reach` of each tree (a model of `prefix` that blocks) */
function paintUnder(map: GameMap, prefix: string, reach: number, into: [WardenTile, WardenTile], where?: (x: number, z: number) => boolean): void {
	const patches = noise(41, 5)
	const roads = ROADS
	for (const each of map.doodads) {
		if (!each.model.startsWith(prefix) || !each.blocks || !/broadleaf|fir|birch/.test(each.model)) continue
		for (let dz = -Math.ceil(reach); dz <= Math.ceil(reach); dz++)
			for (let dx = -Math.ceil(reach); dx <= Math.ceil(reach); dx++) {
				const [cx, cz] = [Math.floor(each.x + dx), Math.floor(each.z + dz)]
				if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth || dx * dx + dz * dz > reach * reach) continue
				const cell = cz * map.width + cx
				if (map.water[cell] || roads.has(map.tiles[cell]) || (where && !where(cx, cz))) continue
				map.tiles[cell] = tileIndex(patches(cx, cz) > 0.5 ? into[1] : into[0])
			}
	}
}
export default well
