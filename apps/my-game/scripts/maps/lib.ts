/**
 * What the map scripts of `scripts/maps/` are written with (`book-one.md` §4): a map made fresh of a size, its ground
 * raised, watered and painted by shapes, and the things the rules read put on it by name: units and buildings, regions,
 * points, paths, cameras, the players' starts, the sky. A script is a `MapScript` (`npm run map -w my-game -- run
 * <script> <map>`, or `npm run maps -w my-game -- <name>`, which makes the file first and draws its picture after): it
 * gets an editor on the map and writes the whole map anew, so it gives the same map every time it runs
 *
 * The ground is the map's own layers, written as they are (`GameMap`: `ground` a height per vertex, `water`, `tiles`,
 * `levels` per cell); what is named is put straight into the map's lists, so the names file the command writes beside
 * the map has every name the mission reads
 */
import { readFileSync } from 'node:fs'
import {
	type AreaShape,
	cellsIn,
	createMap,
	MAP_NEUTRAL,
	resizeMap,
	type GameMap,
	type MapEnvironment,
	type MapObject,
	type PlayerId,
	type Vec2
} from '@v12-engine/engine'
import type { MapEditor } from '@v12-engine/editor'
import { rules } from '../../src/game/rules'
import { tiles } from '../../src/game/tiles'
import type { WardenTile, WardenUnit } from '../../src/ids'
import { environments } from '../../src/look/environments'
import {
	distanceTo,
	type Feature,
	feature,
	insideArea,
	inWindow,
	nearestOnLine,
	type SheetWindow,
	shoreRow,
	standsIn,
	toMap,
	toSheet
} from './lowmarch'

export type { MapScript } from '@v12-engine/editor/map-command'

/** A player of a map: who they are, and where they start */
export interface MapSeat {
	id: PlayerId
	name: string
	team: number
	color: [number, number, number]
	controller?: 'person' | 'computer' | 'nobody'
	start?: Vec2
	resources?: Record<string, number>
}

/** What a fresh map is */
export interface FreshMap {
	name: string
	description: string
	width: number
	depth: number
	/** The ground's height everywhere to start: 1 when left out */
	height?: number
	/** What it is painted with everywhere to start */
	tile: WardenTile
	players: MapSeat[]
	/** Its sky, by name (`look/environments.ts`) */
	environment?: string
}

/** The game's tiles, in order: what a map's paint is an index into (0 is none) */
const TILESET = tiles.map((tile) => tile.id)

/** A tile's index in the paint */
export const tileIndex = (tile: WardenTile) => TILESET.indexOf(tile) + 1

/** The editor's map, as plain data */
const mapOf = (editor: MapEditor): GameMap => editor.map as GameMap

/** The next id of the map's things: one count for all of them */
function nextId(map: GameMap): number {
	let most = 0
	for (const list of [map.objects, map.regions, map.points, map.paths, map.doodads, map.cameras, map.camps])
		for (const item of list ?? []) most = Math.max(most, item.id)
	return most + 1
}

/**
 * Makes the map fresh, whatever it held: the size, the game's tiles, a flat ground at a height, painted with one tile,
 * the players and their starts, the sky; nothing on it. Every script starts with it, so that it gives one map each run
 */
export function fresh(editor: MapEditor, options: FreshMap): GameMap {
	const made = createMap({
		width: options.width,
		depth: options.depth,
		game: 'warden',
		name: options.name,
		tileset: TILESET,
		players: options.players.length,
		height: options.height ?? 1
	})
	made.description = options.description
	made.tiles.fill(tileIndex(options.tile))
	made.players = options.players.map((seat) => ({
		id: seat.id,
		name: seat.name,
		team: seat.team,
		color: seat.color,
		...(seat.controller && { controller: seat.controller }),
		...(seat.start && { start: seat.start }),
		...(seat.resources && { resources: seat.resources })
	}))
	if (options.environment) {
		const sky = environments[options.environment]
		if (!sky) throw new Error(`There is no environment "${options.environment}": ${Object.keys(environments).join(', ')}`)
		made.environment = structuredClone(sky)
	}
	const map = mapOf(editor)
	for (const key of Object.keys(map)) delete (map as unknown as Record<string, unknown>)[key]
	Object.assign(map, made)
	return map
}

// ---- the ground

/** Each cell whose middle is in a shape: `fn(cell, x, z)` */
export function eachCell(map: GameMap, shape: AreaShape, fn: (cell: number, x: number, z: number) => void): void {
	for (const cell of cellsIn(map, shape)) fn(cell, cell % map.width, Math.floor(cell / map.width))
}

/** Paints the cells of a shape with a tile */
export function paint(map: GameMap, shape: AreaShape, tile: WardenTile): void {
	const index = tileIndex(tile)
	eachCell(map, shape, (cell) => (map.tiles[cell] = index))
}

/** Paints with a tile where `where(x, z)` says, in a shape (a noise's patches, a band) */
export function paintWhere(map: GameMap, shape: AreaShape, tile: WardenTile, where: (x: number, z: number) => boolean): void {
	const index = tileIndex(tile)
	eachCell(map, shape, (cell, x, z) => {
		if (where(x + 0.5, z + 0.5)) map.tiles[cell] = index
	})
}

/** Water over the cells of a shape: 1 waded through, 2 deep (boats, and nothing on foot); 0 dry */
export function water(map: GameMap, shape: AreaShape, depth: 0 | 1 | 2): void {
	eachCell(map, shape, (cell) => (map.water[cell] = depth))
}

/** A layer of cells of the game's over the cells of a shape (`GameMap.cells`): the reeds that hide, a value each */
export function cells(map: GameMap, layer: string, shape: AreaShape, value = 1): void {
	map.cells ??= {}
	const values = (map.cells[layer] ??= new Uint8Array(map.width * map.depth))
	eachCell(map, shape, (cell) => (values[cell] = value))
}

/** The ground's height at the vertices in a shape: a number, or one worked out of where the vertex is */
export function raise(map: GameMap, shape: AreaShape, height: number | ((x: number, z: number, was: number) => number)): void {
	const row = map.width + 1
	const box = boundsOf(shape)
	for (let z = Math.max(0, Math.floor(box.z0)); z <= Math.min(map.depth, Math.ceil(box.z1)); z++)
		for (let x = Math.max(0, Math.floor(box.x0)); x <= Math.min(map.width, Math.ceil(box.x1)); x++) {
			if (!inside(shape, { x, z })) continue
			const at = z * row + x
			map.ground[at] = typeof height === 'number' ? height : height(x, z, map.ground[at])
		}
}

/** The cliff level of the cells of a shape (0 the ground, each level `cliffHeight` up) */
export function level(map: GameMap, shape: AreaShape, value: number): void {
	eachCell(map, shape, (cell) => (map.levels[cell] = value))
}

