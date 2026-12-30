/**
 * Chapter 1, "The Endless War": the causeway to Lantern Harbor, and the low fields behind it that lie deeper than the sea. The whole plan
 * of the chapter can be seen in it: the sea in the north stands five high over the land it is kept from. From the south up:
 *
 *	marsh       grey pools and mud from edge to edge, which nobody crosses but by the causeway, and by a row of planks in its south
 *	causeway    the only road, straight from the west, where Windhollow comes from, to the wall of earth and stakes that Orsen holds
 *	camp        behind the wall, on the one dry hill: tents, those who can't stand
 *	pans        salt pans; the path behind them goes from the camp to the villages, unseen from the road
 *	fields      Low Haven with its mill, Saltmarsh with its bell, Eel End on its stilts; the army fills them as the road is held
 *	high road   up the east side, over everything the sea could reach, to the dyke's end
 *	dyke        black timber along the whole north, its crown walked to the headland with the gate house, the gate beside it
 */
import { existsSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import { ALLY, PEOPLES, PLAYER } from '../../src/ids'
import type { LandTile } from '../../src/game/tiles'
import { environments } from '../../src/look/environments'
import { CAMP, CROWN, DYKE, EEL_END, FIELDS, GATE, HOUSE, LOW_HAVEN, MILL, SALTMARSH, SEA } from '../../src/game/missions/causeway/places'
import {
	alive,
	along,
	around,
	beside,
	both,
	box,
	camera,
	circle,
	disc,
	doodad,
	type DoodadOptions,
	ease,
	effect,
	either,
	type Field,
	finish,
	fresh,
	heightAt,
	keep,
	light,
	not,
	paint,
	paintSteep,
	patches,
	path,
	place,
	placesAlong,
	point,
	raise,
	rect,
	region,
	road,
	rough,
	sculpt,
	slopeAt,
	sow,
	STYLE,
	times,
	wearDown,
	wood
} from './lib'

const at = (x: number, z: number): Vec2 => ({ x, z })
const SOUTH = Math.PI
/** A rectangle by its middle, its edge soft on its inside */
const oblong = (x: number, z: number, width: number, depth: number, edge = 1): Field =>
	box(x - width / 2, z - depth / 2, x + width / 2, z + depth / 2, edge)

/** The causeway's top, and the middle of it */
const TOP = 4.4
const ROAD_Z = 64
/** The wall across it: from its foot in the west to where its ramp ends in the east */
const RAMPART = { foot: 122.4, from: 126, to: 130.5, ramp: 137, top: 7.2 }

/** The high road from the camp to the dyke's end, and the dyke's crown to the headland */
const HIGH_ROAD = [at(163, 65), at(180, 67), at(191, 76), at(196, 92), at(197, 110), at(198, 130), at(197, 148), at(192, 161), at(184, 168)]
const CROWN_WAY = [at(184, 168), at(160, 168), at(140, 168.5), at(127, 171), at(127, 176)]
/** Down from the high road to the fields: what the army is after, and the families' way out */
const RAMP = [at(197, 118), at(186, 119), at(174, 120), at(160, 121)]
/** The path nobody has to know: from the camp's north side past the pans to Low Haven, on to Saltmarsh and Eel End */
const PANS_PATH = [at(149, 72), at(151, 82), at(147, 92), at(149, 103), at(148, 114)]
const SALT_PATH = [at(144, 117), at(130, 113), at(118, 111), SALTMARSH]
const EEL_PATH = [at(104, 113), at(92, 117), at(82, 122), EEL_END]
/** The way the army comes down from the west, and the row of planks over the south marsh */
const ARMY = [at(34, 100), at(48, 116), at(60, 134), at(84, 142), at(112, 144), at(134, 146)]
const PLANKS = [at(48, 40), at(70, 38), at(94, 41), at(116, 39), at(134, 42), at(143, 50)]
/** The sluice's bed from the gate to the ditches */
const SLUICE = [at(GATE.x, 157), at(GATE.x, 148), at(104, 138), at(104, 129)]
const DITCHES = [
	[at(-10, 133), at(40, 130), at(66, 135), at(104, 129), at(128, 131), at(160, 129), at(178, 133)],
	[at(-10, 151), at(52, 148), at(80, 151), at(106, 148), at(150, 151), at(182, 148)],
	[at(84, 151), at(86, 133)],
	[at(128, 131), at(131, 150)]
]

const models = join(import.meta.dirname, '../../public/models/harrowfell')
const harrowfell = (name: string) => `harrowfell/${name}`
/** The first of these models that is there: what is still being made stands in for by what is */
const ready = (...names: string[]) => names.find((name) => existsSync(join(models, `${name}.glb`)))

type Thing = [name: string | undefined, x: number, z: number, yaw?: number, options?: DoodadOptions]
/** Things put down by hand: name, place, which way they look in degrees (0 is up the screen, 180 at the play camera) */
function put(map: GameMap, ...things: Thing[]): void {
	for (const [name, x, z, yaw = 0, options = {}] of things)
		if (name) doodad(map, harrowfell(name), { x, z }, { yaw: (yaw * Math.PI) / 180, ...(tintOf(name) && { tint: tintOf(name) }), ...options })
}

/** Everything people own here has been rained on for years: the coast's things without their brightness */
function tintOf(name: string): [number, number, number] | undefined {
	if (/^(net_loft|hay_)/.test(name)) return [0.42, 0.48, 0.62]
	if (/^fisher_house/.test(name)) return [0.55, 0.55, 0.6]
	if (/^(palisade|spikes|stakes|cart|fence)/.test(name)) return [0.62, 0.68, 0.78]
	if (/^(bell_post|sheep)/.test(name)) return [0.5, 0.52, 0.55]
	return undefined
}

const WINDOW = { color: [1, 0.62, 0.3] as [number, number, number], range: 8, intensity: 1.7, flicker: 0.2 }
const LAMP = { height: 2.7, color: [1, 0.66, 0.34] as [number, number, number], range: 8, intensity: 1.8, flicker: 0.2, when: 'always' as const }
/** (low and not strong: whoever sits by it is lit from under on one side, and keeps a dark one) */
const EMBERS = { height: 0.5, color: [1, 0.56, 0.28] as [number, number, number], range: 8.5, intensity: 0.95, flicker: 0.4, when: 'always' as const }

export default function causeway(): GameMap {
	const map = fresh({
		id: 'causeway',
		name: 'The Endless War',
		description: 'One road through the marsh, and the sea standing higher than the land',
		played: { width: 200, depth: 176 },
		margin: 28,
		tile: 'fenMud',
		height: 1.4,
		environment: environments.causeway
	})
	map.players[0].start = CAMP
	map.players = [
		{ ...map.players[0], ...PEOPLES.brinehold },
		{ id: 2, name: 'The villages', team: 1, color: [0.62, 0.6, 0.52], controller: 'nobody' },
		{ ...map.players[1], id: 3, ...PEOPLES.windhollow, start: undefined },
		{ id: 4, name: 'The gate watch', team: 3, color: [0.4, 0.5, 0.56], controller: 'nobody' }
	]

	// ---- the land's shape

	const uneven = rough(12, 9, 3)
	const hills = rough(27, 44, 4)
	raise(
		map,
		() => 1,
		(x, z) => (uneven(x, z) - 0.5) * 0.7
	)
	/** The land that is worked, from the marsh to the dyke's foot */
	const fields: Field = (x, z) => ease(92, 100, z + (uneven(x + 80, z) - 0.5) * 8) * ease(DYKE.to, DYKE.to - 1, z)
	sculpt(map, fields, (x, z) => FIELDS + (uneven(x * 1.3, z * 1.3) - 0.5) * 0.35)
	// where the marsh ends: the west, from which the army comes, and the country of the city in the east
	const west: Field = (x, z) => ease(49, 31, x + (hills(x, z) - 0.5) * 16) * ease(DYKE.to, DYKE.to - 8, z)
	sculpt(map, west, (x, z) => 5 + hills(x, z) * 5 * ease(40, 8, x))
	const east: Field = (x, z) => ease(189, 199, x + (hills(x, z) - 0.5) * 5) * ease(DYKE.to + 1, DYKE.to - 1, z)
	sculpt(map, east, (x, z) => 6 + ease(204, 250, x) * (4 + hills(x, z) * 9))

	// the camp's hill, the causeway, the wall across it
	const hill = both(disc(CAMP.x + 1, CAMP.z, 15, 5), (x) => ease(130, 134, x))
	sculpt(map, hill, TOP)
	const causewayAt: Field = (x, z) => ease(8.4, 5, Math.abs(z - ROAD_Z)) * ease(26, 40, x) * ease(196, 184, x)
	sculpt(map, causewayAt, TOP)
	const wall: Field = (x, z) =>
		ease(17.5, 14, Math.abs(z - ROAD_Z)) * (x < RAMPART.from ? ease(RAMPART.foot, RAMPART.from - 0.6, x) : ease(RAMPART.ramp, RAMPART.to, x))
	const gap: Field = (_x, z) => ease(3.1, 2.4, Math.abs(z - ROAD_Z))
	sculpt(map, both(wall, not(gap)), RAMPART.top)

	// the dyke, the sea behind it, the headland
	const dyke: Field = (x, z) =>
		(z > DYKE.to + 0.4
			? 0
			: z >= DYKE.from
				? 1
				: ease(DYKE.foot, DYKE.from, z) * 0 + Math.min(1, Math.max(0, (z - DYKE.foot) / (DYKE.from - DYKE.foot)))) * ease(212, 200, x)
	sculpt(map, dyke, CROWN)
	seaBehind(map, uneven)
	// (the gate stands in front of the dyke: the ground goes up steep behind its leaves, and is never seen while they are shut)
	const bay = both(oblong(GATE.x, 160.6, 11.4, 4.6, 0.2))
	sculpt(map, bay, FIELDS - 0.2)

	for (const [line, width] of [[SLUICE, 7], ...DITCHES.map((line) => [line, 2.6] as const)] as const) ditch(map, line, width)

	// the ways: each cut so that it is walked
	road(map, HIGH_ROAD, { name: 'high-road', width: 5, wander: 1.5, tile: 'mudWay', others: [['shingle', 0.25, 4]], grade: 0.28, seed: 4 })
	road(map, RAMP, { name: 'ramp', width: 5, wander: 1, tile: 'mudWay', others: [['fenMud', 0.25, 4]], grade: 0.32, seed: 5 })
	road(map, PANS_PATH, { name: 'pans-path', width: 3.4, wander: 1.4, tile: 'mudWay', others: [['fenMud', 0.3, 4]], grade: 0.34, seed: 6 })
	road(map, SALT_PATH, { name: 'salt-path', width: 3, wander: 1.2, tile: 'mudWay', others: [['fenMud', 0.3, 4]], grade: 0.3, seed: 7 })
	road(map, EEL_PATH, { name: 'eel-path', width: 3, wander: 1.2, tile: 'mudWay', others: [['fenMud', 0.35, 4]], grade: 0.3, seed: 8 })
	const army = road(map, ARMY, { name: 'army', width: 7, wander: 2, tile: 'mudWay', others: [['fenMud', 0.45, 5]], grade: 0.32, seed: 9 })
	for (const spot of [LOW_HAVEN, SALTMARSH, EEL_END]) sculpt(map, disc(spot.x, spot.z, 11, 5), (_x, _z, was) => was * 0.3 + 0.7 * (FIELDS + 0.35))
	planks(map)
	path(map, 'causeway', [at(36, 64), at(60, 64), at(90, 64), at(118, 64), at(127, 64), at(140, 64), at(152, 65)], 8)
	path(map, 'planks', PLANKS, 3)
	path(map, 'crown', CROWN_WAY, 5)
	path(map, 'to-gate-house', [...HIGH_ROAD, ...CROWN_WAY.slice(1)], 5)
	path(map, 'flood', [at(GATE.x, 163), at(GATE.x, 150), at(105, 136), at(106, 118), at(108, 98)], 60)

	// ---- marsh water, then paint

	const dry = either(causewayAt, hill, wall, fields, west, east, along(PANS_PATH, 5, 3), along(PLANKS, 3, 2))
	const marsh: Field = (x, z) => (z > 101 ? 0 : 1 - Math.min(1, dry(x, z) * 3))
	pools(map, marsh)
	pans(map)

	const sides = both(either(causewayAt, wall), (x, z) => (slopeAt(map, x, z) > 0.5 ? 1 : 0))
	paint(map, marsh, 'fenMud', ['poorGrass', 0.3, 12])
	paint(map, fields, 'poorGrass', ['fenMud', 0.16, 10])
	for (const strip of STRIPS) paint(map, inStrip(strip, 0.2), strip.under)
	paint(map, west, 'poorGrass', ['stubble', 0.3, 16], ['fenMud', 0.12, 9])
	paint(map, east, 'poorGrass', ['stubble', 0.3, 16], ['fenMud', 0.12, 9])
	paint(
		map,
		both(causewayAt, (x, z) => (slopeAt(map, x, z) < 0.5 ? 1 : 0)),
		'wetFlags',
		['fenMud', 0.34, 5]
	)
	paint(map, sides, 'poorGrass', ['fenMud', 0.35, 6])
	paint(map, hill, 'fenMud', ['poorGrass', 0.16, 7])
	paint(map, disc(CAMP.x, CAMP.z, 9, 4), 'mudWay', ['fenMud', 0.4, 5])
	paint(
		map,
		both(wall, (x) => (x > 122 ? 1 : 0)),
		'fenMud',
		['poorGrass', 0.2, 5]
	)
	for (const [line, width] of [
		[HIGH_ROAD, 4],
		[RAMP, 4],
		[PANS_PATH, 2.4],
		[SALT_PATH, 2.2],
		[EEL_PATH, 2.2],
		[army, 6]
	] as const)
		paint(map, along(line, width, 2), 'mudWay', ['fenMud', 0.35, 4])
	for (const spot of [LOW_HAVEN, SALTMARSH, EEL_END]) paint(map, disc(spot.x, spot.z, 9, 4), 'fenMud', ['mudWay', 0.45, 6])
	const headland = disc(HOUSE.x, HOUSE.z - 4, 14.5, 4)
	paint(map, (x, z) => (z > DYKE.to && map.water[Math.floor(z) * map.width + Math.floor(x)] === 0 ? headland(x, z) : 0), 'poorGrass', [
		'fenMud',
		0.25,
		6
	])
	paint(map, disc(HOUSE.x, 175.4, 6, 2.5), 'fenMud', ['shingle', 0.4, 4])
	paint(map, (x, z) => (z >= DYKE.from - 0.5 && z < DYKE.to && x < 200 ? 1 : 0), 'wetPlanks', ['fenMud', 0.2, 4])
	paint(map, (x, z) => (z > DYKE.foot - 1 && z < DYKE.from ? ease(206, 200, x) : 0), 'fenMud')
	for (const [line, width] of [[SLUICE, 8], ...DITCHES.map((each) => [each, 3.6] as const)] as const) paint(map, along(line, width, 1), 'fenMud')
	paintSteep(map, either(west, east), 0.9, 'fenMud')
	// war has gone over all of this, more than once
	for (const [x, z, radius] of [
		[116, 64, 4],
		[98, 66, 3],
		[84, 62, 3],
		[62, 65, 3],
		[92, 124, 5],
		[58, 112, 5],
		[122, 136, 4],
		[168, 140, 5],
		[178, 108, 4]
	] as const)
		paint(map, disc(x, z, radius, 2.5), 'cinder', ['ash', 0.3, 3], ['fenMud', 0.3, 3])

	keepPlaces(map)

	// ---- what grows: little, and most of it dry

	const ways = either(
		along(HIGH_ROAD, 5, 1),
		along(RAMP, 5, 1),
		along(PANS_PATH, 3, 1),
		along(SALT_PATH, 3, 1),
		along(EEL_PATH, 3, 1),
		along(army, 7, 1)
	)
	const villages = either(...[LOW_HAVEN, SALTMARSH, EEL_END].map((spot) => disc(spot.x, spot.z, 9, 4)))
	sow(
		map,
		both(fields, not(ways), not(plots), not(villages), (_x, z) => (z < DYKE.foot - 1.5 ? 1 : 0), patches(47, 7, 0.5)),
		STYLE.stormGrass
	)
	sow(map, both(either(west, east), not(ways), patches(5, 13, 0.45)), STYLE.stormGrass)
	sow(map, both(marsh, patches(9, 6, 0.55)), STYLE.stormGrass)
	sow(
		map,
		both(headland, (_x, z) => (z > DYKE.to + 1.5 ? 1 : 0), not(disc(HOUSE.x, 175, 7, 2)), patches(15, 5, 0.6)),
		STYLE.stormGrass
	)
	wood(
		map,
		both(east, (x) => ease(206, 222, x), patches(61, 18, 0.5, 0.3)),
		'dead',
		{ density: 0.9 }
	)
	wood(
		map,
		both(west, (x) => ease(34, 20, x), patches(63, 16, 0.5, 0.3)),
		'dead',
		{ density: 0.8 }
	)
	wood(map, both(marsh, patches(73, 12, 0.14, 0.2)), 'dead', { density: 0.35, glades: 0.6 })

	dressCauseway(map)
	dressWall(map)
	dressCamp(map)
	dressDyke(map)
	dressGate(map)
	dressPans(map)
	dressLowHaven(map)
	dressSaltmarsh(map)
	dressEelEnd(map)
	dressFields(map)
	dressHighRoad(map)
	dressFar(map)
	liveliness(map, marsh, fields)
	namePlaces(map)

	return finish(map, {
		names: [
			'causeway',
			'planks',
			'army',
			'high-road',
			'pans-path',
			'salt-path',
			'eel-path',
			'crown',
			'camp',
			'wall',
			'yard',
			'door',
			'wheel',
			'low-haven',
			'saltmarsh',
			'eel-end'
		],
		apart: ['wheel', 'gate', 'sluice', 'far-west', 'city', 'mill', 'on-wall']
	})
}

/** The sea's face stands behind the dyke along the whole north, but for the headland's rock */
function seaBehind(map: GameMap, uneven: Field): void {
	const row = map.width + 1
	const middle = at(HOUSE.x, HOUSE.z - 4)
	const rocky: Field = (x, z) => ease(17.5, 14, Math.hypot((x - middle.x) * 0.92, z - middle.z) + (uneven(x * 1.4, z * 1.4) - 0.5) * 5)
	for (let z = Math.ceil(DYKE.to + 0.5); z <= map.depth; z++)
		for (let x = 0; x <= map.width; x++) {
			// (the east shore goes on behind the dyke's end as a low beach of rocks)
			const shore = ease(214, 226, x + (uneven(x, z) - 0.5) * 12 - (z - DYKE.to) * 0.55)
			const share = Math.max(rocky(x, z), shore)
			map.ground[z * row + x] = SEA + 0.18 + (CROWN - SEA - 0.18 + shore * 1.5) * share
		}
	for (let z = Math.ceil(DYKE.to + 0.5); z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			const corners = [z * row + x, z * row + x + 1, (z + 1) * row + x, (z + 1) * row + x + 1].map((corner) => map.ground[corner])
			if (Math.max(...corners) < SEA + 0.42) map.water[z * map.width + x] = 2
		}
}

/** A drain between the plots, waded: its water a little under the fields */
function ditch(map: GameMap, line: readonly Vec2[], width: number): void {
	const inside = along(line, width, 1.2)
	sculpt(map, along(line, width + 1, 1.4), FIELDS - 0.32)
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++)
			if (inside(x + 0.5, z + 0.5) > 0.7 && heightAt(map, x + 0.5, z + 0.5) < FIELDS + 0.1) map.water[z * map.width + x] = 1
}

