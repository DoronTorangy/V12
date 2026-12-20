import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createRegistry,
	createWorldFromMap,
	dist,
	type GameMap,
	type Rules,
	MAP_CREEPS,
	MAP_FORMAT,
	MAP_NEUTRAL,
	mapTerrain,
	migrateMap,
	parseMap,
	Rng,
	serializeMap,
	type Vec2,
	WATER_DEEP,
	type World,
	campsOf
} from '@v12-engine/engine'
import { type BrushOptions, type BrushTool, MapEditor } from '#editor/editor/MapEditor'
import { order, run } from '@v12-engine/engine/testing'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles and something that flies: maps of it are what this edits */
const fixture: Rules = (() => {
	const game = editedGame()
	const soldier = game.units.find((def) => def.id === 'soldier')!
	return { ...game, units: [...game.units, { ...soldier, id: 'flyer', name: 'Flyer', flying: true }] }
})()

const registry = createRegistry(fixture)
const brush: BrushOptions = { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }

/** One stroke of a brush along a line of points */
function stroke(editor: MapEditor, tool: BrushTool, points: Vec2[], options: Partial<BrushOptions> = {}): void {
	editor.brushes.beginStroke(tool, points[0], { ...brush, ...options })
	for (const point of points.slice(1)) editor.brushes.continueStroke(point, 1 / 30)
	editor.brushes.endStroke()
}

/** Points every unit along a line */
const line = (from: Vec2, to: Vec2): Vec2[] => {
	const steps = Math.ceil(dist(from, to))
	return Array.from({ length: steps + 1 }, (_, i) => ({ x: from.x + ((to.x - from.x) * i) / steps, z: from.z + ((to.z - from.z) * i) / steps }))
}

/** Whether a unit on foot can get from one point to the other */
function reachable(world: World, from: Vec2, to: Vec2): boolean {
	const path = world.nav.findPath(from, to)
	return !!path && dist(path[path.length - 1], to) < 1
}

const editorFor = (map: GameMap = createMap({ width: 48, depth: 48 })) => new MapEditor(map, registry, undefined, { ids: 'inRow' })

describe('maps', () => {
	it('are flat grass to begin with', () => {
		const terrain = mapTerrain(createMap({ width: 32, depth: 24 }))
		expect(terrain.width).toBe(32)
		expect(terrain.heightAt(10, 10)).toBe(1)
		expect(terrain.levelAt(10, 10)).toBe(0)
	})

	it('are written to a file and read back the same', () => {
		const editor = editorFor()
		stroke(editor, 'raise', [{ x: 10, z: 10 }])
		stroke(editor, 'cliffUp', [{ x: 30, z: 30 }], { radius: 5 })
		stroke(editor, 'deepWater', [{ x: 5, z: 40 }])
		editor.objects.place('mine', MAP_NEUTRAL, { x: 20, z: 20 })
		editor.objects.addCamp({ x: 40, z: 10 }, ['creep', 'creep'])
		editor.players.setStart(1, { x: 12, z: 12 })
		const file = JSON.parse(JSON.stringify(serializeMap(editor.map)))
		const read = parseMap(file)
		expect(read.ground).toEqual(editor.map.ground)
		expect(read.levels).toEqual(editor.map.levels)
		expect(read.water).toEqual(editor.map.water)
		expect(read.objects).toEqual(editor.map.objects)
		expect(read.camps).toEqual(editor.map.camps)
		expect(read.players).toEqual(editor.map.players)
		expect(() => parseMap({ format: 99 })).toThrow(/format/)
		expect(() => parseMap({ ...file, levels: 'AAAA' })).toThrow(/levels/)
	})
})

/** A map file kept from when its format was the newest: `tests/maps/format-<n>.vgmap.json` */
const fileOfFormat = (format: number) => JSON.parse(readFileSync(new URL(`./maps/format-${format}.vgmap.json`, import.meta.url), 'utf8'))

