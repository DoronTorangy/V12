/**
 * The dev sandbox's map (`src/games/melee/maps/dev.vgmap.json`): one playable melee map whose districts each show a part of
 * the engine, light enough to play on at full resolution with every knob high, and a camera of its own for each (the
 * sandbox's "Go to" buttons). Made by this script, then the editor's to polish:
 *
 *   npm run map -w example -- run scripts/maps/dev.ts src/games/melee/maps/dev.vgmap.json
 *
 * The districts, round the map from the player's base in the south-west:
 * - **base** (south-west): the Kingdom's town built up, walled on the side facing the middle with a gate, braziers and
 *   spot lights at the gate, lamps down the road, a gold mine, the tavern; the sandbox puts its heroes, shop and
 *   dummies by the hall (`tryOut`)
 * - **meadow** (south): the sandbox's grass in its five styles (it hides, burns, is cut and grows back) and melee's
 *   bushes that hide who stands in them
 * - **coast** (east): the sea, deep off the shore, the goblin shipyard and a transport ship; a river from the hills
 *   across the map to it, deep with a ford where the road crosses
 * - **hills** (north-west): cliffs two levels up with ramps, a waterfall off the upper level into a pool, pines and
 *   rocks, a camp on top, clouds in patches over them
 * - **hollow** (west): low ground under mist, the only place it rains, darker and colder (a picture zone), lanterns
 * - **middle**: a capture point in a ring of runes under spot lights, creeps by it
 * - **graves** (north-east): the Restless' start on blight, dead trees, a green picture zone; the computer plays it
 * - forest along the edges, and the land past the bounds of play darkened (`bounds`, `beyond`)
 */
import {
	type AreaShape,
	cellsIn,
	createMap,
	type GameMap,
	type MapEnvironment,
	type PlayerId,
	presetTiles,
	type Vec2,
	WATER_DEEP,
	WATER_SHALLOW
} from '@v12-engine/engine'
import type { MapScript } from '../mapCommand'

const SIZE = 160
/** The part of the map that is played on: what is past it is scenery, darkened */
const MARGIN = 6

const NEUTRAL = 0 as PlayerId
const PLAYER = 1 as PlayerId
const ENEMY = 2 as PlayerId
const CREEPS = 3 as PlayerId

const BASE: Vec2 = { x: 34, z: 34 }
const GRAVES: Vec2 = { x: 126, z: 126 }
const MIDDLE: Vec2 = { x: 80, z: 80 }
const MEADOW: Vec2 = { x: 84, z: 24 }
const COAST: Vec2 = { x: 140, z: 50 }
const HILLS: Vec2 = { x: 34, z: 122 }
const HOLLOW: Vec2 = { x: 20, z: 78 }
/** Where the road through the base's wall goes out towards the middle */
const GATE: Vec2 = { x: 50, z: 50 }
/** The river: from the hills' upper level, past the middle's north, to the sea */
const RIVER: Vec2[] = [
	{ x: 46, z: 128 },
	{ x: 62, z: 118 },
	{ x: 80, z: 108 },
	{ x: 98, z: 96 },
	{ x: 112, z: 78 },
	{ x: 126, z: 64 },
	{ x: 148, z: 58 }
]
/** Where the road from the base to the graves crosses the river: shallow there */
const FORD: Vec2 = { x: 102, z: 92 }

const TILES = presetTiles.map((tile) => tile.id)
type Tile = 'grass' | 'darkGrass' | 'dirt' | 'road' | 'sand' | 'rock' | 'snow'
const tileIndex = (tile: Tile) => TILES.indexOf(tile) + 1

// ---- shapes