/** Water in the marsh's low places */
function pools(map: GameMap, marsh: Field): void {
	const spots = rough(83, 12, 3)
	const wet: Field = (x, z) => ease(0.49, 0.58, spots(x, z)) * (marsh(x, z) > 0.9 ? 1 : 0)
	sculpt(map, wet, 1.12)
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			const share = wet(x + 0.5, z + 0.5)
			if (share > 0.75 && heightAt(map, x + 0.5, z + 0.5) < 1.3) map.water[z * map.width + x] = share > 0.999 ? 2 : 1
		}
}

/** Square pans of brine between low banks */
function pans(map: GameMap): void {
	for (let row = 0; row < 2; row++)
		for (let column = 0; column < 4; column++) {
			const middle = at(108 + column * 9, 84 + row * 8)
			sculpt(map, oblong(middle.x, middle.z, 8.6, 7.6, 1), 1.75)
			sculpt(map, oblong(middle.x, middle.z, 6.4, 5.2, 0.8), 1.45)
			const inside = oblong(middle.x, middle.z, 5.6, 4.6, 0.1)
			paint(map, oblong(middle.x, middle.z, 9, 8, 0.4), 'wetSand', ['fenMud', 0.3, 4])
			if ((row * 4 + column) % 3 === 1) continue
			for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) if (inside(x + 0.5, z + 0.5) > 0.5) map.water[z * map.width + x] = 1
		}
}