describe('map files', () => {
	it('of every format there has been are still read', () => {
		// a new format comes with a file of the one before, kept here
		for (let format = 1; format <= MAP_FORMAT; format++) {
			const file = fileOfFormat(format)
			expect(file.format).toBe(format)
			const map = parseMap(file)
			expect(map).toMatchObject({ name: `Format ${format}`, width: 24, depth: 24, data: {} })
			expect(map.objects.map((object) => object.type)).toEqual(['goldmine', 'tree', 'footman'])
			expect(map.camps[0].units).toEqual(['gnoll', 'troll'])
			expect(map.players[0].start).toEqual({ x: 6, z: 12 })
		}
		// the newest is written back as it was read: nothing added, nothing lost
		const newest = fileOfFormat(MAP_FORMAT)
		expect(JSON.parse(JSON.stringify(serializeMap(parseMap(newest))))).toEqual(newest)
	})

	it('are brought up to date a format at a time', () => {
		const steps = {
			1: (file: Record<string, unknown>) => ({ ...file, title: file.name, name: undefined }),
			2: (file: Record<string, unknown>) => ({ ...file, title: `${String(file.title)}!` })
		}
		expect(migrateMap({ format: 1, name: 'Old' }, 3, steps)).toMatchObject({ format: 3, title: 'Old!' })
		expect(migrateMap({ format: 2, title: 'Newer' }, 3, steps)).toMatchObject({ format: 3, title: 'Newer!' })
		expect(migrateMap({ format: 3, title: 'Newest' }, 3, steps)).toEqual({ format: 3, title: 'Newest' })
		// a file from a newer editor says so, and is not guessed at
		expect(() => migrateMap({ format: 4 }, 3, steps)).toThrow(/newer/)
		expect(() => migrateMap({ format: 1 }, 3, { 2: steps[2] })).toThrow(/no way from format 1/)
		expect(() => migrateMap({ format: 'one' })).toThrow(/format/)
		expect(() => migrateMap({ format: 0 })).toThrow(/format/)
		expect(() => migrateMap('a map')).toThrow(/not a map/)
	})

	it('keep what the reader does not know, and write it back', () => {
		const file = fileOfFormat(MAP_FORMAT)
		file.weather = { rain: 0.4 }
		file.objects[0].lift = 2
		file.players[0].race = 'orc'
		file.camps[0].respawn = 60
		const editor = editorFor(parseMap(file))
		expect(editor.map.extra).toEqual({ weather: { rain: 0.4 } })
		// through editing and undoing as well
		editor.objects.place('soldier', 1, { x: 15, z: 15 })
		editor.undo()
		const written = JSON.parse(JSON.stringify(serializeMap(editor.map)))
		expect(written).toEqual(file)
		// what it does know is never taken from there
		expect(serializeMap({ ...editor.map, extra: { name: 'Not this', format: 99 } })).toMatchObject({
			name: `Format ${MAP_FORMAT}`,
			format: MAP_FORMAT
		})
	})

	it("carry the game's own data, which is plain", () => {
		const editor = editorFor()
		editor.info.setData('waves', [{ of: 'skeleton', count: 12 }])
		editor.info.setData('difficulty', 'hard')
		editor.info.setData('difficulty', undefined)
		expect(editor.map.data).toEqual({ waves: [{ of: 'skeleton', count: 12 }] })
		const read = parseMap(JSON.parse(JSON.stringify(serializeMap(editor.map))))
		expect(read.data).toEqual(editor.map.data)
		// what is kept is a copy, and so is what undo brings back
		const waves = [{ of: 'skeleton', count: 20 }]
		editor.info.setData('waves', waves)
		waves[0].count = 99
		expect(editor.map.data).toEqual({ waves: [{ of: 'skeleton', count: 20 }] })
		editor.undo()
		expect(editor.map.data).toEqual({ waves: [{ of: 'skeleton', count: 12 }] })
		// what a file cannot hold is refused where it is given, by name
		expect(() => editor.info.setData('seen', new Set([1]))).toThrow(/data\.seen is a Set/)
		expect(() => serializeMap({ ...editor.map, data: { at: { spot: new Map() } } })).toThrow(/data\.at\.spot is a Map/)
		// a map with none says nothing about it in its file
		expect(serializeMap(createMap({ width: 16, depth: 16 }))).not.toHaveProperty('data')
	})

	it('say which game they are for, and make no world for another', async () => {
		const map = createMap({ width: 32, depth: 32, game: 'td' })
		const read = parseMap(JSON.parse(JSON.stringify(serializeMap(map))))
		expect(read.game).toBe('td')
		await expect(createWorldFromMap({ map: read, rules: fixture })).rejects.toThrow(/a map for the game "td", not for "fixture"/)
		// one that does not say is anyone's
		const anyones = createMap({ width: 32, depth: 32 })
		expect(serializeMap(anyones)).not.toHaveProperty('game')
		await expect(createWorldFromMap({ map: anyones, rules: fixture })).resolves.toBeDefined()
		await expect(createWorldFromMap({ map: createMap({ width: 32, depth: 32, game: 'fixture' }), rules: fixture })).resolves.toBeDefined()
	})

	it('keep what is of a type the game does not have, which no world is given', async () => {
		const editor = editorFor()
		editor.objects.place('soldier', 1, { x: 10, z: 10 })
		editor.objects.addCamp({ x: 30, z: 30 }, ['creep'])
		expect(editor.info.strangers()).toEqual({ types: [], objects: [], camps: [] })
		// as a file would have them after a unit was renamed in the code
		const file = JSON.parse(JSON.stringify(serializeMap(editor.map)))
		file.objects.push({ id: 7, type: 'dragon', owner: 1, x: 20, z: 20, facing: 0, scale: 1 })
		file.camps.push({ id: 5, x: 40, z: 40, units: ['creep', 'wyrm', 'wyrm'] })
		const read = editorFor(parseMap(file))
		const strangers = read.info.strangers()
		expect(strangers.types).toEqual(['dragon', 'wyrm'])
		expect(strangers.objects.map((object) => object.id)).toEqual([7])
		expect(strangers.camps.map((camp) => camp.id)).toEqual([5])
		// it has no size to check a spot with: it stays where it is, and the next id is past it
		expect(read.objects.moveObjects([{ id: 7, x: 22, z: 22 }])).toBe(false)
		expect(read.objects.spots('dragon').step).toBe(0.5)
		expect(read.objects.place('soldier', 1, { x: 12, z: 12 })!.id).toBe(8)
		// the file still has them, the game does not
		expect(serializeMap(read.map).objects).toContainEqual(expect.objectContaining({ type: 'dragon' }))
		const world = await createWorldFromMap({ map: read.map, rules: fixture, seed: 1 })
		const count = (type: string) => [...world.entities.values()].filter((entity) => entity.def.id === type).length
		expect(count('soldier')).toBe(2)
		// the camp is there with the one creep the game knows
		expect(campsOf(world)).toHaveLength(2)
		expect(count('creep')).toBe(2)
		read.objects.removeObjects([7])
		expect(read.info.strangers().objects).toEqual([])
	})
})

