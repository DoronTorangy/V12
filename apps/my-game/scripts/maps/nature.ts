/**
 * The painted scenery of the detailed maps (`book-two.md` §11, the detailed maps): woods of the models in
 * `public/models/nature` (`scripts/models.mjs`) grown dense where a noise gathers them, each tree kept its own room so
 * the crowns touch and the trunks do not stand in each other; what grows under them and in the grass; rocks; the ground
 * itself rolling (`roll`) and, for the Tor, a mountain (`mountain`, of `snow-mountain.json`). What is solid blocks the
 * way where it stands, and keeps off what the mission needs (`KeepClear`), as the Lowmarch's scenery does (`dress`)
 */
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { AreaShape, GameMap, MapDetailLevel, MapEnvironment, Vec2 } from '@v12-engine/engine'
import type { WardenTile } from '../../src/ids'
import { clearOf, doodad, eachCell, hashOf, type KeepClear, noise, tileIndex } from './lib'

/** A model of the painted scenery, and how it grows */
interface Growth {
	/** Its file in `models/`, without `.glb`: of the shared art's `wilds`, or the game's own `nature` */
	model: string
	weight: number
	/** How much bigger or smaller than made, from and to */
	scale?: [number, number]
	/** How far round its middle it blocks the way (a trunk, a rock), in cells: nothing blocked when left out */
	blocks?: number
	/** How far round it no other thing with room of its own stands (a crown), in cells: none when left out */
	room?: number
	/** The steepest ground it stands on, as a rise across a cell: any when left out */
	steepest?: number
}

/** The kinds of growth a script grows (`grow`) */
export type NatureKind =
	| 'broadleafWood'
	| 'pineWood'
	| 'mixedWood'
	| 'woodEdge'
	| 'understory'
	| 'meadowCover'
	| 'grove'
	| 'rocks'
	| 'riverStones'
	| 'mountainPines'
	| 'snowRocks'
	| 'yard'