/** The box round a shape */
function boundsOf(shape: AreaShape): { x0: number; z0: number; x1: number; z1: number } {
	if (shape.kind === 'circle')
		return { x0: shape.x - shape.radius, z0: shape.z - shape.radius, x1: shape.x + shape.radius, z1: shape.z + shape.radius }
	if (shape.kind === 'rect')
		return { x0: shape.x - shape.width / 2, z0: shape.z - shape.depth / 2, x1: shape.x + shape.width / 2, z1: shape.z + shape.depth / 2 }
	const xs = shape.points.map((point) => shape.x + point.x)
	const zs = shape.points.map((point) => shape.z + point.z)
	return { x0: Math.min(...xs), z0: Math.min(...zs), x1: Math.max(...xs), z1: Math.max(...zs) }
}

/** Whether a point is in a shape */
export function inside(shape: AreaShape, at: Vec2): boolean {
	if (shape.kind === 'circle') return (at.x - shape.x) ** 2 + (at.z - shape.z) ** 2 <= shape.radius ** 2
	if (shape.kind === 'rect') return Math.abs(at.x - shape.x) <= shape.width / 2 && Math.abs(at.z - shape.z) <= shape.depth / 2
	let yes = false
	const points = shape.points.map((point) => ({ x: shape.x + point.x, z: shape.z + point.z }))
	for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
		const a = points[i]
		const b = points[j]
		if (a.z > at.z !== b.z > at.z && at.x < ((b.x - a.x) * (at.z - a.z)) / (b.z - a.z) + a.x) yes = !yes
	}
	return yes
}

// ---- shapes

/** A rectangle by its corners, in cells */
export const rect = (x0: number, z0: number, x1: number, z1: number): AreaShape => ({
	kind: 'rect',
	x: (x0 + x1) / 2,
	z: (z0 + z1) / 2,
	width: x1 - x0,
	depth: z1 - z0
})
/** A circle */
export const circle = (x: number, z: number, radius: number): AreaShape => ({ kind: 'circle', x, z, radius })
/** A polygon by its corners on the map */
export function polygon(points: Vec2[]): AreaShape {
	const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
	const z = points.reduce((sum, point) => sum + point.z, 0) / points.length
	return { kind: 'polygon', x, z, points: points.map((point) => ({ x: point.x - x, z: point.z - z })) }
}
/** A band along a line of points, `width` across: a river, a road, a dyke's line */
export function band(points: Vec2[], width: number): AreaShape {
	const left: Vec2[] = []
	const right: Vec2[] = []
	for (let i = 0; i < points.length; i++) {
		const a = points[Math.max(0, i - 1)]
		const b = points[Math.min(points.length - 1, i + 1)]
		const dx = b.x - a.x
		const dz = b.z - a.z
		const length = Math.hypot(dx, dz) || 1
		const nx = (-dz / length) * (width / 2)
		const nz = (dx / length) * (width / 2)
		left.push({ x: points[i].x + nx, z: points[i].z + nz })
		right.push({ x: points[i].x - nx, z: points[i].z - nz })
	}
	return polygon([...left, ...right.reverse()])
}

// ---- noise, the same for the same seed

/** A smooth noise, 0 to 1, of a seed and a size of its features in cells */
export function noise(seed: number, size: number): (x: number, z: number) => number {
	const hash = (x: number, z: number) => {
		let h = (x * 374761393 + z * 668265263 + seed * 2147483647) | 0
		h = Math.imul(h ^ (h >>> 13), 1274126177)
		return ((h ^ (h >>> 16)) >>> 0) / 4294967295
	}
	const smooth = (t: number) => t * t * (3 - 2 * t)
	return (x, z) => {
		const gx = x / size
		const gz = z / size
		const x0 = Math.floor(gx)
		const z0 = Math.floor(gz)
		const tx = smooth(gx - x0)
		const tz = smooth(gz - z0)
		const a = hash(x0, z0) + (hash(x0 + 1, z0) - hash(x0, z0)) * tx
		const b = hash(x0, z0 + 1) + (hash(x0 + 1, z0 + 1) - hash(x0, z0 + 1)) * tx
		return a + (b - a) * tz
	}
}

// ---- what is put on it

/** Where a thing of a footprint stands on whole cells: an even side's middle on a line between cells, an odd's in a cell */
function snapped(map: GameMap, type: WardenUnit, at: Vec2, footprints: Record<string, { w: number; d: number } | undefined>): Vec2 {
	const fp = footprints[type]
	if (!fp) return at
	const snap = (value: number, side: number) => (side % 2 === 0 ? Math.round(value) : Math.floor(value) + 0.5)
	return {
		x: Math.min(Math.max(snap(at.x, fp.w), fp.w / 2), map.width - fp.w / 2),
		z: Math.min(Math.max(snap(at.z, fp.d), fp.d / 2), map.depth - fp.d / 2)
	}
}

/** The footprints of the game's types, for putting buildings on whole cells */
const FOOTPRINTS: Record<string, { w: number; d: number } | undefined> = Object.fromEntries(rules.units.map((def) => [def.id, def.footprint]))

/**
 * What a hero has learned at a level, as one who spent a point a level would have: the first three abilities in turn
 * (three levels each at the most), the fourth at level six
 */
function learned(type: WardenUnit, level: number): { abilities?: Record<string, number> } {
	const learns = rules.units.find((def) => def.id === type)?.hero?.learns
	if (!learns?.length) return {}
	const abilities: Record<string, number> = {}
	const basic = learns.slice(0, 3)
	let next = 0
	for (let at = 1; at <= level; at++) {
		if (at === 6 && learns[3]) {
			abilities[learns[3]] = 1
			continue
		}
		for (let tries = 0; tries < basic.length; tries++) {
			const ability = basic[next++ % basic.length]
			if ((abilities[ability] ?? 0) < 3) {
				abilities[ability] = (abilities[ability] ?? 0) + 1
				break
			}
		}
	}
	return { abilities }
}

/** Puts a unit or a building of a type on the map, for a player, named when the rules read it by name */
export function place(
	map: GameMap,
	type: WardenUnit,
	owner: PlayerId,
	at: Vec2,
	options: { name?: string; facing?: number; level?: number } = {}
): MapObject {
	const spot = snapped(map, type, at, FOOTPRINTS)
	const object: MapObject = {
		id: nextId(map),
		type,
		owner,
		x: spot.x,
		z: spot.z,
		facing: options.facing ?? 0,
		scale: 1,
		...(options.name && { name: options.name }),
		...(options.level && { level: options.level }),
		...(options.level && learned(type, options.level))
	}
	map.objects.push(object)
	return object
}

/** A camp of creeps: what stands there, the neutral's, fought for its bounty (the engine's camps) */
export function camp(map: GameMap, at: Vec2, units: WardenUnit[], name?: string): void {
	map.camps.push({ id: nextId(map), x: at.x, z: at.z, units, ...(name && { name }) } as GameMap['camps'][number])
}

/** A region of the map by name: what the rules watch (`enteredArea`), turn (the tide) or ask about */
export function region(map: GameMap, name: string, shape: AreaShape): void {
	map.regions.push({ id: nextId(map), name, shape })
}

/** A point of the map by name: where the rules put things (`world.map.point`) */
export function point(map: GameMap, name: string, at: Vec2, facing = 0): void {
	map.points.push({ id: nextId(map), name, x: at.x, z: at.z, facing })
}

/** A path of the map by name: a road, a line to build along, a rail for the camera (`world.map.path`) */
export function path(map: GameMap, name: string, points: Vec2[], width = 2, paint?: WardenTile): void {
	map.paths.push({ id: nextId(map), name, points, width, ...(paint && { paint }) })
}

