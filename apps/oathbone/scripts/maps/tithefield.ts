/**
 * The Tithefield (`design/red-centuries/plan.md`, 3) as it is played on: what `src/centuries/maps/tithefield.ts` lays out, made a place. Farmland four
 * hundred years of armies have camped on, in the corner between four countries:
 *
 *	Salt Road     up the west and along the north: white flags in sand, carts that came for salt, pale fields and wind-bent pines
 *	Gallows Road  from home to home through the middle: mud and old paving, and whoever was hanged along it
 *	Ash Road      along the south and up the east: cinder, burnt farms and their chimneys, black trees
 *	the river     half dry from corner to corner, and those who lie in it
 *	the woods     autumn oaks on the sworn's side, cold firs and pale bare trees on the forsworn's: one knows by them where one is
 *	the homes     a camp of carts and lanterns in the south-west, a frozen ruin with blue fire in the north-east
 *
 * Who can walk where is the layout's alone. Nothing here blocks the way: what is solid stands on the banks, which nobody walks on (`stands` finds it
 * a place there), and what lies on walked ground is flat. What stands south of where people fight is low, or it would hide them. Places are written
 * as the played part has them: 0 to 128 each way, z up the screen
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { MapFx } from '@v12-engine/client'
import type { LandTile } from '../../src/game/tiles'
import { LANES, MARGIN, PITS, SIZE, tithefield, upright } from '../../src/centuries/maps/tithefield'
import { weather } from '../../src/centuries/maps/weather'
import { GRASS as TALL, tiles } from '../../src/centuries/tiles'
import {
	alive,
	both,
	disc,
	distanceToLine,
	doodad,
	type DoodadOptions,
	eachCell,
	ease,
	effect,
	type Field,
	finish,
	grow,
	hashOf,
	light,
	not,
	paint,
	patches,
	placesAlong,
	type Plant,
	raise,
	rough,
	sow,
	STYLE,
	tileIndex,
	wander
} from './lib'
import { roomOf } from './lib/keep'

type Rgb = [number, number, number]
const WHOLE = SIZE + MARGIN * 2
const at = (x: number, z: number): Vec2 => ({ x: x + MARGIN, z: z + MARGIN })

const dice = (a: number, b: number) => hashOf(a, b, 977)

// ---- the layout, as fields

const layout = tithefield()
const cellAt = (x: number, z: number) => Math.min(WHOLE - 1, Math.max(0, Math.floor(z))) * WHOLE + Math.min(WHOLE - 1, Math.max(0, Math.floor(x)))
const openCell = (cell: number) => layout.levels[cell] === 0

/** How far each cell is from the nearest for which `test` holds, up to `most` */
function farFrom(test: (cell: number) => boolean, most: number): (x: number, z: number) => number {
	const far = new Float32Array(WHOLE * WHOLE).fill(most)
	for (let cell = 0; cell < far.length; cell++) {
		if (!test(cell)) continue
		const [cx, cz] = [cell % WHOLE, Math.floor(cell / WHOLE)]
		// (only from a border: what is inside is at 0 all the same)
		far[cell] = 0
		if ([1, -1, WHOLE, -WHOLE].every((step) => test(cell + step))) continue
		for (let dz = -most; dz <= most; dz++)
			for (let dx = -most; dx <= most; dx++) {
				const [x, z] = [cx + dx, cz + dz]
				if (x < 0 || z < 0 || x >= WHOLE || z >= WHOLE) continue
				far[z * WHOLE + x] = Math.min(far[z * WHOLE + x], Math.hypot(dx, dz))
			}
	}
	return (x, z) => far[cellAt(x, z)]
}
/** How far a place on a bank is from walked ground, and one on walked ground from the banks */
const off = farFrom(openCell, 12)
const inside = farFrom((cell) => !openCell(cell), 12)
const walked: Field = (x, z) => (openCell(cellAt(x, z)) ? 1 : 0)
const banks = not(walked)
/** How many cells up the screen it is to walked ground: what stands there hides so much */
const before = (() => {
	const up = new Float32Array(WHOLE * WHOLE)
	for (let x = 0; x < WHOLE; x++) {
		let count = 30
		for (let z = WHOLE - 1; z >= 0; z--) {
			count = openCell(z * WHOLE + x) ? 0 : count + 1
			up[z * WHOLE + x] = count
		}
	}
	return (x: number, z: number) => Math.min(up[cellAt(x, z)], up[cellAt(x - 1, z)], up[cellAt(x + 1, z)])
})()
/** How high a thing may stand at a place without hiding more than the first step of the ground behind it */
const mayStand = (x: number, z: number) => 0.9 + before(x, z) * 1.45
const roomFor =
	(height: number): Field =>
	(x, z) =>
		mayStand(x, z) >= height ? 1 : 0
/** How far outside the played part */
const outside = (x: number, z: number) => Math.max(MARGIN - x, MARGIN - z, x - MARGIN - SIZE, z - MARGIN - SIZE, 0)

const lanes = Object.fromEntries(Object.entries(LANES).map(([name, line]) => [name, line.map(upright)])) as Record<keyof typeof LANES, Vec2[]>
const fromLane =
	(name: keyof typeof LANES): Field =>
	(x, z) =>
		distanceToLine(lanes[name], { x, z })
const [salt, gallows, ash] = [fromLane('salt'), fromLane('gallows'), fromLane('ash')]
const HOMES = { sworn: at(13, 13), forsworn: at(115, 115) }
const fromHome = (x: number, z: number, side: keyof typeof HOMES) => Math.hypot(x - HOMES[side].x, z - HOMES[side].z)
const [UPPER, LOWER] = PITS.map(upright)
/** The river from corner to corner, and the thread of water that is left in it */
const RIVER = [at(20, 108), at(108, 20)]
const THREAD = wander([at(21, 106), at(36, 95), at(50, 80), at(60, 69), at(69, 58), at(80, 50), at(94, 33), at(107, 21)], 1.6, 71)
const fromRiver: Field = (x, z) => distanceToLine(RIVER, { x, z })
/** On the forsworn's side of the river, 0 to 1 */
const beyondRiver: Field = (x, z) => ease(-5, 5, x + z - MARGIN * 2 - SIZE)
const camps = new Map(layout.camps.map(({ name, x, z }) => [name!, { x, z }]))

// ---- what stands

/** How large each thing of `public/models/harrowfell` is, as its list says: across, deep, high */
const sizes = new Map(
	[
		...readFileSync(join(import.meta.dirname, '../../public/models/harrowfell/README.md'), 'utf8').matchAll(
			/^\| `(\w+)` \| ([\d.]+) × ([\d.]+) × ([\d.]+) \|/gm
		)
	].map(([, name, wide, deep, high]) => [name, [wide, deep, high].map(Number)])
)
function sizeOf(name: string): number[] {
	const base = name.replace(/_(burning|ruin|broken)$/, '')
	const size = sizes.get(name) ?? sizes.get(base)
	if (!size) throw new Error(`nobody knows how large ${name} is`)
	if (!existsSync(join(import.meta.dirname, `../../public/models/harrowfell/${name}.glb`))) throw new Error(`there is no model ${name}`)
	return size
}