/**
 * The low fields as they are worked: between the ditches, blocks of long narrow strips running from ditch to ditch, each somebody's, with a
 * balk of grass between two. What a strip lies under goes by its place: ploughed, stubble, fallow, drowned
 */
const BLOCKS: [x0: number, x1: number, z0: number, z1: number][] = [
	[52, 84, 134, 148],
	[88, 101, 133, 147],
	[108, 129, 133, 146],
	[134, 182, 134, 148],
	[60, 100, 99, 107],
	[116, 141, 100, 107],
	[154, 184, 100, 114],
	[84, 100, 119, 127],
	[108, 138, 119, 128],
	[160, 186, 125, 130],
	[56, 100, 152, 157.5],
	[112, 184, 152, 157.5]
]
/** From one balk to the next */
const STRIP = 5.4
const dice = (x: number, n: number) => Math.abs(Math.sin(x * 12.9898 + n * 78.233) * 43758.5453) % 1
interface Strip {
	x: number
	z: number
	width: number
	depth: number
	under: LandTile
}
const STRIPS: Strip[] = BLOCKS.flatMap(([x0, x1, z0, z1], block) => {
	const count = Math.max(1, Math.round((x1 - x0) / STRIP))
	const width = (x1 - x0) / count
	return Array.from({ length: count }, (_, i): Strip => {
		const luck = dice(block * 7 + i, 5)
		const under = luck < 0.42 ? 'plough' : luck < 0.72 ? 'stubble' : luck < 0.9 ? 'poorGrass' : 'fenMud'
		return { x: x0 + width * (i + 0.5), z: (z0 + z1) / 2, width: width - 1, depth: z1 - z0 - 1, under }
	})
})
const inStrip = ({ x, z, width, depth }: Strip, edge = 0.5): Field => oblong(x, z, width, depth, edge)
const plots: Field = (x, z) =>
	STRIPS.reduce((most, strip) => (Math.abs(x - strip.x) > 6 || most === 1 ? most : Math.max(most, inStrip(strip)(x, z))), 0)

