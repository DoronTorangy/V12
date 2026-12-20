/**
 * The size of a map and what is made of it: grown or cut on any side with everything moved along, the part of it play
 * happens in, heightmaps read and written, and new land made to edit from
 */
import { describe, expect, it } from 'vitest'
import {
	createMap,
	createRegistry,
	createWorldFromMap,
	heightsFromPixels,
	heightsToPixels,
	loadTerrain,
	MAP_NEUTRAL,
	MAX_MAP_SIZE,
	MIN_MAP_SIZE,
	mapTerrain,
	mapText,
	parseMap,
	resizeMap,
	saveTerrain
} from '@v12-engine/engine'
import { BuildGrid } from '@v12-engine/engine'
import { mapLooksResizer } from '@v12-engine/client'
import { editorResizer } from '#editor/editor/map/ground'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)

describe('resizing a map', () => {
	it('grows it with the edge going on, and moves everything along', () => {
		const map = createMap({ width: 16, depth: 16 })
		map.ground[0] = 5
		map.levels[0] = 1
		map.tiles[15] = 3
		map.objects.push({ id: 1, type: 'soldier', owner: 1, x: 2, z: 3, facing: 0, scale: 1 })
		map.regions.push({ id: 1, name: 'base', shape: { kind: 'rect', x: 1, z: 1, width: 4, depth: 4 } })
		map.points.push({ id: 1, name: 'gate', x: 8, z: 8, facing: 0 })
		const grown = resizeMap(map, { left: 4, right: 2, top: 1, bottom: 0 })
		expect([grown.width, grown.depth]).toEqual([22, 17])
		expect(grown.ground).toHaveLength(23 * 18)
		// the old corner, now 4 across and 1 down, and the edge beyond it as it was
		expect(grown.ground[1 * 23 + 4]).toBe(5)
		expect(grown.ground[0]).toBe(5)
		expect(grown.levels[1 * 22 + 4]).toBe(1)
		expect(grown.tiles[1 * 22 + 4 + 15]).toBe(3)
		expect(grown.objects[0]).toMatchObject({ x: 6, z: 4 })
		expect(grown.regions[0].shape).toEqual({ kind: 'rect', x: 5, z: 2, width: 4, depth: 4 })
		expect(grown.points[0]).toMatchObject({ x: 12, z: 9 })
		// the map it was made from is as it was
		expect(map.width).toBe(16)
	})

	it('cuts it, and what is no longer on it is gone', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.objects.push(
			{ id: 1, type: 'soldier', owner: 1, x: 4, z: 4, facing: 0, scale: 1 },
			{ id: 2, type: 'soldier', owner: 1, x: 20, z: 20, facing: 0, scale: 1 }
		)
		map.regions.push({ id: 1, name: 'cut', shape: { kind: 'rect', x: 6, z: 6, width: 10, depth: 10 } })
		map.players[0].start = { x: 3, z: 3 }
		const cut = resizeMap(map, { left: -8, right: 0, top: -8, bottom: 0 })
		expect([cut.width, cut.depth]).toEqual([24, 24])
		expect(cut.objects.map((object) => [object.id, object.x, object.z])).toEqual([[2, 12, 12]])
		// a rectangle by its middle, from 1 to 11 each way: 3 of it left, its middle at 1.5
		expect(cut.regions[0].shape).toEqual({ kind: 'rect', x: 1.5, z: 1.5, width: 3, depth: 3 })
		expect(cut.players[0].start).toBeUndefined()
		expect(() => resizeMap(map, { left: -30, right: 0, top: 0, bottom: 0 })).toThrow()
	})

	it('moves the game’s own kinds’ things, the client’s looks and the editor’s own along, every collection by its place (RV16)', () => {
		const map = createMap({ width: 32, depth: 32 })
		// a kind of the game's: a list of things kept in its data; what is no list of things is left as it is
		map.data['td.spawners'] = [
			{ id: 1, x: 4, z: 4 },
			{ id: 2, x: 20, z: 20, name: 'north' }
		]
		map.data.difficulty = { level: 3, x: 4, z: 4 }
		map.data.waves = [1, 2, 3]
		// the client's: sounds, lights and effects by their place, the areas by their shape (one by a region stays so)
		map.environment = {
			sounds: [{ id: 1, sound: 'river', x: 20, z: 20, reach: 6, volume: 1 }],
			lights: [
				{ id: 1, x: 2, z: 2 },
				{ id: 2, x: 24, z: 24 }
			],
			fx: [{ id: 1, fx: 'smoke', x: 30, z: 30 }],
			mist: { density: 0.5, areas: [{ id: 1, shape: { kind: 'circle', x: 20, z: 20, radius: 4 }, density: 1 }] },
			weather: { kind: 'rain', amount: 1, areas: [{ id: 1, shape: { region: 'swamp' } }] },
			cloudLayer: { patches: [{ id: 1, shape: { kind: 'rect', x: 4, z: 4, width: 4, depth: 4 } }] }
		} as never
		// the editor's: a view on a key, and the ground a prefab wrote
		map.editor = {
			views: { 1: { x: 20, z: 20, distance: 30, yaw: 0, pitch: 1 } },
			prefabs: [
				{ id: 1, prefab: 'pond', version: 1, placed: {}, parts: {}, ground: { rect: { x: 12, z: 12, width: 4, depth: 4 }, quarters: 0, placed: {} } },
				{ id: 2, prefab: 'hut', version: 1, placed: {}, parts: {}, ground: { rect: { x: 1, z: 1, width: 3, depth: 3 }, quarters: 0, placed: {} } }
			]
		}
		const cut = resizeMap(map, { left: -8, right: 0, top: -8, bottom: 0 }, [mapLooksResizer, editorResizer])
		expect(cut.data['td.spawners']).toEqual([{ id: 2, x: 12, z: 12, name: 'north' }])
		expect(cut.data.difficulty).toEqual({ level: 3, x: 4, z: 4 })
		expect(cut.data.waves).toEqual([1, 2, 3])
		const looks = cut.environment as Record<string, any>
		expect(looks.sounds).toEqual([{ id: 1, sound: 'river', x: 12, z: 12, reach: 6, volume: 1 }])
		expect(looks.lights).toEqual([{ id: 2, x: 16, z: 16 }])
		expect(looks.fx).toEqual([{ id: 1, fx: 'smoke', x: 22, z: 22 }])
		expect(looks.mist.areas[0].shape).toEqual({ kind: 'circle', x: 12, z: 12, radius: 4 })
		expect(looks.weather.areas[0].shape).toEqual({ region: 'swamp' })
		// a patch from 2 to 6 each way, cut at 8: gone
		expect(looks.cloudLayer.patches).toEqual([])
		const editor = cut.editor as Record<string, any>
		expect(editor.views[1]).toMatchObject({ x: 12, z: 12 })
		// the pond's ground moved whole; the hut's, off the map, forgotten
		expect(editor.prefabs[0].ground.rect).toEqual({ x: 4, z: 4, width: 4, depth: 4 })
		expect(editor.prefabs[1].ground).toBeUndefined()
		// without the resizers, only the engine's own moves
		const plain = resizeMap(map, { left: -8, right: 0, top: -8, bottom: 0 })
		expect((plain.environment as Record<string, any>).lights).toHaveLength(2)
		// and the editor's resize gives them
		const edited = new MapEditor(map, registry)
		edited.ground.resize({ left: 2, right: 0, top: 0, bottom: 0 })
		expect((edited.map.environment as Record<string, any>).lights[0]).toMatchObject({ x: 4, z: 2 })
		expect((edited.map.editor as Record<string, any>).views[1]).toMatchObject({ x: 22 })
	})

	it('is one step of the editor that undoes, and the terrain is the new size in place', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const terrain = editor.terrain
		editor.objects.place('soldier', 1, { x: 10, z: 10 })
		editor.takeGroundChange()
		editor.ground.resize({ left: 8, right: 8, top: 0, bottom: 0 })
		expect(editor.terrain).toBe(terrain)
		expect([terrain.width, terrain.depth]).toEqual([48, 32])
		expect(editor.map.objects[0]).toMatchObject({ x: 18, z: 10 })
		expect(editor.takeGroundChange()).toBe('all')
		expect(editor.steps.undo[0]).toBe('Grow the map')
		editor.undo()
		expect([editor.map.width, terrain.width]).toEqual([32, 32])
		expect(editor.map.objects[0]).toMatchObject({ x: 10, z: 10 })
		editor.redo()
		expect(terrain.width).toBe(48)
		// and the editor goes on working on it
		editor.brushes.beginStroke('raise', { x: 44, z: 16 }, { radius: 3, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 })
		editor.brushes.endStroke()
		expect(terrain.heights).toEqual(mapTerrain(editor.map).heights)
	})

	it('offsets it by whole cells, its size kept, as one step; what goes past an edge is gone (EQ17)', () => {
		const map = createMap({ width: 32, depth: 32 })
		// a corner of the ground raised at (2, 3)
		const flat = map.ground[0]
		map.ground[3 * 33 + 2] = 5
		const editor = new MapEditor(map, registry)
		editor.objects.place('soldier', 1, { x: 10, z: 10 })
		editor.objects.place('soldier', 1, { x: 30, z: 4 })
		editor.ground.offset({ x: 4, z: -2.2 })
		expect([editor.map.width, editor.map.depth]).toEqual([32, 32])
		// moved by 4 and -2 cells; the one by the east edge gone past it
		expect(editor.map.objects).toHaveLength(1)
		expect(editor.map.objects[0]).toMatchObject({ x: 14, z: 8 })
		expect(editor.map.ground[1 * 33 + 6]).toBe(5)
		expect(editor.map.ground[3 * 33 + 2]).toBe(flat)
		expect(editor.steps.undo[0]).toBe('Offset the map by 4, -2')
		editor.undo()
		expect(editor.map.objects).toHaveLength(2)
		expect(editor.map.objects[0]).toMatchObject({ x: 10, z: 10 })
		// nothing to do, and everything off: nothing, and refused
		const steps = editor.steps.undo.length
		editor.ground.offset({ x: 0, z: 0.2 })
		expect(editor.steps.undo.length).toBe(steps)
		expect(() => editor.ground.offset({ x: 32, z: 0 })).toThrow(/off the map/)
	})
})