describe('the ground of a map', () => {
	it('rises and falls under the brush, the most in the middle', () => {
		const editor = editorFor()
		const before = editor.terrain.heightAt(20, 20)
		stroke(editor, 'raise', Array(30).fill({ x: 20, z: 20 }))
		expect(editor.terrain.heightAt(20, 20)).toBeGreaterThan(before + 2)
		expect(editor.terrain.heightAt(21.5, 20)).toBeLessThan(editor.terrain.heightAt(20, 20))
		expect(editor.terrain.heightAt(30, 30)).toBe(before)
		stroke(editor, 'flatten', [{ x: 30, z: 30 }, ...Array(60).fill({ x: 20, z: 20 })], { strength: 10 })
		expect(editor.terrain.heightAt(20, 20)).toBeCloseTo(before, 1)
	})

	it('has cliffs where the level changes, and ramps to walk up', async () => {
		const editor = editorFor()
		stroke(editor, 'cliffUp', [{ x: 24, z: 24 }], { radius: 8 })
		const { terrain } = editor
		expect(terrain.levelAt(24, 24)).toBe(1)
		expect(terrain.heightAt(24, 24) - terrain.heightAt(24, 10)).toBeCloseTo(3)
		let world = await createWorldFromMap({ map: editor.map, rules: fixture })
		expect(reachable(world, { x: 24, z: 8 }, { x: 24, z: 24 })).toBe(false)

		// a ramp across the edge on the south side
		stroke(editor, 'ramp', line({ x: 24, z: 12 }, { x: 24, z: 20 }), { radius: 2 })
		const middle = terrain.heightAt(24, 16)
		expect(middle).toBeGreaterThan(terrain.heightAt(24, 8) + 0.5)
		expect(middle).toBeLessThan(terrain.heightAt(24, 24) - 0.5)
		world = await createWorldFromMap({ map: editor.map, rules: fixture })
		expect(reachable(world, { x: 24, z: 8 }, { x: 24, z: 24 })).toBe(true)
		// the rules know which part of the ramp is up and which is down
		expect(world.terrain.levelAt(24, 13)).toBe(0)
		expect(world.terrain.levelAt(24, 19)).toBe(1)
	})

	it('has rivers nothing on foot crosses, and shallows everyone wades through', async () => {
		const editor = editorFor()
		stroke(editor, 'deepWater', line({ x: 24, z: 0 }, { x: 24, z: 48 }), { radius: 2 })
		let world = await createWorldFromMap({ map: editor.map, rules: fixture })
		expect(reachable(world, { x: 10, z: 24 }, { x: 38, z: 24 })).toBe(false)
		// nothing is built in the water
		expect(world.grid.isBuildable(24, 24)).toBe(false)

		// a ford
		stroke(editor, 'shallowWater', line({ x: 20, z: 24 }, { x: 28, z: 24 }), { radius: 2 })
		world = await createWorldFromMap({ map: editor.map, rules: fixture })
		expect(reachable(world, { x: 10, z: 24 }, { x: 38, z: 24 })).toBe(true)
		const soldier = world.spawn('soldier', 1, { x: 10, z: 24 })
		order(world, [soldier], { type: 'move', point: { x: 38, z: 24 } })
		run(world, 20, () => world.tick > 2 && soldier.orders.length === 0)
		expect(dist(soldier.pos, { x: 38, z: 24 })).toBeLessThan(1)
		expect(world.grid.isBuildable(24, 24)).toBe(false)
	})

	it('keeps water at the foot of a cliff', () => {
		const editor = editorFor()
		stroke(editor, 'cliffUp', [{ x: 30, z: 24 }], { radius: 6 })
		stroke(editor, 'deepWater', line({ x: 22, z: 10 }, { x: 22, z: 40 }), { radius: 2 })
		const { terrain } = editor
		const { vertsX, waterHeights, water, width } = terrain
		// every corner of every wet cell is at the height of the water below
		for (let c = 0; c < water.length; c++) {
			if (!water[c]) continue
			const v = Math.floor(c / width) * vertsX + (c % width)
			for (const corner of [v, v + 1, v + vertsX, v + vertsX + 1]) expect(waterHeights[corner]).toBeLessThan(1)
		}
	})

	it('is painted without gaps, however fast the brush moves', () => {
		const editor = editorFor()
		stroke(
			editor,
			'paint',
			[
				{ x: 5, z: 10 },
				{ x: 40, z: 10 }
			],
			{ radius: 1, tile: 4 }
		)
		for (let x = 5; x < 40; x++) expect(editor.map.tiles[10 * 48 + x]).toBe(4)
	})

	it('is painted, which changes nothing but the look', () => {
		const editor = editorFor()
		stroke(editor, 'paint', [{ x: 10, z: 10 }], { tile: 2 })
		expect(editor.terrain.tiles[10 * 48 + 10]).toBe(2)
		expect(editor.terrain.heightAt(10, 10)).toBe(1)
	})
})

