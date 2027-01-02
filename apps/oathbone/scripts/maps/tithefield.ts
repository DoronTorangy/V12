/**
 * The Tithefield (`design/red-centuries/plan.md`, 3) as it is played on: what `src/centuries/maps/tithefield.ts` lays out, made a place. Two lands that
 * meet at a river:
 *
 *	the sworn's      south-west: meadows in the sun, round green trees, flowers on the banks, a camp of carts and lanterns
 *	the forsworn's   north-east: the same land dead, violet and grey, bare trees, a king's house in ruins with cold lanterns
 *	the river        from corner to corner, clear and shallow, and a bowl at each side of the crossing: one full of a sea beast's ribs, one of a
 *	                 buried king's stones. That is where the Oathbones wake
 *
 * Who can walk where is the layout's alone. What one walks on is flat, light and nearly empty, so that whoever fights there is what is seen; what
 * nobody walks on rises from it in a slope and is deep in colour and planted. Nothing here blocks the way: what is solid stands on the banks (`stands`
 * finds it a place there), and what stands south of where people fight is low, or it would hide them. Places are written as the played part has them: 0
 * to 128 each way, z up the screen
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import type { GameMap, Vec2 } from '@v12-engine/engine'
import type { GroundTile } from '../../src/centuries/ground'
import { DENS, LANES, MARGIN, PITS, RIVER as RIVER_LAID, RIVER_LEVEL, SIZE, tithefield, upright, walkedAt } from '../../src/centuries/maps/tithefield'
import { weather } from '../../src/centuries/maps/weather'
import { GRASS as TALL, tiles } from '../../src/centuries/tiles'
import { CORE } from '../../src/centuries/units'
import {
	alive,
	both,
	distanceToLine,
	doodad,
	type DoodadOptions,
	eachCell,
	eachVertex,
	ease,
	effect,
	type Field,
	finish,
	GRASS,
	grow,
	light,
	not,
	patches,
	placesAlong,
	type Plant,
	rough,
	STYLE
} from './lib'
import { roomOf } from './lib/keep'

type Rgb = [number, number, number]
const WHOLE = SIZE + MARGIN * 2
const at = (x: number, z: number): Vec2 => ({ x: x + MARGIN, z: z + MARGIN })

// ---- the layout, as fields

const layout = tithefield()
const cellAt = (x: number, z: number) => Math.min(WHOLE - 1, Math.max(0, Math.floor(z))) * WHOLE + Math.min(WHOLE - 1, Math.max(0, Math.floor(x)))
const openCell = (cell: number) => !layout.pathing![cell]
const isOpen = (x: number, z: number) => openCell(cellAt(x, z))
const walked: Field = (x, z) => (isOpen(x, z) ? 1 : 0)
const banks = not(walked)
const tall = (x: number, z: number) => layout.cells![TALL][cellAt(x, z)]
/** How far into a bank a place is, in cells, by the same outline the layout is cut with: less than 0 on walked ground. Kept at the corners of cells */
const depths = (() => {
	const row = WHOLE + 1
	const all = new Float32Array(row * row)
	for (let z = 0; z <= WHOLE; z++) for (let x = 0; x <= WHOLE; x++) all[z * row + x] = -walkedAt(x, z)
	return all
})()
const into = (x: number, z: number): number => {
	const [cx, cz] = [Math.min(Math.max(x, 0), WHOLE - 0.001), Math.min(Math.max(z, 0), WHOLE - 0.001)]
	const [x0, z0] = [Math.floor(cx), Math.floor(cz)]
	const [tx, tz, row] = [cx - x0, cz - z0, WHOLE + 1]
	const near = depths[z0 * row + x0] * (1 - tx) + depths[z0 * row + x0 + 1] * tx
	const next = depths[(z0 + 1) * row + x0] * (1 - tx) + depths[(z0 + 1) * row + x0 + 1] * tx
	return near * (1 - tz) + next * tz
}
/** How high the banks are over what is walked, by how far into them */
const HIGH = 3
const rise = (far: number) => HIGH * ease(-0.25, 3.4, far)