describe('the bounds of play', () => {
	it('keep feet and buildings inside, and go with the terrain to the screens', () => {
		const map = createMap({ width: 32, depth: 32 })
		map.bounds = { x: 4, z: 4, width: 24, depth: 24 }
		const terrain = mapTerrain(map)
		expect(terrain.inPlay(2, 10)).toBe(false)
		expect(terrain.inPlay(10, 10)).toBe(true)
		const grid = new BuildGrid(terrain)
		expect(grid.isBuildable(2, 10)).toBe(false)
		expect(grid.isBuildable(10, 10)).toBe(true)
		// the walkable mesh has no cells outside
		const walkable = terrain.buildMesh(true).indices.filter((_, i) => i % 3 === 0).length
		expect(walkable).toBeLessThanOrEqual(24 * 24 * 2)
		expect(loadTerrain(saveTerrain(terrain)).bounds).toEqual(map.bounds)
		expect(parseMap(JSON.parse(mapText(map))).bounds).toEqual(map.bounds)
	})

	it('are set in the editor as a step, inside the map', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		editor.ground.setBounds({ x: -3, z: 2, width: 100, depth: 10 })
		expect(editor.map.bounds).toEqual({ x: 0, z: 2, width: 32, depth: 10 })
		expect(editor.terrain.bounds).toEqual(editor.map.bounds)
		editor.undo()
		expect(editor.map.bounds).toBeUndefined()
		expect(editor.terrain.bounds).toBeUndefined()
	})
})

