/**
 * II.6 The Hill Moot, `b2-06-moot`, 160×160, Year 7 (`campaign.md` Part 4, Book II; `book-two.md` §4, §10): the Beacon
 * Tor (the sheet's `tor`) with its fire on top and the Compact's stone Sera carted up from the ford beside it, the ring
 * on its south shoulder; the clans camped round it: Harrow the host north-west, Moss of the high bogs west, Tallow the
 * horse-breeders north-east, Vesk the Tor's keepers north under its brow, Redhand apart in the east with forty fires;
 * Ysolt's tent; the Tor's road up from the south (`torRoad`) and its foot, where the Wardens wait (`torFoot`), Tomas's
 * camp below it (`tomasCamp`).
 *
 * The Tor on the snow mountain (`book-two.md` §11): the downloaded mountain's heights laid on the ground after the frame
 * (`nature.ts`'s `mountain`, of `snow-mountain.json`), its gentle side to the south where the road climbs and its steep
 * face north past the camps; the summit, the ring and the camps levelled out of it, the road and the tracks between the
 * camps cut at a grade anything walks; the ground painted by its height and steepness, grass and heath in the hollows,
 * snow above, bare rock on the steeps; firs up the slopes in woods with glades, rocks on the heights, and the land past
 * the play area the mountain going on into the mist
 */
import { MISSION_NAMES } from '../../src/game/missions'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ALLY, ENEMY, PLAYER, UNIT, type WardenTile } from '../../src/ids'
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
	marginOf,
	noise,
	paint,
	path,
	place,
	point,
	raise,
	rect,
	region,
	tileIndex,
	vary
} from './lib'
import { windowOf } from './lowmarch'
import { carve, flatten, grow, mountain, natureLook, painted, steepness } from './nature'
import { camp } from './places'

const WINDOW = windowOf('b2-06-moot')
const TOR = { x: 80, z: 80 }
const ROAD = [
	{ x: 80, z: 2 },
	{ x: 76, z: 28 },
	{ x: 82, z: 46 },
	{ x: 78, z: 62 },
	{ x: 80, z: 74 }
]
const CAMPS: Record<string, { x: number; z: number }> = {
	campHarrow: { x: 48, z: 112 },
	campMoss: { x: 32, z: 68 },
	campTallow: { x: 118, z: 112 },
	campVesk: { x: 82, z: 126 },
	campRedhand: { x: 140, z: 58 }
}