/** The war's country has rained on everything for years: what was made for sunnier maps, without its brightness */
function tintOf(name: string): Rgb | undefined {
	if (/^hay_/.test(name)) return [0.62, 0.6, 0.6]
	if (/^(cart|fence|palisade|spikes|stakes|crates|barrel|hide_frame|wall_gate)/.test(name)) return [0.66, 0.66, 0.7]
	if (/^cold_/.test(name)) return [0.42, 0.5, 0.64]
	if (/^gallow_/.test(name)) return [0.7, 0.74, 0.84]
	if (/^(brick|kiln_chimney|dead_kiln)/.test(name)) return [0.6, 0.58, 0.6]
	if (/^timber_wagon|^storm_tent/.test(name)) return [0.9, 0.9, 0.8]
	if (/^(tent_)/.test(name)) return [0.72, 0.66, 0.6]
	return undefined
}
const missing: string[] = []

interface Stand extends DoodadOptions {
	/** How far it may be moved to where there is room for it: 5 cells when left out */
	within?: number
	/** Thin enough that it hides nobody, however high: a post, a banner, a gallows */
	thin?: boolean
}
const toRadians = Math.PI / 180

/**
 * A solid thing by hand: name, place in the played part, which way it looks in degrees (180 at the play camera). It is moved to the nearest place where
 * all of it stands on a bank, in nobody's way and with nobody hidden behind it. Gives back where that is
 */
function stands(map: GameMap, name: string, x: number, z: number, yaw = 180, options: Stand = {}): Vec2 | undefined {
	const { within = 5, thin, ...rest } = options
	const { scale = 1 } = rest
	const [wide, deep, high] = sizeOf(name).map((each) => each * scale)
	const turn = yaw * toRadians
	const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
	const room = roomOf(map)
	const reach = Math.max(0.3, Math.min(wide, deep) * 0.42)
	const fits = (px: number, pz: number) => {
		for (let across = -1; across <= 1; across += 0.25)
			for (let along = -1; along <= 1; along += 0.25) {
				// (what hangs over its foot by a little may hang over the edge)
				const [dx, dz] = [across * wide * 0.44, along * deep * 0.44]
				const [cx, cz] = [px + dx * cos + dz * sin, pz - dx * sin + dz * cos]
				if (openCell(cellAt(cx, cz))) return false
				if (!thin && mayStand(cx, cz) < high * 0.8) return false
			}
		return room.fits(px, pz, reach)
	}
	const middle = at(x, z)
	for (let away = 0; away <= within; away += 0.5)
		for (let k = 0; k < Math.max(1, away * 8); k++) {
			const angle = (k / Math.max(1, away * 8)) * Math.PI * 2
			const spot = { x: middle.x + Math.cos(angle) * away, z: middle.z + Math.sin(angle) * away }
			if (!fits(spot.x, spot.z)) continue
			doodad(map, `harrowfell/${name}`, spot, { yaw: turn, ...(tintOf(name) && { tint: tintOf(name) }), ...rest })
			for (let share = -1; share <= 1; share += 0.5)
				room.take(spot.x + cos * share * Math.max(0, wide / 2 - reach), spot.z - sin * share * Math.max(0, wide / 2 - reach), reach)
			return spot
		}
	missing.push(`${name} at ${x}, ${z}`)
	return undefined
}
type Standing = [name: string, x: number, z: number, yaw?: number, options?: Stand]
const all = (map: GameMap, ...things: Standing[]) => things.map((thing) => stands(map, ...thing))

/** What lies flat on the ground, walked over: by its path in `models/`, or its name in `harrowfell/` */
function lies(map: GameMap, model: string, x: number, z: number, yaw = 0, options: DoodadOptions = {}): void {
	const path = model.includes('/') ? model : `harrowfell/${model}`
	doodad(map, path, at(x, z), { yaw: yaw * toRadians, y: 0.02, ...options })
}

const FIRE = { height: 1, color: [1, 0.55, 0.24] as Rgb, range: 9, intensity: 1.7, flicker: 0.4, when: 'always' as const }
/** Blood that has been there since the spring */
const OLD: Rgb = [0.34, 0.3, 0.3]
const LANTERN = { height: 2.6, color: [1, 0.68, 0.34] as Rgb, range: 9, intensity: 2, flicker: 0.12 }
const COLD = { height: 2.4, color: [0.48, 0.74, 1] as Rgb, range: 10, intensity: 1.3, flicker: 0.08, when: 'always' as const }
/** A fire, with its light and its smoke; cold, the forsworn's blue one */
function fire(
	map: GameMap,
	spot: Vec2 | undefined,
	fx: 'campfire' | 'embers' | 'torch' | undefined,
	lamp: Parameters<typeof light>[2],
	height = 0
): void {
	if (!spot) return
	light(map, spot, lamp)
	if (fx) effect(map, fx, spot, (height ? { height } : {}) as Partial<MapFx>)
}

/** An edge that weather and feet have made, and not a ruler */
function ragged(field: Field, seed: number): Field {
	const bites = rough(seed, 5, 2)
	return (x, z) => {
		const share = field(x, z)
		return share <= 0 || share >= 1 ? share : ease(0.35, 0.65, share + (bites(x, z) - 0.5) * 1.3)
	}
}

export default function dressedTithefield(): GameMap {
	const map = tithefield()
	map.description = 'Three roads, a river, and everybody who ever fought over them'
	map.environment = structuredClone(weather)
	// (the library paints by the campaign's list of tiles: brought back to the mode's own at the end)
	map.tileset = tileNames()

	shape(map)
	paintLand(map)
	water(map)

	homes(map)
	lairs(map)
	pits(map)
	saltRoad(map)
	gallowsRoad(map)
	ashRoad(map)
	riverDead(map)
	fields(map)
	farAway(map)

	plant(map)
	life(map)

	return settle(map)
}

// ---- the land's shape

function shape(map: GameMap): void {
	const swells = rough(7, 17, 3)
	const lumps = rough(23, 5, 2)
	const hills = rough(19, 30, 4)
	raise(
		map,
		() => 1,
		(x, z) => (swells(x, z) - 0.5) * 0.9
	)
	// the banks are no tables: they rise in lumps behind their edge
	const behind: Field = (x, z) => ease(1, 4.5, Math.min(off(x, z), off(x - 1, z), off(x, z - 1), off(x - 1, z - 1)))
	raise(map, behind, (x, z) => 0.2 + lumps(x, z) * 1.5)
	// the river's bed, and the two pits: broad and shallow, walked up and down without noticing
	raise(map, (x, z) => ease(5.4, 1.2, fromRiver(x, z)), -0.7)
	for (const pit of [UPPER, LOWER]) raise(map, disc(pit.x, pit.z, 9, 6), -0.5)
	// outside, hills: low in the south, where the camera stands over them
	raise(
		map,
		(x, z) => ease(3, MARGIN - 2, outside(x, z)),
		(x, z) => (1 + hills(x, z) * 11) * (0.25 + 0.75 * ease(MARGIN - 16, MARGIN + 30, z))
	)
}