/** A camera of the map by name: what a cinematic or the start looks from */
export function camera(map: GameMap, name: string, pose: { x: number; z: number; distance: number; yaw: number; pitch: number }): void {
	map.cameras.push({ id: nextId(map), name, ...pose })
}

/** A doodad: scenery drawn from a model, in the way where it says */
export function doodad(
	map: GameMap,
	model: string,
	at: Vec2,
	options: { scale?: number; yaw?: number; radius?: number; blocks?: 'walk' | 'build' } = {}
): void {
	// to a hundredth of a cell, a thousandth of its size and of a radian: what can be seen, and the map's file a third the size
	const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places
	const scale = round(options.scale ?? 1, 3)
	map.doodads.push({
		id: nextId(map),
		model,
		x: round(at.x, 2),
		z: round(at.z, 2),
		scale: [scale, scale, scale],
		...(options.yaw !== undefined && { yaw: round(options.yaw, 3) }),
		...(options.radius && { radius: options.radius, blocks: options.blocks ?? 'walk' })
	} as GameMap['doodads'][number])
}

/** Sets a sky by name over what the map had, field by field */
export function sky(map: GameMap, name: string, change: Partial<MapEnvironment> = {}): void {
	map.environment = { ...structuredClone(environments[name]), ...change }
}

/** Whether the map's own named things are all there: a script's last word, so a name lost is a thrown error */
export function expectNames(map: GameMap, names: readonly string[]): void {
	const have = new Set([
		...map.objects.flatMap((each) => (each.name ? [each.name] : [])),
		...map.regions.map((each) => each.name),
		...map.points.map((each) => each.name),
		...map.paths.map((each) => each.name),
		...map.cameras.map((each) => each.name)
	])
	const missing = names.filter((name) => !have.has(name))
	if (missing.length) throw new Error(`The map ${map.name} has none of ${missing.join(', ')}`)
}

export type { MapEditor }

/**
 * Where the sea stands on a map of Book I (`design/shore.md`, its table of the maps): the row it comes to at low water
 * and at high water, in cells from the map's south edge. Throws for a map the table does not have, or has with no sea
 */
export function shoreOf(map: string): { low: number; high: number } {
	const page = readFileSync(new URL('../../design/shore.md', import.meta.url), 'utf8')
	for (const line of page.split('\n')) {
		const cells = line.split('|').map((cell) => cell.trim())
		if (cells[1] !== `\`${map}\``) continue
		const [low, high] = [Number(cells[3]), Number(cells[4])]
		if (!Number.isFinite(low) || !Number.isFinite(high)) throw new Error(`design/shore.md has no sea on ${map}`)
		return { low, high }
	}
	throw new Error(`design/shore.md has no line for ${map}`)
}

// ---- the sheet: the land a map is a window on (`design/lowmarch.md`, `book-two.md` §4)

/** How the sheet is painted into a map: the whole of it, or only its margin round the bounds */
export interface SheetPaint {
	/** The cells round the play area, on each side: where the map's `(0, 0)` is on the sheet is this far in. 0 when left out */
	margin?: number
	/** Only the margin: the play area (its bounds) left as the script made it. The whole map when left out */
	marginOnly?: boolean
	/** The noise's seed: the same map the same each run */
	seed?: number
}

/** How high the sheet's ground stands: the meadow and the Reach's turf at 1.2, the hills rising, the flats and the sea low */
const LAND = 1.2

/**
 * What of the sheet crosses a map's window, painted into the map: the sea to the year's coast (sand above it, the
 * ground falling into it), the Caul and the stream as water with their banks, the roads, the dykes of the year, the
 * fields, the meadow, the hills rising and the moors' heather and bog, the Tor, the Spire's shoal. A script of Book II
 * starts from it (`drawSheet(map, windowOf(name))`) and puts its mission's things on the land; `frame` paints the
 * margin with it, blended into what the map has at its edge so the land goes on past the bounds
 */