const circle = (x: number, z: number, radius: number): AreaShape => ({ kind: 'circle', x, z, radius })
const rect = (x0: number, z0: number, x1: number, z1: number): AreaShape => ({ kind: 'rect', x: (x0 + x1) / 2, z: (z0 + z1) / 2, width: x1 - x0, depth: z1 - z0 })
function polygon(points: Vec2[]): AreaShape {
	const x = points.reduce((sum, point) => sum + point.x, 0) / points.length
	const z = points.reduce((sum, point) => sum + point.z, 0) / points.length
	return { kind: 'polygon', x, z, points: points.map((point) => ({ x: point.x - x, z: point.z - z })) }
}
/** A band along a line of points, `width` across: a river, a road */
function band(points: Vec2[], width: number): AreaShape {
	const left: Vec2[] = []
	const right: Vec2[] = []
	for (let i = 0; i < points.length; i++) {
		const a = points[Math.max(0, i - 1)]
		const b = points[Math.min(points.length - 1, i + 1)]
		const length = Math.hypot(b.x - a.x, b.z - a.z) || 1
		const nx = (-(b.z - a.z) / length) * (width / 2)
		const nz = ((b.x - a.x) / length) * (width / 2)
		left.push({ x: points[i].x + nx, z: points[i].z + nz })
		right.push({ x: points[i].x - nx, z: points[i].z - nz })
	}
	return polygon([...left, ...right.reverse()])
}

/** How far a point is from a line of points */
function offLine(line: Vec2[], at: Vec2): number {
	let least = Infinity
	for (let i = 1; i < line.length; i++) {
		const a = line[i - 1]
		const b = line[i]
		const dx = b.x - a.x
		const dz = b.z - a.z
		const t = Math.min(Math.max(((at.x - a.x) * dx + (at.z - a.z) * dz) / (dx * dx + dz * dz || 1), 0), 1)
		least = Math.min(least, Math.hypot(at.x - (a.x + dx * t), at.z - (a.z + dz * t)))
	}
	return least
}