// ---- what it is painted with

const SLOW = new Set<number>()
for (const tile of tiles) if ('speed' in tile) SLOW.add(tileIndex(tile.id as LandTile))
const tileNames = () => {
	const names: string[] = []
	for (const { id } of tiles) names[tileIndex(id as LandTile) - 1] = id
	return Array.from({ length: names.length }, (_, i) => names[i] ?? `none.${i}`)
}
/** Where the layout has one go a little slower: the jungle. Only what slows is painted there, and nothing that slows elsewhere */
const PLOUGH = 1 + tiles.findIndex(({ id }) => id === 'plough')
const slow: Field = (x, z) => (layout.tiles[cellAt(x, z)] === PLOUGH && openCell(cellAt(x, z)) ? 1 : 0)
const quick = both(walked, not(slow))

/** Strips of fields, as they were shared out once: along the roads, each of another year's sowing */
const STRIP = 5.4
const sown = (x: number, z: number, sideways: boolean) => {
	const [across, along] = sideways ? [z, x] : [x, z]
	const row = Math.floor(along / 27 + Math.floor(across / 60) * 0.5)
	const strip = Math.floor((across + row * 2.3) / STRIP)
	return { luck: dice(strip, row), edge: Math.abs(((((across + row * 2.3) % STRIP) + STRIP) % STRIP) - STRIP / 2), strip, row }
}
/** Where there are still fields to be seen: outside the roads, and on the widest banks between them */
const farmed: Field = both(
	banks,
	(x, z) => Math.max(ease(0, 2, outside(x, z)), ease(6.5, 9, Math.min(salt(x, z), ash(x, z))) * ease(14, 11, Math.min(salt(x, z), ash(x, z)))),
	(x, z) => ease(27, 21, outside(x, z))
)

function paintLand(map: GameMap): void {
	const cold = patches(61, 13, 0.5)
	// the banks: what the woods stand in, and fields outside
	paint(map, banks, 'poorGrass', ['stubble', 0.3, 11], ['fenMud', 0.16, 7])
	const woods = both(
		banks,
		(x, z) => (outside(x, z) ? 0 : 1),
		(x, z) => ease(8, 11, Math.min(salt(x, z), ash(x, z)))
	)
	paint(map, woods, 'forestFloor', ['moss', 0.34, 6], ['poorGrass', 0.2, 5])
	paint(map, both(woods, ragged(beyondRiver, 48)), 'tidalMud', ['moss', 0.26, 6], ['forestFloor', 0.2, 5])
	eachCell(map, (cell, x, z) => {
		if (farmed(x, z) < 0.5) return
		const { luck, edge } = sown(x, z, z < MARGIN + 4 || z > MARGIN + SIZE - 4)
		if (edge > STRIP / 2 - 0.55) map.tiles[cell] = tileIndex('poorGrass')
		else map.tiles[cell] = tileIndex(luck < 0.42 ? 'plough' : luck < 0.76 ? 'stubble' : luck < 0.9 ? 'poorGrass' : 'fenMud')
	})

	// walked ground: trodden where everybody goes, green where nobody does
	paint(map, quick, 'poorGrass', ['stubble', 0.34, 8], ['fenMud', 0.14, 6])
	paint(map, slow, 'forestFloor', ['moss', 0.22, 4])
	paint(map, both(slow, ragged(beyondRiver, 47)), 'tidalMud', ['forestFloor', 0.2, 5], ['moss', 0.16, 4])

	// the river: mud and stones, and what was carried down it
	paint(
		map,
		both(quick, (x, z) => ease(6.4, 4.6, fromRiver(x, z))),
		'fenMud',
		['shingle', 0.26, 5],
		['poorGrass', 0.14, 5]
	)
	paint(
		map,
		both(quick, (x, z) => ease(2.9, 1.9, distanceToLine(THREAD, { x, z }))),
		'fenMud',
		['shingle', 0.24, 4]
	)

	// the roads
	const wide = (distance: Field, from: number, to: number, seed: number): Field =>
		both(
			quick,
			ragged((x, z) => ease(to, from, distance(x, z)), seed)
		)
	paint(map, wide(salt, 2.2, 5, 31), 'seaSand', ['mudWay', 0.3, 7], ['shingle', 0.24, 5])
	paint(map, wide(salt, 0.9, 3.2, 32), 'saltFlags', ['seaSand', 0.3, 5])
	paint(map, wide(gallows, 1.8, 4.6, 33), 'mudWay', ['fenMud', 0.24, 6])
	paint(map, both(wide(gallows, 0.6, 2.6, 34), patches(35, 8, 0.52, 0.2)), 'wetFlags', ['mudWay', 0.3, 3])
	paint(map, wide(ash, 2.2, 5, 36), 'cinder', ['deadLand', 0.3, 7], ['mudWay', 0.2, 5])
	paint(map, wide(ash, 0.8, 3, 37), 'ash', ['cinder', 0.34, 4])

	// the two homes: paved yards, one worn brown by boots, one white with frost
	for (const side of ['sworn', 'forsworn'] as const) {
		const yard: Field = both(
			quick,
			ragged((x, z) => ease(25, 18, fromHome(x, z, side)), side === 'sworn' ? 41 : 42)
		)
		if (side === 'sworn') paint(map, yard, 'wetFlags', ['mudWay', 0.12, 9])
		else paint(map, yard, 'wetFlags', ['dullPatches', 0.2, 9])
		// (one ring of better stone about the core, and the way up to it)
		const core = side === 'sworn' ? at(20, 20) : at(108, 108)
		const round = Math.hypot
		paint(
			map,
			both(quick, (x, z) => ease(1, 0.4, Math.abs(round(x - core.x, z - core.z) - 5.2))),
			'saltFlags'
		)
		paint(map, both(quick, disc(core.x, core.z, 3.6, 0.6)), 'saltFlags')
	}
	// the ways from each core to its three gates, walked white
	const WAYS = [
		[at(20, 24), at(13, 34)],
		[at(23, 23), at(33, 33)],
		[at(24, 20), at(34, 13)]
	]
	for (const way of [...WAYS, ...WAYS.map((each) => each.map(({ x, z }) => ({ x: WHOLE - x, z: WHOLE - z })))])
		paint(
			map,
			both(
				quick,
				ragged((x, z) => ease(2.2, 1.1, distanceToLine(way, { x, z })), 49)
			),
			'saltFlags',
			['wetFlags', 0.3, 3]
		)
	const frost = both(banks, (x, z) => ease(44, 26, fromHome(x, z, 'forsworn')), cold)
	paint(map, frost, 'dullPatches', ['poorGrass', 0.3, 5])
	// burnt: whatever lies beside the Ash Road
	const burnt: Field = both(
		banks,
		(x, z) => ease(17, 8, ash(x, z)),
		(x, z) => ease(24, 34, fromHome(x, z, 'sworn')),
		patches(63, 9, 0.56)
	)
	paint(map, burnt, 'cinder', ['deadLand', 0.4, 6], ['deadAsh', 0.24, 4])
	// salt: what the sea left, and carts since
	paint(
		map,
		both(banks, (x, z) => ease(15, 7, salt(x, z)), patches(65, 8, 0.4)),
		'seaSand',
		['stubble', 0.4, 5],
		['shingle', 0.2, 4]
	)

	// the pits
	paint(map, both(quick, ragged(disc(UPPER.x, UPPER.z, 9.4, 3), 44)), 'seaSand', ['shingle', 0.24, 4], ['fenMud', 0.34, 5])
	paint(map, both(quick, ragged(disc(LOWER.x, LOWER.z, 9.4, 3), 45)), 'deadLand', ['cinder', 0.3, 5], ['fenMud', 0.2, 4])
	// the frame of the Last Door stands on dead ground
	paint(map, both(quick, ragged(disc(at(64, 64).x, at(64, 64).z, 8, 4), 46)), 'deadLand', ['deadAsh', 0.3, 4])

	// each lair its own floor
	for (const [name, { x, z }] of camps) {
		const floor: Record<string, [LandTile, LandTile]> = { kilnNest: ['plough', 'forestFloor'], hangingWood: ['moss', 'tidalMud'] }
		const [tile, other] = floor[name.split('.')[1]] ?? ['plough', 'forestFloor']
		paint(map, both(slow, disc(x, z, 5, 2)), tile, [other, 0.3, 3])
	}
	// under the tall grass the ground is dark, and the same everywhere
	eachCell(map, (cell) => {
		if (map.cells![TALL][cell]) map.tiles[cell] = tileIndex(slowTile(cell) ? 'moss' : 'poorGrass')
	})
}
const slowTile = (cell: number) => layout.tiles[cell] === PLOUGH