export function drawSheet(map: GameMap, window: SheetWindow, options: SheetPaint = {}): void {
	const margin = options.margin ?? 0
	const rough = noise(options.seed ?? 7, 7)
	const fine = noise((options.seed ?? 7) + 1, 2.5)
	const year = window.year
	const sea = shoreRow(year)
	// a deep sea fewer than twenty rows across at the map's foot is painted shallow: the engine's navigation of a thin
	// band of deep water, made a second time from what it kept of the first, fails as it is let go (`book-two.md` §11)
	const deep: 1 | 2 = sea - 4 - (window.z - margin) >= 20 ? 2 : 1
	const here = (name: string) => {
		const each = feature(name)
		return standsIn(each, year) ? each : undefined
	}
	const inBounds = (x: number, z: number) => x >= margin && z >= margin && x < map.width - margin && z < map.depth - margin
	/** How far out into the margin a cell is: 0 at the bounds' edge (and inside), 1 from eight cells out */
	const out = (x: number, z: number) => {
		const dx = Math.max(margin - x, x - (map.width - margin - 1), 0)
		const dz = Math.max(margin - z, z - (map.depth - margin - 1), 0)
		return Math.min(1, Math.max(dx, dz) / 8)
	}
	const sheetAt = (x: number, z: number) => toSheet(window, { x: x - margin, z: z - margin })
	const [caul, stream, road, hills, moors, meadow, fields, tor, shoal] = [
		'caul',
		'stream',
		'headlandRoad',
		'harrowHills',
		'moors',
		'saltMeadow',
		'fields',
		'tor',
		'spireShoal'
	].map(here)
	const dykes = ['firstDyke', 'greatDyke'].map(here).filter((each): each is Feature => !!each)
	// a river of the sheet that enters the play area where the map has no water there is the sheet's, not this map's:
	// painted in the margin it would stop at the bounds, so it is left out of the margin
	const meets = (river: Feature | undefined) => {
		if (!river || !options.marginOnly) return river
		for (let i = 0; i + 1 < river.points.length; i++) {
			const [a, b] = [toMap(window, river.points[i]), toMap(window, river.points[i + 1])]
			const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
			for (let k = 0; k <= steps; k++) {
				const x = Math.floor(a.x + ((b.x - a.x) * k) / steps) + margin
				const z = Math.floor(a.z + ((b.z - a.z) * k) / steps) + margin
				const onEdge = inBounds(x, z) && (x === margin || z === margin || x === map.width - margin - 1 || z === map.depth - margin - 1)
				if (!onEdge) continue
				const near = [-2, -1, 0, 1, 2].some(
					(d) =>
						map.water[
							Math.min(map.depth - 1, Math.max(0, z + (x === margin || x === map.width - margin - 1 ? d : 0))) * map.width +
								Math.min(map.width - 1, Math.max(0, x + (z === margin || z === map.depth - margin - 1 ? d : 0)))
						] > 0
				)
				if (!near) return undefined
			}
		}
		return river
	}
	const [caulHere, streamHere] = [meets(caul), meets(stream)]

	/** The sheet at a place: its tile, its water, and how high its ground stands */
	const land = (at: { x: number; z: number }): { tile: WardenTile; water: 0 | 1 | 2; height: number } => {
		const wobble = (rough(at.x, at.z) - 0.5) * 4
		let tile: WardenTile = rough(at.x * 1.3, at.z * 1.3) > 0.68 ? 'hillTurf' : 'meadow'
		let height = LAND + (rough(at.x, at.z) - 0.5) * 0.5
		let water: 0 | 1 | 2 = 0
		if (meadow && insideArea(meadow.points, at)) tile = rough(at.x * 2.2 + 17, at.z * 2.2) > 0.74 ? 'heather' : 'meadow'
		if (fields && insideArea(fields.points, at)) tile = fine(at.x * 0.5, at.z * 0.5) > 0.75 ? 'stubble' : 'field'
		if (hills && insideArea(hills.points, at)) {
			const into = Math.min(1, distanceTo({ ...hills, kind: 'line', width: 0, points: [...hills.points, hills.points[0]] }, at) / 60)
			height += into * 7 + (rough(at.x * 0.6, at.z * 0.6) - 0.5) * 3 * into
			tile = fine(at.x, at.z) > 0.7 ? 'heather' : into > 0.6 && rough(at.x * 2, at.z * 2) > 0.7 ? 'scree' : 'hillTurf'
		}
		if (moors && insideArea(moors.points, at)) {
			const wet = rough(at.x * 1.6 + 40, at.z * 1.6)
			tile = wet > 0.62 ? 'bog' : 'heather'
			height = LAND - 0.2 + (wet - 0.5) * 0.3
			if (wet > 0.8) water = 1
		}
		if (tor) {
			const from = Math.hypot(at.x - tor.points[0].x, at.z - tor.points[0].z) + (rough(at.x * 1.5, at.z * 1.5) - 0.5) * 8
			if (from < tor.width * 3) {
				height = Math.max(height, LAND + 14 * (1 - from / (tor.width * 3)) ** 1.5)
				tile = from < tor.width ? 'torStone' : from < tor.width * 1.8 ? 'scree' : tile
			}
		}
		// the sea, to the year's coast, a little ragged; the beach above it, the ground falling into it
		const coast = sea + wobble
		if (at.z < coast + 4) {
			tile = 'sand'
			height = Math.min(height, 0.7 + Math.max(0, at.z - coast) * 0.12)
		}
		if (at.z < coast) {
			water = at.z < coast - 4 ? deep : 1
			height = 0.6
		}
		if (shoal) {
			const from = Math.hypot(at.x - shoal.points[0].x, at.z - shoal.points[0].z)
			if (from < shoal.width && at.z < coast) {
				water = from < shoal.width * 0.45 ? 0 : 1
				tile = 'scree'
				height = from < shoal.width * 0.45 ? 0.9 : 0.6
			}
		}
		for (const dyke of dykes) {
			const from = nearestOnLine(dyke.points, at).distance
			if (from <= dyke.width / 2 + 0.5) {
				tile = 'dykeStone'
				water = 0
				height = LAND + 0.4
			}
		}
		if (road && nearestOnLine(road.points, at).distance <= road.width / 2) tile = 'corvaneRoad'
		for (const [river, banks] of [
			[caulHere, 2],
			[streamHere, 1]
		] as const) {
			if (!river) continue
			const from = nearestOnLine(river.points, at).distance
			const half = river.width / 2
			if (from <= half + banks) {
				tile = 'bog'
				height = Math.min(height, LAND - 0.2)
			}
			if (from <= half) {
				water = river === caulHere && from <= half - 2 ? 2 : 1
				height = 0.6
			}
		}
		return { tile, water, height }
	}

	const index = (tile: WardenTile) => tileIndex(tile)
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			if (options.marginOnly && inBounds(x, z)) continue
			const cell = z * map.width + x
			const at = sheetAt(x + 0.5, z + 0.5)
			const sheet = land(at)
			const t = options.marginOnly ? out(x, z) : 1
			// near the bounds the map's own edge (grown out by `resizeMap`) holds; further out the sheet's, dithered across
			if (t >= 1 || fine(at.x * 3, at.z * 3) < t) map.tiles[cell] = index(sheet.tile)
			if (t >= 0.75 || (sheet.water && t >= 0.4)) map.water[cell] = sheet.water
		}
	const row = map.width + 1
	for (let z = 0; z <= map.depth; z++)
		for (let x = 0; x <= map.width; x++) {
			const t = options.marginOnly ? out(Math.min(x, map.width - 1), Math.min(z, map.depth - 1)) : 1
			if (t <= 0) continue
			const at = sheetAt(x, z)
			const vertex = z * row + x
			map.ground[vertex] = map.ground[vertex] * (1 - t) + land(at).height * t
		}
	if (!options.marginOnly) level(map, rect(0, 0, map.width, map.depth), 0)

	// the Tor's fire on the skyline: from every map in sight of it (`campaign.md` 6.1), at the edge of the margin toward it
	if (tor) {
		const middle = toSheet(window, { x: map.width / 2 - margin, z: map.depth / 2 - margin })
		const [dx, dz] = [tor.points[0].x - middle.x, tor.points[0].z - middle.z]
		const far = Math.hypot(dx, dz)
		const inside = inWindow(window, tor.points[0], margin)
		const onMap = inside ? toMap(window, tor.points[0]) : undefined
		// on the map, it is the script's own to paint (`drawSheet` over the whole); on the skyline, the margin's (`frame`)
		if (onMap && !options.marginOnly) doodad(map, 'doodads/torBeacon.glb', { x: onMap.x + margin, z: onMap.z + margin }, { scale: 1.6 })
		else if (!inside && options.marginOnly && far < 700) {
			// the nearest place of the map's edge toward the Tor, a little in from it
			const half = { x: map.width / 2 - 2, z: map.depth / 2 - 2 }
			const along = Math.min(half.x / Math.abs(dx || 1e-6), half.z / Math.abs(dz || 1e-6))
			const at = { x: map.width / 2 + dx * along, z: map.depth / 2 + dz * along }
			doodad(map, 'doodads/torBeacon.glb', at, { scale: 1 + 3 * (1 - far / 700), yaw: Math.atan2(dx, dz) })
		}
	}
}

// ---- the frame: the land past the play area

