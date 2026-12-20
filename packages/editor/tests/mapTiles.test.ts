/**
 * Grounds of a map's own (`MapTile`): made in the editor from a picture, painted with as the game's tiles are, kept in
 * the map, and drawn in play as in the editor, where a tile the game does not have was plain ground before
 */
import { describe, expect, it } from 'vitest'
import { checkMap, createMap, createRegistry, mapTileIds, playTileset, startingTerrain, type Vec2 } from '@v12-engine/engine'
import { type BrushOptions, MapEditor } from '#editor/editor/MapEditor'
import { groundLooks, tileColors, layMapTiles } from '@v12-engine/client/common'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const brush: BrushOptions = { radius: 2, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }
const MARBLE = { name: 'Marble', texture: 'marble.png', color: [0.9, 0.9, 0.85] as [number, number, number] }

function paint(editor: MapEditor, tile: number, at: Vec2): void {
	editor.brushes.beginStroke('paint', at, { ...brush, tile })
	editor.brushes.continueStroke(at, 1 / 30)
	editor.brushes.endStroke()
}

describe('grounds of a map’s own', () => {
	it('are made with an id of their own, painted with, changed and taken away, each a step of the history', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const tile = editor.look.addTile(MARBLE)!
		expect(tile.id).toBe('map-marble')
		// another of the same name has its own id
		expect(editor.look.addTile(MARBLE)!.id).toBe('map-marble-2')
		editor.undo()
		const index = editor.map.tileset.indexOf(tile.id) + 1
		expect(index).toBeGreaterThan(registry.tileIds.length)
		paint(editor, index, { x: 10, z: 10 })
		const cell = 10 * 32 + 10
		expect(editor.map.tiles[cell]).toBe(index)

		editor.look.setTile(tile.id, { name: 'White marble' })
		expect(editor.look.ownTiles[0].name).toBe('White marble')
		editor.undo()
		expect(editor.look.ownTiles[0].name).toBe('Marble')

		// taken away, its paint with it; and back, in one step
		editor.look.removeTile(tile.id)
		expect(editor.look.ownTiles).toEqual([])
		expect(editor.map.environment?.tiles).toBeUndefined()
		expect(editor.map.tiles[cell]).toBe(0)
		editor.undo()
		expect(editor.look.ownTiles.map((each) => each.id)).toEqual([tile.id])
		expect(editor.map.tiles[cell]).toBe(index)
	})

	it('keep their paint in play, after the game’s tiles, where a tile the game has not is plain ground', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const tile = editor.look.addTile(MARBLE)!
		paint(editor, editor.map.tileset.indexOf(tile.id) + 1, { x: 10, z: 10 })
		const tileset = playTileset(registry.tileIds, editor.map.environment)
		expect(tileset).toEqual([...registry.tileIds, tile.id])
		const terrain = startingTerrain(editor.map, fixture)
		expect(terrain.tiles[10 * 32 + 10]).toBe(registry.tileIds.length + 1)
		// a tile it does not declare is still none
		editor.map.tileset.push('stranger')
		editor.map.tiles[0] = editor.map.tileset.length
		expect(startingTerrain(editor.map, fixture).tiles[0]).toBe(0)
	})

	it('are drawn with their picture and colour, in play as in the editor, and a border to one of them is no problem', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const tile = editor.look.addTile(MARBLE)!
		const { environment } = editor.map
		expect(mapTileIds(environment)).toEqual([tile.id])
		const tileset = playTileset(registry.tileIds, environment)
		const looks = groundLooks(registry, { looks: layMapTiles({}, environment), tileset })
		expect(looks.colors.at(-1)).toEqual(MARBLE.color)
		expect(tileColors(registry, layMapTiles({}, environment), tileset).at(-1)).toEqual(MARBLE.color)
		editor.look.setEnvironment({ transitions: [{ between: ['grass', tile.id] }] })
		expect(checkMap(editor.map, registry).filter((problem) => problem.rule === 'unknown-tile')).toEqual([])
	})

	it('are kept by the map: opened again, they are among its tiles, not strangers', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		editor.look.addTile(MARBLE)
		const again = new MapEditor(editor.map, registry)
		expect(again.strangeTiles).toEqual([])
		expect(again.look.ownTiles.map((each) => each.name)).toEqual(['Marble'])
	})
})