/** What is left of the river: a thread a few steps wide, broken where the roads cross it and at the Last Door */
function water(map: GameMap): void {
	const pools = patches(81, 7, 0.34)
	eachCell(map, (cell, x, z) => {
		if (!openCell(cell) || map.cells![TALL][cell]) return
		const away = distanceToLine(THREAD, { x, z })
		if (Math.hypot(x - MARGIN - 64, z - MARGIN - 64) < 8.5 || salt(x, z) < 5 || ash(x, z) < 5) return
		if (away < 1.7 + pools(x, z) * 1.8 && patches(83, 15, 0.8)(x, z) > 0.4) map.water[cell] = 1
	})
}

// ---- places

function homes(map: GameMap): void {
	// the sworn's: carts drawn up in a ring behind, tents, and a lantern on every post
	all(
		map,
		['storm_tent_1', -4, 24, 110],
		['storm_tent_2', -5, 14, 95],
		['storm_tent_1', -4, 4, 70],
		['cart_baggage', 0, 31, 100],
		['cart', -1, 19, 84],
		['timber_wagon', 4, -3, 10],
		['storm_tent_2', 14, -5, 10],
		['hay_2', 20, -4, 30],
		['cart', 26, -2, 4],
		['barrels', 31, 0, 0],
		['crates', 1, 9, 40],
		['crates', 10, 0, 0],
		['refugee_camp_1', -9, 31, 80],
		['refugee_camp_2', 32, -7, 20],
		['farmhouse_3', -13, 9, 80],
		['farmhouse_1', 8, -12, 180],
		['barn_1', -16, 24, 90]
	)
	for (const [x, z] of [
		[2.4, 27],
		[2, 13],
		[3, 3],
		[13, 2],
		[27, 2.4],
		[27, 31],
		[34, 22]
	] as const)
		fire(map, stands(map, 'lamp_post', x, z, 140, { thin: true }), undefined, { ...LANTERN, when: 'always' })
	for (const [x, z, yaw] of [
		[2, 21, 90],
		[2, 8, 70],
		[8, 2, 20],
		[20, 2, 0]
	] as const)
		stands(map, 'banner_wind', x, z, yaw + 180, { thin: true, scale: 1.1 })
	fire(map, stands(map, 'campfire', -4.6, 19.6, 0), 'campfire', FIRE)
	fire(map, stands(map, 'campfire', 21, -7.5, 0), 'campfire', FIRE)

	// the forsworn's: what is left of a king's house, and the frost has not gone from it since
	all(
		map,
		['cold_wall_broken', 124.8, 126.6, 180, { thin: true }],
		['cold_wall', 118, 127.4, 180, { thin: true }],
		['cold_wall_ruin', 111, 127, 180, { thin: true }],
		['cold_wall_broken', 104, 127.4, 180, { thin: true }],
		['cold_wall_ruin', 97.6, 127, 180, { thin: true }],
		['cold_wall_broken', 127.4, 120, 90, { thin: true }],
		['cold_wall', 127.6, 113, 90, { thin: true }],
		['cold_wall_ruin', 127, 106, 90, { thin: true }],
		['cold_wall_broken', 127.4, 99, 90, { thin: true }],
		['cold_column', 125.6, 126, 0, { thin: true }],
		['buried_king', 133, 133, 225],
		['gallow_tower_2_ruin', 133, 122, 200],
		['gallow_hall_ruin', 112, 136, 180],
		['gallow_tower_1_broken', 98, 136, 180],
		['gallow_wall_ruin', 134, 106, 90],
		['ruin_column_broken', 125.6, 109, 0],
		['ruin_column_broken', 107, 125.6, 0],
		['frozen_tree_1', 126.4, 116, 30, { thin: true }],
		['frozen_tree_2', 115, 126.6, 200, { thin: true }],
		['frozen_tree_3', 101, 125.8, 100, { thin: true }]
	)
	for (const [x, z] of [
		[125.8, 101],
		[126, 115],
		[125, 125],
		[115, 126],
		[101, 125.6],
		[101, 97],
		[94, 106]
	] as const)
		fire(map, stands(map, 'brazier', x, z, 0), undefined, COLD)
	for (const [x, z, yaw] of [
		[126, 107, 90],
		[126, 120, 90],
		[120, 126, 0],
		[108, 126, 0]
	] as const)
		stands(map, 'banner_fallen_moth', x, z, yaw + 180, { thin: true, tint: [0.66, 0.78, 1] })
}