/** A number of a cell, 0 to 1, the same for the same cell and seed */
export function hashOf(x: number, z: number, seed: number): number {
	let h = (x * 374761393 + z * 668265263 + seed * 982451653) | 0
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

/** The scenery of each ground, by its tile: what stands on it, and how often of a place where the clusters gather */
const SCENERY: Partial<Record<WardenTile, { model: string; weight: number; lean?: boolean }[]>> = {
	meadow: [
		{ model: 'seaThorn', weight: 3, lean: true },
		{ model: 'rockSalt', weight: 2 },
		{ model: 'heatherClump', weight: 2 }
	],
	hillTurf: [
		{ model: 'hillBirch', weight: 3 },
		{ model: 'rockHill', weight: 2 },
		{ model: 'heatherClump', weight: 2 },
		{ model: 'seaThorn', weight: 1, lean: true }
	],
	heather: [
		{ model: 'heatherClump', weight: 4 },
		{ model: 'rockHill', weight: 1 },
		{ model: 'bogOak', weight: 1 }
	],
	bog: [
		{ model: 'reedClump', weight: 4 },
		{ model: 'bogOak', weight: 1 }
	],
	scree: [
		{ model: 'rockHill', weight: 4 },
		{ model: 'standingStone', weight: 1 }
	],
	torStone: [{ model: 'standingStone', weight: 1 }],
	sand: [
		{ model: 'driftwood', weight: 2 },
		{ model: 'rockSalt', weight: 1 }
	],
	saltMud: [
		{ model: 'drownedWall', weight: 1 },
		{ model: 'rockSalt', weight: 2 }
	],
	saltCrust: [{ model: 'rockSalt', weight: 1 }],
	field: [{ model: 'seaThorn', weight: 1, lean: true }]
}

/** Which way the wind leans the Reach's thorns: off the sea, from the south-west */
const LEAN = 0.7

/**
 * Scenery scattered over cells: by each cell's ground (`SCENERY`), gathered in clusters by a noise, never evenly, about
 * `density` a cell where they gather most. `where` says which cells may have any
 */
export function scatter(map: GameMap, options: { density: number; seed?: number; where: (x: number, z: number) => boolean }): number {
	const seed = options.seed ?? 11
	const clusters = noise(seed, 6)
	const byIndex = TILESET.map((id) => SCENERY[id as WardenTile])
	let placed = 0
	for (let z = 0; z < map.depth; z++)
		for (let x = 0; x < map.width; x++) {
			if (!options.where(x, z)) continue
			const cell = z * map.width + x
			if (map.water[cell] === 2) continue
			const kinds = byIndex[map.tiles[cell] - 1]
			if (!kinds) continue
			// water's edge: reeds there whatever the ground
			const chance = options.density * Math.max(0, clusters(x, z) - 0.35) * 2.6
			if (hashOf(x, z, seed) >= chance) continue
			const total = kinds.reduce((sum, kind) => sum + kind.weight, 0)
			let pick = hashOf(x, z, seed + 1) * total
			const kind = kinds.find((each) => (pick -= each.weight) < 0) ?? kinds[0]
			const model = map.water[cell] === 1 ? 'reedClump' : kind.model
			doodad(
				map,
				`doodads/${model}.glb`,
				{ x: x + 0.2 + hashOf(x, z, seed + 2) * 0.6, z: z + 0.2 + hashOf(x, z, seed + 3) * 0.6 },
				{
					scale: 0.8 + hashOf(x, z, seed + 4) * 0.45,
					yaw: kind.lean ? LEAN + (hashOf(x, z, seed + 5) - 0.5) * 0.5 : hashOf(x, z, seed + 5) * Math.PI * 2
				}
			)
			placed++
		}
	return placed
}

/** The margin of a map of a size (`book-two.md` D14): 24 cells on each side under 160, 32 from 160 */
export const marginOf = (width: number, depth: number) => (Math.max(width, depth) >= 160 ? 32 : 24)

/**
 * The map framed (`book-two.md` §4, D14): grown by a margin on every side (`resizeMap`: everything on it moves with
 * the ground), its `bounds` the play area it was, and the margin painted from the sheet at the map's window and year,
 * blended into the map's own edge so that the sea stays sea, the river runs off, the road runs off and the hills go on
 * rising; scenery of each ground scattered in it. Nothing of any player's is in the margin. A script's last call, after
 * `expectNames`: its constants stay in the play area's own cells
 */
export function frame(map: GameMap, window: SheetWindow, options: { margin?: number; seed?: number } = {}): void {
	const margin = options.margin ?? marginOf(map.width, map.depth)
	const play = { x: margin, z: margin, width: map.width, depth: map.depth }
	const grown = resizeMap(map, { left: margin, right: margin, top: margin, bottom: margin })
	grown.bounds = play
	// the effects placed on it (`life`) are the client's looks, which the engine does not move: moved here with the rest
	for (const each of (grown.environment as { fx?: Vec2[] } | undefined)?.fx ?? []) {
		each.x += margin
		each.z += margin
	}
	for (const key of Object.keys(map)) delete (map as unknown as Record<string, unknown>)[key]
	Object.assign(map, grown)
	drawSheet(map, window, { margin, marginOnly: true, seed: options.seed })
	const inPlay = (x: number, z: number) => x >= play.x && z >= play.z && x < play.x + play.width && z < play.z + play.depth
	scatter(map, { density: 0.16, seed: options.seed, where: (x, z) => !inPlay(x, z) })
	// the rules' day runs (`rules.ts`, the Watch's nights): a map whose script says nothing of it keeps noon, as before
	map.day ??= { start: 12, still: true }
}

// ---- the detail: a place people live in (`book-two.md` §4 "Detail", D21)

/** The kinds of ground a script dresses (`dress`): each its own scenery */
export type DressKind = 'reach' | 'fields' | 'meadow' | 'hills' | 'moor' | 'shoal' | 'tor' | 'halls'

/** A piece of scenery of a kind: its model, how often, how big, how far round it blocks the way (solid), whether it leans */
interface Dressing {
	model: string
	weight: number
	scale?: [number, number]
	blocks?: number
	lean?: boolean
	/** Only on these grounds */
	on?: WardenTile[]
}

/** Each kind's scenery, and how much of it a cell has where the clusters gather (about that many a cell on the whole) */
const DRESS: Record<DressKind, { density: number; items: Dressing[] }> = {
	reach: {
		density: 0.095,
		items: [
			{ model: 'seaThorn', weight: 3, blocks: 0.6, lean: true },
			{ model: 'rockSalt', weight: 2, blocks: 0.7 },
			{ model: 'heatherClump', weight: 2 },
			{ model: 'driftwood', weight: 3, on: ['sand'] },
			{ model: 'drownedWall', weight: 1, on: ['saltMud', 'saltCrust'] }
		]
	},
	fields: { density: 0.032, items: [{ model: 'haystack', weight: 3, scale: [0.8, 1.1] }] },
	meadow: {
		density: 0.09,
		items: [
			{ model: 'heatherClump', weight: 4 },
			{ model: 'rockSalt', weight: 1, blocks: 0.7 },
			{ model: 'seaThorn', weight: 2, blocks: 0.6, lean: true }
		]
	},
	hills: {
		density: 0.1,
		items: [
			{ model: 'hillBirch', weight: 3, blocks: 0.5 },
			{ model: 'rockHill', weight: 2, blocks: 0.8 },
			{ model: 'heatherClump', weight: 3 },
			{ model: 'standingStone', weight: 0.3, blocks: 0.5 }
		]
	},
	moor: {
		density: 0.095,
		items: [
			{ model: 'bogOak', weight: 2, blocks: 0.6 },
			{ model: 'heatherClump', weight: 4 },
			{ model: 'reedClump', weight: 1, on: ['bog'] }
		]
	},
	shoal: {
		density: 0.06,
		items: [
			{ model: 'drownedWall', weight: 1, blocks: 1.2 },
			{ model: 'drownedPillar', weight: 1, blocks: 0.6 },
			{ model: 'weedRock', weight: 2 }
		]
	},
	tor: {
		density: 0.04,
		items: [
			{ model: 'oathStone', weight: 2, blocks: 0.4 },
			{ model: 'rockHill', weight: 1, blocks: 0.8 }
		]
	},
	// the Spire's halls: what the water left on their floors, nothing in the way
	halls: {
		density: 0.07,
		items: [
			{ model: 'weedRock', weight: 3, scale: [0.4, 0.7] },
			{ model: 'rubbleHeap', weight: 1, scale: [0.3, 0.5] }
		]
	}
}

/** What a script keeps clear of scenery (`book-two.md` §4: never within two cells of a named point, a path, or a region the mission builds in) */
export interface KeepClear {
	/** The regions the mission builds in: no solid scenery in them at all */
	regions?: readonly string[]
}

/** The cells of a map scenery keeps off: 2 solid-free, 1 nothing at all (round what stands and where play starts), 0 free */
export function clearOf(map: GameMap, keep: KeepClear = {}): Uint8Array {
	const clear = new Uint8Array(map.width * map.depth)
	const mark = (x: number, z: number, radius: number, value: 1 | 2) => {
		for (let dz = -Math.ceil(radius); dz <= Math.ceil(radius); dz++)
			for (let dx = -Math.ceil(radius); dx <= Math.ceil(radius); dx++) {
				const [cx, cz] = [Math.floor(x + dx), Math.floor(z + dz)]
				if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth || dx * dx + dz * dz > radius * radius) continue
				const cell = cz * map.width + cx
				if (clear[cell] === 0 || value < clear[cell]) clear[cell] = value
			}
	}
	for (const each of map.points) mark(each.x, each.z, 2.5, 1)
	for (const each of map.players) if (each.start) mark(each.start.x, each.start.z, 5, 1)
	for (const each of map.objects) {
		const fp = FOOTPRINTS[each.type]
		mark(each.x, each.z, (fp ? Math.max(fp.w, fp.d) / 2 : 0.5) + 2, 1)
	}
	for (const each of map.paths)
		for (let i = 0; i + 1 < each.points.length; i++) {
			const [a, b] = [each.points[i], each.points[i + 1]]
			const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z))
			for (let k = 0; k <= steps; k++) mark(a.x + ((b.x - a.x) * k) / steps, a.z + ((b.z - a.z) * k) / steps, 2 + (each.width ?? 1) / 2, 2)
		}
	// the regions the mission builds in: every named region of the map's, unless the script says which
	for (const name of keep.regions ?? map.regions.map((region) => region.name)) {
		const region = map.regions.find((each) => each.name === name)
		if (region) eachCell(map, region.shape, (cell) => clear[cell] === 0 && (clear[cell] = 2))
	}
	return clear
}