/** The row of planks over the south marsh: a bank just out of the water, boards laid on it */
function planks(map: GameMap): void {
	sculpt(map, along(PLANKS, 3, 2.4), (_x, _z, was) => Math.max(was, 1.75))
	wearDown(map, along([at(130, 41), at(143, 52)], 6, 4), 6)
	paint(map, along(PLANKS, 2.4, 1), 'fenMud', ['moss', 0.3, 4])
	keep(map, along(PLANKS, 3, 1), 'open')
}

/** Ground that fights and people need free */
function keepPlaces(map: GameMap): void {
	keep(map, oblong(82, ROAD_Z, 96, 12, 1), 'bare')
	for (const [spot, radius] of [
		[CAMP, 14],
		[LOW_HAVEN, 7],
		[SALTMARSH, 7],
		[EEL_END, 7],
		[at(127, 174), 8],
		[at(196, 110), 7],
		[at(190, 160), 6]
	] as const)
		keep(map, disc(spot.x, spot.z, radius, 1), 'open')
	keep(map, oblong(110, 168, 190, 8, 0.5), 'bare')
	keep(map, disc(HOUSE.x, 174.5, 6.5, 1), 'bare')
	keep(map, oblong(110, 162, 200, 8, 0.5), 'bare')
}

/** What four hundred years have left on the one road there is */
function dressCauseway(map: GameMap): void {
	const line = [at(30, ROAD_Z), at(121, ROAD_Z)]
	for (const side of [-1, 1])
		beside(map, line, [harrowfell('mooring_post_1'), harrowfell('mooring_post_2'), harrowfell('milestone')], {
			every: 6.5,
			aside: 5.6 * side,
			share: 0.6,
			uneven: 0.5,
			seed: 21 + side
		})
	put(
		map,
		[ready('gallows_1'), 112, 69.6, 200, { blocks: 0.5 }],
		[ready('gibbet_1'), 88, 58.6, 150],
		[ready('gibbet_2', 'gibbet_1'), 66, 69.4, 215],
		[ready('stakes_1', 'spikes'), 117.5, 58.5, 250],
		[ready('stakes_2', 'spikes'), 118.5, 69.2, 285],
		[ready('breaking_wheel'), 100, 69.5, 190],
		['spikes', 113, 60.5, 262, { blocks: 1 }],
		['spikes', 114, 67.5, 280, { blocks: 1 }],
		['spikes', 107, 58.8, 268, { blocks: 1 }],
		['burnt_cart', 95, 67.5, 40, { blocks: 1.2 }],
		['cart_wheel', 93, 60, 70],
		['siege_debris', 104, 66],
		['standard_torn_1', 109, 59.4, 200],
		['standard_torn_2', 79, 69, 160],
		[ready('banner_fallen_wind'), 90, 66.5, 80],
		[ready('banner_fallen_salt'), 118, 65, 130]
	)
	around(
		map,
		[at(112, 64), at(98, 64), at(84, 64), at(68, 64), at(54, 64)],
		['fallen_arms_1', 'fallen_arms_2', 'fallen_arms_3', 'arrows_1', 'arrows_2', 'bones_1', 'bones_2'].map(harrowfell),
		{ count: 5, from: 1, to: 6, share: 0.7, seed: 31 }
	)
	// sunk in the marsh either side: what fell off it
	for (const [x, z, name] of [
		[74, 52, 'old_king_3'],
		[103, 76, 'old_king_2'],
		[90, 50, 'wreck_ribs'],
		[58, 77, 'burnt_cart'],
		[120, 80, 'whale_ribs'],
		[64, 48, 'ruin_column_fallen']
	] as const)
		put(map, [name, x, z, x * 5, { y: -0.7, roll: 0.25 }])
	for (let x = 34; x < 122; x += 11) put(map, [`grave_${1 + (x % 3)}`, x + (x % 5), ROAD_Z + (x % 2 ? 9.6 : -9.8), (x * 37) % 360, { y: -0.1 }])
	for (const { x, z, facing } of placesAlong(PLANKS, 4)) put(map, ['dock_worn', x, z, (facing * 180) / Math.PI + 90, { y: -0.35 }])
}

