/**
 * The maps of the campaign starter (`starters/campaign/src/maps`), laid out in code: `npx tsx packages/create/scripts/campaignMaps.ts`
 * writes them again, each with its names file, as the editor would. Once written they are maps like any other, to open
 * and change in the campaign's editor; this is how they were first laid out, and how to lay them out again from scratch
 */
import { mkdir, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import {
	createMap,
	type GameMap,
	MAP_CREEPS,
	MAP_NEUTRAL,
	type MapDoodad,
	type MapObject,
	mapNamesSource,
	mapText,
	presetTiles,
	Rng,
	type Vec2,
	WATER_DEEP,
	WATER_SHALLOW
} from '@v12-engine/engine'
// what the maps look like (their clouds, lights, effects) is the client's: its fields of `MapEnvironment` (E8c)
import type {} from '@v12-engine/client'

const TILESET = presetTiles.map((tile) => tile.id)
const tile = (id: string) => TILESET.indexOf(id) + 1

/** The player, the Red Hand, and their colours */
const PLAYER = 1
const ENEMY = 2
const BLUE: [number, number, number] = [0.2, 0.45, 0.95]
const RED: [number, number, number] = [0.9, 0.2, 0.18]

/** The trees a tree of the map is drawn as (the view's `looks` of the tree) */
const TREES = ['common_tree_1', 'common_tree_2', 'common_tree_3', 'common_tree_5', 'pine_1', 'pine_2', 'pine_3', 'pine_5']

/** A map being laid out: what is placed on it, with ids of their own, and the cells kept clear of trees */
class Layout {
	readonly map: GameMap
	private id = 1
	private readonly clear: Uint8Array
	readonly rng: Rng

	constructor(name: string, width: number, depth: number, seed: number) {
		this.map = createMap({ name, width, depth, players: 2, tileset: TILESET, game: 'my-game' })
		this.clear = new Uint8Array(width * depth)
		this.rng = new Rng(seed)
	}

	put(type: string, owner: number, at: Vec2, extra: Partial<MapObject> = {}): MapObject {
		const object: MapObject = { id: this.id++, type, owner, x: at.x, z: at.z, facing: extra.facing ?? 0, scale: 1, ...extra }
		this.map.objects.push(object)
		this.keepClear(at, 3)
		return object
	}

	camp(at: Vec2, units: string[], name?: string): void {
		this.map.camps.push({ id: this.id++, x: at.x, z: at.z, units, ...(name && { name }) })
		this.keepClear(at, 4)
	}

	region(name: string, at: Vec2, radius: number): void {
		this.map.regions.push({ id: this.id++, name, shape: { kind: 'circle', x: at.x, z: at.z, radius } })
	}

	point(name: string, at: Vec2, facing = 0): void {
		this.map.points.push({ id: this.id++, name, x: at.x, z: at.z, facing })
		this.keepClear(at, 2)
	}

	doodad(model: string, at: Vec2, extra: Partial<MapDoodad> = {}): MapDoodad {
		const doodad: MapDoodad = { id: this.id++, model, x: at.x, z: at.z, yaw: 0, scale: [1, 1, 1], ...extra }
		this.map.doodads.push(doodad)
		this.keepClear(at, 2)
		return doodad
	}

	/** No trees within `radius` of a point */
	keepClear(at: Vec2, radius: number): void {
		const { width, depth } = this.map
		for (let z = Math.max(Math.floor(at.z - radius), 0); z < Math.min(Math.ceil(at.z + radius), depth); z++)
			for (let x = Math.max(Math.floor(at.x - radius), 0); x < Math.min(Math.ceil(at.x + radius), width); x++)
				if (Math.hypot(x + 0.5 - at.x, z + 0.5 - at.z) <= radius) this.clear[z * width + x] = 1
	}

	/** A road along a line of points, `wide` cells across, painted and kept clear; a path of the map by `name` when given */
	road(points: Vec2[], wide = 3, paint = 'road', name?: string): void {
		for (let i = 1; i < points.length; i++) {
			const [a, b] = [points[i - 1], points[i]]
			const steps = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) * 2)
			for (let s = 0; s <= steps; s++) {
				const at = { x: a.x + ((b.x - a.x) * s) / steps, z: a.z + ((b.z - a.z) * s) / steps }
				this.paint(at, wide / 2, paint)
				this.keepClear(at, wide / 2 + 1)
			}
		}
		if (name) this.map.paths.push({ id: this.id++, name, points, width: wide })
	}

	paint(at: Vec2, radius: number, id: string): void {
		const { width, depth } = this.map
		for (let z = Math.max(Math.floor(at.z - radius), 0); z < Math.min(Math.ceil(at.z + radius), depth); z++)
			for (let x = Math.max(Math.floor(at.x - radius), 0); x < Math.min(Math.ceil(at.x + radius), width); x++)
				if (Math.hypot(x + 0.5 - at.x, z + 0.5 - at.z) <= radius) this.map.tiles[z * width + x] = tile(id)
	}

	/** Trees over the cells `where` says, as thick as `density`, but not where the map is kept clear or wet */
	forest(where: (x: number, z: number) => boolean, density: number): void {
		const { width, depth, water } = this.map
		for (let z = 1; z < depth - 1; z += 2)
			for (let x = 1; x < width - 1; x += 2) {
				const at = { x: x + this.rng.next() * 1.4, z: z + this.rng.next() * 1.4 }
				const c = Math.floor(at.z) * width + Math.floor(at.x)
				if (!where(at.x, at.z) || this.clear[c] || water[c] || this.rng.next() > density) continue
				this.map.objects.push({
					id: this.id++,
					type: 'tree',
					owner: MAP_NEUTRAL,
					x: at.x,
					z: at.z,
					facing: this.rng.next() * Math.PI * 2,
					scale: 0.85 + this.rng.next() * 0.35,
					look: TREES[Math.floor(this.rng.next() * TREES.length)]
				})
			}
	}

	/** Grass of a style (the game's `grass` layer: 1 a meadow, 2 tall grass that hides) over the cells `where` says, but not on water */
	grass(where: (x: number, z: number) => boolean, style: number): void {
		const { width, depth, water } = this.map
		const cells = ((this.map.cells ??= {}).grass ??= new Uint8Array(width * depth))
		for (let z = 0; z < depth; z++)
			for (let x = 0; x < width; x++) if (where(x + 0.5, z + 0.5) && !water[z * width + x]) cells[z * width + x] = style
	}

	/** Deep water where `where` says, shallow at its edge and wherever `shallow` says */
	water(where: (x: number, z: number) => boolean, shallow: (x: number, z: number) => boolean = () => false): void {
		const { width, depth } = this.map
		for (let z = 0; z < depth; z++)
			for (let x = 0; x < width; x++) {
				if (!where(x + 0.5, z + 0.5)) continue
				const edge = [-1, 1].some((d) => !where(x + 0.5 + d, z + 0.5) || !where(x + 0.5, z + 0.5 + d))
				this.map.water[z * width + x] = edge || shallow(x + 0.5, z + 0.5) ? WATER_SHALLOW : WATER_DEEP
			}
	}

	sides(player: Vec2, enemy: Vec2 | undefined, enemyName: string): void {
		this.map.players = [
			{ id: PLAYER, name: 'Aldric', team: 1, color: BLUE, start: player, controller: 'person' },
			{ id: ENEMY, name: enemyName, team: 2, color: RED, ...(enemy && { start: enemy }), controller: 'computer' }
		]
	}
}