/** Puts a piece of scenery down, of its kind's palette, in a cell: what blocks, blocks the way where it stands */
function dressing(map: GameMap, item: Dressing, x: number, z: number, seed: number): void {
	const [low, high] = item.scale ?? [0.8, 1.2]
	doodad(
		map,
		`doodads/${item.model}.glb`,
		{ x: x + 0.2 + hashOf(x, z, seed + 2) * 0.6, z: z + 0.2 + hashOf(x, z, seed + 3) * 0.6 },
		{
			scale: low + hashOf(x, z, seed + 4) * (high - low),
			yaw: item.lean ? LEAN + (hashOf(x, z, seed + 5) - 0.5) * 0.5 : hashOf(x, z, seed + 5) * Math.PI * 2,
			...(item.blocks && { radius: item.blocks, blocks: 'walk' as const })
		}
	)
}

/**
 * Scenery of a kind over the cells of a shape (`book-two.md` §4 "Detail"): gathered in clusters by a noise, never
 * evenly; solid pieces (trees, rocks, walls) block the way where they stand and keep off the cells the mission needs
 * (`KeepClear`: named points, paths, what stands, where play starts, the regions it builds in). Gives back how many
 */
export function dress(map: GameMap, shape: AreaShape, kind: DressKind, options: KeepClear & { seed?: number; density?: number } = {}): number {
	const cellsOfShape: number[] = []
	eachCell(map, shape, (cell) => cellsOfShape.push(cell))
	return dressCells(map, cellsOfShape, kind, options)
}

/** Scenery of a kind over a list of cells (`dress`, `dressAll`) */
function dressCells(map: GameMap, list: readonly number[], kind: DressKind, options: KeepClear & { seed?: number; density?: number }): number {
	const clear = clearOf(map, options)
	const seed = options.seed ?? 31
	const clusters = noise(seed, 6)
	const { items, density } = DRESS[kind]
	let placed = 0
	for (const cell of list) {
		const [x, z] = [cell % map.width, Math.floor(cell / map.width)]
		if (map.water[cell] === 2 || clear[cell] === 1 || map.levels[cell] > 0) continue
		const tile = TILESET[map.tiles[cell] - 1] as WardenTile
		const fits = items.filter((item) => (!item.on || item.on.includes(tile)) && !(item.blocks && clear[cell] === 2))
		if (!fits.length) continue
		const chance = (options.density ?? density) * (0.35 + 1.3 * clusters(x, z))
		if (hashOf(x, z, seed) >= chance) continue
		const total = fits.reduce((sum, item) => sum + item.weight, 0)
		let pick = hashOf(x, z, seed + 1) * total
		dressing(map, fits.find((item) => (pick -= item.weight) < 0) ?? fits[0], x, z, seed)
		placed++
	}
	return placed
}

/** Which kind of scenery a cell's ground has, where a script dresses the whole map by its ground (`dressAll`) */
const KIND_OF: Partial<Record<WardenTile, DressKind>> = {
	meadow: 'meadow',
	hillTurf: 'hills',
	heather: 'moor',
	bog: 'moor',
	scree: 'tor',
	torStone: 'tor',
	sand: 'reach',
	saltMud: 'reach',
	saltCrust: 'reach',
	field: 'fields',
	stubble: 'fields'
}

/**
 * The whole play area dressed by its ground (each cell the kind its tile is: `KIND_OF`), the water's edges given their
 * reeds, and the ground varied where a stretch of one tile is flat and bare: what Book I's scripts call before `frame`,
 * and Book II's after their own things
 */
export function dressAll(map: GameMap, options: KeepClear & { seed?: number } = {}): number {
	vary(map, options)
	const kinds = new Map<DressKind, number[]>()
	for (let cell = 0; cell < map.tiles.length; cell++) {
		const kind = KIND_OF[TILESET[map.tiles[cell] - 1] as WardenTile]
		if (kind) (kinds.get(kind) ?? kinds.set(kind, []).get(kind)!).push(cell)
	}
	let placed = 0
	for (const [kind, cellsOfKind] of kinds) placed += dressCells(map, cellsOfKind, kind, { ...options, seed: (options.seed ?? 31) + kind.length })
	waterEdges(map, options)
	return placed
}