describe('heightmaps', () => {
	it('are read into the ground, stretched over it, dark low and light high', () => {
		// two pixels across: black, white
		const pixels = [0, 0, 0, 255, 255, 255, 255, 255]
		const ground = heightsFromPixels(pixels, 2, 1, { width: 4, depth: 4 }, -1, 3)
		expect(ground[0]).toBeCloseTo(-1)
		expect(ground[4]).toBeCloseTo(3)
		expect(ground[2]).toBeCloseTo(1)
		const editor = new MapEditor(createMap({ width: 4, depth: 4 }), registry)
		editor.ground.readHeightmap(pixels, 2, 1, -1, 3)
		expect(editor.map.ground[4]).toBeCloseTo(3)
		editor.undo()
		expect(editor.map.ground[4]).toBe(1)
	})

	it('are written from the ground, and read back the same', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16 }), registry)
		editor.ground.generate({ seed: 4 })
		const { heights } = editor.terrain
		const { pixels, low, high } = heightsToPixels(heights, 16, 16)
		const back = heightsFromPixels(pixels, 17, 17, { width: 16, depth: 16 }, low, high)
		for (let i = 0; i < heights.length; i++) expect(Math.abs(back[i] - heights[i])).toBeLessThan((high - low) / 255 + 1e-6)
	})
})