/** The wall of earth and stakes, its gate, what stands on it */
function dressWall(map: GameMap): void {
	const crest = RAMPART.from + 0.7
	for (let k = -4; k <= 4; k++) {
		if (Math.abs(k) < 1) continue
		const z = ROAD_Z + k * 4 + Math.sign(k) * -0.6
		if (Math.abs(z - ROAD_Z) > 16) continue
		put(map, [k === 3 ? 'palisade_broken' : 'palisade', crest, z, 270, { blocks: 1.6 }])
	}
	for (const [z, way] of [
		[ROAD_Z - 12, 255],
		[ROAD_Z - 7, 275],
		[ROAD_Z + 6.4, 265],
		[ROAD_Z + 12, 285]
	] as const)
		put(map, ['spikes', 122.6, z, way, { blocks: 1 }])
	if (ready('wall_gate')) doodad(map, harrowfell('wall_gate'), at(crest, ROAD_Z), { yaw: (270 * Math.PI) / 180, scale: 0.92, name: 'wall-gate' })
	put(
		map,
		['banner_salt', 129.2, ROAD_Z + 4.6, 270, { scale: 1.2 }],
		['banner_salt', 129.2, ROAD_Z - 4.6, 270, { scale: 1.2 }],
		['brazier', 128.6, ROAD_Z + 11.6],
		['brazier', 128.6, ROAD_Z - 9],
		['arrows_1', 129, ROAD_Z + 7],
		['barrel_1', 129.4, ROAD_Z - 11]
	)
	for (const z of [ROAD_Z + 11.6, ROAD_Z - 9]) light(map, at(128.6, z), { ...EMBERS, height: 1.5 })
}

/** Eight hundred, nine if one counts those who can't stand */
function dressCamp(map: GameMap): void {
	const { x, z } = CAMP
	put(
		map,
		[ready('storm_tent_1'), x + 7, z + 9, 215, { blocks: 1.5 }],
		[ready('storm_tent_2'), x + 11, z + 4, 250, { blocks: 1.5 }],
		[ready('storm_tent_1'), x + 11, z - 6, 290, { blocks: 1.5 }],
		[ready('storm_tent_2'), x + 4, z - 11, 340, { blocks: 1.5 }],
		[ready('storm_tent_1'), x - 5, z - 12, 20, { blocks: 1.5 }],
		[ready('storm_tent_2'), x - 8, z + 11, 160, { blocks: 1.5 }],
		['war_table', x + 5.4, z + 3.4, 200, { blocks: 1 }],
		['cart', x - 2, z + 10.5, 100, { blocks: 1.2 }],
		['cart', x + 1.5, z - 9, 60, { blocks: 1.2 }],
		['crates', x + 8, z + 0.6, 30, { blocks: 0.9 }],
		['barrels', x + 4, z + 8, 0, { blocks: 0.8 }],
		['cook_pot', x - 3.4, z - 6.4],
		['fallen_arms_2', x - 6, z - 6, 60],
		['standard_torn_1', x + 13, z - 1, 230],
		[ready('gallows_2', 'gallows_1'), x + 6, z - 14, 330, { blocks: 0.5 }],
		['grave_1', x - 11, z - 14, 20],
		['grave_2', x - 9, z - 15, 350],
		['grave_3', x - 7, z - 15.4, 10],
		['grave_1', x + 14, z + 9, 100],
		['cairn_1', x + 15, z + 6]
	)
	for (const [fx, fz] of [
		[x - 2.4, z - 4.6],
		[x + 4.6, z + 6.2],
		[x - 7.6, z + 6.6]
	] as const) {
		put(map, ['campfire', fx, fz])
		light(map, at(fx, fz), EMBERS)
		effect(map, 'campfire', at(fx, fz))
	}
}