const BROADLEAF: Growth[] = [
	{ model: 'wilds/oak_2', weight: 3, scale: [1.31, 1.96], blocks: 0.43, room: 1.96, steepest: 0.8 },
	{ model: 'wilds/oak_1', weight: 3, scale: [1.3, 1.91], blocks: 0.46, room: 1.96, steepest: 0.8 },
	{ model: 'wilds/oak_3', weight: 3, scale: [1.58, 2.37], blocks: 0.35, room: 1.52, steepest: 0.8 }
]
const BIRCH: Growth[] = [
	{ model: 'wilds/oak_4', weight: 2, scale: [1.05, 1.49], blocks: 0.32, room: 1.61, steepest: 0.9 },
	{ model: 'wilds/oak_4', weight: 2, scale: [1.05, 1.49], blocks: 0.32, room: 1.61, steepest: 0.9 },
	{ model: 'wilds/oak_3', weight: 2, scale: [1.34, 1.9], blocks: 0.25, room: 1.26, steepest: 0.9 }
]
/** Tall, their trunks seen between boughs that stand apart: the mountain's */
const FIRS: Growth[] = [
	{ model: 'wilds/fir_1', weight: 2, scale: [1.68, 2.27], blocks: 0.3, room: 1.32, steepest: 1.1 },
	{ model: 'wilds/fir_2', weight: 2, scale: [1.68, 2.27], blocks: 0.3, room: 1.32, steepest: 1.1 },
	{ model: 'wilds/fir_1', weight: 2, scale: [1.68, 2.27], blocks: 0.3, room: 1.32, steepest: 1.1 },
	{ model: 'wilds/fir_3', weight: 3, scale: [1.31, 1.97], blocks: 0.3, room: 1.34, steepest: 1.2 },
	{ model: 'wilds/fir_2', weight: 3, scale: [1.1, 1.66], blocks: 0.36, room: 1.59, steepest: 1.2 },
	{ model: 'wilds/fir_3', weight: 3, scale: [1.31, 1.97], blocks: 0.3, room: 1.34, steepest: 1.2 },
	{ model: 'wilds/fir_4', weight: 2, scale: [0.97, 1.52], blocks: 0.29, room: 1.31, steepest: 1.3 },
	{ model: 'wilds/fir_3', weight: 2, scale: [0.74, 1.16], blocks: 0.38, room: 1.71, steepest: 1.3 },
	{ model: 'wilds/fir_4', weight: 2, scale: [0.97, 1.52], blocks: 0.29, room: 1.31, steepest: 1.3 }
]
const PINES: Growth[] = [
	{ model: 'wilds/pine_2', weight: 2, scale: [1.57, 2.12], blocks: 0.33, room: 1.41, steepest: 1.1 },
	{ model: 'wilds/pine_4', weight: 2, scale: [1.7, 2.3], blocks: 0.3, room: 1.3, steepest: 1.1 },
	{ model: 'wilds/pine_1', weight: 2, scale: [1.81, 2.45], blocks: 0.28, room: 1.22, steepest: 1.1 },
	{ model: 'wilds/pine_1', weight: 3, scale: [1.19, 1.79], blocks: 0.33, room: 1.47, steepest: 1.2 },
	{ model: 'wilds/pine_4', weight: 3, scale: [1.12, 1.68], blocks: 0.36, room: 1.57, steepest: 1.2 },
	{ model: 'wilds/pine_3', weight: 3, scale: [1.39, 2.08], blocks: 0.29, room: 1.27, steepest: 1.2 },
	{ model: 'wilds/pine_3', weight: 2, scale: [0.78, 1.23], blocks: 0.36, room: 1.61, steepest: 1.3 },
	{ model: 'wilds/pine_1', weight: 2, scale: [0.67, 1.06], blocks: 0.42, room: 1.88, steepest: 1.3 },
	{ model: 'wilds/pine_3', weight: 2, scale: [0.78, 1.23], blocks: 0.36, room: 1.61, steepest: 1.3 }
]
const BUSHES: Growth[] = [
	{ model: 'wilds/bush_1', weight: 2, scale: [0.89, 1.55], room: 0.81 },
	{ model: 'wilds/bush_2', weight: 2, scale: [0.77, 1.34], room: 0.94 },
	{ model: 'wilds/bush_3', weight: 2, scale: [0.86, 1.51], room: 0.83 }
]
const DRY_GRASS: Growth[] = [1, 2, 3].map((n) => ({ model: `wilds/grass_dry_${n}`, weight: 2, scale: [1.2, 2.1] }))
const GRASS: Growth[] = [1, 2, 3].map((n) => ({ model: `wilds/grass_${n}`, weight: 1, scale: [1, 1.8], steepest: 1 }))
const ROCKS: Growth[] = [
	{ model: 'nature/boulder', weight: 3, scale: [0.5, 1.1], blocks: 0.9, room: 1.6 },
	{ model: 'nature/big_rock', weight: 1, scale: [0.5, 0.9], blocks: 1.8, room: 3 },
	{ model: 'nature/flat_rock', weight: 2, scale: [0.6, 1.2], blocks: 1, room: 1.8 }
]
const RIVER_STONES: Growth[] = [1, 2, 3].map((n) => ({ model: `nature/river_rock_${n}`, weight: 1, scale: [0.4, 0.9], blocks: 0.7, room: 1.4 }))

/**
 * Each kind's growth, and about how many a cell has where the clusters gather most; a wood's (`glades`) none at all
 * where they gather least, so it opens into clearings
 */