/** How many cells up the screen it is to walked ground: what stands there hides so much */
const before = (() => {
	const up = new Float32Array(WHOLE * WHOLE)
	for (let x = 0; x < WHOLE; x++) {
		let count = 40
		for (let z = WHOLE - 1; z >= 0; z--) {
			count = openCell(z * WHOLE + x) ? 0 : count + 1
			up[z * WHOLE + x] = count
		}
	}
	return (x: number, z: number) => Math.min(up[cellAt(x, z)], up[cellAt(x - 1, z)], up[cellAt(x + 1, z)])
})()
/** How high a thing may stand at a place without hiding more than the first step of the ground behind it */
const mayStand = (x: number, z: number) => 1.7 + before(x, z) * 1.48 - rise(into(x, z))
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
const roads: Field = (x, z) => Math.min(salt(x, z), gallows(x, z), ash(x, z))
const HOMES = { sworn: at(14, 14), forsworn: at(114, 114) }
const fromHome = (x: number, z: number, side: keyof typeof HOMES) => Math.hypot(x - HOMES[side].x, z - HOMES[side].z)
const [UPPER, LOWER] = PITS.map(upright)
const fromPit = (x: number, z: number) => Math.min(Math.hypot(x - UPPER.x, z - UPPER.z), Math.hypot(x - LOWER.x, z - LOWER.z))
const RIVER = RIVER_LAID.map(upright)
const fromRiver: Field = (x, z) => distanceToLine(RIVER, { x, z })
/** Which land a place is in: less than 0 the sworn's, more the forsworn's, in cells from where they meet. It wanders a little */
const meets = rough(11, 14, 2)
const over: Field = (x, z) => (x + z - WHOLE) / Math.SQRT2 + (meets(x, z) - 0.5) * 5
const ours: Field = (x, z) => (over(x, z) < 0 ? 1 : 0)
const theirs = not(ours)
const CORES = layout.objects.filter(({ type }) => type === CORE)
const camps = new Map(layout.camps.map(({ name, x, z }) => [name!, { x, z }]))

// ---- what stands

const MODELS = ['../../public/models', ...['trees', 'forest', 'wilds'].map((group) => `../../../../packages/assets/groups/${group}/models`)].map(
	(folder) => join(import.meta.dirname, folder)
)
/** How large a model is, across, deep and high, read from its file */
const sizes = new Map<string, number[]>()
function sizeOf(model: string): number[] {
	const known = sizes.get(model)
	if (known) return known
	const file = MODELS.map((folder) => join(folder, `${model}.glb`)).find((each) => existsSync(each))
	if (!file) throw new Error(`there is no model ${model}`)
	const bytes = readFileSync(file)
	const json = JSON.parse(bytes.toString('utf8', 20, 20 + bytes.readUInt32LE(12))) as {
		accessors: { min?: number[]; max?: number[]; normalized?: boolean; componentType: number }[]
		meshes: { primitives: { attributes: { POSITION: number } }[] }[]
		nodes: { mesh?: number; scale?: number[] }[]
	}
	const size = [0, 0, 0]
	for (const { mesh, scale = [1, 1, 1] } of json.nodes) {
		if (mesh === undefined) continue
		for (const { attributes } of json.meshes[mesh].primitives) {
			const { min = [0, 0, 0], max = [0, 0, 0], normalized, componentType } = json.accessors[attributes.POSITION]
			const unit = !normalized ? 1 : { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 }[componentType]!
			for (const i of [0, 1, 2]) size[i] = Math.max(size[i], ((max[i] - min[i]) / unit) * scale[i])
		}
	}
	const out = [size[0], size[2], size[1]]
	sizes.set(model, out)
	return out
}

const missing: string[] = []
interface Stand extends DoodadOptions {
	/** How far it may be moved to where there is room for it: 5 cells when left out */
	within?: number
	/** Thin enough that it hides nobody, however high: a post, a banner */
	thin?: boolean
	/** It may hang over walked ground by so many cells: a rib over a pit */
	over?: number
}
const toRadians = Math.PI / 180