/** The camps, each the den of who lives in it: on the banks about it, and a few flat things on its floor */
function lairs(map: GameMap): void {
	const round = (name: string, things: [name: string, turn: number, options?: Stand][], radius = 7.4) => {
		for (const side of ['sworn', 'forsworn']) {
			const camp = camps.get(`${side}.${name}`)!
			const [x, z] = [camp.x - MARGIN, camp.z - MARGIN]
			for (const [thing, turn, options] of things) {
				// (one side is the other with x and z changed about)
				const angle = (side === 'sworn' ? turn : 90 - turn) * toRadians
				const spot = stands(map, thing, x + Math.sin(angle) * radius, z + Math.cos(angle) * radius, (angle / toRadians + 180) % 360, {
					within: 4.5,
					...options
				})
				if (spot) lit(map, thing, spot)
			}
		}
	}
	// (0 is up the screen)
	round('gateEater', [
		['palisade_broken', 300],
		['bones_2', 250],
		['iron_gate', 340, { thin: true }],
		['ruin_wall', 40],
		['ruin_column_broken', 100],
		['siege_debris', 140],
		['bones_2', 200]
	])
	round('hangingWood', [
		['gallows_tree', 330, { scale: 0.8, thin: true }],
		['cocoon_2', 30, { scale: 0.8, thin: true }],
		['cocoon_1', 90, { scale: 0.7 }],
		['web', 280, { thin: true }],
		['cocoon_1', 220, { scale: 0.6 }],
		['gibbet_1', 60, { thin: true }]
	])
	round('choir', [
		['bell_post', 0, { thin: true }],
		['ruin_arch', 320, { thin: true }],
		['altar_wayside_2', 45],
		['candles', 20, { scale: 1.4 }],
		['grave_2', 90],
		['grave_1', 250],
		['candles', 200, { scale: 1.4 }]
	])
	round('lampHermit', [
		['bone_stand_lit', 10],
		['tent_2', 335],
		['lamp_post', 50, { thin: true }],
		['book_stand', 90],
		['lamp_post', 270, { thin: true }],
		['cairn_2', 200],
		['cook_pot', 300]
	])
	round('kilnNest', [
		['kiln_vent_broken', 0],
		['slag_heap_1', 40],
		['lava_rock_2', 300],
		['kiln_vent', 330],
		['slag_heap_2', 100],
		['lava_rock_3', 240],
		['shards_1', 180]
	])
	// the gravediggers', at the river's two ends
	for (const [i, name] of ['river.0', 'river.1'].entries()) {
		const camp = camps.get(name)!
		const [x, z] = [camp.x - MARGIN, camp.z - MARGIN]
		const away = i ? 1 : -1
		all(
			map,
			['grave_row_1', x + 7 * away, z + 4, 180],
			['grave_open', x + 3, z + 8, 200],
			['grave_row_3', x - 2, z - 9, 180],
			['mass_grave', x + 10 * away, z - 2, 160, { within: 8 }],
			['cart', x - 6, z + 6, 40]
		)
	}
	for (const side of ['sworn', 'forsworn']) {
		const floor = (name: string, model: string, dx: number, dz: number, yaw: number, options?: DoodadOptions) => {
			const camp = camps.get(`${side}.${name}`)!
			lies(map, model, camp.x - MARGIN + dx, camp.z - MARGIN + dz, yaw, options)
		}
		floor('gateEater', 'bones_1', 2.4, 1.6, 40)
		floor('gateEater', 'bones_1', -2.8, -1.4, 200)
		floor('gateEater', 'blood_1', 0, 0.4, 20, { tint: OLD })
		floor('choir', 'bones_1', -2.4, 2, 90)
		floor('kilnNest', 'ash_1', 0, 0, 30, { scale: 1.1, tint: OLD })
		floor('kilnNest', 'shards_2', 2.6, -1.6, 0)
		floor('hangingWood', 'bones_1', 2.2, 2, 120)
	}
}
/** What a thing shines with by itself */
function lit(map: GameMap, name: string, spot: Vec2): void {
	if (/^cocoon/.test(name)) light(map, spot, { height: 1.4, color: [0.72, 0.56, 1], range: 6, intensity: 0.6, when: 'always' })
	if (name === 'candles') light(map, spot, { height: 0.9, color: [1, 0.72, 0.38], range: 5, intensity: 1.2, flicker: 0.3, when: 'always' })
	if (name === 'lamp_post') light(map, spot, { ...LANTERN, color: [0.66, 1, 0.84], intensity: 1.1, when: 'always' })
	if (name === 'kiln_vent' || name === 'slag_heap_1') fire(map, spot, 'embers', { ...FIRE, color: [1, 0.4, 0.14], height: 1.4 })
}

/** The upper pit is a ship's graveyard the sea left behind, the lower one where giants are buried */
function pits(map: GameMap): void {
	const [ux, uz] = [UPPER.x - MARGIN, UPPER.z - MARGIN]
	all(
		map,
		['wreck_ribs', ux - 2, uz + 13, 20, { scale: 0.7, thin: true }],
		['wreck_bow', ux - 13, uz + 3, 70, { scale: 0.6, thin: true }],
		['whale_skull', ux + 11, uz + 6, 250],
		['old_king_3', ux + 5, uz + 12, 200, { scale: 0.8 }],
		['whale_ribs', ux - 9, uz - 10, 50, { scale: 0.8 }],
		['rowboat_broken', ux + 9, uz - 9, 130],
		['wreck_mast', ux - 12, uz + 9, 200, { scale: 0.6, thin: true }],
		['driftwood_1', ux - 11, uz - 3, 80],
		['driftwood_3', ux + 1, uz - 11, 10]
	)
	const [lx, lz] = [LOWER.x - MARGIN, LOWER.z - MARGIN]
	all(
		map,
		['old_bones_2', lx - 3, lz + 12, 190, { scale: 0.9 }],
		['standing_stone_1', lx + 8, lz + 9, 220, { scale: 0.9, thin: true }],
		['standing_stone_2', lx + 12, lz + 1, 260, { scale: 0.9 }],
		['standing_stone_1', lx - 10, lz + 8, 130, { scale: 0.85, thin: true }],
		['burial_mound_2', lx + 13, lz + 7, 0],
		['standing_stone_3', lx - 11, lz - 5, 60, { scale: 0.7 }],
		['standing_stone_3', lx + 8, lz - 10, 330, { scale: 0.7 }],
		['old_bones_1', lx - 2, lz - 11, 0]
	)
	lies(map, 'old_bones_1', lx - 5, lz + 3, 30, { y: -0.3, scale: 0.9 })
	lies(map, 'old_bones_1', lx + 4.4, lz - 4, 200, { y: -0.3, scale: 0.9 })
	lies(map, 'bones_2', ux + 4.6, uz + 3.6, 70)
	lies(map, 'driftwood_3', ux - 4.6, uz - 3.4, 40)
	lies(map, 'shell_3', ux - 3, uz + 5.4, 40)
}

/** A road's own, beside it on the banks: `every` cells, `aside` of its middle on either side */
function roadside(
	map: GameMap,
	line: readonly Vec2[],
	names: readonly string[],
	every: number,
	aside: number,
	options: Stand & { share?: number; seed?: number } = {}
): void {
	const { share = 0.8, seed = 1, ...rest } = options
	for (const side of [1, -1])
		for (const [i, spot] of placesAlong(line, every, aside * side).entries()) {
			const luck = (n: number) => dice(i * 7 + side * 3 + seed * 101, n)
			if (luck(0) > share) continue
			const name = names[Math.floor(luck(1) * names.length)]
			const turn = (spot.facing / Math.PI) * 180 + (side > 0 ? -90 : 90) + (luck(2) - 0.5) * 50
			stands(map, name, spot.x - MARGIN, spot.z - MARGIN, turn, { within: 2, ...rest })
		}
}