const moot: MapScript = (editor) => {
	const map = fresh(editor, {
		name: 'The Hill Moot',
		description: 'Year 7: the Beacon Tor and the five clans camped round it, the fire on its top, a ring for a duel.',
		width: WINDOW.width,
		depth: WINDOW.depth,
		tile: 'hillTurf',
		players: [
			{ id: PLAYER, name: 'The Aldaren', team: 1, color: [0.36, 0.45, 0.58], controller: 'person', start: { x: 78, z: 30 } },
			{ id: ENEMY, name: 'Clan Redhand', team: 2, color: [0.7, 0.18, 0.14], controller: 'computer' },
			{ id: ALLY, name: 'The clans', team: 3, color: [0.6, 0.3, 0.18], controller: 'computer' }
		],
		environment: 'tor-snow'
	})
	drawSheet(map, WINDOW)

	// ---- the Tor: a hill rising to a flat stone top, the road winding up its south face
	raise(map, circle(TOR.x, TOR.z, 24), (x, z, was) => was + Math.max(0, 1 - Math.hypot(x - TOR.x, z - TOR.z) / 24) * 3.2)
	paint(map, circle(TOR.x, TOR.z, 9), 'torStone')
	paint(map, band(ROAD, 3), 'track')
	path(map, 'torRoad', ROAD, 3)
	place(map, UNIT.kraalFire, ALLY, TOR, { name: 'fire' })
	place(map, UNIT.compactStone, ALLY, { x: TOR.x - 4, z: TOR.z + 1 }, { name: 'stone' })
	place(map, UNIT.beacon, ALLY, { x: TOR.x + 5, z: TOR.z + 4 })
	// the ring on the south shoulder, its turf trodden
	paint(map, circle(TOR.x + 2, TOR.z - 18, 6), 'meadow')

	// ---- the camps: tents round a fire, each chief by his own; Redhand's forty fires apart in the east
	for (const [name, at] of Object.entries(CAMPS)) camp(map, at, name === 'campRedhand' ? ENEMY : ALLY, name === 'campRedhand' ? 10 : 6)
	place(map, UNIT.tarin, ALLY, { x: CAMPS.campHarrow.x + 2, z: CAMPS.campHarrow.z - 2 }, { name: 'tarin', level: 7 })
	place(map, UNIT.chiefMoss, ALLY, { x: CAMPS.campMoss.x + 2, z: CAMPS.campMoss.z - 2 }, { name: 'moss' })
	place(map, UNIT.chiefTallow, ALLY, { x: CAMPS.campTallow.x - 2, z: CAMPS.campTallow.z - 2 }, { name: 'tallow' })
	place(map, UNIT.rook, ALLY, { x: CAMPS.campTallow.x + 3, z: CAMPS.campTallow.z - 3 }, { name: 'rook' })
	place(map, UNIT.mael, ALLY, { x: CAMPS.campTallow.x + 5, z: CAMPS.campTallow.z + 3 }, { name: 'tallowWife' })
	place(map, UNIT.chiefVesk, ALLY, { x: CAMPS.campVesk.x - 2, z: CAMPS.campVesk.z - 2 }, { name: 'vesk' })
	place(map, UNIT.brannoc, ENEMY, { x: CAMPS.campRedhand.x - 3, z: CAMPS.campRedhand.z }, { name: 'brannoc', level: 7 })
	for (let i = 0; i < 40; i++) {
		const turn = (i / 40) * Math.PI * 2
		const far = 8 + (i % 3) * 3
		place(map, i % 4 ? UNIT.spearman : UNIT.horseArcher, ENEMY, {
			x: CAMPS.campRedhand.x + Math.cos(turn) * far,
			z: CAMPS.campRedhand.z + Math.sin(turn) * far
		})
	}
	for (let i = 0; i < 8; i++)
		place(map, UNIT.kraalFire, ENEMY, { x: CAMPS.campRedhand.x + 6 + (i % 4) * 4, z: CAMPS.campRedhand.z - 12 + Math.floor(i / 4) * 24 })
	// Ysolt's tent between Harrow's camp and the Tor
	place(map, UNIT.hut, ALLY, { x: 60, z: 96 })
	place(map, UNIT.ysolt, ALLY, { x: 62, z: 94 }, { name: 'ysolt' })
	// clansfolk at the camps
	for (const [name, at] of Object.entries(CAMPS))
		if (name !== 'campRedhand')
			for (let i = 0; i < 6; i++) place(map, UNIT.spearman, ALLY, { x: at.x - 6 + (i % 3) * 6, z: at.z + 7 + Math.floor(i / 3) * 2 })

	// ---- the Reach's party at the road's foot; Tomas's camp below with the Wardens
	place(map, UNIT.edrin, PLAYER, { x: 78, z: 30 }, { name: 'edrin', level: 12 })
	place(map, UNIT.anneth, PLAYER, { x: 82, z: 30 }, { name: 'anneth', level: 11 })
	place(map, UNIT.tomas, PLAYER, { x: 70, z: 18 }, { name: 'tomas', level: 8 })
	for (let i = 0; i < 10; i++) place(map, UNIT.warden, PLAYER, { x: 64 + (i % 5) * 2, z: 12 + Math.floor(i / 5) * 2.4 })
	place(map, UNIT.tent, PLAYER, { x: 60, z: 20 })

	// ---- what the rules watch
	region(map, 'tor', circle(TOR.x, TOR.z, 14))
	region(map, 'ring', circle(TOR.x + 2, TOR.z - 18, 6))
	region(map, 'ysoltTent', circle(61, 95, 5))
	for (const [name, at] of Object.entries(CAMPS)) region(map, name, circle(at.x, at.z, 10))
	point(map, 'torFoot', { x: 79, z: 46 })
	point(map, 'tomasCamp', { x: 66, z: 18 })
	point(map, 'redhandAway', { x: 158, z: 40 })
	camera(map, 'tor', { x: TOR.x, z: TOR.z, distance: 30, yaw: 0, pitch: 0.6 })

	// the moot gathers in the afternoon of the first snow, the fire lit at dusk
	map.day = { start: 16, still: true }
	expectNames(map, MISSION_NAMES['b2-06-moot'] ?? [])
	dressAll(map)
	life(map)
	frame(map, WINDOW)
	onTheMountain(map)
	// the Caul crosses only the window's corner here, a short deep run nothing sails: wadeable, so the engine's naval
	// navigation has no sliver of deep water to make again from a save (`book-two.md` §11, the thin deep sea)
	for (let i = 0; i < map.water.length; i++) if (map.water[i] === 2) map.water[i] = 1
}