/** Black timber: the landward face of the dyke, piles along its sea side, its lamps */
function dressDyke(map: GameMap): void {
	const dice = (x: number, n: number) => Math.abs(Math.sin(x * 12.9898 + n * 78.233) * 43758.5453) % 1
	for (let x = 2; x < 204; x += 4) {
		if (Math.abs(x - GATE.x) > 10.5) {
			const kind = dice(x, 1) < 0.62 ? 1 : dice(x, 2) < 0.6 ? 2 : 3
			// (on its own foot, whatever the ground does there)
			put(map, [`dyke_face_${kind}`, x, DYKE.foot, 180, { y: FIELDS - heightAt(map, x, DYKE.foot) }])
		}
		if (Math.abs(x - (HOUSE.x + 0)) > 15.5)
			put(map, [`dyke_piles_${1 + Math.floor(dice(x, 3) ** 1.6 * 3)}`, x, DYKE.to - 0.1, 0, { y: CROWN - heightAt(map, x, DYKE.to - 0.1) }])
	}
	for (let x = 34; x < 200; x += 16) {
		if (Math.abs(x - GATE.x) < 8 || Math.abs(x - HOUSE.x) < 8) continue
		put(map, ['lamp_post', x, DYKE.from + 0.5, 180, { animation: 'swing' }])
		light(map, at(x, DYKE.from + 0.5), LAMP)
	}
	for (const [x, name, z] of [
		[176, 'crates', 170],
		[170, 'rope_coil', 169.8],
		[153, 'net_rack', 169.6],
		[144, 'barrels', 166],
		[88, 'rope_coil', 170],
		[72, 'crab_pots_1', 169.6],
		[58, 'net_rack', 169.6]
	] as const)
		put(map, [name, x, z, x * 3])
}

/** The sluice, and the gate house on its headland */
function dressGate(map: GameMap): void {
	const { x, z } = HOUSE
	put(
		map,
		['sea_gate', GATE.x, GATE.z, 180, { name: 'sea-gate', y: FIELDS - 0.1 - heightAt(map, GATE.x, GATE.z) }],
		['gate_house', x, z, 180, { name: 'gate-house', blocks: 5.6 }],
		['gate_wheel', x, z + 2.2, 180, { name: 'gate-wheel', y: 0.2 }]
	)
	for (const [dx, dz, turn, scale] of [
		[13, -6, 0.6, 1.5],
		[-12, 2.6, 0.9, 1.25],
		[11.4, 3.6, 0.3, 1.1]
	] as const)
		doodad(map, 'wilds/bare_tree_2', at(x + dx, z + dz), { yaw: turn, scale, tint: [0.62, 0.62, 0.68], blocks: 0.4, roll: -0.3 })
	light(map, at(x - 1.9, z - 5.3), { ...LAMP, height: 2.9, intensity: 0.85 })
	light(map, at(x + 2, z + 0.2), { ...LAMP, height: 5.9, range: 10 })
	put(
		map,
		['stakes_1', x - 13, z - 9, 200],
		['crates', x + 8, z - 5.6, 20, { blocks: 0.9 }],
		['barrels', x + 9.6, z - 3.4, 0, { blocks: 0.8 }],
		['rowboat', x - 9.5, z - 6, 120, { blocks: 1 }],
		['net_rack', x - 11, z - 2.5, 70],
		['grave_1', x + 12, z + 1, 200],
		['grave_2', x + 13.4, z + 1.6, 180],
		['bell_post', x + 6.6, z - 7.4, 190, { blocks: 0.5 }],
		['spikes', x + 9, z - 9.4, 90, { blocks: 1 }],
		['banner_salt', x - 5.4, z - 6.4, 180]
	)
	for (const [sx, sz, kind] of [
		[96, 186, 1],
		[146, 192, 2],
		[156, 181, 3],
		[84, 198, 2],
		[170, 200, 1],
		[60, 184, 3],
		[118, 206, 1]
	] as const)
		put(map, [`sea_stack_${kind}`, sx, sz, sx * 7, { y: -1.6, scale: 0.55 }])
	put(
		map,
		['wreck_mast', 150, 178, 40, { y: -0.6 }],
		['wreck_bow', 74, 192, 130, { y: -1.4 }],
		['buoy', 88, 180, 0, { animation: 'rock' }],
		['buoy', 160, 190, 0, { animation: 'rock' }]
	)
}

function dressPans(map: GameMap): void {
	put(
		map,
		['net_rack', 104, 80, 20],
		['cart', 147, 86, 30, { blocks: 1.2 }],
		['crates', 143.6, 90, 10],
		['barrel_1', 144.6, 84],
		['fence', 126, 98, 90],
		['fence', 131, 98.4, 85],
		['signpost', 151.4, 100, 180],
		['driftwood_1', 113, 100, 60],
		['cairn_2', 142, 97]
	)
}

/** Low Haven: nearest to the camp, its mill turning */
function dressLowHaven(map: GameMap): void {
	const { x, z } = LOW_HAVEN
	put(
		map,
		['dyke_mill', MILL.x, MILL.z, 200, { blocks: 2.6, name: 'mill', animation: 'turn' }],
		[ready('farmhouse_1', 'fisher_house_1'), x + 7, z + 7, 200, { blocks: 2.6, light: WINDOW }],
		[ready('farmhouse_3', 'fisher_house_3'), x - 2, z + 10, 180, { blocks: 2.7, light: WINDOW }],
		[ready('farmhouse_2', 'fisher_house_2'), x + 11, z - 1, 250, { blocks: 2.5, light: WINDOW }],
		[ready('farmhouse_3', 'fisher_house_3'), x - 10, z - 2, 110, { blocks: 2.7 }],
		[ready('farmhouse_1', 'fisher_house_1'), x + 7, z - 8, 320, { blocks: 2.6, light: WINDOW }],
		['net_loft', x + 16, z + 7, 220, { blocks: 2.4 }]
	)
	yard(map, LOW_HAVEN, 41)
	put(
		map,
		['cart', x + 2, z + 5, 120, { blocks: 1.2 }],
		['hay_1', x - 6, z + 6],
		['hay_2', x - 8, z + 5],
		['fence', x - 7, z - 7, 30],
		['bell_post', x + 0.5, z - 5, 180, { blocks: 0.5, scale: 0.8 }]
	)
}