function saltRoad(map: GameMap): void {
	const line = lanes.salt
	all(
		map,
		['old_king_2', -3, 66, 100],
		['stray_cart_1', -2, 44, 80],
		['ruin_wall', -1, 91, 90, { thin: true }],
		['ruin_arch', -3, 104, 100],
		['old_king_1', 0, 130, 160],
		['harbor_wall_broken', 30, 131, 180],
		['stray_cart_2', 58, 127, 190],
		['ruin_wall', 84, 127, 180],
		['hay_1', 64, 129, 20],
		['farmhouse_2_ruin', 40, 135, 170],
		['farmhouse_1_ruin', -9, 54, 90],
		['wreck_stern', -10, 78, 60]
	)
	roadside(map, line, ['milestone', 'mooring_post_2', 'crates', 'cairn_2', 'barrels', 'cart_wheel'], 9, 9.6, { share: 0.55, seed: 2 })
	roadside(map, line, ['fence', 'fence', 'dead_hedge_1'], 4.4, 11.4, { share: 0.55, seed: 3, within: 1 })
}

function gallowsRoad(map: GameMap): void {
	const line = lanes.gallows
	// whoever was hanged: on both sides, all the way, and no two alike
	roadside(map, line, ['gallows_1', 'gibbet_1', 'breaking_wheel', 'gallows_1'], 10.5, 8.6, { share: 0.95, seed: 4, thin: true })
	roadside(map, line, ['grave_1', 'grave_2', 'grave_3', 'stakes_1', 'gibbet_2', 'fallen_arms_2', 'standard_torn_2'], 5.2, 9.4, {
		share: 0.6,
		seed: 5
	})
	all(map, ['gallows_2', 50, 62, 200, { thin: true, within: 4 }], ['gallows_2', 78, 66, 160, { thin: true, within: 4 }])
	for (const [x, z, yaw] of [
		[40, 42, 20],
		[56, 54, 80],
		[73, 75, 10],
		[88, 86, 140]
	] as const)
		lies(map, 'puddle_2', x, z, yaw)
	for (const [x, z, yaw] of [
		[52.6, 50, 10],
		[76, 78, 70]
	] as const)
		lies(map, 'blood_1', x, z, yaw, { tint: OLD })
}

function ashRoad(map: GameMap): void {
	const line = lanes.ash
	const smoking = all(
		map,
		['farmhouse_2_ruin', 47, -5, 10],
		['kiln_chimney_2', 68, -4, 0, { thin: true }],
		['farmhouse_3_ruin', 76, -6, 20],
		['burnt_cart', 91, -1, 30],
		['farmhouse_3_ruin', 100, -9, 0],
		['dead_kiln', 122, 4, 320],
		['kiln_chimney_1', 131, 13, 270, { thin: true }],
		['farmhouse_1_ruin', 134, 38, 270],
		['siege_wreck_1', 131, 56, 250],
		['farmhouse_2_ruin', 135, 74, 260],
		['burnt_cart', 128, 84, 280]
	)
	for (const i of [0, 2, 4, 7, 9]) if (smoking[i]) effect(map, 'smoke', smoking[i]!)
	roadside(map, line, ['ash_stump', 'burnt_cart', 'slag_heap_2', 'siege_debris', 'cart_wheel', 'pot_broken'], 8, 10, { share: 0.6, seed: 6 })
	roadside(map, line, ['palisade_broken', 'spikes', 'dead_hedge_1'], 7, 9.6, { share: 0.45, seed: 7, within: 1 })
	const embers = [at(66, 1), at(104, 2), at(126, 22), at(126, 62)]
	for (const spot of embers) fire(map, spot, 'embers', { ...FIRE, height: 0.7, range: 6, intensity: 1.2 })
}

/** Those who lie in the river. Nobody has come for them, and nobody knows any more whose they were */
function riverDead(map: GameMap): void {
	const dead = ['salt_1', 'kiln_1', 'moth_3', 'wind_1', 'salt_4', 'wind_4', 'moth_1', 'kiln_4'].map((name) => `duel/dead_${name}`)
	const strewn = ['duel/strew_1', 'duel/strew_2', 'duel/strew_3', 'harrowfell/arrows_1', 'harrowfell/bones_1', 'harrowfell/old_armour_1']
	for (const side of [1, -1])
		for (const [i, spot] of placesAlong(RIVER, 5, 3.9 * side).entries()) {
			const luck = (n: number) => dice(i * 11 + side * 5, 40 + n)
			const place = { x: spot.x + (luck(0) - 0.5) * 2.4, z: spot.z + (luck(1) - 0.5) * 2.4 }
			if (
				!openCell(cellAt(place.x, place.z)) ||
				map.cells![TALL][cellAt(place.x, place.z)] ||
				salt(place.x, place.z) < 5 ||
				ash(place.x, place.z) < 5
			)
				continue
			if (Math.min(...[UPPER, LOWER, at(64, 64)].map((each) => Math.hypot(each.x - place.x, each.z - place.z))) < 6) continue
			const one = luck(2) < 0.5
			const model = one ? dead[Math.floor(luck(3) * dead.length)] : strewn[Math.floor(luck(3) * strewn.length)]
			doodad(map, model, place, { yaw: luck(4) * 6.28, y: one ? -0.06 : 0 })
		}
	all(
		map,
		['rowboat_broken', 30, 88, 40],
		['bridge_stone', 32, 103, 45, { scale: 0.5 }],
		['banner_fallen_kiln', 57, 79, 200, { thin: true }],
		['banner_fallen_wind', 73, 51, 20, { thin: true }],
		['crows_1', 97, 40, 60],
		['siege_wreck_2', 44, 76, 120, { scale: 0.7 }],
		['siege_wreck_3', 86, 53, 300]
	)
}

/** The fields between the roads and the woods, and outside: fences fallen over, stooks nobody brought in, scarecrows that are somebody's armour */
function fields(map: GameMap): void {
	for (const [x, z] of [
		[46, 5],
		[60, 23],
		[88, 23],
		[-7, 47],
		[-8, 86],
		[24, 62],
		[64, 132],
		[90, 131],
		[76, 106],
		[106, 74],
		[133, 48],
		[132, 90],
		[62, -7],
		[16, 134]
	] as const) {
		const spot = stands(map, 'mooring_post_1', x, z, 0, { scale: 0.8, within: 4 })
		if (spot) scarecrow(map, spot, x * 13 + z)
	}
	all(
		map,
		['hay_2', 52, 26, 40],
		['hay_1', 42, 24, 0],
		['hay_2', 92, 26, 70],
		['hay_1', -6, 38, 0],
		['hay_2', -12, 69, 20],
		['hay_1', 50, 133, 60],
		['hay_2', 106, 88, 10],
		['hay_2', 72, 131, 0],
		['dead_cow', 84, 22, 30],
		['dead_ox', -6, 74, 100],
		['dead_horse', 52, 130, 200],
		['crows_2', 86, 25, 0],
		['fallen_arms_1', 25, 50, 100],
		['siege_wreck_3', 104, 84, 210],
		['stakes_2', 66, 22, 180]
	)
}
/** A post, a bar across it, a helmet, and whatever coat there was */
function scarecrow(map: GameMap, spot: Vec2, seed: number): void {
	const yaw = Math.PI + (dice(seed, 1) - 0.5)
	const bar = { yaw: yaw + Math.PI / 2, tint: [0.5, 0.46, 0.42] as Rgb, scale: 0.72 }
	doodad(map, 'duel/pole_pike', spot, { ...bar, y: 1.35 })
	doodad(map, 'duel/pole_javelin', spot, { yaw, pitch: Math.PI / 2, y: 0.9, scale: 1, tint: bar.tint })
	doodad(map, `duel/helmet_${1 + (seed % 2)}`, spot, { yaw, y: 1.95, scale: 1.5, tint: [0.7, 0.68, 0.66] })
	doodad(
		map,
		'duel/flat_shell',
		{ x: spot.x + Math.sin(yaw) * 0.12, z: spot.z + Math.cos(yaw) * 0.12 },
		{ yaw, y: 0.75, scale: 1, tint: [0.6, 0.56, 0.5] }
	)
}