/** The tracks between the camps round the mountain, from the road's foot: each a line of points of the play area */
const TRACKS: Vec2[][] = [
	[
		{ x: 76, z: 28 },
		{ x: 58, z: 38 },
		{ x: 42, z: 52 },
		{ x: 32, z: 68 }
	],
	[
		{ x: 32, z: 68 },
		{ x: 34, z: 90 },
		{ x: 48, z: 112 }
	],
	[
		{ x: 48, z: 112 },
		{ x: 60, z: 96 },
		{ x: 62, z: 94 }
	],
	[
		{ x: 48, z: 112 },
		{ x: 64, z: 122 },
		{ x: 82, z: 126 }
	],
	[
		{ x: 82, z: 126 },
		{ x: 100, z: 122 },
		{ x: 118, z: 112 }
	],
	[
		{ x: 82, z: 46 },
		{ x: 110, z: 42 },
		{ x: 140, z: 58 }
	],
	[
		{ x: 118, z: 112 },
		{ x: 134, z: 86 },
		{ x: 140, z: 58 }
	],
	[
		{ x: 70, z: 18 },
		{ x: 76, z: 28 }
	]
]

/** The Lowmarch's placeholder scenery, which the mountain's painted growth takes the place of */
const PLACEHOLDERS = /doodads\/(hillBirch|rockHill|heatherClump|seaThorn|rockSalt|haystack|driftwood|bogOak|standingStone|oathStone)\.glb/

/**
 * The Tor made the snow mountain, after the frame (its heights over the play area and the margin alike): laid on the
 * ground, the places the mission stands its things levelled, the road and the tracks cut, the ground painted by height
 * and steepness, and the slopes grown with firs and rocks
 */