/** Saltmarsh: a street, the bell that everybody would hear, one house that will not empty */
function dressSaltmarsh(map: GameMap): void {
	const { x, z } = SALTMARSH
	put(
		map,
		['bell_post', x - 7, z + 7, 180, { scale: 1.7, blocks: 0.9, name: 'bell' }],
		[ready('farmhouse_3', 'fisher_house_3'), x + 6, z + 7, 200, { blocks: 2.7, light: WINDOW }],
		[ready('farmhouse_1', 'fisher_house_1'), x - 1, z + 9, 180, { blocks: 2.6, light: WINDOW, name: 'old-house' }],
		[ready('farmhouse_2', 'fisher_house_2'), x + 9, z - 4, 260, { blocks: 2.5, light: WINDOW }],
		[ready('farmhouse_1', 'fisher_house_1'), x - 10, z - 3, 100, { blocks: 2.6 }],
		['net_loft', x - 3, z - 9, 350, { blocks: 2.4 }],
		[ready('farmhouse_2', 'fisher_house_2'), x + 5, z - 10, 20, { blocks: 2.5, light: WINDOW }]
	)
	yard(map, SALTMARSH, 43)
	put(map, ['fence', x + 3, z + 5, 10], ['fish_rack', x + 1, z - 6, 80], ['cart', x - 5, z - 5, 200, { blocks: 1.2 }])
}

/** Eel End: sheds on stilts over the drains, farthest out, where the riders are already */
function dressEelEnd(map: GameMap): void {
	const { x, z } = EEL_END
	put(
		map,
		['net_loft', x - 6, z + 6, 160, { blocks: 2.4, light: WINDOW }],
		['net_loft', x + 5, z + 7, 200, { blocks: 2.4 }],
		['net_loft', x + 9, z - 2, 260, { blocks: 2.4, light: WINDOW }],
		[ready('farmhouse_2', 'fisher_house_2'), x - 9, z - 3, 100, { blocks: 2.5, light: WINDOW }],
		[ready('farmhouse_1', 'fisher_house_1'), x + 1, z - 9, 0, { blocks: 2.6 }],
		['dock_worn', x + 1, z + 10, 0],
		['dock_end', x + 5, z + 11, 0]
	)
	yard(map, EEL_END, 47)
	put(
		map,
		['rowboat', x + 8, z + 10.5, 80],
		['crab_pots_1', x - 2, z + 8],
		['crab_pots_2', x + 2.5, z + 5.5],
		['fish_rack', x - 4, z - 6, 40],
		['burnt_cart', x - 11, z + 3, 60, { blocks: 1.2 }]
	)
	effect(map, 'smoke', at(x - 11, z + 3))
}

/** A village's small things */
function yard(map: GameMap, spot: Vec2, seed: number): void {
	around(map, [spot], ['crates', 'barrels', 'net_rack', 'rope_coil', 'crate_1', 'barrel_1', 'crab_pots_1', 'cart_wheel'].map(harrowfell), {
		count: 16,
		from: 6,
		to: 12,
		share: 0.75,
		seed
	})
	beside(map, [at(spot.x - 12, spot.z - 12), at(spot.x + 12, spot.z - 13)], harrowfell('fence'), {
		tint: tintOf('fence'),
		every: 2.1,
		aside: 0,
		share: 0.7,
		uneven: 0.25,
		seed
	})
}

/** Plots with hay left to rot, burnt farms, graves, scarecrows of the last war */
function dressFields(map: GameMap): void {
	for (const [i, [x0, x1, z0, z1]] of BLOCKS.entries()) {
		beside(map, [at(x0, z0 - 0.3), at(x1, z0 - 0.3)], harrowfell('fence'), {
			tint: tintOf('fence'),
			every: 2.1,
			aside: 0,
			share: 0.5,
			uneven: 0.2,
			seed: 60 + i
		})
		// what the plough turned up, carried to the corner, year after year
		around(map, [at(x0 + 0.6, z1 - 0.6)], ['forest/rock_medium_1', 'forest/rock_medium_2', 'forest/pebble_round_2', 'forest/pebble_square_1'], {
			count: 7,
			from: 0,
			to: 1.3,
			share: 1,
			scale: [0.35, 0.7],
			tint: [0.8, 0.82, 0.88],
			seed: 80 + i
		})
	}
	for (const [i, { x, z, width, depth, under }] of STRIPS.entries()) {
		const balk = [at(x + width / 2 + 0.5, z - depth / 2), at(x + width / 2 + 0.5, z + depth / 2)]
		if (dice(i, 9) < 0.3)
			beside(map, balk, ['wilds/bare_tree_1', 'wilds/bare_tree_3', 'wilds/bare_tree_4'], {
				every: 0.8,
				aside: 0,
				share: 0.85,
				uneven: 0.35,
				scale: [0.24, 0.42],
				tint: [0.6, 0.6, 0.66],
				seed: 90 + i
			})
		if (under === 'stubble')
			around(map, [at(x, z)], ['hay_1', 'hay_2'].map(harrowfell), { count: 3, from: 1, to: 2.2, share: 0.5, tint: [0.4, 0.46, 0.6], seed: 70 + i })
	}
	put(
		map,
		[ready('farmhouse_1_ruin', 'burnt_cart'), 92, 124, 160, { blocks: 2 }],
		[ready('farmhouse_2_ruin', 'burnt_cart'), 168, 140, 200, { blocks: 2 }],
		[ready('farmhouse_1_ruin', 'burnt_cart'), 58, 111, 130, { blocks: 2 }],
		[ready('gallows_tree', 'gallows_1'), 122, 136, 180, { blocks: 0.6 }],
		[ready('gibbet_1'), 84, 139, 200],
		[ready('stakes_2'), 52, 128, 160],
		['old_king_2', 178, 154, 200, { y: -0.6, roll: 0.12, blocks: 1.6 }]
	)
	for (const [x, z] of [
		[80, 111],
		[98, 121],
		[136, 107],
		[160, 146],
		[112, 152],
		[62, 150],
		[174, 126]
	] as const)
		around(map, [at(x, z)], ['grave_1', 'grave_2', 'grave_3', 'cairn_1', 'fallen_arms_1', 'bones_1'].map(harrowfell), {
			count: 6,
			from: 0.5,
			to: 3.4,
			share: 0.7,
			seed: x
		})
	// boards over the ditches where the ways cross them
	put(map, ['bridge_wood', 104, 143, 90, { y: 0.1 }], ['bridge_wood', 131, 145.6, 90, { y: 0.1 }])
}