describe('the map editor', () => {
	it('puts things where they fit, structures on whole cells', () => {
		const editor = editorFor()
		const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 20.3, z: 20.8 })!
		expect(mine).toMatchObject({ x: 20, z: 21 })
		expect(editor.objects.place('supply', 1, { x: 21, z: 21 })).toBeNull()
		expect(editor.objects.whyNot('supply', { x: 21, z: 21 })).toMatch(/in the way/)
		// units may stand anywhere they could walk
		expect(editor.objects.place('soldier', 1, { x: 21, z: 21 })).not.toBeNull()
		stroke(editor, 'deepWater', [{ x: 40, z: 40 }])
		expect(editor.objects.place('soldier', 1, { x: 40, z: 40 })).toBeNull()
		expect(editor.objects.place('flyer', 1, { x: 40, z: 40 })).not.toBeNull()
		expect(editor.objects.place('supply', 1, { x: 40, z: 40 })).toBeNull()
	})

	it('moves several things at once, or none of them', () => {
		const editor = editorFor()
		const a = editor.objects.place('supply', 1, { x: 10, z: 10 })!
		const b = editor.objects.place('supply', 1, { x: 14, z: 10 })!
		editor.objects.place('mine', MAP_NEUTRAL, { x: 30, z: 10 })
		expect(
			editor.objects.moveObjects([
				{ id: a.id, x: 12, z: 20 },
				{ id: b.id, x: 16, z: 20 }
			])
		).toBe(true)
		expect(editor.objects.object(a.id)).toMatchObject({ x: 12, z: 20 })
		// b would land on the mine
		expect(
			editor.objects.moveObjects([
				{ id: a.id, x: 25, z: 10 },
				{ id: b.id, x: 30, z: 10 }
			])
		).toBe(false)
		expect(editor.objects.object(a.id)).toMatchObject({ x: 12, z: 20 })
		// nor on each other
		expect(
			editor.objects.moveObjects([
				{ id: a.id, x: 12, z: 30 },
				{ id: b.id, x: 13, z: 30 }
			])
		).toBe(false)
	})

	it('steps a structure a cell at a time, back as well as forth', () => {
		const editor = editorFor()
		// three cells wide, so its middle is on a half; and four wide, on a whole
		for (const type of ['barracks', 'hall']) {
			const placed = editor.objects.place(type, 1, { x: 20, z: type === 'barracks' ? 10 : 30 })!
			const { x, z } = placed
			const spots = editor.objects.spots(type)
			expect(spots.step).toBe(1)
			// where it stands is one of its spots
			expect((x - spots.x[0]) % spots.step).toBe(0)
			expect(editor.objects.moveObjects([{ id: placed.id, x: x - spots.step, z }])).toBe(true)
			expect(placed).toMatchObject({ x: x - 1, z })
			expect(editor.objects.moveObjects([{ id: placed.id, x: x + spots.step, z }])).toBe(true)
			expect(placed).toMatchObject({ x: x + 1, z })
			// half a cell is not a step for it: half a cell back from a spot is that spot again
			editor.objects.moveObjects([{ id: placed.id, x, z }])
			editor.objects.moveObjects([{ id: placed.id, x: x - 0.5, z }])
			expect(placed.x).toBe(x)
			// the first and the last spot are on the map, the one after is not
			expect(editor.objects.whyNot(type, { x: spots.x[0], z: spots.z[0] }, new Set([placed.id]))).toBeNull()
			expect(editor.objects.whyNot(type, { x: spots.x[1], z: spots.z[1] }, new Set([placed.id]))).toBeNull()
			expect(editor.objects.whyNot(type, { x: spots.x[1] + spots.step, z: spots.z[1] })).toMatch(/Off the map/)
		}
		// units stand anywhere
		expect(editor.objects.spots('soldier')).toMatchObject({ step: 0.5, x: [0.5, 47.5] })
	})

	it('turns and resizes', () => {
		const editor = editorFor()
		const supply = editor.objects.place('supply', 1, { x: 10, z: 10 })!
		editor.objects.transform([supply.id], { turn: Math.PI / 2, scale: 1.5 })
		expect(supply.facing).toBeCloseTo(Math.PI / 2)
		expect(supply.scale).toBe(1.5)
		editor.objects.transform([supply.id], { scale: 100 })
		expect(supply.scale).toBe(4)
	})

	it('turns and resizes several things around a point, as the handles on a selection do', () => {
		const editor = editorFor()
		const a = editor.objects.place('soldier', 1, { x: 18, z: 20 })!
		const b = editor.objects.place('soldier', 1, { x: 22, z: 20 }, Math.PI / 2)!
		const from = [a, b].map((object) => ({ ...object }))
		const pivot = { x: 20, z: 20 }
		// a quarter turn: what was to the left of the middle is ahead of it now, and each has turned as much
		editor.objects.transformAround(from, pivot, { turn: Math.PI / 2 })
		expect(a).toMatchObject({ x: 20, z: 22 })
		expect(b).toMatchObject({ x: 20, z: 18 })
		expect(a.facing).toBeCloseTo(Math.PI / 2)
		expect(b.facing).toBeCloseTo(Math.PI)
		// asked again from how they were, as a drag does: where that turn puts them, not on top of the last
		editor.objects.transformAround(from, pivot, { turn: Math.PI })
		expect(a).toMatchObject({ x: 22, z: 20 })
		expect(b).toMatchObject({ x: 18, z: 20 })
		expect(b.facing).toBeCloseTo(Math.PI * 1.5)
		// twice as big, and twice as far from the middle. Which way they face is not its business
		editor.objects.transformAround(from, pivot, { scale: 2 })
		expect(a).toMatchObject({ x: 16, z: 20, scale: 2 })
		expect(a.facing).toBeCloseTo(Math.PI)
		expect(b).toMatchObject({ x: 24, z: 20, scale: 2 })
		expect(editor.steps.undo.slice(0, 3)).toEqual(['Resize 2 objects', 'Turn 2 objects', 'Turn 2 objects'])
		// one alone is its own middle: it stays where it is, wherever the point
		editor.objects.transformAround([{ ...a }], { x: 0, z: 0 }, { turn: 1 })
		expect(a).toMatchObject({ x: 16, z: 20 })
		expect(a.facing).toBeCloseTo(Math.PI + 1)
		// buildings that would land on each other turn where they stand
		const supply = editor.objects.place('supply', 1, { x: 30, z: 30 })!
		const mill = editor.objects.place('supply', 1, { x: 32, z: 30 })!
		editor.objects.transformAround(
			[supply, mill].map((object) => ({ ...object })),
			{ x: 31, z: 30 },
			{ scale: 0.25 }
		)
		expect([supply.x, mill.x, supply.scale, mill.scale]).toEqual([30, 32, 0.25, 0.25])
	})

	it('plants forests and clears them', () => {
		const editor = editorFor()
		stroke(editor, 'scatter', [{ x: 20, z: 20 }], { radius: 4, strength: 1 })
		const trees = editor.map.objects.filter((object) => object.type === 'tree').length
		expect(trees).toBeGreaterThan(20)
		// never two in one cell
		expect(new Set(editor.map.objects.map((object) => `${object.x},${object.z}`)).size).toBe(trees)
		stroke(editor, 'erase', [{ x: 20, z: 20 }], { radius: 10 })
		expect(editor.map.objects).toHaveLength(0)
	})

	it('plants the kinds of tree it is given, of sizes that vary as much as it is told', async () => {
		const editor = editorFor()
		stroke(editor, 'scatter', [{ x: 20, z: 20 }], { radius: 4, strength: 1, looks: ['007', '042'], variance: 0.3 })
		const trees = editor.map.objects
		expect(new Set(trees.map((tree) => tree.look))).toEqual(new Set(['007', '042']))
		expect(trees.every((tree) => tree.scale >= 0.7 && tree.scale <= 1.3)).toBe(true)
		expect(new Set(trees.map((tree) => tree.scale)).size).toBeGreaterThan(1)

		// the file keeps it, and so does the game, which goes by it for nothing but the look
		const read = parseMap(JSON.parse(JSON.stringify(serializeMap(editor.map))))
		expect(read.objects.map((tree) => tree.look)).toEqual(trees.map((tree) => tree.look))
		const world = await createWorldFromMap({ map: read, rules: fixture })
		const looks = [...world.entities.values()].filter((entity) => entity.def.id === 'tree').map((entity) => entity.look)
		expect(looks.sort()).toEqual(trees.map((tree) => tree.look).sort())
	})

	it('undoes and redoes', () => {
		const editor = editorFor()
		editor.objects.place('supply', 1, { x: 10, z: 10 })
		stroke(editor, 'cliffUp', [{ x: 30, z: 30 }])
		expect(editor.terrain.levelAt(30, 30)).toBe(1)
		expect(editor.steps).toEqual({ undo: ['Raise a cliff', 'Place Supply'], redo: [] })
		editor.undo()
		expect(editor.terrain.levelAt(30, 30)).toBe(0)
		expect(editor.map.objects).toHaveLength(1)
		editor.undo()
		expect(editor.map.objects).toHaveLength(0)
		expect(editor.steps).toEqual({ undo: [], redo: ['Place Supply', 'Raise a cliff'] })
		editor.redo()
		editor.redo()
		expect(editor.map.objects).toHaveLength(1)
		expect(editor.terrain.levelAt(30, 30)).toBe(1)
		expect(editor.canRedo).toBe(false)
		// a new change takes away what could be done again
		editor.undo()
		editor.objects.place('supply', 1, { x: 20, z: 20 })
		expect(editor.canRedo).toBe(false)
	})

	it('keeps a change that was refused out of the history', () => {
		const editor = editorFor()
		editor.objects.place('mine', MAP_NEUTRAL, { x: 20, z: 20 })
		const supply = editor.objects.place('supply', 1, { x: 10, z: 10 })!
		editor.undo()
		// neither fits: the history is as it was, with the supply still there to bring back
		expect(editor.objects.place('supply', 1, { x: 20, z: 20 })).toBeNull()
		expect(editor.objects.moveObjects([{ id: 1, x: -5, z: -5 }])).toBe(false)
		editor.objects.removeObjects([99])
		expect(editor.steps).toEqual({ undo: ['Place Mine'], redo: ['Place Supply'] })
		editor.redo()
		expect(editor.objects.object(supply.id)).toMatchObject({ x: 10, z: 10 })
	})

	it('makes one operation of a drag, and none of one that is cancelled', () => {
		const editor = editorFor()
		const a = editor.objects.place('soldier', 1, { x: 10, z: 10 })!
		const b = editor.objects.place('soldier', 1, { x: 12, z: 10 })!
		const drag = (by: number) =>
			editor.objects.moveObjects([
				{ id: a.id, x: 10 + by, z: 10 },
				{ id: b.id, x: 12 + by, z: 10 }
			])
		editor.begin('Move')
		for (let by = 1; by <= 5; by++) drag(by)
		expect(editor.commit('Move 2 objects')?.name).toBe('Move 2 objects')
		expect(editor.steps.undo).toEqual(['Move 2 objects', 'Place Soldier', 'Place Soldier'])
		expect(editor.objects.object(a.id)!.x).toBe(15)
		editor.undo()
		expect([editor.objects.object(a.id)!.x, editor.objects.object(b.id)!.x]).toEqual([10, 12])
		editor.redo()
		// cancelled: back where it began, and nothing to undo or lost to redo
		editor.undo()
		editor.begin('Move')
		drag(3)
		editor.cancel()
		expect([editor.objects.object(a.id)!.x, editor.objects.object(b.id)!.x]).toEqual([10, 12])
		expect(editor.steps).toEqual({ undo: ['Place Soldier', 'Place Soldier'], redo: ['Move 2 objects'] })
		// dragged back to where it began: nothing happened
		editor.begin('Move')
		drag(3)
		drag(0)
		expect(editor.commit()).toBeNull()
		expect(editor.steps.redo).toEqual(['Move 2 objects'])
	})

	it('makes one operation of several changes, under one name', () => {
		const editor = editorFor()
		const supply = editor.objects.place('supply', 1, { x: 10, z: 10 })!
		const camp = editor.objects.addCamp({ x: 30, z: 30 }, ['creep'])!
		editor.run('Delete 1 object and 1 camp', () => {
			editor.objects.removeObjects([supply.id])
			editor.objects.removeCamps([camp.id])
		})
		expect(editor.steps.undo[0]).toBe('Delete 1 object and 1 camp')
		expect(editor.steps.undo).toHaveLength(3)
		editor.undo()
		expect(editor.map.objects).toHaveLength(1)
		expect(editor.map.camps).toHaveLength(1)
		// one that throws leaves the map as it was
		expect(() =>
			editor.run('Break', () => {
				editor.objects.removeObjects([supply.id])
				throw new Error('no')
			})
		).toThrow('no')
		expect(editor.map.objects).toHaveLength(1)
		expect(editor.steps.undo).toHaveLength(2)
	})

	it('takes back a stroke that is still being made', () => {
		const editor = editorFor()
		editor.brushes.beginStroke('raise', { x: 20, z: 20 }, brush)
		editor.brushes.continueStroke({ x: 21, z: 20 }, 1 / 30)
		expect(editor.terrain.heightAt(20, 20)).toBeGreaterThan(1)
		editor.undo()
		expect(editor.brushes.stroking).toBe(false)
		expect(editor.terrain.heightAt(20, 20)).toBe(1)
		expect(editor.steps).toEqual({ undo: [], redo: [] })
		// cancelled, the same: the brushes' stroke is let go of with the change
		editor.brushes.beginStroke('raise', { x: 20, z: 20 }, brush)
		editor.cancel()
		expect(editor.brushes.stroking).toBe(false)
		expect(editor.terrain.heightAt(20, 20)).toBe(1)
	})

	it('keeps of an operation only what it changed', () => {
		const editor = editorFor(createMap({ width: 128, depth: 128 }))
		stroke(editor, 'raise', [{ x: 40, z: 60 }], { radius: 3 })
		stroke(editor, 'paint', [{ x: 100, z: 20 }], { radius: 2, tile: 4 })
		editor.undo()
		const raise = editor.undo()!
		// a patch of the ground the size of the brush, not the 129 by 129 corners of the map
		expect(raise.layers).toHaveLength(1)
		expect(raise.layers[0]).toMatchObject({ layer: 'ground', x: 38, z: 58, width: 5, depth: 5 })
		expect(raise.layers[0].before).toHaveLength(25)
		expect(raise.area).toEqual({ x: 37, z: 57, width: 6, depth: 6 })
		expect(raise.items).toEqual({})
		const paint = editor.redo() && editor.redo()!
		expect(paint).toMatchObject({ name: 'Paint the ground', area: { x: 98, z: 18, width: 4, depth: 4 } })
		// moving one object of many keeps that one
		for (let i = 0; i < 20; i++) editor.objects.place('soldier', 1, { x: 10 + i, z: 100 })
		editor.objects.moveObjects([{ id: 5, x: 50, z: 50 }])
		const move = editor.undo()!
		expect(move.items).toEqual({
			objects: [{ id: 5, before: expect.objectContaining({ x: 14, z: 100 }), after: expect.objectContaining({ x: 50, z: 50 }) }]
		})
		expect(move.area).toBeUndefined()
	})

	it('comes back to exactly what it was, whatever was done', () => {
		const rng = new Rng(7)
		const pick = <T>(list: readonly T[]): T => list[Math.floor(rng.next() * list.length)]
		const spot = () => ({ x: 4 + rng.next() * 40, z: 4 + rng.next() * 40 })
		const editor = editorFor()
		// its scatter brush too, which takes its chances from the clock otherwise: how many of the changes come to anything
		// depends on where the trees fall
		editor.seed(7)
		// and a value of the game's own outside the map, set by steps of its own (editor-panels E1): part of the state too
		const own = { value: 0 }
		const setOwn = (to: number, merge?: string) => {
			const was = own.value
			editor.step({ name: `Own ${to}`, do: () => (own.value = to), undo: () => (own.value = was), merge })
		}
		const file = () => JSON.stringify([serializeMap(editor.map), own.value])
		const ids = () => editor.map.objects.map((object) => object.id)
		const some = () => ids().filter(() => rng.next() < 0.3)
		const changes: (() => void)[] = [
			() => editor.objects.place(pick(['supply', 'soldier', 'tree', 'mine', 'barracks']), pick([0, 1, 2]), spot(), rng.next() * 6),
			() => stroke(editor, pick(['raise', 'lower', 'smooth', 'flatten', 'cliffUp', 'cliffDown', 'ramp', 'unramp']), [spot(), spot()]),
			() => stroke(editor, pick(['deepWater', 'shallowWater', 'dry', 'paint']), [spot()], { tile: 1 + Math.floor(rng.next() * 6) }),
			() => stroke(editor, 'scatter', [spot()], { strength: 0.5, variance: 0.3 }),
			() => stroke(editor, 'erase', [spot()], { radius: 2 }),
			() => editor.objects.moveObjects(some().map((id) => ({ id, ...spot() }))),
			() => editor.objects.transform(some(), { turn: rng.next(), scale: 0.5 + rng.next() }),
			() => editor.objects.setOwner(some(), pick([0, 1, 2])),
			() => editor.objects.removeObjects(some().slice(0, 2)),
			() => editor.objects.addCamp(spot(), ['creep', 'creep']),
			() => editor.map.camps.length && editor.objects.moveCamp(pick(editor.map.camps).id, spot()),
			() => editor.map.camps.length && editor.objects.setCampUnits(pick(editor.map.camps).id, ['creep']),
			() => editor.objects.removeCamps(editor.map.camps.slice(0, 1).map((camp) => camp.id)),
			() => editor.players.setStart(pick(editor.map.players).id, rng.next() < 0.8 ? spot() : undefined),
			() => editor.players.addPlayer(),
			() => editor.players.removePlayer(pick(editor.map.players).id),
			() =>
				editor.players.updatePlayer(pick(editor.map.players).id, { name: `P${Math.floor(rng.next() * 100)}`, team: 1 + Math.floor(rng.next() * 3) }),
			() => editor.info.describe({ name: `Map ${Math.floor(rng.next() * 100)}` }),
			() => editor.info.setData(pick(['a', 'b']), rng.next() < 0.7 ? { n: rng.next() } : undefined),
			() => ids().length && editor.names.setName({ object: pick(ids()) }, rng.next() < 0.7 ? `name-${Math.floor(rng.next() * 6)}` : undefined),
			() => editor.map.camps.length && editor.names.setName({ camp: pick(editor.map.camps).id }, `name-${Math.floor(rng.next() * 6)}`),
			() => editor.batch.duplicate(some().slice(0, 2)),
			() =>
				editor.markers.addRegion(
					rng.next() < 0.5
						? { kind: 'rect', ...spot(), width: 2 + rng.next() * 8, depth: 2 + rng.next() * 8 }
						: { kind: 'circle', ...spot(), radius: 1 + rng.next() * 4 }
				),
			() =>
				editor.map.regions.length &&
				editor.markers.setRegionShape(pick(editor.map.regions).id, { kind: 'circle', ...spot(), radius: 1 + rng.next() * 4 }),
			() => editor.map.regions.length && editor.markers.setRegionColor(pick(editor.map.regions).id, [rng.next(), rng.next(), rng.next()]),
			() => editor.map.regions.length && editor.names.setName({ region: pick(editor.map.regions).id }, `name-${Math.floor(rng.next() * 6)}`),
			() => editor.markers.removeRegions(editor.map.regions.filter(() => rng.next() < 0.3).map((region) => region.id)),
			() =>
				editor.run('Several', () => {
					editor.objects.place('soldier', 1, spot())
					editor.objects.removeObjects(some())
					editor.info.describe({ description: `${rng.next()}` })
				}),
			() => setOwn(Math.floor(rng.next() * 10)),
			() => setOwn(Math.floor(rng.next() * 10), 'drag'),
			() =>
				editor.run('Both', () => {
					setOwn(Math.floor(rng.next() * 10))
					editor.objects.place('tree', 0, spot())
				})
		]
		// the map after each step of the history, the first being the empty map
		const states = [file()]
		for (let i = 0; i < 150; i++) {
			const steps = editor.steps.undo.length
			const last = editor.steps.undo[0]
			pick(changes)()
			if (editor.steps.undo.length > steps) states.push(file())
			// a step of the game's own folded into the one before (the same merge key): the last state is what it is now
			else if (editor.steps.undo.length === steps && steps && editor.steps.undo[0] !== last) states[states.length - 1] = file()
			// what did not change the map is no step
			else expect(file()).toBe(states[states.length - 1])
		}
		expect(states.length).toBeGreaterThan(100)
		for (let i = states.length - 2; i >= 0; i--) {
			editor.undo()
			expect(file()).toBe(states[i])
		}
		expect(editor.canUndo).toBe(false)
		// the terrain follows: as if it had been made from the map now
		expect(editor.terrain.heights).toEqual(mapTerrain(editor.map).heights)
		for (let i = 1; i < states.length; i++) {
			editor.redo()
			expect(file()).toBe(states[i])
		}
		expect(editor.terrain.heights).toEqual(mapTerrain(editor.map).heights)
	})

	it('takes a player off the map with everything of theirs', () => {
		const editor = editorFor()
		editor.players.addPlayer()
		editor.objects.place('supply', 3, { x: 10, z: 10 })
		editor.objects.place('supply', 1, { x: 20, z: 10 })
		editor.players.removePlayer(3)
		expect(editor.map.players.map((player) => player.id)).toEqual([1, 2])
		expect(editor.map.objects.map((object) => object.owner)).toEqual([1])
		// and back with it
		editor.undo()
		expect(editor.map.players.map((player) => player.id)).toEqual([1, 2, 3])
		expect(editor.map.objects.map((object) => object.owner)).toEqual([3, 1])
	})
})