/** Reeds at the water's edge, so no edge is bare: a clump within three cells of every cell of land beside the water */
function waterEdges(map: GameMap, options: KeepClear & { seed?: number }): void {
	// reeds are in nobody's way: only what stands and the named points themselves keep them off
	const clear = new Uint8Array(map.width * map.depth)
	for (const each of map.points) clear[Math.floor(each.z) * map.width + Math.floor(each.x)] = 1
	for (const each of map.objects) {
		const fp = FOOTPRINTS[each.type]
		if (!fp) continue
		for (let dz = -fp.d / 2; dz < fp.d / 2; dz++)
			for (let dx = -fp.w / 2; dx < fp.w / 2; dx++) clear[Math.floor(each.z + dz) * map.width + Math.floor(each.x + dx)] = 1
	}
	void options
	const seed = (options.seed ?? 31) + 99
	const { width, depth } = map
	const rocky = new Set(['sand', 'scree', 'torStone', 'dykeStone'].map((tile) => tileIndex(tile as WardenTile)))
	const reeds = new Uint8Array(width * depth)
	const near = (x: number, z: number) => {
		for (let dz = -3; dz <= 3; dz++)
			for (let dx = -3; dx <= 3; dx++) {
				const [cx, cz] = [x + dx, z + dz]
				if (cx < 0 || cz < 0 || cx >= width || cz >= depth) continue
				const cell = cz * width + cx
				if (reeds[cell] || rocky.has(map.tiles[cell])) return true
			}
		return false
	}
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			const cell = z * width + x
			if (map.water[cell] || map.levels[cell] > 0) continue
			const beside = [
				[1, 0],
				[-1, 0],
				[0, 1],
				[0, -1]
			].some(([dx, dz]) => x + dx >= 0 && z + dz >= 0 && x + dx < width && z + dz < depth && map.water[(z + dz) * width + x + dx] > 0)
			if (!beside || near(x, z) || clear[cell] === 1) continue
			if (hashOf(x, z, seed) < 0.5 || !near(x, z)) {
				doodad(
					map,
					'doodads/reedClump.glb',
					{ x: x + 0.5, z: z + 0.5 },
					{ scale: 0.8 + hashOf(x, z, seed + 1) * 0.5, yaw: hashOf(x, z, seed + 2) * 6.28 }
				)
				reeds[cell] = 1
			}
		}
}

/** The tile a stretch of one is varied with: patches of a near kind, walked as it is (`tiles.ts`) */
const VARY: Partial<Record<WardenTile, WardenTile>> = {
	meadow: 'hillTurf',
	hillTurf: 'meadow',
	field: 'stubble',
	stubble: 'field',
	heather: 'bog',
	saltMud: 'saltCrust',
	saltCrust: 'saltMud',
	sand: 'saltCrust',
	wetEarth: 'track',
	torStone: 'scree',
	scree: 'torStone',
	bog: 'heather',
	cobble: 'dykeStone',
	dykeStone: 'cobble',
	corvaneRoad: 'track',
	// the painted grounds (`look/ground.ts`)
	grass: 'patchyGrass',
	patchyGrass: 'grass',
	forestFloor: 'leafLitter',
	leafLitter: 'forestFloor',
	mossHeath: 'patchyGrass',
	mossRock: 'mossHeath',
	dirtRoad: 'track',
	oldCobbles: 'cobble',
	snowDeep: 'snowTrodden',
	snowTrodden: 'snowDeep',
	greyRock: 'darkRock',
	darkRock: 'greyRock',
	paleScree: 'greyRock'
}

/**
 * No flat run of one tile bigger than twenty cells square (`book-two.md` §4's rule): where one is, patches of a near
 * kind are painted in it by a noise. Water, and the raised stone of a dungeon's walls, are left as they are
 */
export function vary(map: GameMap, options: KeepClear & { seed?: number } = {}): void {
	const patches = noise((options.seed ?? 31) + 7, 4)
	for (let pass = 0; pass < 3; pass++) {
		const runs = flatRuns(map)
		if (!runs.length) return
		for (const { x, z } of runs)
			for (let dz = 0; dz < 20; dz++)
				for (let dx = 0; dx < 20; dx++) {
					const cell = (z + dz) * map.width + x + dx
					const into = VARY[TILESET[map.tiles[cell] - 1] as WardenTile]
					if (into && patches(x + dx, z + dz) > 0.66 - pass * 0.08) map.tiles[cell] = tileIndex(into)
				}
	}
}

/** The corners of every square of twenty cells all of one tile, on dry ground at the ground's level */
export function flatRuns(map: GameMap, size = 20, area?: { x: number; z: number; width: number; depth: number }): { x: number; z: number }[] {
	const { width, depth } = map
	const box = area ?? { x: 0, z: 0, width, depth }
	const found: { x: number; z: number }[] = []
	for (let z = box.z; z + size <= box.z + box.depth; z += 2)
		for (let x = box.x; x + size <= box.x + box.width; x += 2) {
			const first = map.tiles[z * width + x]
			let run = true
			for (let dz = 0; dz < size && run; dz++)
				for (let dx = 0; dx < size; dx++) {
					const cell = (z + dz) * width + x + dx
					if (map.tiles[cell] !== first || map.water[cell] || map.levels[cell] > 0) {
						run = false
						break
					}
				}
			if (run) found.push({ x, z })
		}
	return found
}

/** The buildings people live in: each has smoke from its roof (`life`) */
export const LIVED_IN = new Set<string>(['house', 'hall', 'hut', 'chiefHut', 'tentHall', 'tent'])
/** The buildings a settlement is known by: its worn track to the road starts there (`life`) */
const SETTLEMENT = new Set<string>(['hall', 'tentHall', 'chiefHut', 'kraalGate'])

/** The next id of the map's placed effects */
const nextEffect = (map: GameMap) =>
	Math.max(0, ...((map.environment as { fx?: { id: number }[] } | undefined)?.fx ?? []).map((each) => each.id)) + 1

/** An effect placed on the map (`MapEnvironment.fx`): played where it stands as long as the map is played */
export function placeEffect(
	map: GameMap,
	fx: string,
	at: Vec2,
	options: {
		height?: number
		scale?: number
		when?: 'always' | 'night' | 'day' | { from: number; to: number }
		params?: Record<string, unknown>
		name?: string
	} = {}
): void {
	const environment = (map.environment ??= {} as MapEnvironment) as MapEnvironment & { fx?: unknown[] }
	environment.fx ??= []
	environment.fx.push({ id: nextEffect(map), fx, x: at.x, z: at.z, ...options })
}

/**
 * The living put in a place (`book-two.md` §4 "Detail"): smoke from every roof that is lived in, the kraals' fires,
 * lanterns lit after dusk by the halls, a worn track from each settlement's gate to the road, barrels and sacks by the
 * granaries, washing on a line by the houses, a boat drawn up on the beach, white posts along the dykes; gulls over the
 * shore, crows over the fields, hares on the meadow (`units/critters.ts`, wandering)
 */