function dressHighRoad(map: GameMap): void {
	beside(map, HIGH_ROAD, harrowfell('milestone'), { every: 24, aside: 3.6, uneven: 0.4, seed: 5 })
	beside(map, HIGH_ROAD, ['wilds/bare_tree_1', 'wilds/bare_tree_3', 'forest/dead_tree_2'], {
		every: 13,
		aside: 8,
		share: 0.6,
		uneven: 2.5,
		blocks: 0.4,
		scale: [0.9, 1.4],
		seed: 13
	})
	put(
		map,
		['cart', 200.4, 104, 170, { blocks: 1.2 }],
		['crates', 200.6, 108, 30],
		['signpost', 193.6, 116.4, 200],
		['ruin_wall', 201, 142, 80, { blocks: 1 }],
		['ruin_column', 200.6, 147, 0, { blocks: 0.6 }],
		['ruin_column_broken', 193, 150, 0, { blocks: 0.6 }],
		['burnt_cart', 193.4, 134, 50, { blocks: 1.2 }],
		[ready('gallows_1'), 201.6, 125, 260, { blocks: 0.5 }],
		['grave_1', 201, 96, 270],
		['grave_3', 201.4, 98, 260]
	)
}

/** Lantern Harbor, a day's ride off over the water; tents of the army on the western heights */
function dressFar(map: GameMap): void {
	put(map, [ready('lantern_city'), 232, 214, 205, { name: 'city', y: SEA - 0.4 - heightAt(map, 232, 214) }])
	light(map, at(232, 216), { height: 36, color: [1, 0.76, 0.45], range: 42, intensity: 5, flicker: 0.06, when: 'always', halo: 1.4 })
	// (what one sees of a city through rain, until it is built: windows on a hill)
	if (!ready('lantern_city'))
		for (let k = 0; k < 16; k++) {
			const [across, up] = [dice(k, 21) * 2 - 1, dice(k, 22)]
			light(map, at(232 + across * 22, 214 + up * 8 - Math.abs(across) * 4), {
				height: 9 + up * (1 - Math.abs(across)) * 18,
				color: [1, 0.7, 0.4],
				range: 5,
				intensity: 1.2,
				flicker: 0.05,
				when: 'always',
				halo: 0.45
			})
		}
	put(
		map,
		['yurt_1', 22, 74, 100],
		['yurt_2', 16, 82, 80],
		['yurt_1', 12, 60, 60],
		['yurt_2', 20, 52, 120],
		['kite_1', 24, 66, 90],
		['kite_2', 14, 70, 110],
		['banner_wind', 40, 70, 90],
		['banner_wind', 40, 58, 90]
	)
}

/** Mist over the marsh, gulls and crows */
function liveliness(map: GameMap, marsh: Field, fields: Field): void {
	alive(map, marsh, 'ground-mist', { every: 16, most: 26, params: { opacity: 0.22 } })
	alive(map, times(fields, 0.8), 'ground-mist', { every: 24, most: 14, params: { opacity: 0.14 }, seed: 3 })
	alive(map, (_x, z) => (z > 172 && z < 178 ? 1 : 0), 'sea-spray', { every: 9, most: 14 })
}

/** What the mission's rules and films read by name */
function namePlaces(map: GameMap): void {
	point(map, 'camp', at(CAMP.x - 3, CAMP.z), -Math.PI / 2)
	place(map, 'tidesworn', PLAYER, at(148, 64), { name: 'orsen', facing: -Math.PI / 2 })
	place(map, 'whalebane', PLAYER, at(149.5, 67), { name: 'harrow', facing: -Math.PI / 2 })
	place(map, 'krakenbride', ALLY, at(155, 66), { name: 'vaela', facing: -Math.PI / 2 })
	point(map, 'wall', at(132, ROAD_Z), -Math.PI / 2)
	point(map, 'before-wall', at(118, ROAD_Z), -Math.PI / 2)
	point(map, 'on-wall', at(128, ROAD_Z + 6), -Math.PI / 2)
	point(map, 'wounded', at(152, 57), 0)
	point(map, 'far-west', at(38, ROAD_Z), Math.PI / 2)
	point(map, 'planks-start', at(50, 40), Math.PI / 2)
	point(map, 'postern', at(143, 53), SOUTH)
	point(map, 'army-from', at(36, 103), Math.PI / 4)
	point(map, 'low-haven', LOW_HAVEN, SOUTH)
	point(map, 'mill', MILL)
	point(map, 'saltmarsh', SALTMARSH, SOUTH)
	point(map, 'bell', at(SALTMARSH.x - 7, SALTMARSH.z + 5.4), 0)
	point(map, 'old-woman', at(SALTMARSH.x - 0.4, SALTMARSH.z + 5.6), SOUTH)
	point(map, 'eel-end', EEL_END, SOUTH)
	point(map, 'ramp-top', at(196, 118), Math.PI / 2)
	point(map, 'safe', at(197, 100), SOUTH)
	point(map, 'dyke-end', at(186, 167.6), -Math.PI / 2)
	point(map, 'outriders-1', at(194, 142), SOUTH)
	point(map, 'outriders-2', at(170, 168), Math.PI / 2)
	point(map, 'hessa', at(143, 168), Math.PI / 2)
	point(map, 'yard', at(HOUSE.x, 173.4), 0)
	point(map, 'door', at(HOUSE.x, HOUSE.z - 6.2), 0)
	point(map, 'wheel', at(HOUSE.x, HOUSE.z + 0.6), 0)
	point(map, 'gate', at(GATE.x, GATE.z + 1.6), SOUTH)
	point(map, 'sluice', at(GATE.x, 150), SOUTH)
	point(map, 'city', at(236, 222))
	region(map, 'fort', rect(140, ROAD_Z, 28, 36))
	region(map, 'broken-through', rect(163, ROAD_Z + 1, 6, 16))
	region(map, 'low-fields', rect(110, 130, 130, 56))
	region(map, 'low-haven-near', circle(LOW_HAVEN.x, LOW_HAVEN.z, 13))
	region(map, 'saltmarsh-near', circle(SALTMARSH.x, SALTMARSH.z, 13))
	region(map, 'eel-end-near', circle(EEL_END.x, EEL_END.z, 14))
	region(map, 'high-ground', rect(192, 108, 32, 48))
	region(map, 'headland', circle(HOUSE.x, 174, 12))
	camera(map, 'opening', { x: 110, z: 64, distance: 60, yaw: Math.PI / 2, pitch: 0.3 })
}