const NATURE: Record<NatureKind, { density: number; items: Growth[]; glades?: boolean }> = {
	broadleafWood: { density: 0.55, items: [...BROADLEAF, ...BIRCH.map((each) => ({ ...each, weight: 1 }))], glades: true },
	pineWood: { density: 0.6, items: PINES, glades: true },
	mixedWood: { density: 0.55, items: [...BROADLEAF, ...BIRCH, ...PINES.map((each) => ({ ...each, weight: 1 }))], glades: true },
	// the bushes and the young birches where a wood gives on to the open
	woodEdge: { density: 0.3, items: [...BUSHES, ...BIRCH.map((each) => ({ ...each, weight: 1 }))] },
	// under the trees and between them: bushes, the dry grass, a fallen log now and then
	understory: {
		density: 0.18,
		items: [
			...BUSHES,
			...DRY_GRASS.map((each) => ({ ...each, weight: 0.3 })),
			{ model: 'wilds/log_pile_1', weight: 0.2, scale: [0.64, 1.02], blocks: 0.79, room: 1.57 }
		]
	},
	meadowCover: {
		density: 0.07,
		items: [...DRY_GRASS, ...GRASS.map((each) => ({ ...each, weight: 0.15 })), { model: 'wilds/bush_1', weight: 0.3, scale: [0.66, 1.11], room: 0.9 }]
	},
	// a clump of trees in the open: a few broadleaves and birches with bushes round them
	grove: { density: 0.4, items: [...BROADLEAF, ...BIRCH, ...BUSHES] },
	rocks: { density: 0.14, items: [...ROCKS, ...DRY_GRASS.map((each) => ({ ...each, weight: 0.1 }))] },
	riverStones: { density: 0.3, items: [...RIVER_STONES, ...DRY_GRASS.map((each) => ({ ...each, weight: 0.3 }))] },
	mountainPines: { density: 0.5, items: [...FIRS, ...ROCKS.map((each) => ({ ...each, weight: 0.6 }))], glades: true },
	snowRocks: { density: 0.12, items: [...ROCKS, ...FIRS.slice(6).map((each) => ({ ...each, weight: 0.5 }))] },
	// what lies about a farm or a market: logs, bricks, the ruin of a wall
	yard: {
		density: 0.05,
		items: [
			{ model: 'wilds/log_pile_1', weight: 2, scale: [0.76, 1.15], blocks: 0.94, room: 1.89 },
			{ model: 'nature/brick_stack', weight: 1, scale: [0.6, 0.9], blocks: 0.8, room: 2 },
			...[1, 2, 4, 5, 6, 8, 9].map((n) => ({
				model: `nature/fence_ruin_${n}`,
				weight: 0.5,
				scale: [0.9, 1.3] as [number, number],
				blocks: 0.7,
				room: 1.6
			}))
		]
	}
}

/** Where what has room of its own stands on a map, so that what grows after keeps out of it (`grow`): by map */
const ROOM = new WeakMap<GameMap, Float32Array>()

/** How steep the ground of a cell is: the most its corners rise across it */
export function steepness(map: GameMap, x: number, z: number): number {
	const row = map.width + 1
	const at = (vx: number, vz: number) => map.ground[Math.min(vz, map.depth) * row + Math.min(vx, map.width)]
	const corners = [at(x, z), at(x + 1, z), at(x, z + 1), at(x + 1, z + 1)]
	return Math.max(...corners) - Math.min(...corners)
}

/**
 * Growth of a kind over the cells of a shape, as `where` lets (`NATURE`): gathered in clusters by a noise, each thing
 * with room of its own (a tree's crown) kept from the others grown on the map before, the steep ground left to what
 * stands on it, the solid kept off what the mission needs (`KeepClear`). Gives back how many
 */