describe('new land', () => {
	it('is hills, and plateaus with ramps, the same for the same seed, as one step', () => {
		const a = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const b = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		a.objects.place('tree', MAP_NEUTRAL, { x: 5.5, z: 5.5 })
		a.ground.generate({ seed: 7, plateaus: 3 })
		b.ground.generate({ seed: 7, plateaus: 3 })
		expect(a.map.ground).toEqual(b.map.ground)
		expect(a.map.levels.some((level) => level > 0)).toBe(true)
		expect(a.map.ramps.some((ramp) => ramp > 0)).toBe(true)
		// what was on it stays
		expect(a.map.objects).toHaveLength(1)
		expect(a.steps.undo[0]).toBe('Make new land')
		a.undo()
		expect(a.map.levels.every((level) => level === 0)).toBe(true)
	})
})

describe('the sizes a map can be', () => {
	it('are the same for the editor and a map file', async () => {
		const sizes = [MIN_MAP_SIZE, 9, 100, 257, MAX_MAP_SIZE]
		for (const size of sizes) {
			const map = createMap({ width: size, depth: size, game: 'fixture' })
			const back = parseMap(JSON.parse(mapText(map)))
			expect([back.width, back.depth]).toEqual([size, size])
			const world = await createWorldFromMap({ map: back, rules: fixture, seed: 1 })
			expect(world.terrain.width).toBe(size)
		}
	}, 120_000)

	it('refuse a map one cell past either end, in the file and in the editor', () => {
		expect(() => resizeMap(createMap({ width: 16, depth: 16 }), { left: -9, right: 0, top: 0, bottom: 0 })).toThrow()
		expect(() => resizeMap(createMap({ width: 16, depth: 16 }), { left: MAX_MAP_SIZE - 15, right: 0, top: 0, bottom: 0 })).toThrow()
		expect(() => resizeMap(createMap({ width: 16, depth: 16 }), { left: MAX_MAP_SIZE - 16, right: 0, top: 0, bottom: 0 })).not.toThrow()
		for (const size of [MIN_MAP_SIZE - 1, MAX_MAP_SIZE + 1]) {
			expect(() => parseMap(JSON.parse(mapText(createMap({ width: size, depth: 16 }))))).toThrow('size is out of range')
		}
	})
})