/**
 * A solid thing by hand: its model in `harrowfell/`, place in the played part, which way it looks in degrees (180 at the play camera). It is moved to the
 * nearest place where all of it stands on a bank, in nobody's way and with nobody hidden behind it. Gives back where that is
 */
function stands(map: GameMap, name: string, x: number, z: number, yaw = 180, options: Stand = {}): Vec2 | undefined {
	const { within = 5, thin, over: hangs = 0.3, ...rest } = options
	const model = name.includes('/') ? name : `harrowfell/${name}`
	const [wide, deep, high] = sizeOf(model).map((each) => each * (rest.scale ?? 1))
	const turn = yaw * toRadians
	const [sin, cos] = [Math.sin(turn), Math.cos(turn)]
	const room = roomOf(map)
	const reach = Math.max(0.3, Math.min(wide, deep) * 0.42)
	const fits = (px: number, pz: number) => {
		for (let across = -1; across <= 1; across += 0.25)
			for (let along = -1; along <= 1; along += 0.25) {
				const [dx, dz] = [across * Math.max(0, wide / 2 - hangs), along * Math.max(0, deep / 2 - hangs)]
				const [cx, cz] = [px + dx * cos + dz * sin, pz - dx * sin + dz * cos]
				if (isOpen(cx, cz)) return false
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
			doodad(map, model, spot, { yaw: turn, ...rest })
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
	doodad(map, model.includes('/') ? model : `harrowfell/${model}`, at(x, z), { yaw: yaw * toRadians, y: 0.02, ...options })
}

const WARM = { height: 2.6, color: [1, 0.7, 0.36] as Rgb, range: 11, intensity: 2.2, flicker: 0.1, when: 'night' as const }
const COLD = { height: 2.2, color: [0.5, 0.72, 1] as Rgb, range: 11, intensity: 2, flicker: 0.08, when: 'always' as const }

export default function dressedTithefield(): GameMap {
	const map = tithefield()
	map.description = 'Three roads, a river, and two lands that will not have each other'
	map.environment = structuredClone(weather)

	shape(map)
	paintLand(map)

	pits(map)
	homes(map)
	lairs(map)
	roadsides(map)

	plant(map)
	life(map)

	return settle(map)
}

// ---- the land's shape

/**
 * How deep the river is at a place, less than 0 where it is dry: it wanders within its bed, ends where the two long roads cross it and at the bowls'
 * edge, and is hardly over one's feet where the middle road goes through
 */
const winds = rough(81, 10, 2)
/** The lesser of two, rounded where they meet: the water has no corner */
const least = (a: number, b: number) => Math.min(a, b) - Math.max(3 - Math.abs(a - b), 0) ** 2 / 12
const wet: Field = (x, z) => {
	// (along the river, and across it: its middle goes from side to side)
	const along = (x - z) / Math.SQRT2
	const aside = (x + z - WHOLE) / Math.SQRT2 + Math.sin(along * 0.17) * 1.1 + Math.sin(along * 0.071 + 1) * 0.9
	const wide = 2.5 + winds(x, z) * 2.4
	const ends = least(fromPit(x, z) - 8.6, Math.min(salt(x, z), ash(x, z)) - 4)
	// (round each pit it goes as a brook, along the foot of one side's rim: it is one river, from lane to lane)
	const pit = fromPit(x, z)
	const brook = Math.min(2.2 - Math.abs(pit - 8.9) * 1.7 + winds(z, x) * 0.6, (x + z - WHOLE) * (x < z ? 1 : -1) * 0.5 + 2.5)
	const shore = Math.max(least(wide - Math.abs(aside), ends), pit < 12 ? brook : -9)
	const ford = ease(6.5, 2, gallows(x, z))
	return shore < 0 ? Math.max(shore, -2) * 0.16 : ease(0, 2.8, shore) * (0.42 - 0.22 * ford)
}
function shape(map: GameMap): void {
	const swells = rough(7, 19, 2)
	const lumps = rough(23, 6, 2)
	const hills = rough(19, 26, 3)
	eachVertex(map, (index, x, z) => {
		const far = into(x, z)
		const deep = ease(2, 9, far)
		const out = ease(5, 32, far)
		// (low in the south, where the camera stands over them)
		const grows = 0.35 + 0.65 * ease(MARGIN - 10, MARGIN + 40, z)
		const swell = (swells(x, z) - 0.5) * 0.6
		// down to the river, walked without noticing; and the two bowls, with a rim on the side of the woods
		const pit = fromPit(x, z)
		const near = Math.max(ease(9.5, 5, fromRiver(x, z)), ease(12, 10.2, pit))
		let height = swell + (RIVER_LEVEL - wet(x, z) - swell) * near
		if (wet(x, z) < 0) height += (RIVER_LEVEL + 0.05 - height) * ease(12, 9.4, pit)
		height += rise(far) + (lumps(x, z) - 0.35) * 1.3 * deep + hills(x, z) * 12 * out * grows + 1.3 * ease(0.2, 1.6, far) * ease(16, 12.5, pit)
		map.ground[index] = height
	})
}

// ---- what it is painted with

const tileOf = (id: GroundTile) => 1 + tiles.findIndex((tile) => tile.id === id)
const SLOW = new Set(tiles.flatMap((tile, i) => ('speed' in tile ? [i + 1] : [])))

function paintLand(map: GameMap): void {
	const frays = rough(33, 4, 2)
	const spots = rough(61, 9, 2)
	eachCell(map, (cell, x, z) => {
		const mine = over(x, z) < 0
		const paint = (sworn: GroundTile, forsworn: GroundTile) => (map.tiles[cell] = tileOf(mine ? sworn : forsworn))
		const fray = (frays(x, z) - 0.5) * 2.4
		if (!openCell(cell)) return fromPit(x, z) < 13.2 + fray * 0.4 ? void (map.tiles[cell] = tileOf('rc.rim')) : paint('rc.bank', 'rc.husk')
		// (the jungle alone slows, and the layout says where it is)
		if (SLOW.has(layout.tiles[cell])) return paint('rc.glade', 'rc.blight')
		const road = roads(x, z) + fray
		const home = Math.min(fromHome(x, z, 'sworn'), fromHome(x, z, 'forsworn'))
		const pit = fromPit(x, z)
		if (pit < 8.2 + fray * 0.3 && wet(x, z) < 0) return void (map.tiles[cell] = tileOf(x < WHOLE / 2 ? 'rc.wreckbed' : 'rc.kingbed'))
		if (wet(x, z) > 0.06) return void (map.tiles[cell] = tileOf('rc.water'))
		if (wet(x, z) > -0.22 + fray * 0.04 || pit < 11.5) return void (map.tiles[cell] = tileOf(spots(x, z) > 0.6 ? 'rc.stones' : 'rc.bed'))
		if (home + fray * 0.6 < 21.5) {
			// (trodden earth, flags about the core with one plain ring left out of them, and the meadow coming in from the edge)
			const core = Math.min(...CORES.map((one) => Math.hypot(x - one.x, z - one.z)))
			if (core < 9.5 + fray * 0.5 && !(core > 5.6 && core < 7.1)) return paint('rc.flags', 'rc.coldflags')
			if (road > 4.5 && home + (spots(x, z) - 0.5) * 16 > 20) return paint('rc.meadow', 'rc.dust')
			return paint('rc.yard', 'rc.coldyard')
		}
		if (road < 3.3) return paint('rc.road', 'rc.ashroad')
		return paint('rc.meadow', 'rc.dust')
	})
}

// ---- places

/** The two bowls: who wakes there is not seen until the dawn, but nobody takes them for a meadow */
function pits(map: GameMap): void {
	const round = (middle: Vec2, name: string, turn: number, radius: number, options: Stand & { face?: number } = {}) => {
		const { face = 180, ...rest } = options
		const angle = turn * toRadians
		const spot = { x: middle.x - MARGIN + Math.sin(angle) * radius, z: middle.z - MARGIN + Math.cos(angle) * radius }
		return stands(map, name, spot.x, spot.z, turn + face, { within: 3, ...rest })
	}
	// (0 is up the screen; the river runs in and out at 135 and 315)
	for (const turn of [195, 225, 255]) round(UPPER, 'whale_ribs', turn, 12.5, { scale: 0.8, thin: true, face: 90, tint: [1.1, 1.06, 0.96], over: 1.2 })
	round(UPPER, 'whale_skull', 75, 15.2, { scale: 1.75, thin: true, within: 5, face: 270, tint: [1.1, 1.06, 0.96], over: 1 })
	round(UPPER, 'wreck_ribs', 12, 13.6, { scale: 0.7, thin: true, over: 1 })
	round(UPPER, 'whale_ribs', 45, 12.6, { scale: 0.8, thin: true, face: 90, tint: [1.1, 1.06, 0.96], over: 1 })
	// (the king first: he has the middle of the rim, and his stones stand about him)
	round(LOWER, 'old_king_1', 20, 12.6, { scale: 0.84, thin: true, within: 2.5, face: 160, tint: [1.12, 1.06, 1.2], over: 1.4 })
	for (const turn of [350, 48, 68, 90]) round(LOWER, `standing_stone_${1 + (turn % 3)}`, turn, 13, { scale: 1, thin: true, over: 0.5 })
	for (const turn of [192, 258]) round(LOWER, 'standing_stone_3', turn, 12.6, { scale: 0.75, thin: true, over: 0.5 })
	lies(map, 'old_bones_1', LOWER.x - MARGIN - 4, LOWER.z - MARGIN + 3, 30, { y: -0.35, scale: 0.8, tint: [0.8, 0.76, 0.86] })
	lies(map, 'old_bones_1', LOWER.x - MARGIN + 4.4, LOWER.z - MARGIN - 4, 200, { y: -0.35, scale: 0.8, tint: [0.8, 0.76, 0.86] })
	// a light in each that is never out: green as the sea, and the king's own violet
	light(map, UPPER, { height: 2.4, color: [0.3, 1, 0.86], range: 11, intensity: 0.3, when: 'always' })
	light(map, LOWER, { height: 2.4, color: [0.74, 0.42, 1], range: 11, intensity: 0.4, when: 'always' })
}

function homes(map: GameMap): void {
	// the sworn's: carts drawn up in a ring behind, tents, and a lantern on every post
	all(
		map,
		['storm_tent_1', -3, 24, 110],
		['storm_tent_2', -4, 13, 95],
		['storm_tent_1', 1, 1, 50],
		['cart_baggage', -1, 32, 100],
		['cart', -2, 19, 84],
		['timber_wagon', 12, -3, 10],
		['storm_tent_2', 20, -4, 10],
		['hay_2', 27, -3, 30],
		['farmhouse_3', -10, 6, 70],
		['farmhouse_1', 8, -12, 180]
	)
	for (const [x, z] of [
		[0, 28],
		[-1, 9],
		[7, 0],
		[24, -1]
	] as const) {
		const spot = stands(map, 'lamp_post', x, z, 140, { thin: true })
		if (spot) light(map, spot, WARM)
	}
	// the forsworn's: what is left of a king's house
	all(
		map,
		['cold_wall_ruin', 104, 130, 180, { thin: true }],
		['cold_wall', 112, 130.6, 180, { thin: true }],
		['cold_wall_broken', 130, 104, 90, { thin: true }],
		['cold_wall', 131, 113, 90, { thin: true }],
		['buried_king', 131, 131, 225],
		['gallow_tower_2_ruin', 138, 120, 200],
		['gallow_hall_ruin', 114, 138, 180],
		['gallow_tower_1_broken', 97, 137, 180]
	)
	for (const [x, z] of [
		[129, 100],
		[130, 121],
		[121, 130],
		[100, 129]
	] as const) {
		const spot = stands(map, 'brazier', x, z, 0, { thin: true })
		if (spot) light(map, spot, COLD)
	}
}

/** The camps: a word of who lives there, on the banks about it. The two whose strength one can take have a ring of it on the ground */
function lairs(map: GameMap): void {
	const round = (name: string, things: [name: string, turn: number, options?: Stand][], radius = 7) => {
		for (const side of ['sworn', 'forsworn']) {
			const camp = camps.get(`${side}.${name}`)!
			for (const [thing, turn, options] of things) {
				// (one side is the other with x and z changed about)
				const angle = (side === 'sworn' ? turn : 90 - turn) * toRadians
				stands(map, thing, camp.x - MARGIN + Math.sin(angle) * radius, camp.z - MARGIN + Math.cos(angle) * radius, (angle / toRadians + 180) % 360, {
					within: 4,
					...options
				})
			}
		}
	}
	round('gateEater', [
		['iron_gate', 340, { thin: true }],
		['bones_2', 40],
		['ruin_column_broken', 280, { thin: true }]
	])
	round('hangingWood', [
		['cocoon_2', 30, { scale: 0.8, thin: true }],
		['cocoon_1', 300, { scale: 0.7 }]
	])
	round('choir', [
		['bell_post', 0, { thin: true }],
		['ruin_arch', 320, { thin: true }]
	])
	round('lampHermit', [
		['tent_2', 335],
		['bone_stand_lit', 30, { thin: true }]
	])
	round('kilnNest', [
		['kiln_vent', 340],
		['slag_heap_1', 40]
	])
	for (const side of ['sworn', 'forsworn']) {
		light(map, camps.get(`${side}.lampHermit`)!, { height: 1.8, color: [0.22, 0.56, 1], range: 7, intensity: 0.8, flicker: 0.08, when: 'always' })
		light(map, camps.get(`${side}.gateEater`)!, { height: 1.8, color: [1, 0.24, 0.12], range: 7, intensity: 0.8, flicker: 0.14, when: 'always' })
	}
	for (const name of ['river.0', 'river.1']) {
		const camp = camps.get(name)!
		const [x, z] = [camp.x - MARGIN, camp.z - MARGIN]
		all(map, ['grave_row_1', x + 6, z + 6, 220, { within: 6 }], ['grave_open', x - 7, z - 5, 200, { within: 6 }])
	}
}

/** A lantern where a road bends out of sight of the last one, and little else */
function roadsides(map: GameMap): void {
	for (const name of ['salt', 'gallows', 'ash'] as const)
		for (const [i, spot] of placesAlong(lanes[name], 17, (name === 'ash' ? 1 : -1) * 8).entries()) {
			if (Math.min(fromHome(spot.x, spot.z, 'sworn'), fromHome(spot.x, spot.z, 'forsworn')) < 26) continue
			const mine = over(spot.x, spot.z) < 0
			const post = stands(map, mine ? 'lamp_post' : 'lantern', spot.x - MARGIN, spot.z - MARGIN, 160 + i * 40, {
				thin: true,
				within: 3.5,
				...(!mine && { tint: [0.6, 0.66, 0.86] as Rgb })
			})
			if (post) light(map, post, mine ? WARM : { ...COLD, when: 'night' })
		}
	all(
		map,
		['hay_2', 24, 46, 40, { within: 8 }],
		['hay_1', -6, 50, 0],
		['stray_cart_1', -4, 74, 80],
		['old_king_2', -4, 96, 100],
		['hay_2', 62, -5, 60],
		['farmhouse_3', 46, -9, 10],
		['ruin_arch', 84, 131, 180],
		['ruin_column_broken', 66, 129, 180],
		['gallow_chapel_ruin', 60, 139, 180],
		['ruin_column_broken', 130, 66, 250],
		['farmhouse_1_ruin', 136, 74, 260],
		['ruin_wall', 131, 86, 270],
		['siege_wreck_1', 136, 50, 250]
	)
}

// ---- what grows

const kinds = (model: string, numbers: number[], plant: Omit<Plant, 'model'>): Plant[] => numbers.map((n) => ({ model: `${model}_${n}`, ...plant }))
const sized = (plants: Plant[], [least, most]: readonly [number, number]): Plant[] =>
	plants.map((plant) => ({ ...plant, scale: [least * (plant.scale?.[0] ?? 1), most * (plant.scale?.[1] ?? 1)] }))
/** Three greens: one in the sun, one deep, one cool */
const LEAF: [tint: Rgb, often: number][] = [
	[[0.66, 0.8, 0.5], 1.2],
	[[0.5, 0.68, 0.46], 1.5],
	[[0.44, 0.66, 0.56], 0.9]
]
/** The sworn's: broad crowns in layers over a dark trunk, few and large */
const GREEN: Plant[] = LEAF.flatMap(([tint, weight]) => kinds('harrowfell/flat_tree', [1, 2, 3], { room: 1.9, tint, weight, steepest: 2, sunk: 0.3 }))
/** The forsworn's: bare, grey as bone, and one in four an old one with nothing left but its limbs */
const BARE: Plant[] = [
	...kinds('moth/bare_tree', [1, 2, 3, 4], { room: 1, tint: [0.58, 0.66, 0.78], weight: 1, steepest: 2, scale: [1.1, 1.1] }),
	...kinds('harrowfell/tree_old_dead', [1, 2], { room: 1.5, tint: [0.74, 0.76, 0.88], weight: 0.7, steepest: 2, scale: [0.62, 0.62] })
]

function plant(map: GameMap): void {
	const thick = patches(91, 8, 0.72, 0.3)
	const near: Field = (x, z) => (outside(x, z) < 24 ? 1 : 0)
	// by how high it may stand there: great ones in the middle of the widest banks, half-grown ones round them
	for (const [i, [height, scale, density, far, broad, few]] of (
		[
			[7, [1.35, 1.75], 0.3, 2.6, [0.62, 0.84], 0.22],
			[5, [0.95, 1.25], 0.34, 1.6, [0.48, 0.64], 0.28],
			[3.2, [0.6, 0.8], 0.3, 0.9, [0.36, 0.48], 0.2]
		] as const
	).entries()) {
		const there = both(banks, near, roomFor(height), (x, z) => ease(far - 0.6, far + 0.3, into(x, z)), thick)
		grow(map, both(ours, there), sized(GREEN, broad), { density: few, clumps: 0.15, size: 7, seed: 20 + i })
		grow(map, both(theirs, there), sized(BARE, scale), { density: density * 0.55, clumps: 0.3, size: 7, seed: 30 + i })
	}

	// the banks' feet: rocks and bushes in groups, never so high that they hide who walks behind
	const rim: Field = both(banks, near, (x, z) => ease(0.1, 0.5, into(x, z)) * ease(2.8, 1.6, into(x, z)))
	const rocks = (tint: Rgb): Plant[] =>
		kinds('forest/rock_medium', [1, 2, 3], { scale: [0.6, 1.3], room: 0.8, steepest: 9, sunk: 0.3, leans: 0.3, tint })
	const bushes: Plant[] = [
		...kinds('wilds/bush', [1, 2, 3], { scale: [0.9, 1.5], room: 0.5, tint: [0.5, 0.6, 0.5], weight: 2, steepest: 2 }),
		{ model: 'wilds/bush_flowers', scale: [0.9, 1.3], room: 0.5, tint: [0.7, 0.72, 0.7], weight: 0.8, steepest: 2 }
	]
	const thorns: Plant[] = [
		...kinds('harrowfell/thorn_bush', [1, 2], { scale: [0.6, 0.9], room: 0.8, tint: [0.8, 0.7, 0.95], weight: 1.4, steepest: 2 }),
		...kinds('moth/bush', [1, 2, 3], { scale: [0.8, 1.2], room: 0.5, tint: [0.5, 0.44, 0.56], weight: 0.8, steepest: 2 })
	]
	grow(map, both(rim, ours), rocks([0.86, 0.84, 0.78]), { density: 0.07, clumps: 0.8, size: 5, seed: 50 })
	grow(map, both(rim, theirs), rocks([0.66, 0.6, 0.78]), { density: 0.1, clumps: 0.8, size: 5, seed: 51 })
	grow(map, both(rim, ours), bushes, { density: 0.3, clumps: 0.7, size: 5, seed: 52 })
	grow(map, both(rim, theirs), thorns, { density: 0.16, clumps: 0.7, size: 5, seed: 53 })

	// stones where the water washes, flat to the eye from above
	const shore: Field = both(
		walked,
		not(tall),
		(x, z) => (wet(x, z) > 0 ? 0 : 1),
		(x, z) => (fromRiver(x, z) < 6 && roads(x, z) > 5 && fromPit(x, z) > 9 ? 1 : 0)
	)
	grow(map, shore, kinds('forest/pebble_round', [1, 2, 3, 4], { scale: [1.4, 3], tint: [0.8, 0.82, 0.84] }), {
		density: 0.12,
		clumps: 0.7,
		size: 4,
		seed: 56
	})

	// short grass on the banks' feet, where the walked ground ends: it is what makes their edge soft. Flowers in it on the one side alone
	const values = (map.cells![GRASS] = new Uint8Array(WHOLE * WHOLE))
	const blooms = patches(95, 6, 0.4)
	eachCell(map, (cell, x, z) => {
		const far = into(x, z)
		if ((wet(x, z) > -0.1 && far < 0.4) || tall(x, z) || far < -0.5 || far > 6 || outside(x, z) > 8 || over(x, z) > 0) return
		values[cell] = blooms(x, z) > 0.5 ? STYLE.flowers : STYLE.meadow
	})
}

// ---- what moves

function life(map: GameMap): void {
	const inner: Field = (x, z) => (outside(x, z) ? 0 : 1)
	alive(
		map,
		both(banks, inner, ours, (x, z) => ease(2, 4, into(x, z))),
		'falling-leaves-green',
		{ every: 15, most: 6 }
	)
	alive(map, both(banks, inner, ours), 'fireflies', { every: 13, most: 10, when: 'night' })
	alive(
		map,
		both(inner, theirs, (x, z) => (fromRiver(x, z) > 9 ? 1 : 0)),
		'ash-fall',
		{ every: 21, most: 6 }
	)
	alive(map, both(banks, inner, theirs), 'ground-mist', { every: 17, most: 8, params: { opacity: 0.16 } })
	for (const [x, z] of [
		[132, 122],
		[106, 133]
	] as const)
		effect(map, 'smoke', at(x, z))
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
		if (map.levels[cell]) count('a wall')
		if (map.pathing![cell] !== layout.pathing![cell]) count('another way is shut')
		if (map.cells![TALL][cell] !== layout.cells![TALL][cell]) count('the tall grass is elsewhere')
		if (map.water[cell]) count('water of the rules')
		if (openCell(cell) && SLOW.has(map.tiles[cell]) !== SLOW.has(layout.tiles[cell])) count('one goes at another pace')
	})
	// (rings of the mode's own (`look/gifts.ts`), which the library's list does not know: put there after its checks)
	for (const { kind, x, z } of DENS) effect(map, kind === 'lampHermit' ? 'den:lamplight' : 'den:marrow', { x, z })
	for (const one of map.doodads) if (one.blocks) count(`${one.model} blocks the way`)
	if (wrong.size) throw new Error(`The Tithefield is not as it is laid out: ${[...wrong].map(([what, times]) => `${what} (${times})`).join(', ')}`)
	if (missing.length) console.log(`no room for ${missing.length}: ${missing.join('; ')}`)
	return map
}