/** Mission one: the homestead in the woods, the Red Hand's camp beyond them */
function homestead(): GameMap {
	const layout = new Layout('Homestead', 80, 80, 11)
	const { map } = layout
	map.description = 'Aldric comes home to find the Red Hand dug in beyond the woods. Burn their camp, keep the hall.'
	map.environment = { clouds: { cover: 0.4 }, light: { sunAround: 140, sunUp: 48 } }
	const base = { x: 20, z: 60 }
	const camp = { x: 62, z: 18 }
	layout.sides(base, camp, 'The Red Hand')
	map.players[0].resources = { gold: 300 }
	map.players[1].resources = { gold: 0 }
	// a stream across the middle, with a ford where the road crosses it
	const ford = { x: 42, z: 40 }
	layout.water(
		(x, z) => Math.abs(z - (40 + (x - 40) * 0.25)) < 2.2 && x > 24 && x < 68,
		(x, z) => Math.hypot(x - ford.x, z - ford.z) < 4
	)
	// the road from the hall through the ford to the camp
	layout.road([{ x: 24, z: 56 }, { x: 33, z: 48 }, ford, { x: 50, z: 32 }, { x: 58, z: 23 }])
	// the base: the hall, two farms, the barracks, the mine, two peasants, Aldric and two footmen
	layout.put('hall', PLAYER, base, { name: 'hall' })
	layout.put('farm', PLAYER, { x: 14, z: 54 })
	layout.put('farm', PLAYER, { x: 26, z: 66 })
	layout.put('barracks', PLAYER, { x: 28, z: 60 })
	layout.put('goldmine', MAP_NEUTRAL, { x: 12, z: 66 })
	layout.put('peasant', PLAYER, { x: 16, z: 62 })
	layout.put('peasant', PLAYER, { x: 17, z: 64 })
	layout.put('knight', PLAYER, { x: 24, z: 56 }, { name: 'hero', facing: Math.PI * 0.75 })
	layout.put('footman', PLAYER, { x: 22, z: 54 }, { name: 'escort1', facing: Math.PI * 0.75 })
	layout.put('footman', PLAYER, { x: 26, z: 54 }, { name: 'escort2', facing: Math.PI * 0.75 })
	// where the rules put up the outpost (a prefab in code), and the ford where Brann has a word
	layout.point('outpost', { x: 34, z: 50 })
	layout.region('ford', ford, 5)
	// the lost caravan, off the road in the woods, with gnolls around it
	const caravan = { x: 62, z: 62 }
	layout.region('caravan', caravan, 4)
	layout.doodad('village/cart.glb', caravan, { yaw: 0.6, scale: [1.2, 1.2, 1.2], blocks: 'walk' })
	layout.doodad('village/crate.glb', { x: caravan.x + 2, z: caravan.z - 1 }, { yaw: 1.2 })
	layout.doodad('village/crate.glb', { x: caravan.x - 2, z: caravan.z + 1.5 }, { yaw: 2.6 })
	layout.camp({ x: 58, z: 58 }, ['gnoll', 'gnoll', 'gnoll'], 'caravan guard')
	layout.camp({ x: 44, z: 24 }, ['gnoll', 'gnoll'])
	// the Red Hand: its barracks, two farms, a tower over the road, raiders and warlocks standing
	layout.point('camp', camp, Math.PI * 1.25)
	layout.region('redHandCamp', camp, 12)
	layout.put('barracks', ENEMY, camp, { name: 'campHall' })
	layout.put('farm', ENEMY, { x: 70, z: 12 })
	layout.put('farm', ENEMY, { x: 70, z: 22 })
	layout.put('tower', ENEMY, { x: 56, z: 26 })
	for (const at of [
		{ x: 58, z: 20 },
		{ x: 60, z: 24 },
		{ x: 64, z: 24 },
		{ x: 66, z: 20 }
	])
		layout.put('raider', ENEMY, at, { facing: Math.PI * 1.25 })
	layout.put('warlock', ENEMY, { x: 64, z: 14 }, { facing: Math.PI * 1.25 })
	layout.put('warlock', ENEMY, { x: 60, z: 14 }, { facing: Math.PI * 1.25 })
	layout.keepClear(camp, 14)
	layout.keepClear(base, 14)
	// the woods between them, thick but for the road and the clearings; and along the edges
	layout.forest((x, z) => x + z > 60 && x + z < 130 && x > 26 && z > 16, 0.6)
	layout.forest((x, z) => x < 6 || z < 6 || x > 74 || z > 74, 0.5)
	// a meadow round the homestead down to the stream, and tall grass in it to the west, where one may hide
	layout.grass((x, z) => x < 40 && z > 34 && x + z < 110, 1)
	layout.grass((x, z) => Math.hypot(x - 14, z - 42) < 4, 2)
	return map
}