/** What is seen over the edge: farms, old battle lines, towers somebody held */
function farAway(map: GameMap): void {
	all(
		map,
		['burial_mound_1', -18, 48, 0],
		['burial_mound_1', -20, 92, 60],
		['gallow_tower_1_broken', -18, 118, 120],
		['siege_wreck_1', 20, 142, 200],
		['gallow_chapel_ruin', 66, 142, 180],
		['farmhouse_1_ruin', 86, 140, 160],
		['mass_grave', 112, -14, 0],
		['siege_wreck_2', 56, -14, 30],
		['gallow_tower_1_ruin', 140, 92, 250],
		['dead_giant', 142, 20, 250, { scale: 0.7, thin: true }]
	)
}

// ---- what grows

const WET: Rgb = [0.74, 0.74, 0.78]
const SOOT: Rgb = [0.34, 0.31, 0.31]
const kinds = (model: string, numbers: number[], plant: Omit<Plant, 'model'>): Plant[] => numbers.map((n) => ({ model: `${model}_${n}`, ...plant }))
/** The sworn's woods: late autumn, rust and old gold, here and there one bare already */
const OAKS: Plant[] = [
	...kinds('wilds/oak_autumn', [1, 2, 3], { room: 0.95, tint: [0.56, 0.62, 0.95], weight: 2 }),
	...kinds('wilds/oak', [1, 2, 3, 4], { room: 0.95, tint: [0.6, 0.48, 0.56], weight: 1.2 }),
	...kinds('wilds/bare_tree', [1, 2, 3], { room: 0.8, tint: WET, weight: 0.5 })
]
/** The forsworn's: firs nearly black, and pale bare trees between them */
const FIRS: Plant[] = [
	...kinds('wilds/fir', [1, 2, 3, 4], { room: 0.9, tint: [0.56, 0.54, 0.6], weight: 2 }),
	...kinds('wilds/pine', [1, 2, 4], { room: 0.95, tint: [0.56, 0.54, 0.62], weight: 1 }),
	...kinds('moth/bare_tree', [1, 2, 3, 4], { room: 0.8, tint: [0.9, 0.96, 1.04], weight: 1 })
]
const BLACK: Plant[] = [
	...kinds('wilds/bare_tree', [1, 2, 3, 4], { room: 0.9, tint: SOOT }),
	...kinds('forest/dead_tree', [1, 2, 4], { room: 1.1, tint: SOOT, weight: 0.5, scale: [0.6, 0.9] })
]
const PINES: Plant[] = [
	...kinds('harrowfell/wind_pine', [1, 2, 3], { room: 1.6, tint: [0.76, 0.76, 0.78], weight: 1 }),
	...kinds('wilds/pine', [1, 2, 3, 4], { room: 1, tint: [0.62, 0.54, 0.58], weight: 1 })
]
const sized = (plants: Plant[], scale: [number, number]): Plant[] =>
	plants.map((plant) => ({
		...plant,
		scale: plant.model.startsWith('forest/') || plant.model.startsWith('harrowfell/') ? [scale[0] * 0.6, scale[1] * 0.6] : scale
	}))