export function grow(
	map: GameMap,
	shape: AreaShape,
	kind: NatureKind,
	options: KeepClear & { seed?: number; density?: number; where?: (x: number, z: number) => boolean } = {}
): number {
	const clear = clearOf(map, options)
	const seed = options.seed ?? 53
	const clusters = noise(seed, 7)
	const { items, density, glades } = NATURE[kind]
	let room = ROOM.get(map)
	if (!room || room.length !== map.width * map.depth) ROOM.set(map, (room = new Float32Array(map.width * map.depth)))
	const taken = room
	let placed = 0
	eachCell(map, shape, (cell, x, z) => {
		if (map.water[cell] || clear[cell] === 1 || map.levels[cell] > 0 || (options.where && !options.where(x, z))) return
		const gathered = clusters(x, z)
		const chance = (options.density ?? density) * (glades ? 1.7 * Math.min(1, Math.max(0, (gathered - 0.28) / 0.35)) : 0.25 + 1.4 * gathered)
		if (hashOf(x, z, seed) >= chance) return
		const steep = steepness(map, x, z)
		const fits = items.filter(
			(item) => !(item.blocks && clear[cell] === 2) && !(item.room && taken[cell]) && !(item.steepest !== undefined && steep > item.steepest)
		)
		if (!fits.length) return
		const total = fits.reduce((sum, item) => sum + item.weight, 0)
		let pick = hashOf(x, z, seed + 1) * total
		const item = fits.find((each) => (pick -= each.weight) < 0) ?? fits[0]
		const [low, high] = item.scale ?? [0.85, 1.15]
		const size = low + hashOf(x, z, seed + 4) * (high - low)
		const at = { x: x + 0.15 + hashOf(x, z, seed + 2) * 0.7, z: z + 0.15 + hashOf(x, z, seed + 3) * 0.7 }
		doodad(map, `${item.model}.glb`, at, {
			scale: size,
			yaw: hashOf(x, z, seed + 5) * Math.PI * 2,
			...(item.blocks && { radius: item.blocks * size, blocks: 'walk' as const })
		})
		if (item.room) markRoom(map, taken, at, item.room * size)
		placed++
	})
	return placed
}

/**
 * The Lowmarch's placeholder scenery the map's own dressing put down (`dressAll`: reeds at the water, haystacks on the
 * fields, heather, bog oaks) made the painted models', where they stand: the reeds and the haystacks tall dry grass, the
 * heather bushes, the bog oaks young firs
 */
export function painted(map: GameMap): void {
	const into: Record<string, { models: string[]; scale: number }> = {
		'doodads/reedClump.glb': { models: [1, 2, 3].map((n) => `wilds/grass_dry_${n}.glb`), scale: 2 },
		'doodads/haystack.glb': { models: [1, 2, 3].map((n) => `wilds/grass_dry_${n}.glb`), scale: 2.3 },
		'doodads/heatherClump.glb': { models: ['wilds/bush_1.glb', 'wilds/bush_2.glb', 'wilds/bush_3.glb'], scale: 0.85 },
		'doodads/bogOak.glb': { models: ['wilds/pine_1.glb', 'wilds/pine_3.glb'], scale: 0.85 }
	}
	for (const each of map.doodads) {
		const to = into[each.model]
		if (!to) continue
		each.model = to.models[Math.floor(hashOf(Math.floor(each.x * 7), Math.floor(each.z * 7), 5) * to.models.length)]
		each.scale = each.scale.map((size) => Math.round(size * to.scale * 1000) / 1000) as [number, number, number]
	}
}

/** The cells within `radius` of a point taken: nothing else with room of its own grows there */
function markRoom(map: GameMap, taken: Float32Array, at: Vec2, radius: number): void {
	for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz++)
		for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
			const [cx, cz] = [Math.floor(at.x + dx), Math.floor(at.z + dz)]
			if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth || dx * dx + dz * dz > radius * radius) continue
			taken[cz * map.width + cx] = 1
		}
}

/**
 * The ground rolling: low hills and hollows of a noise in two sizes, `height` from the lowest to the highest, laid over
 * it as it is. Flat where the mission stands its things and near the water (its banks as the sheet drew them), rising to
 * the whole of it `ease` cells away
 */