/** A smooth noise, 0 to 1, of a seed and the size of its features in cells: the same each run */
function noise(seed: number, size: number): (x: number, z: number) => number {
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

/** A number from 0 to 1 of a cell and a seed, the same each run */
function hashOf(x: number, z: number, seed: number): number {
	let h = (Math.floor(x) * 73856093) ^ (Math.floor(z) * 19349663) ^ (seed * 83492791)
	h = Math.imul(h ^ (h >>> 13), 1274126177)
	return ((h ^ (h >>> 16)) >>> 0) / 4294967295
}

// ---- the script

const dev: MapScript = (editor) => {
	const made = createMap({ width: SIZE, depth: SIZE, game: 'melee', name: 'Dev sandbox', tileset: TILES, players: 3, height: 1 })
	const map = editor.map as GameMap
	for (const key of Object.keys(map)) delete (map as unknown as Record<string, unknown>)[key]
	Object.assign(map, made)
	map.description = 'The dev sandbox: a district for each part of the engine, each with a camera of its own to go to.'
	map.tiles.fill(tileIndex('grass'))
	map.players = [
		{ id: PLAYER, name: 'Kingdom', team: 1, color: [0.2, 0.4, 0.9], controller: 'person', race: 'human', start: BASE, resources: { gold: 2000, lumber: 1000 } },
		{ id: ENEMY, name: 'Restless', team: 2, color: [0.75, 0.15, 0.2], controller: 'computer', race: 'undead', start: GRAVES },
		{ id: CREEPS, name: 'Creeps', team: 3, color: [0.6, 0.6, 0.6], controller: 'nobody' }
	]
	map.bounds = { x: MARGIN, z: MARGIN, width: SIZE - MARGIN * 2, depth: SIZE - MARGIN * 2 }
	map.day = { start: 16 }
	// the ground seen everywhere from the start (what stands there is still under the fog of war): each district is looked at
	map.explored = true

	let next = 1
	const id = () => next++
	const at = (x: number, z: number) => Math.floor(z) * SIZE + Math.floor(x)
	const each = (shape: AreaShape, fn: (cell: number, x: number, z: number) => void) => {
		for (const cell of cellsIn(map, shape)) fn(cell, cell % SIZE, Math.floor(cell / SIZE))
	}
	const paint = (shape: AreaShape, tile: Tile, where?: (x: number, z: number) => boolean) =>
		each(shape, (cell, x, z) => {
			if (!where || where(x + 0.5, z + 0.5)) map.tiles[cell] = tileIndex(tile)
		})
	const level = (shape: AreaShape, value: number) => each(shape, (cell) => (map.levels[cell] = value))
	const water = (shape: AreaShape, depth: number) => each(shape, (cell) => (map.water[cell] = depth))
	const cells = (layer: string, shape: AreaShape, value: number) => {
		map.cells ??= {}
		const values = (map.cells[layer] ??= new Uint8Array(SIZE * SIZE))
		each(shape, (cell) => (values[cell] = value))
	}
	/** The ground's height at the vertices in a shape, from where the vertex is and what it was */
	const raise = (shape: AreaShape, height: (x: number, z: number, was: number) => number) => {
		const row = SIZE + 1
		for (let z = 0; z <= SIZE; z++)
			for (let x = 0; x <= SIZE; x++) {
				if (!inside(shape, { x, z })) continue
				map.ground[z * row + x] = height(x, z, map.ground[z * row + x])
			}
	}
	const footprint = (type: string) => editor.registry.unit(type)?.footprint
	/** A unit or building on whole cells, as the editor puts it */
	const place = (type: string, owner: PlayerId, spot: Vec2, options: { name?: string; facing?: number } = {}) => {
		const fp = footprint(type)
		const snap = (value: number, side: number) => (side % 2 === 0 ? Math.round(value) : Math.floor(value) + 0.5)
		const x = fp ? snap(spot.x, fp.w) : spot.x
		const z = fp ? snap(spot.z, fp.d) : spot.z
		map.objects.push({ id: id(), type, owner, x, z, facing: options.facing ?? 0, scale: 1, ...(options.name && { name: options.name }) })
	}
	const doodad = (model: string, spot: Vec2, options: { scale?: number; yaw?: number; radius?: number; blocks?: 'walk' | 'build'; tint?: [number, number, number] } = {}) => {
		const round = (value: number, places: number) => Math.round(value * 10 ** places) / 10 ** places
		const scale = round(options.scale ?? 1, 3)
		map.doodads.push({
			id: id(),
			model,
			x: round(spot.x, 2),
			z: round(spot.z, 2),
			yaw: round(options.yaw ?? hashOf(spot.x * 7, spot.z * 13, 5) * Math.PI * 2, 3),
			scale: [scale, scale, scale],
			...(options.tint && { tint: options.tint }),
			...(options.radius && { radius: options.radius, blocks: options.blocks ?? 'walk' })
		})
	}
	const region = (name: string, shape: AreaShape) => map.regions.push({ id: id(), name, shape })
	const point = (name: string, spot: Vec2) => map.points.push({ id: id(), name, x: spot.x, z: spot.z, facing: 0 })
	const camera = (name: string, focus: Vec2, distance = 34, yaw = -Math.PI / 4) =>
		map.cameras.push({ id: id(), name, x: focus.x, z: focus.z, distance, yaw, pitch: 0.95 })

	const env: MapEnvironment = {}
	const lights = (env.lights = [] as NonNullable<MapEnvironment['lights']>)
	const fx = (env.fx = [] as NonNullable<MapEnvironment['fx']>)
	const decals = (env.decals = [] as NonNullable<MapEnvironment['decals']>)

	// ---- the ground: gently rolling, the edges past the bounds a little higher
	const roll = noise(11, 22)
	raise(rect(0, 0, SIZE, SIZE), (x, z) => 1 + (roll(x, z) - 0.5) * 0.8)
	const patchy = noise(3, 9)
	paint(rect(0, 0, SIZE, SIZE), 'darkGrass', (x, z) => patchy(x, z) > 0.62)
	paint(rect(0, 0, SIZE, SIZE), 'dirt', (x, z) => patchy(x, z) < 0.16)

	// ---- the hills (north-west): two levels up, ramps down towards the base and the middle
	const hillsLow = polygon([
		{ x: 8, z: 100 },
		{ x: 30, z: 98 },
		{ x: 58, z: 108 },
		{ x: 62, z: 140 },
		{ x: 50, z: 152 },
		{ x: 8, z: 152 }
	])
	const hillsHigh = circle(HILLS.x - 4, HILLS.z + 8, 13)
	level(hillsLow, 1)
	level(hillsHigh, 2)
	paint(hillsLow, 'rock', (x, z) => patchy(x * 1.7, z * 1.7) > 0.55)
	paint(hillsHigh, 'snow', (x, z) => patchy(x * 2.3, z * 2.3) > 0.45)
	// a ramp from the low ground to the first level (south side), and one up to the second (east side)
	each(rect(26, 97, 32, 103), (cell) => (map.ramps[cell] = 1))
	each(rect(HILLS.x + 7, HILLS.z + 5, HILLS.x + 12, HILLS.z + 10), (cell) => (map.ramps[cell] = 1))
	for (let i = 0; i < 26; i++) {
		const x = 10 + hashOf(i, 1, 21) * 46
		const z = 106 + hashOf(i, 2, 21) * 42
		if (!inside(hillsLow, { x, z }) || Math.hypot(x - 29, z - 100) < 6) continue
		doodad(`wilds/pine_${1 + (i % 4)}.glb`, { x, z }, { scale: 0.85 + hashOf(i, 3, 21) * 0.42, radius: 0.6 })
	}
	for (let i = 0; i < 10; i++) {
		const x = 12 + hashOf(i, 4, 22) * 44
		const z = 104 + hashOf(i, 5, 22) * 44
		if (!inside(hillsLow, { x, z })) continue
		doodad(`forest/rock_medium_${1 + (i % 3)}.glb`, { x, z }, { scale: 1.5 + hashOf(i, 6, 22), radius: 1 })
	}
	region('hills', hillsLow)
	// on the falls where the river leaves the hills, the upper level and its snow behind
	camera('hills', { x: 50, z: 118 }, 40)

	// ---- the river, from the hills to the sea: deep, shallow at its banks and at the ford; a waterfall off the hills
	water(band(RIVER, 7), WATER_SHALLOW)
	water(band(RIVER.slice(1), 4), WATER_DEEP)
	water(circle(FORD.x, FORD.z, 5), WATER_SHALLOW)
	paint(band(RIVER, 10), 'sand', (x, z) => offLine(RIVER, { x, z }) > 3)
	// the pool at the hills' foot the falls drop into
	water(circle(60, 114, 5), WATER_DEEP)
	// (the falls are found where the river leaves the hills' level: `WaterLook.falls`, on by default)
	region('river', band(RIVER, 7))
	point('ford', FORD)

	// ---- the coast (east): the sea past the shore, the shipyard on it, a transport ship out on the water
	const sea = polygon([
		{ x: 146, z: 6 },
		{ x: 160, z: 6 },
		{ x: 160, z: 110 },
		{ x: 140, z: 104 },
		{ x: 134, z: 70 },
		{ x: 140, z: 30 }
	])
	water(sea, WATER_DEEP)
	each(sea, (cell, x, z) => {
		// shallow along its edge
		const edge = [-2, 2].some((d) => !inside(sea, { x: x + 0.5 + d, z: z + 0.5 }) || !inside(sea, { x: x + 0.5, z: z + 0.5 + d }))
		if (edge) map.water[cell] = WATER_SHALLOW
	})
	paint(rect(126, 20, 146, 108), 'sand', (x, z) => !inside(sea, { x, z }) && [3, 6].some((d) => inside(sea, { x: x + d, z })))
	place('goblinShipyard', NEUTRAL, { x: COAST.x - 10, z: COAST.z }, { name: 'shipyard' })
	place('transportShip', PLAYER, { x: COAST.x + 12, z: COAST.z + 4 })
	for (const [x, z] of [
		[COAST.x - 14, COAST.z - 5],
		[COAST.x - 13, COAST.z + 5]
	])
		doodad('props/barrel.glb', { x, z }, { radius: 0.4 })
	doodad('props/crate_wooden.glb', { x: COAST.x - 15, z: COAST.z + 3 }, { radius: 0.4 })
	region('coast', sea)
	camera('coast', { x: COAST.x - 4, z: COAST.z }, 38)

	// ---- the player's base (south-west): the town, the road out through a wall and a gate, lamps down the road
	paint(circle(BASE.x, BASE.z, 14), 'dirt', (x, z) => patchy(x * 2, z * 2) > 0.35)
	const road = [BASE, GATE, { x: 64, z: 64 }, MIDDLE, { x: 92, z: 88 }, FORD, { x: 112, z: 108 }, GRAVES]
	paint(band(road, 3), 'road')
	paint(band([BASE, { x: 52, z: 20 }, { x: 70, z: 22 }, MEADOW], 2), 'road')
	place('townhall', PLAYER, BASE, { name: 'hall' })
	place('goldmine', NEUTRAL, { x: BASE.x - 9, z: BASE.z - 7 }, { name: 'mine' })
	for (const [type, dx, dz] of [
		['farm', -11, 4],
		['farm', -11, 8],
		['farm', -7, 12],
		['barracks', 8, -8],
		['lumbermill', -2, -12],
		['blacksmith', 11, 1],
		['altar', -1, -6],
		['aviary', 14, -10],
		['tower', 16, 8],
		['tower', 6, 16]
	] as const)
		place(type, PLAYER, { x: BASE.x + dx, z: BASE.z + dz })
	for (let i = 0; i < 5; i++) place('peasant', PLAYER, { x: BASE.x - 5 + i * 0.9, z: BASE.z - 4 })
	place('tavern', NEUTRAL, { x: BASE.x + 2, z: BASE.z - 20 }, { name: 'tavern' })
	// the wall on the side facing the middle, from south-east round to north-west, a gate where the road goes through
	for (let a = -0.15; a <= Math.PI / 2 + 0.15; a += 0.075) {
		const spot = { x: BASE.x + Math.cos(a) * 22, z: BASE.z + Math.sin(a) * 22 }
		if (Math.hypot(spot.x - GATE.x, spot.z - GATE.z) < 3.4) continue
		place('stoneWall', PLAYER, spot)
	}
	const gateAt = { x: BASE.x + Math.cos(Math.PI / 4) * 22, z: BASE.z + Math.sin(Math.PI / 4) * 22 }
	place('stoneGate', PLAYER, gateAt, { name: 'gate', facing: -Math.PI / 4 })
	// braziers by the gate with balls of light, and spot lights on the road through it
	for (const side of [-1, 1]) {
		const spot = { x: gateAt.x + side * 2.6, z: gateAt.z - side * 2.6 }
		lights.push({ id: id(), name: 'gateBrazier', x: spot.x, z: spot.z, height: 2.2, color: [1, 0.6, 0.25], intensity: 2.2, range: 7, flicker: 0.35, halo: 0.6, when: 'night' })
		fx.push({ id: id(), fx: 'torch', x: spot.x, z: spot.z, height: 1.8, when: 'night' })
		lights.push({ id: id(), name: 'gateSpot', kind: 'spot', x: spot.x - 2, z: spot.z - 2, height: 5, direction: [0.5, -1, 0.5], angle: 0.7, focus: 3, color: [1, 0.9, 0.75], intensity: 3, range: 12, when: 'night' })
	}
	// lamps down the road to the middle, lit at night
	for (let i = 1; i <= 4; i++) {
		const t = i / 5
		const spot = { x: GATE.x + (MIDDLE.x - GATE.x) * t + (i % 2 ? 2 : -2), z: GATE.z + (MIDDLE.z - GATE.z) * t + (i % 2 ? -2 : 2) }
		doodad('dungeon/torch.glb', spot, { scale: 2.5, yaw: Math.PI / 4 })
	}
	// chimney smoke off the farms
	for (const [dx, dz] of [
		[-11, 4],
		[-7, 12]
	])
		fx.push({ id: id(), fx: 'chimney', x: BASE.x + dx + 0.6, z: BASE.z + dz + 0.6, height: 2.6 })
	decals.push({ id: id(), look: 'rune', x: BASE.x - 1, z: BASE.z - 6, size: 5, tint: [0.5, 0.8, 1] })
	decals.push({ id: id(), look: 'ruts', x: GATE.x + 3, z: GATE.z + 3, facing: Math.PI / 4, size: 6 })
	region('base', circle(BASE.x, BASE.z, 22))
	// the town and the gate in the wall
	camera('base', { x: BASE.x + 6, z: BASE.z + 6 }, 44)

	// ---- the meadow (south): the sandbox's grass in its styles, melee's bushes, a dry field against the trees
	cells('grass', circle(MEADOW.x, MEADOW.z, 12), 1)
	cells('grass', rect(MEADOW.x - 14, MEADOW.z + 2, MEADOW.x - 6, MEADOW.z + 8), 5)
	cells('grass', circle(MEADOW.x - 3, MEADOW.z - 5, 4.5), 2)
	cells('grass', rect(MEADOW.x + 6, MEADOW.z - 10, MEADOW.x + 14, MEADOW.z + 2), 3)
	cells('grass', circle(MEADOW.x + 2, MEADOW.z + 7, 2.5), 4)
	cells('bush', circle(MEADOW.x - 16, MEADOW.z - 6, 3.5), 1)
	for (let i = 0; i < 14; i++) doodad(`wilds/flowers_${i % 2 ? 1 : 2}.glb`, { x: MEADOW.x - 8 + hashOf(i, 1, 31) * 14, z: MEADOW.z - 4 + hashOf(i, 2, 31) * 12 })
	region('meadow', circle(MEADOW.x, MEADOW.z, 14))
	point('tallGrass', { x: MEADOW.x - 3, z: MEADOW.z - 5 })
	point('dryField', { x: MEADOW.x + 10, z: MEADOW.z - 4 })
	camera('meadow', MEADOW, 30)

	// ---- the hollow (west): low ground under mist, rain here only, colder and darker, lanterns
	raise(circle(HOLLOW.x, HOLLOW.z, 14), (x, z, was) => was - 0.9 * Math.max(0, 1 - Math.hypot(x - HOLLOW.x, z - HOLLOW.z) / 14))
	paint(circle(HOLLOW.x, HOLLOW.z, 11), 'darkGrass')
	const hollowShape = circle(HOLLOW.x, HOLLOW.z, 13)
	region('hollow', hollowShape)
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + 0.4
		const spot = { x: HOLLOW.x + Math.cos(a) * 7, z: HOLLOW.z + Math.sin(a) * 7 }
		doodad('props/lantern_wall.glb', spot, { scale: 1.6 })
		lights.push({ id: id(), name: 'lantern', x: spot.x, z: spot.z, height: 1.4, color: [0.55, 0.85, 1], intensity: 1.8, range: 6, flicker: { amount: 0.2, speed: 0.6 }, halo: 0.35, when: 'always' })
	}
	for (let i = 0; i < 8; i++) doodad(`wilds/bare_tree_${1 + (i % 4)}.glb`, { x: HOLLOW.x - 10 + hashOf(i, 1, 41) * 20, z: HOLLOW.z - 10 + hashOf(i, 2, 41) * 20 }, { radius: 0.5 })
	camera('hollow', HOLLOW, 30)

	// ---- the middle: a capture point in a ring of runes under spot lights, creeps by it
	paint(circle(MIDDLE.x, MIDDLE.z, 6), 'road')
	map.data.capture = [{ id: id(), x: MIDDLE.x, z: MIDDLE.z, name: 'middle', data: { radius: 5, time: 10 } }]
	decals.push({ id: id(), look: 'glyph', x: MIDDLE.x, z: MIDDLE.z, size: 8, tint: [1, 0.85, 0.5] })
	for (let i = 0; i < 4; i++) {
		const a = (i / 4) * Math.PI * 2 + Math.PI / 4
		const spot = { x: MIDDLE.x + Math.cos(a) * 7, z: MIDDLE.z + Math.sin(a) * 7 }
		decals.push({ id: id(), look: 'rune', x: spot.x, z: spot.z, size: 2.5, tint: [0.6, 0.8, 1] })
		doodad('dungeon/pedestal.glb', spot, { scale: 0.7, radius: 0.6 })
		lights.push({ id: id(), name: 'middleSpot', kind: 'spot', x: spot.x, z: spot.z, height: 6, direction: [MIDDLE.x - spot.x, -6, MIDDLE.z - spot.z], angle: 0.8, focus: 2, color: [0.7, 0.85, 1], intensity: 1.5, range: 12, when: 'always', halo: 0.3 })
	}
	region('middle', circle(MIDDLE.x, MIDDLE.z, 8))
	camera('middle', MIDDLE, 32)

	// ---- the graves (north-east): the Restless start here on blight; dead trees, a green picture zone
	paint(circle(GRAVES.x, GRAVES.z, 16), 'dirt', (x, z) => Math.hypot(x - GRAVES.x, z - GRAVES.z) < 12 || patchy(x * 2, z * 2) > 0.4)
	cells('blight', circle(GRAVES.x, GRAVES.z, 14), 1)
	// their own gold: the Restless' start curses the mine nearest it (`startingBase.onMine`), which would be the player's
	place('goldmine', NEUTRAL, { x: GRAVES.x + 8, z: GRAVES.z + 6 })
	for (let i = 0; i < 18; i++) {
		const a = hashOf(i, 1, 51) * Math.PI * 2
		const r = 15 + hashOf(i, 2, 51) * 8
		doodad(`wilds/oak_autumn_${1 + (i % 3)}.glb`, { x: GRAVES.x + Math.cos(a) * r, z: GRAVES.z + Math.sin(a) * r }, { scale: 1.8, radius: 0.5, tint: [0.75, 0.8, 0.7] })
	}
	const gravesZone = circle(GRAVES.x, GRAVES.z, 20)
	region('graves', gravesZone)
	camera('graves', GRAVES, 38)

	// ---- creep camps, a campfire and a scorch at each
	for (const [name, spot, units] of [
		['campMiddle', { x: MIDDLE.x + 10, z: MIDDLE.z - 12 }, ['ogre', 'gnoll', 'gnoll']],
		['campHills', { x: HILLS.x - 6, z: HILLS.z + 10 }, ['troll', 'troll', 'gnoll']],
		['campMeadow', { x: MEADOW.x + 22, z: MEADOW.z + 10 }, ['gnoll', 'gnoll', 'gnoll']],
		['campCoast', { x: COAST.x - 12, z: COAST.z + 30 }, ['ogre', 'troll', 'gnoll']]
	] as const) {
		map.camps.push({ id: id(), name, x: spot.x, z: spot.z, units: [...units] } as GameMap['camps'][number])
		fx.push({ id: id(), fx: 'campfire', x: spot.x + 2, z: spot.z + 1, when: 'night' })
		lights.push({ id: id(), x: spot.x + 2, z: spot.z + 1, height: 1, color: [1, 0.5, 0.2], intensity: 2, range: 7, flicker: 0.4, when: 'night' })
		decals.push({ id: id(), look: 'scorch', x: spot.x + 2, z: spot.z + 1, size: 3 })
	}

	// ---- forest along the edges (melee's trees, which are harvested), kept off the districts and the water
	const keepOff = [circle(BASE.x, BASE.z, 26), circle(GRAVES.x, GRAVES.z, 24), circle(MIDDLE.x, MIDDLE.z, 14), circle(MEADOW.x, MEADOW.z, 16), hollowShape, hillsLow, sea]
	const wood = noise(7, 12)
	for (let z = MARGIN; z < SIZE - MARGIN; z++)
		for (let x = MARGIN; x < SIZE - MARGIN; x++) {
			const spot = { x: x + 0.5, z: z + 0.5 }
			const edge = Math.min(x - MARGIN, z - MARGIN, SIZE - MARGIN - x, SIZE - MARGIN - z)
			const want = edge < 7 ? 0.75 : wood(x, z) > 0.7 ? 0.55 : 0
			if (!want || hashOf(x, z, 61) > want) continue
			if (map.water[at(x, z)] || keepOff.some((shape) => inside(shape, spot)) || offLine(road, spot) < 4 || offLine(RIVER, spot) < 5) continue
			if (map.levels[at(x, z)] !== 0 || map.tiles[at(x, z)] === tileIndex('road')) continue
			place('tree', NEUTRAL, spot)
		}
	// past the bounds: a ring of pines, never walked to
	for (let i = 0; i < 160; i++) {
		const t = i / 160
		const side = Math.floor(t * 4)
		const along = (t * 4 - side) * SIZE
		const spot = [
			{ x: along, z: 2 + hashOf(i, 1, 71) * 3 },
			{ x: SIZE - 2 - hashOf(i, 1, 71) * 3, z: along },
			{ x: SIZE - along, z: SIZE - 2 - hashOf(i, 1, 71) * 3 },
			{ x: 2 + hashOf(i, 1, 71) * 3, z: SIZE - along }
		][side]
		if (map.water[at(Math.min(SIZE - 1, spot.x), Math.min(SIZE - 1, spot.z))]) continue
		doodad(`wilds/pine_${1 + (i % 4)}.glb`, spot, { scale: 1 + hashOf(i, 2, 71) * 0.5 })
	}

	// ---- the look: a calm late afternoon going to night, a breeze, clouds in patches over the hills, mist and rain in
	// the hollow only, the picture finished, the hollow colder and the graves greener
	env.wind = { around: 200, strength: 0.4, gusts: 0.3 }
	env.weather = { kind: 'rain', amount: 1, splashes: 1, areas: [{ id: id(), name: 'hollowRain', shape: { region: 'hollow' } }] }
	env.mist = {
		ground: { base: 0.1, top: 0.8, density: 0.12 },
		areas: [{ id: id(), shape: { kind: 'circle', x: HOLLOW.x, z: HOLLOW.z, radius: 12 }, base: 0, top: 2.5, density: 0.45, softness: 3, drift: { x: 0.3, z: 0.15 } }]
	}
	env.cloudLayer = {
		volumetric: true,
		cover: 0,
		thickness: 3,
		height: 12,
		scale: 26,
		opacity: 0.6,
		shadows: 0.4,
		patches: [{ id: id(), shape: { region: 'hills' }, cover: 0.55, softness: 8 }]
	}
	env.clouds = { cover: 0.4, speed: 1, color: [0.85, 0.87, 0.92] }
	env.picture = { tone: 'aces', bloom: 0.25, bloomThreshold: 0.85, vignette: 0.25, sharpen: 0.15, contrast: 1.05, saturation: 1.05, night: { tint: [0.55, 0.65, 1], tintAmount: 0.3 } }
	env.pictureZones = [
		{ id: id(), name: 'hollowLook', shape: { region: 'hollow' }, blend: 6, look: { saturation: 0.75, exposure: 0.85 }, light: { tint: [0.6, 0.75, 1], amount: 0.35 } },
		{ id: id(), name: 'gravesLook', shape: { region: 'graves' }, blend: 8, look: { saturation: 0.8 }, light: { tint: [0.6, 1, 0.6], amount: 0.3 } }
	]
	env.glow = { strength: 1 }
	env.beyond = { brightness: 0.5, fade: 4 }
	map.environment = env
}

/** Whether a point is in a shape */
function inside(shape: AreaShape, at: Vec2): boolean {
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

export default dev