/** Mission two: the fort at night, the war camp to the north */
function fort(): GameMap {
	const layout = new Layout('The Fort', 96, 96, 23)
	const { map } = layout
	map.description = 'The Red Hand comes for the fort at night, in waves out of the war camp. Hold for every wave.'
	// night, and it stays night
	map.day = { start: 22, still: true }
	map.environment = {
		clouds: { cover: 0.6, speed: 1.2 },
		light: { sunAround: 220, sunUp: 20, night: { ambient: 0.35, ambientColor: [0.5, 0.55, 0.8] } },
		fog: { start: 40, end: 150, color: [0.08, 0.09, 0.14] },
		lights: [],
		fx: []
	}
	const hall = { x: 48, z: 58 }
	const warcamp = { x: 48, z: 12 }
	layout.sides({ x: 48, z: 52 }, undefined, 'The Red Hand')
	map.players[0].resources = { gold: 500 }
	map.players[1].resources = { gold: 0 }
	// the road down from the war camp to the gate
	layout.road([warcamp, { x: 48, z: 26 }, { x: 48, z: 40 }], 4, 'dirt', 'road')
	// the fort: the hall, the barracks, a farm, the mine, and the wall across with the gate in it and towers at its ends
	layout.put('hall', PLAYER, hall, { name: 'hall' })
	layout.put('barracks', PLAYER, { x: 38, z: 60 })
	layout.put('farm', PLAYER, { x: 58, z: 62 })
	layout.put('goldmine', MAP_NEUTRAL, { x: 40, z: 70 })
	layout.put('peasant', PLAYER, { x: 42, z: 66 })
	layout.put('peasant', PLAYER, { x: 44, z: 64 })
	for (let x = 36; x <= 60; x += 2) {
		if (x >= 46 && x <= 50) continue
		layout.put('wall', PLAYER, { x, z: 42 })
	}
	layout.put('tower', PLAYER, { x: 34, z: 42 })
	layout.put('tower', PLAYER, { x: 62, z: 42 })
	// the gate: a doodad that blocks the way while it is shut, by the name the rules know it by
	layout.doodad('rts/castle_gate.glb', { x: 48, z: 42 }, { name: 'gate', gate: true, open: true, radius: 2, scale: [0.68, 1, 1] })
	// the garrison
	layout.put('knight', PLAYER, { x: 48, z: 48 }, { name: 'hero', facing: Math.PI })
	for (const x of [44, 46, 50, 52]) layout.put('footman', PLAYER, { x, z: 46 }, { facing: Math.PI })
	layout.put('archer', PLAYER, { x: 40, z: 45 }, { facing: Math.PI })
	layout.put('archer', PLAYER, { x: 56, z: 45 }, { facing: Math.PI })
	// torches on the gate posts and the towers, lit at night; a bonfire in the yard
	let id = 1000
	for (const at of [
		{ x: 45.5, z: 41 },
		{ x: 50.5, z: 41 },
		{ x: 34, z: 40 },
		{ x: 62, z: 40 }
	]) {
		map.environment.lights!.push({
			id: id++,
			x: at.x,
			z: at.z,
			height: 2.6,
			color: [1, 0.7, 0.4],
			intensity: 1.6,
			range: 9,
			when: 'night',
			flicker: 0.3
		})
		map.environment.fx!.push({ id: id++, fx: 'torch', x: at.x, z: at.z, height: 2.2, when: 'night' })
	}
	map.environment.fx!.push({ id: id++, fx: 'campfire', x: 48, z: 52, name: 'bonfire' })
	map.environment.lights!.push({
		id: id++,
		x: 48,
		z: 52,
		height: 1.5,
		color: [1, 0.6, 0.3],
		intensity: 2,
		range: 12,
		when: 'night',
		flicker: 0.4,
		name: 'bonfire'
	})
	// the war camp: where the waves come out, facing the fort, with a few standing guard
	layout.point('warcamp', warcamp, Math.PI)
	layout.put('raider', ENEMY, { x: 44, z: 10 }, { facing: Math.PI })
	layout.put('raider', ENEMY, { x: 52, z: 10 }, { facing: Math.PI })
	layout.doodad('village/bonfire.glb', { x: 48, z: 8 }, { scale: [2, 2, 2] })
	layout.keepClear(hall, 16)
	layout.keepClear(warcamp, 10)
	layout.keepClear({ x: 48, z: 42 }, 16)
	// the woods either side of the road, and behind the fort
	layout.forest((x, z) => (z < 44 && (x < 30 || x > 66)) || z > 80 || x < 8 || x > 88, 0.55)
	// a meadow behind the fort, as far back as the woods
	layout.grass((x, z) => z > 64 && z < 82 && x > 8 && x < 88, 1)
	return map
}

