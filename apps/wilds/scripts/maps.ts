/**
 * The preview's maps, made in code and written to `src/maps` (`npm run maps -w wilds`), then the editor's to change:
 *
 * - `folk`: the five races of the app's own `folk`, each in a camp of its own ground: four in the corners, facing the Dreadmarrow in the middle
 * - `glade`: a pond in the middle and a season in each quarter round it: green, autumn, bare and under snow
 * - `models`: every model of the shared art's `wilds` once, in rows by kind
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import sizes from '@v12-engine/assets/sizes.json'
import { createMap, exactMath, type GameMap, mapText, presetTiles, type Vec2 } from '@v12-engine/engine'
import { RACES } from 'folk'

const GRASS = 'wildsGrass'
const STYLE = { meadow: 1, dryGrass: 2, snowGrass: 3 }
const TILES = presetTiles.map((tile) => tile.id)

/** Numbers from a seed, the same each time */
function seeded(seed: number): () => number {
	let s = seed >>> 0
	return () => {
		s = (s + 0x6d2b79f5) >>> 0
		let t = Math.imul(s ^ (s >>> 15), s | 1)
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/** Smooth noise, 0 to 1, about `scale` cells from one hump to the next */
function noise(x: number, z: number, scale: number, seed: number): number {
	const hash = (x: number, z: number) => {
		const n = exactMath.sin(x * 127.1 + z * 311.7 + seed * 74.7) * 43758.5453
		return n - Math.floor(n)
	}
	const [fx, fz] = [x / scale, z / scale]
	const [ix, iz] = [Math.floor(fx), Math.floor(fz)]
	const [tx, tz] = [fx - ix, fz - iz]
	const [sx, sz] = [tx * tx * (3 - 2 * tx), tz * tz * (3 - 2 * tz)]
	const [a, b, c, d] = [hash(ix, iz), hash(ix + 1, iz), hash(ix, iz + 1), hash(ix + 1, iz + 1)]
	return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz
}

function eachCell(map: GameMap, set: (x: number, z: number, cell: number) => void): void {
	for (let z = 0; z < map.depth; z++) for (let x = 0; x < map.width; x++) set(x + 0.5, z + 0.5, z * map.width + x)
}

/** The last player of every map: nothing of its own there, and everyone's enemy (whose the dummies and the other army of a mass fight are, `src/controls.ts`) */
function foe(map: GameMap): void {
	const last = map.players.at(-1)!
	last.name = 'Enemy'
	last.color = [0.95, 0.55, 0.1]
	delete last.start
}

/** Puts a model of `wilds` down (one of another group by its whole path); `blocks` is how far round it nobody walks, at its own size */
function put(map: GameMap, model: string, at: Vec2, options: { scale?: number; yaw?: number; blocks?: number } = {}): void {
	const { scale = 1, yaw = 0, blocks } = options
	map.doodads.push({
		id: map.doodads.length + 1,
		model: model.includes('/') ? model : `wilds/${model}.glb`,
		x: round(at.x),
		z: round(at.z),
		yaw: round(yaw),
		scale: [round(scale), round(scale), round(scale)],
		...(blocks && { blocks: 'walk' as const, radius: round(blocks * scale) })
	})
}
const round = (value: number) => Math.round(value * 1000) / 1000

// ---- the glade

const SIZE = 72
const POND: Vec2 = { x: 36, z: 36 }

interface Season {
	/** Which quarter: the sign of x and of z from the pond */
	side: [number, number]
	tile: string
	patches: string
	grass: number
	trees: string[]
	/** What lies on the forest floor */
	wood: string[]
	low: string[]
}

/** The rocks are the `forest` pack's, as in the games */
const ROCKS = [1, 2, 3].map((n) => `forest/rock_medium_${n}.glb`)

const SEASONS: Season[] = [
	{
		side: [-1, -1],
		tile: 'grass',
		patches: 'darkGrass',
		grass: STYLE.meadow,
		trees: ['oak_1', 'oak_2', 'oak_3', 'oak_4', 'pine_1', 'pine_2', 'pine_3', 'pine_4', 'fir_1', 'fir_2', 'fir_3', 'fir_4'],
		wood: ['log_1', 'log_2', 'stump_1', 'stump_axe', 'branch_1', 'log_pile_1'],
		low: [
			'bush_1',
			'bush_2',
			'bush_3',
			'bush_berries',
			'bush_flowers',
			'grass_1',
			'grass_2',
			'fern_1',
			'fern_2',
			'flowers_1',
			'flowers_2',
			'flowers_3',
			'mushrooms_1'
		]
	},
	{
		side: [1, -1],
		tile: 'grass',
		patches: 'dirt',
		grass: STYLE.dryGrass,
		trees: ['oak_autumn_1', 'oak_autumn_2', 'oak_autumn_3', 'pine_autumn_1', 'pine_autumn_2', 'pine_autumn_3'],
		wood: ['log_2', 'log_3', 'stump_2', 'branch_2', 'mushroom_giant'],
		low: ['bush_autumn_1', 'bush_autumn_2', 'grass_dry_1', 'grass_dry_2', 'grass_dry_3', 'mushrooms_1', 'mushrooms_2']
	},
	{
		side: [-1, 1],
		tile: 'dirt',
		patches: 'rock',
		grass: 0,
		trees: ['bare_tree_1', 'bare_tree_2', 'bare_tree_3', 'bare_tree_4'],
		wood: ['log_1', 'log_3', 'stump_1', 'stump_2', 'branch_1', 'branch_2', 'branch_3'],
		low: ['grass_dry_1', 'grass_dry_2', 'grass_dry_3']
	},
	{
		side: [1, 1],
		tile: 'snow',
		patches: 'snow',
		grass: 0,
		trees: ['pine_snowy_1', 'pine_snowy_2', 'pine_snowy_3', 'bare_tree_snowy_1', 'bare_tree_snowy_2'],
		wood: ['log_snowy', 'stump_snowy', 'log_pile_snowy'],
		low: ['bush_snowy_1']
	}
]

function glade(): GameMap {
	const map = createMap({ name: 'Glade', width: SIZE, depth: SIZE, players: 2, game: 'wilds', tileset: TILES })
	const random = seeded(12)
	const layer = new Uint8Array(SIZE * SIZE)
	map.cells = { [GRASS]: layer }
	map.players[0].start = { x: 36, z: 47 }
	const row = SIZE + 1
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) map.ground[z * row + x] = round(1 + (noise(x, z, 14, 3) - 0.5) * 1.4)
	const away = (x: number, z: number) => exactMath.hypot(x - POND.x, z - POND.z)
	const edge = (x: number, z: number) => away(x, z) + (noise(x, z, 5, 4) - 0.5) * 3
	// the quarters' borders wander, so that one season runs into the next
	const seasonAt = (x: number, z: number) => {
		const [dx, dz] = [x - 36 + (noise(x, z, 7, 5) - 0.5) * 7, z - 36 + (noise(x, z, 7, 6) - 0.5) * 7]
		return SEASONS.find((season) => season.side[0] === (dx < 0 ? -1 : 1) && season.side[1] === (dz < 0 ? -1 : 1))!
	}
	const tile = (id: string) => TILES.indexOf(id) + 1
	eachCell(map, (x, z, cell) => {
		const season = seasonAt(x, z)
		const shore = edge(x, z)
		map.tiles[cell] = tile(shore < 8.5 && season.tile !== 'snow' ? 'sand' : noise(x, z, 6, 7) > 0.62 ? season.patches : season.tile)
		if (shore < 6.5) map.water[cell] = shore < 4.5 ? 2 : 1
		else if (shore > 9.5 && noise(x, z, 5, 8) > 0.42) layer[cell] = season.grass
	})
	const taken: { x: number; z: number; room: number }[] = [{ x: 36, z: 47, room: 2 }]
	/** `count` of a season's models put where there is room, each in turn */
	const strew = (season: Season, models: string[], count: number, from: number, room: number, scale: [number, number], blocks?: number) => {
		for (let i = 0, tries = 0; i < count && tries < count * 60; tries++) {
			const at = { x: 2 + random() * (SIZE - 4), z: 2 + random() * (SIZE - 4) }
			if (seasonAt(at.x, at.z) !== season || edge(at.x, at.z) < from) continue
			if (taken.some((other) => exactMath.hypot(other.x - at.x, other.z - at.z) < room + other.room)) continue
			taken.push({ ...at, room })
			put(map, models[i % models.length], at, { yaw: random() * 6.283, scale: scale[0] + random() * (scale[1] - scale[0]), blocks })
			i++
		}
	}
	for (const season of SEASONS) {
		strew(season, ROCKS, 6, 9, 1.4, [0.7, 1.5], 0.6)
		strew(season, season.wood, season.wood.length, 11, 1.4, [0.9, 1.1], 0.6)
		strew(season, season.trees, 26, 14, 1.5, [0.85, 1.15], 0.4)
		strew(season, season.low, 28, 9.5, 0.5, [0.85, 1.2])
	}
	// reeds round the green and the autumn sides of the pond
	for (let i = 0; i < 14; i++) {
		const angle = Math.PI * (1.05 + (i / 14) * 0.95)
		const out = 6.4 + random() * 0.9
		put(
			map,
			`reeds_${(i % 2) + 1}`,
			{ x: 36 + exactMath.cos(angle) * out, z: 36 + exactMath.sin(angle) * out },
			{ yaw: random() * 6.283, scale: 0.9 + random() * 0.3 }
		)
	}
	return map
}

// ---- every model in rows

const ROWS: [name: string, room: number, test: RegExp][] = [
	['Pines', 4.6, /^pine_/],
	['Firs', 4.6, /^fir_/],
	['Oaks', 5, /^oak_/],
	['Bare trees', 5, /^bare_tree/],
	['Logs and stumps', 3.4, /^(log|stump|branch)_/],
	['Bushes', 3, /^bush_/],
	['Plants and small things', 2.1, /^(grass|fern|reeds|flowers|mushroom)/]
]

function models(): GameMap {
	const names = Object.keys(sizes)
		.filter((path) => path.startsWith('wilds/'))
		.map((path) => path.slice('wilds/'.length, -'.glb'.length))
		.sort()
	const rows = ROWS.map(([name, room, test]) => ({ name, room, names: names.filter((each) => test.test(each)) }))
	const width = Math.ceil(Math.max(...rows.map((row) => row.room * row.names.length)) + 8)
	const depth = Math.ceil(rows.reduce((sum, row) => sum + row.room + 1, 0) + 10)
	const map = createMap({ name: 'Models', width, depth, players: 2, game: 'wilds', tileset: TILES })
	map.tiles.fill(TILES.indexOf('grass') + 1)
	map.players[0].start = { x: width / 2, z: depth - 3 }
	let z = 5
	for (const row of rows) {
		row.names.forEach((name, i) => put(map, name, { x: width / 2 + (i - (row.names.length - 1) / 2) * row.room, z }))
		map.regions.push({ id: map.regions.length + 1, name: row.name, shape: { kind: 'rect', x: width / 2, z, width: width - 2, depth: row.room } })
		z += row.room + 1
	}
	return map
}

// ---- the folk, a camp each

function folk(): GameMap {
	const size = 92
	const map = createMap({ name: 'Folk', width: size, depth: size, players: 6, game: 'wilds', tileset: TILES })
	const random = seeded(5)
	const layer = new Uint8Array(size * size)
	map.cells = { [GRASS]: layer }
	const tile = (id: string) => TILES.indexOf(id) + 1
	const middle = size / 2
	/** How far from the middle the camps in the corners are, each way: out of each other's sight until somebody sets out */
	const AWAY = 25
	/** Which corner is whose, its ground, and what grows there */
	const camps = [
		{ race: 'brinehold', side: [-1, 1], tile: 'grass', grass: STYLE.meadow, trees: ['oak_1', 'oak_2', 'pine_1', 'oak_4'] },
		{ race: 'coldforge', side: [1, 1], tile: 'dirt', grass: 0, trees: ['bare_tree_1', 'bare_tree_2', 'bare_tree_3', 'bare_tree_4'] },
		{
			race: 'windhollow',
			side: [1, -1],
			tile: 'dirt',
			grass: STYLE.dryGrass,
			trees: ['oak_autumn_1', 'oak_autumn_2', 'pine_autumn_1', 'oak_autumn_3']
		},
		{ race: 'mothveil', side: [-1, -1], tile: 'darkGrass', grass: STYLE.meadow, trees: ['pine_2', 'fir_1', 'fir_2', 'pine_4'] },
		// (nothing grows round them)
		{ race: 'dreadmarrow', side: [0, 0], tile: 'rock', grass: 0, trees: ['bare_tree_2', 'bare_tree_4', 'log_1', 'bare_tree_1'] }
	] as const
	const corners = camps.filter((camp) => camp.race !== 'dreadmarrow')
	const dead = camps.at(-1)!
	eachCell(map, (x, z, cell) => {
		const near = exactMath.hypot(x - middle, z - middle) < 15 + noise(x, z, 5, 9) * 5
		const camp = near ? dead : corners.find(({ side }) => side[0] === (x < middle ? -1 : 1) && side[1] === (z < middle ? -1 : 1))!
		map.tiles[cell] = tile(noise(x, z, 6, 7) > 0.7 ? (near ? 'dirt' : 'rock') : camp.tile)
		const away = exactMath.hypot(x - (middle + camp.side[0] * AWAY), z - (middle + camp.side[1] * AWAY))
		if (away > 9 && noise(x, z, 5, 8) > 0.5) layer[cell] = camp.grass
	})
	camps.forEach(({ race, side, trees }, i) => {
		const [cx, cz] = [middle + side[0] * AWAY, middle + side[1] * AWAY]
		map.players[i].name = RACES[race].name
		// (one of each a step ahead of the next, in a row across the way to the middle)
		const ahead = race === 'dreadmarrow' ? { x: 0, z: 1 } : { x: -side[0] * Math.SQRT1_2, z: -side[1] * Math.SQRT1_2 }
		const across = { x: ahead.z, z: -ahead.x }
		// (its flag behind them, not under their feet)
		map.players[i].start = { x: round(cx - ahead.x * 7.5), z: round(cz - ahead.z * 7.5) }
		const facing = round(exactMath.atan2(ahead.x, ahead.z))
		const stand = (type: string, along: number, back: number) =>
			map.objects.push({
				id: map.objects.length + 1,
				type,
				owner: map.players[i].id,
				x: round(cx + across.x * along - ahead.x * back),
				z: round(cz + across.z * along - ahead.z * back),
				facing,
				scale: 1
			})
		// the heroes ahead of three rows: the first tier (two of each that fights), the second, the third with room round them
		const { tiers, heroes } = RACES[race]
		const [first, second, third] = tiers
		const row = (types: readonly string[], back: number, apart: number) =>
			types.forEach((type, n) => stand(type, (n - (types.length - 1) / 2) * apart, back))
		row(heroes, -6, 3.4)
		row([first[1], first[1], first[0], first[2], first[2]], -2.6, 2.1)
		row(second, 0.6, 3.1)
		row(third, 4.4, 4)
		for (let n = 0, tries = 0; n < 16 && tries < 900; tries++) {
			const out = () => 3 + random() * (middle - 5)
			const round = random() * 6.283
			const at =
				race === 'dreadmarrow'
					? { x: middle + exactMath.cos(round) * 15.5, z: middle + exactMath.sin(round) * 15.5 }
					: { x: middle + side[0] * out(), z: middle + side[1] * out() }
			if (exactMath.hypot(at.x - cx, at.z - cz) < 11 || (race !== 'dreadmarrow' && exactMath.hypot(at.x - middle, at.z - middle) < 20)) continue
			if (map.doodads.some((other) => exactMath.hypot(other.x - at.x, other.z - at.z) < 3)) continue
			put(map, trees[n++ % trees.length], at, { yaw: random() * 6.283, scale: 0.85 + random() * 0.3, blocks: 0.4 })
		}
	})
	return map
}

const folder = join(import.meta.dirname, '../src/maps')
await mkdir(folder, { recursive: true })
for (const [file, map] of [
	['folk', folk()],
	['glade', glade()],
	['models', models()]
] as const) {
	foe(map)
	await writeFile(join(folder, `${file}.vgmap.json`), mapText(map))
	console.log(`${file}: ${map.width} × ${map.depth}, ${map.doodads.length} doodads, ${map.objects.length} units`)
}