function plant(map: GameMap): void {
	const thick = patches(91, 9, 0.78, 0.3)
	const jungle: Field = both(
		banks,
		(x, z) => (outside(x, z) ? 0 : 1),
		(x, z) => ease(7.5, 10.5, Math.min(salt(x, z), ash(x, z))),
		(x, z) => ease(6.6, 8.4, gallows(x, z))
	)
	const ours = both(jungle, (x, z) => (dice(Math.floor(x), Math.floor(z)) > beyondRiver(x, z) ? 1 : 0))
	const theirs = both(jungle, not(ours))
	// by how high it may stand there: great ones in the middle of the widest banks, half-grown ones round them
	for (const [i, [height, scale, density, room]] of (
		[
			[7.4, [1.5, 2], 0.3, 1.6],
			[5.2, [1.05, 1.4], 0.34, 1.2],
			[3.4, [0.62, 0.9], 0.3, 0.9]
		] as const
	).entries()) {
		const there = both(roomFor(height), (x, z) => ease(room - 0.8, room, off(x, z)), thick)
		grow(map, both(ours, there), sized(OAKS, [...scale]), { density, clumps: 0.2, size: 8, seed: 20 + i })
		grow(map, both(theirs, there), sized(FIRS, [...scale]), { density, clumps: 0.2, size: 8, seed: 30 + i })
	}

	// outside the roads each side is another country, and behind the fields woods shut it all in
	const out = (x: number, z: number) => outside(x, z)
	const west: Field = (x, z) => (salt(x, z) < ash(x, z) ? 1 : 0)
	const edge = both(banks, (x, z) => Math.max(ease(15, 23, out(x, z)), patches(93, 11, 0.22)(x, z) * ease(3, 7, out(x, z))))
	const cold: Field = (x, z) => ease(58, 46, fromHome(x, z, 'forsworn'))
	const warm: Field = (x, z) => ease(58, 46, fromHome(x, z, 'sworn'))
	const thinned = both(edge, roomFor(6))
	grow(map, both(thinned, cold), sized(FIRS, [1.3, 2.1]), { density: 0.3, clumps: 0.3, size: 9, seed: 40 })
	grow(map, both(thinned, warm, not(cold)), sized(OAKS, [1.2, 1.8]), { density: 0.26, clumps: 0.3, size: 9, seed: 41 })
	const neither = both(thinned, not(cold), not(warm))
	grow(map, both(neither, west), sized(PINES, [1.3, 2]), { density: 0.24, clumps: 0.35, size: 9, seed: 42 })
	grow(map, both(neither, not(west)), sized(BLACK, [1.2, 1.9]), { density: 0.22, clumps: 0.35, size: 9, seed: 43 })

	// the banks' edges: rocks and thorn where the wall would be bare, never so high that they hide who walks behind
	const rim: Field = both(banks, (x, z) => ease(3.4, 2, off(x, z)))
	const rocks: Plant[] = kinds('forest/rock_medium', [1, 2, 3], {
		scale: [0.7, 1.5],
		room: 0.7,
		steepest: 9,
		sunk: 0.25,
		leans: 0.3,
		tint: [0.7, 0.7, 0.7]
	})
	const brush: Plant[] = [
		...kinds('wilds/bush', [1, 2, 3], { scale: [0.7, 1.15], room: 0.5, tint: [0.5, 0.42, 0.44], weight: 2, steepest: 2 }),
		...kinds('wilds/bush_autumn', [1, 2], { scale: [0.7, 1.15], room: 0.5, tint: [0.5, 0.54, 0.85], weight: 1.4, steepest: 2 }),
		...kinds('harrowfell/thorn_bush', [1, 2], { scale: [0.55, 0.85], room: 0.7, tint: [0.8, 0.78, 0.78], weight: 1.2, steepest: 2 }),
		...kinds('wilds/branch', [1, 2], { scale: [0.7, 1], tint: WET, weight: 0.6 })
	]
	const blue = brush.map((each) => ({ ...each, tint: [0.48, 0.46, 0.56] as Rgb }))
	grow(map, rim, rocks, { density: 0.17, clumps: 0.55, size: 4, seed: 50 })
	grow(map, both(rim, not(theirs)), brush, { density: 0.24, clumps: 0.5, size: 4, seed: 51 })
	grow(map, both(rim, theirs), blue, { density: 0.24, clumps: 0.5, size: 4, seed: 52 })
	// under the trees
	const floor: Plant[] = [
		...kinds('wilds/fern', [1, 2], { scale: [0.9, 1.6], tint: [0.62, 0.46, 0.42], weight: 2 }),
		...kinds('wilds/branch', [1, 2, 3], { scale: [0.8, 1.2], tint: WET }),
		...kinds('wilds/stump', [1, 2], { scale: [0.7, 1], room: 0.7, tint: WET, weight: 0.5 }),
		...kinds('wilds/log', [1, 2, 3], { scale: [0.8, 1.1], room: 0.9, tint: WET, weight: 0.5 }),
		...kinds('wilds/mushrooms', [1, 2], { scale: [0.8, 1.4], weight: 0.6 })
	]
	grow(
		map,
		both(jungle, (x, z) => ease(1, 2, off(x, z))),
		floor,
		{ density: 0.2, clumps: 0.5, size: 5, seed: 53 }
	)
	grow(
		map,
		both(banks, (x, z) => ease(1, 3, out(x, z)), not(farmed)),
		floor.slice(0, 7),
		{ density: 0.05, clumps: 0.6, size: 6, seed: 54 }
	)
	// at the water
	const reeds: Plant[] = kinds('wilds/reeds', [1, 2], { scale: [0.55, 0.85], tint: [0.72, 0.68, 0.56] })
	grow(
		map,
		both(
			walked,
			(x, z) => (fromRiver(x, z) > 3.6 && fromRiver(x, z) < 6 ? 1 : 0),
			(x, z) => ease(1.6, 0.8, inside(x, z)),
			not((x, z) => map.cells![TALL][cellAt(x, z)])
		),
		reeds,
		{ density: 0.5, clumps: 0.8, size: 3, seed: 55, onKept: true }
	)
	// pebbles on the roads' shoulders, a tuft here and there: small, and flat to the eye from above
	const small: Plant[] = [...kinds('forest/pebble_round', [1, 2, 3, 4], { scale: [1, 2.4], tint: WET })]
	grow(
		map,
		both(
			walked,
			(x, z) => ease(3.4, 1.2, inside(x, z)),
			not((x, z) => map.cells![TALL][cellAt(x, z)])
		),
		small,
		{ density: 0.16, clumps: 0.6, size: 4, seed: 56 }
	)

	// grass: short, wet, laid over by the wind; none on the roads, and none near what is tall enough to hide in
	const nearTall = farFrom((cell) => !!layout.cells![TALL][cell], 4)
	const roads = (x: number, z: number) => Math.min(salt(x, z), gallows(x, z), ash(x, z))
	sow(map, both(banks, patches(95, 6, 0.6)), STYLE.stormGrass, { bare: ['cinder', 'deadLand', 'deadAsh', 'plough'] })
	sow(
		map,
		both(quick, patches(96, 5, 0.3), (x, z) =>
			nearTall(x, z) > 2.5 && roads(x, z) > 4.2 && fromHome(x, z, 'sworn') > 24 && fromHome(x, z, 'forsworn') > 24 ? 1 : 0
		),
		STYLE.stormGrass,
		{ bare: ['cinder', 'deadLand', 'deadAsh', 'shingle', 'seaSand', 'saltFlags', 'wetFlags', 'mudWay'] }
	)
}

// ---- what moves

function life(map: GameMap): void {
	alive(
		map,
		both(walked, (x, z) => ease(6, 2, fromRiver(x, z))),
		'ground-mist',
		{ every: 9, most: 14, params: { opacity: 0.13 } }
	)
	alive(
		map,
		both(banks, (x, z) => (outside(x, z) > 4 ? 1 : 0)),
		'ground-mist',
		{ every: 26, most: 14, params: { opacity: 0.2 }, seed: 8 }
	)
	alive(
		map,
		both(
			banks,
			(x, z) => (outside(x, z) ? 0 : 1),
			not(beyondRiver),
			(x, z) => ease(4, 7, off(x, z))
		),
		'falling-leaves',
		{ every: 9, most: 7 }
	)
	alive(map, both(walked, slow), 'fireflies', { every: 13, most: 10, when: 'night' })
	alive(map, (x, z) => ease(9, 5, ash(x, z)), 'ash-fall', { every: 19, most: 7 })
	alive(map, (x, z) => ease(22, 16, fromHome(x, z, 'forsworn')), 'snow-drift', { every: 12, most: 5 })
}

// ---- the last of it

/** Nothing of what was added may change who walks where, how fast, or who hides */
function settle(map: GameMap): GameMap {
	finish(map)
	// (the campaign's trees stop a look; here only the banks do)
	delete map.cells!.cover
	const wrong = new Map<string, number>()
	const count = (what: string) => wrong.set(what, (wrong.get(what) ?? 0) + 1)
	eachCell(map, (cell) => {
		if (map.levels[cell] !== layout.levels[cell]) count('a level is another')
		if (map.cells![TALL][cell] !== layout.cells![TALL][cell]) count('the tall grass is elsewhere')
		if (map.water[cell] === 2) count('deep water')
		if (openCell(cell) && SLOW.has(map.tiles[cell]) !== slowTile(cell))
			count(`${map.tileset[map.tiles[cell] - 1]} where one goes ${slowTile(cell) ? 'slowly' : 'fast'}`)
	})
	if (map.pathing?.some(Boolean)) count('something is shut by hand')
	for (const one of map.doodads) if (one.blocks) count(`${one.model} blocks the way`)
	if (wrong.size) throw new Error(`The Tithefield is not as it is laid out: ${[...wrong].map(([what, times]) => `${what} (${times})`).join(', ')}`)
	if (missing.length) console.log(`no room for ${missing.length}: ${missing.join('; ')}`)
	// the mode's own tiles, by its own list
	const own = tiles.map(({ id }) => id)
	const names = map.tileset
	for (let cell = 0; cell < map.tiles.length; cell++) map.tiles[cell] = own.indexOf(names[map.tiles[cell] - 1]) + 1
	map.tileset = own
	return map
}