/** Mission three: the pass up to Varga's hold */
function pass(): GameMap {
	const layout = new Layout('The Pass', 64, 64, 37)
	const { map } = layout
	map.description = 'Up the pass to Varga’s hold, Aldric as he came out of the siege. Do not lose him.'
	map.environment = {
		clouds: { cover: 0.5, speed: 0.9 },
		light: { sunAround: 200, sunUp: 30 },
		fog: { start: 50, end: 160, color: [0.7, 0.72, 0.78] }
	}
	const start = { x: 10, z: 54 }
	const hold = { x: 46, z: 20 }
	layout.sides(start, hold, 'Varga')
	map.players[0].resources = { gold: 400 }
	map.players[1].resources = { gold: 0 }
	// the road up the pass, past the trader, to the hold's gate
	const gate = { x: 32, z: 32 }
	layout.road([start, { x: 18, z: 48 }, gate, { x: 40, z: 26 }, hold], 3, 'dirt')
	// Aldric (the campaign puts the carried one here), two footmen, and the trader by the road
	layout.put('knight', PLAYER, start, { name: 'hero', facing: Math.PI / 2 })
	layout.put('footman', PLAYER, { x: 8, z: 52 }, { facing: Math.PI / 2 })
	layout.put('footman', PLAYER, { x: 8, z: 56 }, { facing: Math.PI / 2 })
	layout.put('trader', MAP_NEUTRAL, { x: 20, z: 44 }, { name: 'trader', facing: Math.PI * 1.5 })
	// the hold's gate, where the talk is, and the hold: Varga and his guard
	layout.region('gate', gate, 5)
	layout.doodad('rts/castle_gate.glb', { x: 36, z: 29 }, { yaw: 0.78, scale: [0.6, 1, 1] })
	layout.point('hold', hold)
	layout.region('yard', hold, 10)
	layout.put('warlord', ENEMY, hold, { name: 'warlord', facing: Math.PI * 1.25 })
	layout.put('raider', ENEMY, { x: 43, z: 23 }, { name: 'guard1', facing: Math.PI * 1.25 })
	layout.put('raider', ENEMY, { x: 49, z: 23 }, { name: 'guard2', facing: Math.PI * 1.25 })
	layout.put('warlock', ENEMY, { x: 46, z: 16 }, { name: 'guard3', facing: Math.PI * 1.25 })
	layout.put('brute', ENEMY, { x: 40, z: 22 }, { facing: Math.PI * 1.25 })
	layout.doodad('village/bonfire.glb', { x: 46, z: 24 }, { scale: [2, 2, 2] })
	// the cells, off to the side, with the prisoners and a gnoll camp at the door
	const cells = { x: 54, z: 40 }
	layout.region('cells', cells, 4)
	for (const [i, at] of [
		{ x: 53, z: 39 },
		{ x: 55, z: 39 },
		{ x: 54, z: 41.5 }
	].entries())
		layout.put('prisoner', MAP_NEUTRAL, at, { name: `prisoner${i + 1}` })
	layout.doodad('dungeon/wall_modular.glb', { x: 54, z: 36.5 }, { scale: [1.5, 1.5, 1.5] })
	layout.camp({ x: 50, z: 36 }, ['gnoll', 'gnoll'], 'cell guard')
	layout.camp({ x: 24, z: 30 }, ['gnoll', 'gnoll'])
	// where the guards walk off to when the player chooses the duel
	layout.point('back', { x: 54, z: 10 })
	layout.keepClear(hold, 12)
	layout.keepClear(start, 8)
	// rock up the sides of the pass, and woods below
	for (let z = 0; z < 64; z++) for (let x = 0; x < 64; x++) if (x + (64 - z) > 100 || 64 - x + (64 - z) > 100) map.tiles[z * 64 + x] = tile('rock')
	layout.forest((x, z) => z > 40 && x > 24 && !(Math.abs(x - 54) < 8 && Math.abs(z - 40) < 8), 0.5)
	layout.forest((x, z) => x < 6 || z > 60, 0.5)
	// a meadow at the foot of the pass, where the road starts up
	layout.grass((x, z) => x < 26 && z > 36 && x + (64 - z) < 40, 1)
	return map
}

/** Writes the campaign's maps, each to its file with its names file beside it */
async function main(): Promise<void> {
	const folder = fileURLToPath(new URL('../starters/campaign/src/maps/', import.meta.url))
	await mkdir(folder, { recursive: true })
	for (const [file, map] of [
		['homestead', homestead()],
		['fort', fort()],
		['pass', pass()]
	] as const) {
		await writeFile(`${folder}${file}.vgmap.json`, mapText(map))
		await writeFile(`${folder}${file}.names.ts`, mapNamesSource(file, map))
		console.log(`${file}: ${map.objects.length} things, ${map.camps.length} camps, ${map.doodads.length} doodads, ${map.regions.length} regions`)
	}
}

await main()