describe('a game on a map', () => {
	it('has what the map places, camps of creeps, and a base for whoever starts with nothing', async () => {
		const editor = editorFor(createMap({ width: 64, depth: 64 }))
		editor.objects.place('mine', MAP_NEUTRAL, { x: 10, z: 20 })
		editor.objects.place('tree', MAP_NEUTRAL, { x: 40, z: 40 })
		const supply = editor.objects.place('supply', 2, { x: 50, z: 50 })!
		editor.objects.transform([supply.id], { facing: 1, scale: 2 })
		editor.objects.addCamp({ x: 32, z: 10 }, ['creep', 'creep'])
		editor.players.setStart(1, { x: 20, z: 20 })
		editor.players.setStart(2, { x: 44, z: 44 })
		const world = await createWorldFromMap({ map: editor.map, rules: fixture })
		const of = (owner: number) => [...world.entities.values()].filter((entity) => entity.owner === owner).map((entity) => entity.def.id)

		expect(of(1).sort()).toEqual(['hall', 'worker', 'worker', 'worker', 'worker', 'worker'])
		// player 2 has a supply on the map, so nothing more
		expect(of(2)).toEqual(['supply'])
		expect(of(MAP_NEUTRAL).sort()).toEqual(['mine', 'tree'])
		expect(of(MAP_CREEPS)).toEqual(['creep', 'creep'])
		expect(campsOf(world)).toHaveLength(1)
		const placed = [...world.entities.values()].find((entity) => entity.def.id === 'supply')!
		expect(placed.facing).toBe(1)
		expect(placed.scale).toBe(2)
		expect(world.player(1).resources.gold).toBe(fixture.resources!.find((resource) => resource.id === 'gold')!.start)
		// the workers wait between the hall and the mine
		const worker = [...world.entities.values()].find((entity) => entity.def.id === 'worker')!
		expect(worker.pos.x).toBeLessThan(20)
	})
})