export function roll(
	map: GameMap,
	options: { height: number; size?: number; seed?: number; ease?: number; flat?: readonly Vec2[] } = { height: 2 }
): void {
	const seed = options.seed ?? 71
	const ease = options.ease ?? 8
	const broad = noise(seed, options.size ?? 22)
	const fine = noise(seed + 1, (options.size ?? 22) / 3)
	// how far each vertex is from what keeps the ground flat: the water, what stands, the named points
	const row = map.width + 1
	const far = new Float32Array(row * (map.depth + 1)).fill(ease)
	const keep = (x: number, z: number, radius: number) => {
		for (let dz = -Math.ceil(radius + ease); dz <= Math.ceil(radius + ease); dz++)
			for (let dx = -Math.ceil(radius + ease); dx <= Math.ceil(radius + ease); dx++) {
				const [vx, vz] = [Math.round(x + dx), Math.round(z + dz)]
				if (vx < 0 || vz < 0 || vx > map.width || vz > map.depth) continue
				const away = Math.max(0, Math.hypot(vx - x, vz - z) - radius)
				const at = vz * row + vx
				if (away < far[at]) far[at] = away
			}
	}
	for (let cell = 0; cell < map.water.length; cell++) if (map.water[cell]) keep((cell % map.width) + 0.5, Math.floor(cell / map.width) + 0.5, 0.5)
	for (const each of map.objects) keep(each.x, each.z, 3)
	for (const each of options.flat ?? []) keep(each.x, each.z, 4)
	for (let z = 0; z <= map.depth; z++)
		for (let x = 0; x <= map.width; x++) {
			const at = z * row + x
			const t = far[at] / ease
			const weight = t * t * (3 - 2 * t)
			map.ground[at] += (broad(x, z) * 0.7 + fine(x, z) * 0.3 - 0.35) * options.height * weight
		}
}

/**
 * The Lowmarch's grounds painted over with the pictures' (`look/ground.ts`), tile by tile as `into` says: one, or two
 * in patches of a noise (the second where it is high). Only where `where` lets, when it says
 */
export function repaint(
	map: GameMap,
	into: Partial<Record<WardenTile, WardenTile | [WardenTile, WardenTile]>>,
	options: { seed?: number; size?: number; where?: (x: number, z: number) => boolean } = {}
): void {
	const patches = noise(options.seed ?? 13, options.size ?? 9)
	const by = new Map(Object.entries(into).map(([from, to]) => [tileIndex(from as WardenTile), Array.isArray(to) ? to : [to, to]]))
	for (let cell = 0; cell < map.tiles.length; cell++) {
		const to = by.get(map.tiles[cell])
		const [x, z] = [cell % map.width, Math.floor(cell / map.width)]
		if (!to || (options.where && !options.where(x, z))) continue
		map.tiles[cell] = tileIndex(patches(x, z) > 0.55 ? to[1] : to[0])
	}
}

/** The snow mountain seen from above (`scripts/mountain.mjs`): its heights over a grid of its footprint, in metres */
const MOUNTAIN = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), 'snow-mountain.json'), 'utf8')) as {
	size: number
	metres: [number, number]
	heights: number[]
}

/**
 * The snow mountain laid on the ground (`b2-06-moot`'s Tor): its middle at `at`, `across` cells from side to side,
 * its height times `height` (its own is 56 m), turned by `turn` radians; laid over the ground as it is, where it is
 * higher. Gives back its height at a point of the map
 */
export function mountain(map: GameMap, options: { at: Vec2; across: number; height: number; turn?: number }): (x: number, z: number) => number {
	const { size, heights } = MOUNTAIN
	const turn = options.turn ?? 0
	const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
	const sample = (x: number, z: number) => {
		// the point in the mountain's grid, turned about its middle
		const [dx, dz] = [x - options.at.x, z - options.at.z]
		const u = ((dx * cos + dz * sin) / options.across + 0.5) * (size - 1)
		const v = ((-dx * sin + dz * cos) / options.across + 0.5) * (size - 1)
		if (u < 0 || v < 0 || u > size - 1 || v > size - 1) return 0
		const [u0, v0] = [Math.min(Math.floor(u), size - 2), Math.min(Math.floor(v), size - 2)]
		const [tu, tv] = [u - u0, v - v0]
		const h = (a: number, b: number) => heights[b * size + a]
		const top = h(u0, v0) + (h(u0 + 1, v0) - h(u0, v0)) * tu
		const bottom = h(u0, v0 + 1) + (h(u0 + 1, v0 + 1) - h(u0, v0 + 1)) * tu
		return (top + (bottom - top) * tv) * options.height
	}
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++)
		for (let x = 0; x <= map.width; x++) {
			const at = z * row + x
			map.ground[at] += sample(x, z)
		}
	return sample
}