function onTheMountain(map: GameMap): void {
	const margin = marginOf(WINDOW.width, WINDOW.depth)
	const at = (point: Vec2) => ({ x: point.x + margin, z: point.z + margin })
	// the mountain turned half round (its gentle side south), the summit on the Tor's fire: 200 cells across, a third its height
	const base = Math.min(...Array.from(map.ground))
	const rise = mountain(map, { at: at({ x: 107.4, z: 45 }), across: 200, height: 0.34, turn: Math.PI })
	// no river runs up a mountain: the water goes where it rises
	for (let cell = 0; cell < map.water.length; cell++)
		if (map.water[cell] && rise((cell % map.width) + 0.5, Math.floor(cell / map.width) + 0.5) > 1) map.water[cell] = 0
	// the places levelled: the summit, the ring, the camps, Ysolt's tent, the road's foot, Tomas's camp and the start
	const level = (point: Vec2, radius: number, ease?: number) => flatten(map, at(point), radius, ease)
	const places: [Vec2, number][] = [
		[TOR, 13],
		[{ x: TOR.x + 2, z: TOR.z - 18 }, 8],
		...Object.entries(CAMPS).map(([name, point]): [Vec2, number] => [
			name === 'campRedhand' ? { x: point.x + 4, z: point.z } : point,
			name === 'campRedhand' ? 18 : 12
		]),
		[{ x: 61, z: 95 }, 5],
		[{ x: 79, z: 46 }, 5],
		[{ x: 66, z: 16 }, 9],
		[{ x: 80, z: 30 }, 6]
	]
	for (const [point, radius] of places) level(point, radius)
	// the road up the Tor and the tracks round it, through the places levelled: graded into them, never a step
	carve(map, ROAD.map(at), { width: 5, ease: 6, grade: 0.3 })
	for (const track of TRACKS) carve(map, track.map(at), { width: 4, ease: 6, grade: 0.3 })
	// the ground by its height and steepness
	const heights = Array.from(map.ground)
	const top = Math.max(...heights)
	const patches = noise(23, 7)
	const fine = noise(29, 3)
	const roads = new Set([tileIndex('track'), tileIndex('torStone'), tileIndex('meadow')])
	const onRoad = new Uint8Array(map.width * map.depth)
	for (const line of [ROAD, ...TRACKS]) {
		const points = line.map(at)
		for (let i = 0; i + 1 < points.length; i++) {
			const [a, b] = [points[i], points[i + 1]]
			const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
			for (let k = 0; k <= steps; k++)
				for (let dz = -1; dz <= 1; dz++)
					for (let dx = -1; dx <= 1; dx++) {
						const [x, z] = [Math.floor(a.x + ((b.x - a.x) * k) / steps + dx), Math.floor(a.z + ((b.z - a.z) * k) / steps + dz)]
						if (x >= 0 && z >= 0 && x < map.width && z < map.depth) onRoad[z * map.width + x] = 1
					}
		}
	}
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			const cell = z * map.width + x
			if (map.water[cell]) continue
			const height = (heights[z * (map.width + 1) + x] - base) / (top - base)
			const steep = steepness(map, x, z)
			const patch = patches(x, z)
			const speck = fine(x, z)
			const pick = (tile: WardenTile) => (map.tiles[cell] = tileIndex(tile))
			if (onRoad[cell]) pick(height > 0.4 ? 'snowTrodden' : 'dirtRoad')
			else if (roads.has(map.tiles[cell])) pick(height > 0.4 ? 'snowTrodden' : map.tiles[cell] === tileIndex('torStone') ? 'greyRock' : 'patchyGrass')
			else if (steep > 0.62) pick(patch > 0.5 ? 'darkRock' : 'greyRock')
			else if (height + (speck - 0.5) * 0.1 > 0.56) pick(patch > 0.62 ? 'snowTrodden' : 'snowDeep')
			else if (height + (speck - 0.5) * 0.12 > 0.34) pick(steep > 0.42 ? 'greyRock' : patch > 0.58 ? 'paleScree' : 'snowTrodden')
			else if (height + (speck - 0.5) * 0.12 > 0.16)
				pick(steep > 0.45 ? 'mossRock' : patch < 0.24 ? 'snowTrodden' : patch > 0.55 ? 'mossHeath' : 'patchyGrass')
			else if (map.tiles[cell] !== tileIndex('bog')) pick(steep > 0.45 ? 'mossRock' : patch > 0.6 ? 'mossHeath' : 'grass')
		}
	// no stretch of one ground twenty cells square, as on every map (`vary`)
	vary(map)
	// the growth: the placeholders gone, firs up the slopes, the low woods, rocks on the heights and the steeps, the grass below
	map.doodads = map.doodads.filter((each) => !PLACEHOLDERS.test(each.model))
	painted(map)
	const all = rect(0, 0, map.width, map.depth)
	const altitude = (x: number, z: number) => (heights[z * (map.width + 1) + x] - base) / (top - base)
	const free = (x: number, z: number) => !onRoad[z * map.width + x]
	grow(map, all, 'pineWood', { seed: 401, where: (x, z) => free(x, z) && altitude(x, z) < 0.2 })
	grow(map, all, 'mountainPines', { seed: 411, where: (x, z) => free(x, z) && altitude(x, z) >= 0.2 && altitude(x, z) < 0.5 })
	grow(map, all, 'understory', { seed: 421, density: 0.1, where: (x, z) => free(x, z) && altitude(x, z) < 0.3 })
	grow(map, all, 'snowRocks', { seed: 431, where: (x, z) => free(x, z) && altitude(x, z) >= 0.45 })
	grow(map, all, 'rocks', { seed: 441, density: 0.3, where: (x, z) => free(x, z) && steepness(map, x, z) > 0.45 })
	grow(map, all, 'meadowCover', { seed: 451, density: 0.035, where: (x, z) => free(x, z) && altitude(x, z) < 0.3 })
	// the sun's shadows in two parts, not the quality's three: a third of the shadows' draws, which with the Tor's woods
	// were a quarter of a frame (the far part's shadows are a few pixels across at the game's zoom)
	map.environment = { ...map.environment, ...natureLook(map), shadows: { cascades: 2 } }
}
export default moot