it('water is deep where it was painted deep', () => {
	const editor = editorFor()
	stroke(editor, 'deepWater', [{ x: 10, z: 10 }])
	expect(editor.terrain.waterAt(10, 10)).toBe(WATER_DEEP)
	expect(editor.terrain.heightAt(10, 10)).toBeLessThan(0)
})

it('the cliff height is set as a step: every cliff rises with it, and an undo puts the ground back (RV68)', () => {
	const editor = editorFor()
	stroke(editor, 'cliffUp', [{ x: 20, z: 20 }])
	const top = editor.terrain.heightAt(20, 20)
	const below = editor.terrain.heightAt(4, 4)
	expect(editor.map.cliffHeight).toBe(3)
	editor.info.setCliffHeight(5)
	expect(editor.map.cliffHeight).toBe(5)
	expect(editor.terrain.heightAt(20, 20)).toBeCloseTo(top + 2)
	expect(editor.terrain.heightAt(4, 4)).toBeCloseTo(below)
	expect(editor.steps.undo[0]).toBe('Change the height of a cliff')
	editor.undo()
	expect(editor.map.cliffHeight).toBe(3)
	expect(editor.terrain.heightAt(20, 20)).toBeCloseTo(top)
	editor.redo()
	expect(editor.terrain.heightAt(20, 20)).toBeCloseTo(top + 2)
	// the same height again is no step
	editor.info.setCliffHeight(5)
	expect(editor.steps.undo).toHaveLength(2)
	expect(() => editor.info.setCliffHeight(0)).toThrow(RangeError)
	expect(() => editor.info.setCliffHeight(Number.NaN)).toThrow(RangeError)
})