/**
 * What the detailed maps' environment says of their scenery (`MapEnvironment`): drawn by its distance (`natureDetail`),
 * its shadow a level lighter, and not seen through where it hides a unit. A textured model drawn as copies, in the
 * sun's four parts of shadow, has 15 inputs to its shader; the fade where it hides a unit is a 16th, and with WebGPU's
 * own (`front_facing`) more than WebGPU allows: the pipeline refused, the screen white. A unit under a tree is hidden by
 * it, its ring and bars still over it, until the client's fade needs no input of its own
 */
export function natureLook(map: GameMap): Pick<MapEnvironment, 'detail' | 'seeThrough'> {
	return { detail: { models: natureDetail(map), shadowBias: 1 }, seeThrough: { doodads: false } }
}

/**
 * How the painted scenery is drawn by its distance from the camera (`MapDetail.models`): whole near, its lighter levels
 * (`*.lod1.glb`, `*.lod2.glb`) further, a picture of it far, its shadow a level lighter than it is drawn
 */
export function natureDetail(map: GameMap): Record<string, MapDetailLevel[]> {
	const models = new Set(map.doodads.map((each) => each.model).filter((model) => /^(wilds|nature)\//.test(model)))
	// the distances from the camera's eye, which is some 45 cells from the ground at the game's zoom: the middle of the
	// screen whole there, its edges a level lighter, the lightest only zoomed out. Every level loaded with the model
	// (`eager`): none is fetched or made the first time the camera comes near wanting it, the trees coming in as it moves
	const eager = 'eager' as const
	const levels = (model: string): MapDetailLevel[] =>
		model.includes('grass_dry') || model.includes('fence_ruin') || model.includes('snow_mountain')
			? [{}, { draw: 'none', from: 110 }]
			: model.includes('wilds/grass') || model.includes('bush')
				? [{}, { ratio: 0.4, from: 45, load: eager }, { draw: 'none', from: 110 }]
				: [{}, { ratio: 0.4, from: 60, load: eager }, { ratio: 0.15, from: 90, load: eager }, { draw: 'impostor', from: 130, load: eager }]
	return Object.fromEntries([...models].map((model) => [model, levels(model)]))
}

/** The ground's height at a point, between its vertices */
export function heightAt(map: GameMap, x: number, z: number): number {
	const row = map.width + 1
	const [cx, cz] = [Math.min(Math.max(x, 0), map.width - 0.001), Math.min(Math.max(z, 0), map.depth - 0.001)]
	const [x0, z0] = [Math.floor(cx), Math.floor(cz)]
	const [tx, tz] = [cx - x0, cz - z0]
	const at = (vx: number, vz: number) => map.ground[vz * row + vx]
	const top = at(x0, z0) + (at(x0 + 1, z0) - at(x0, z0)) * tx
	const bottom = at(x0, z0 + 1) + (at(x0 + 1, z0 + 1) - at(x0, z0 + 1)) * tx
	return top + (bottom - top) * tz
}

/** Lays `fn`'s height on the vertices within `radius + ease` of a point, `fn`'s wholly within `radius`, eased into what was beyond */
function blendAround(map: GameMap, at: Vec2, radius: number, ease: number, fn: (x: number, z: number) => number): void {
	const row = map.width + 1
	const reach = Math.ceil(radius + ease)
	for (let vz = Math.max(0, Math.floor(at.z) - reach); vz <= Math.min(map.depth, Math.ceil(at.z) + reach); vz++)
		for (let vx = Math.max(0, Math.floor(at.x) - reach); vx <= Math.min(map.width, Math.ceil(at.x) + reach); vx++) {
			const away = Math.hypot(vx - at.x, vz - at.z)
			if (away > radius + ease) continue
			const t = away <= radius ? 1 : 1 - (away - radius) / ease
			const weight = t * t * (3 - 2 * t)
			const i = vz * row + vx
			map.ground[i] += (fn(vx, vz) - map.ground[i]) * weight
		}
}

/** A flat place on the ground: a camp's, a fire's; at the height the ground has on average there, eased into the slopes round it */
export function flatten(map: GameMap, at: Vec2, radius: number, ease = 6): number {
	let sum = 0
	let count = 0
	for (let dz = -radius; dz <= radius; dz++)
		for (let dx = -radius; dx <= radius; dx++)
			if (dx * dx + dz * dz <= radius * radius) {
				sum += heightAt(map, at.x + dx, at.z + dz)
				count++
			}
	const height = sum / count
	blendAround(map, at, radius, ease, () => height)
	return height
}

/**
 * A road cut along a line of points (`b2-06-moot`'s up the Tor and round its camps): the ground along it smoothed, and
 * never rising or falling more than `grade` a cell, so that anything walks it whatever the slope it crosses; `width`
 * across, eased into the ground `ease` cells either side
 */
export function carve(map: GameMap, points: readonly Vec2[], options: { width?: number; ease?: number; grade?: number } = {}): void {
	const width = options.width ?? 3
	const ease = options.ease ?? 4
	const grade = options.grade ?? 0.3
	// the line a cell at a time, and the ground's height along it
	const line: Vec2[] = []
	for (let i = 0; i + 1 < points.length; i++) {
		const [a, b] = [points[i], points[i + 1]]
		const steps = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z)))
		for (let k = 0; k < steps; k++) line.push({ x: a.x + ((b.x - a.x) * k) / steps, z: a.z + ((b.z - a.z) * k) / steps })
	}
	line.push(points[points.length - 1])
	const raw = line.map((at) => heightAt(map, at.x, at.z))
	// smoothed over a few cells, then held to the grade both ways
	const smooth = raw.map((_, i) => {
		const near = raw.slice(Math.max(0, i - 6), i + 7)
		return near.reduce((sum, each) => sum + each, 0) / near.length
	})
	for (let i = 1; i < smooth.length; i++) smooth[i] = Math.min(Math.max(smooth[i], smooth[i - 1] - grade), smooth[i - 1] + grade)
	for (let i = smooth.length - 2; i >= 0; i--) smooth[i] = Math.min(Math.max(smooth[i], smooth[i + 1] - grade), smooth[i + 1] + grade)
	// each vertex near the line: the road's height at the nearest point of it
	const row = map.width + 1
	const target = new Float32Array(row * (map.depth + 1)).fill(Number.NaN)
	const away = new Float32Array(row * (map.depth + 1)).fill(Number.POSITIVE_INFINITY)
	const reach = Math.ceil(width / 2 + ease)
	for (const [i, at] of line.entries())
		for (let vz = Math.max(0, Math.floor(at.z) - reach); vz <= Math.min(map.depth, Math.ceil(at.z) + reach); vz++)
			for (let vx = Math.max(0, Math.floor(at.x) - reach); vx <= Math.min(map.width, Math.ceil(at.x) + reach); vx++) {
				const d = Math.hypot(vx - at.x, vz - at.z)
				const v = vz * row + vx
				if (d < away[v]) {
					away[v] = d
					target[v] = smooth[i]
				}
			}
	for (let v = 0; v < target.length; v++) {
		if (Number.isNaN(target[v]) || away[v] > width / 2 + ease) continue
		const t = away[v] <= width / 2 ? 1 : 1 - (away[v] - width / 2) / ease
		map.ground[v] += (target[v] - map.ground[v]) * t * t * (3 - 2 * t)
	}
}