export function life(map: GameMap, options: KeepClear & { seed?: number; gulls?: number; crows?: number; hares?: number } = {}): void {
	const seed = (options.seed ?? 31) + 50
	const clear = clearOf(map, options)
	const free = (x: number, z: number) => {
		const [cx, cz] = [Math.floor(x), Math.floor(z)]
		if (cx < 1 || cz < 1 || cx >= map.width - 1 || cz >= map.depth - 1) return false
		const cell = cz * map.width + cx
		return !map.water[cell] && clear[cell] === 0 && map.levels[cell] === 0
	}
	const objects = [...map.objects]
	let houses = 0
	for (const each of objects) {
		const fp = FOOTPRINTS[each.type]
		const tall = fp ? Math.max(fp.w, fp.d) : 1
		if (LIVED_IN.has(each.type)) {
			placeEffect(map, 'chimney', { x: each.x + 0.3, z: each.z - 0.2 }, { height: 2 + tall * 0.6, scale: 0.8 })
			if (++houses % 3 === 0) {
				const at = { x: each.x + tall / 2 + 2.5, z: each.z + 1 }
				if (free(at.x, at.z)) doodad(map, 'doodads/washingLine.glb', at, { yaw: 0.4 })
			}
		}
		if (each.type === 'hall' || each.type === 'tentHall') {
			for (const [dx, dz] of [
				[tall / 2 + 1.5, -tall / 2 - 1],
				[-tall / 2 - 1.5, -tall / 2 - 1]
			]) {
				const at = { x: each.x + dx, z: each.z + dz }
				if (!free(at.x, at.z)) continue
				doodad(map, 'doodads/lanternPost.glb', at, { radius: 0.3, blocks: 'walk' })
				placeEffect(map, 'glow', { x: at.x + 0.5, z: at.z }, { height: 1.8, when: 'night', params: { size: 0.6 } })
			}
		}
		if (each.type === 'kraalFire') placeEffect(map, 'campfire', { x: each.x, z: each.z }, { scale: 0.9 })
		if (each.type === 'granary') {
			const fpw = fp?.w ?? 2
			for (const [model, dx] of [
				['barrels', fpw / 2 + 1.4],
				['sacks', -fpw / 2 - 1.4]
			] as const)
				if (free(each.x + dx, each.z - 1)) doodad(map, `doodads/${model}.glb`, { x: each.x + dx, z: each.z - 1 }, { radius: 0.6, blocks: 'walk' })
		}
	}
	// a worn track from each settlement to the nearest road, else to the nearest edge of the map
	const roads = new Set(['corvaneRoad', 'cobble', 'track'].map((tile) => tileIndex(tile as WardenTile)))
	const keepGround = new Set(['saltMud', 'saltCrust', 'wetEarth', 'field', 'dykeStone'].map((tile) => tileIndex(tile as WardenTile)))
	for (const each of objects.filter((object) => SETTLEMENT.has(object.type))) {
		let best: Vec2 | undefined
		let far = Infinity
		for (let z = 0; z < map.depth; z += 2)
			for (let x = 0; x < map.width; x += 2) {
				if (!roads.has(map.tiles[z * map.width + x])) continue
				const d = Math.hypot(x - each.x, z - each.z)
				if (d > 6 && d < far) [best, far] = [{ x, z }, d]
			}
		if (!best) {
			const edges = [
				{ x: 1, z: each.z },
				{ x: map.width - 2, z: each.z },
				{ x: each.x, z: 1 },
				{ x: each.x, z: map.depth - 2 }
			]
			best = edges.reduce((a, b) => (Math.hypot(a.x - each.x, a.z - each.z) < Math.hypot(b.x - each.x, b.z - each.z) ? a : b))
		}
		const steps = Math.ceil(Math.hypot(best.x - each.x, best.z - each.z))
		const wobble = noise(seed + each.id, 9)
		for (let k = 0; k <= steps; k++) {
			const t = k / steps
			const side = (wobble(k, 0) - 0.5) * 3
			const x = each.x + (best.x - each.x) * t + side * ((best.z - each.z) / (steps || 1))
			const z = each.z + (best.z - each.z) * t - side * ((best.x - each.x) / (steps || 1))
			for (const [dx, dz] of [
				[0, 0],
				[1, 0],
				[0, 1]
			]) {
				const [cx, cz] = [Math.floor(x) + dx, Math.floor(z) + dz]
				if (cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth) continue
				const cell = cz * map.width + cx
				if (map.water[cell] || map.levels[cell] > 0 || keepGround.has(map.tiles[cell])) continue
				map.tiles[cell] = tileIndex('track')
			}
		}
	}
	// white posts along the dykes' lines
	for (const each of map.paths.filter((path) => /dyke/i.test(path.name)))
		for (let i = 0; i + 1 < each.points.length; i++) {
			const [a, b] = [each.points[i], each.points[i + 1]]
			const steps = Math.floor(Math.hypot(b.x - a.x, b.z - a.z) / 6)
			for (let k = 0; k <= steps; k++) {
				const t = steps ? k / steps : 0
				const at = { x: a.x + (b.x - a.x) * t + 1.6, z: a.z + (b.z - a.z) * t + 1.6 }
				if (free(at.x, at.z)) doodad(map, 'doodads/whitePost.glb', at, { radius: 0.2, blocks: 'walk' })
			}
		}
	// a boat drawn up where the land meets the water
	let boats = 0
	for (let z = 2; z < map.depth - 2 && boats < 3; z += 3)
		for (let x = 2; x < map.width - 2 && boats < 3; x += 3) {
			const cell = z * map.width + x
			if (map.tiles[cell] !== tileIndex('sand') || map.water[cell] || !free(x, z) || hashOf(x, z, seed) > 0.04) continue
			if (
				map.water[(z - 2) * map.width + x] ||
				map.water[z * map.width + x + 2] ||
				map.water[z * map.width + x - 2] ||
				map.water[(z + 2) * map.width + x]
			) {
				doodad(map, 'doodads/boatAshore.glb', { x: x + 0.5, z: z + 0.5 }, { yaw: hashOf(x, z, seed + 1) * 6.28, radius: 1, blocks: 'walk' })
				boats++
			}
		}
	// the critters: gulls by the water, crows over fields, hares on the meadow, each where nothing is in its way
	const kinds: [WardenUnit, number, (tile: WardenTile, cell: number) => boolean][] = [
		['gull', options.gulls ?? 6, (tile, cell) => tile === 'sand' || map.water[cell] === 1],
		['crow', options.crows ?? 4, (tile) => tile === 'field' || tile === 'stubble' || tile === 'wetEarth'],
		['hare', options.hares ?? 4, (tile) => tile === 'meadow' || tile === 'hillTurf' || tile === 'heather']
	]
	for (const [type, count, where] of kinds) {
		let put = 0
		for (let tries = 0; tries < 4000 && put < count; tries++) {
			const x = 2 + Math.floor(hashOf(tries, put, seed + type.length) * (map.width - 4))
			const z = 2 + Math.floor(hashOf(put, tries, seed + type.length * 3) * (map.depth - 4))
			const cell = z * map.width + x
			const tile = TILESET[map.tiles[cell] - 1] as WardenTile
			if (!where(tile, cell) || clear[cell] === 1 || map.levels[cell] > 0 || (type === 'hare' && map.water[cell])) continue
			// a hare on the ground keeps well away from anyone, so that it never jostles a mission's units
			if (type === 'hare' && objects.some((object) => !FOOTPRINTS[object.type] && Math.hypot(object.x - x, object.z - z) < 16)) continue
			place(map, type, MAP_NEUTRAL, { x: x + 0.5, z: z + 0.5 }, { facing: hashOf(x, z, seed) * 6.28 })
			put++
		}
	}
}
