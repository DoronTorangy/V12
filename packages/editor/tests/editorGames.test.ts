/**
 * The editor on any game: tiles named by the game and kept by name in a map, players the game decides, what can be
 * scattered, whether there are camps, and what the game says is wrong with a map
 */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
	adoptTileset,
	createMap,
	createRegistry,
	createWorldFromMap,
	defineTile,
	type GameMap,
	type Rules,
	LEGACY_TILESET,
	MAP_NEUTRAL,
	parseMap,
	serializeMap,
	tilesFor
} from '@v12-engine/engine'
import { tileColors, UNKNOWN_TILE } from '@v12-engine/client/common'
import { TILE_LOOKS } from '@v12-engine/client'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

/** A game of two tiles whose players are fixed, with no camps: as a tower defense is */
const fixed: Rules = {
	...fixture,
	id: 'fixed',
	tiles: [defineTile({ id: 'grass', name: 'Grass' }), defineTile({ id: 'road', name: 'Road' })],
	editor: {
		players: [
			{ id: 1, name: 'Defender', team: 1, color: [0.16, 0.38, 0.95] },
			{ id: 2, name: 'Invaders', team: 2, color: [0.75, 0.75, 0.7] }
		],
		camps: false
	}
}

const mapOfFormat = (format: number) => parseMap(JSON.parse(readFileSync(new URL(`./maps/format-${format}.vgmap.json`, import.meta.url), 'utf8')))
/** The name of the tile a cell is painted with, or nothing */
const tileAt = (map: GameMap, x: number, z: number) => map.tileset[map.tiles[z * map.width + x] - 1]

describe('tiles', () => {
	it('are kept by name in a map file, older ones by the list the client had', () => {
		// both were painted with road at (12, 4): format 1 by the client's index, format 2 by name
		for (const format of [1, 2]) {
			const map = mapOfFormat(format)
			expect(map.tileset).toEqual(LEGACY_TILESET)
			expect(tileAt(map, 12, 4)).toBe('road')
			expect(tileAt(map, 2, 20)).toBeUndefined()
		}
	})

	it('are brought in line with the game by name, and kept when the game does not have them', () => {
		const map = mapOfFormat(2)
		const sandAt = 3 * map.width + 3
		map.tiles[sandAt] = LEGACY_TILESET.indexOf('sand') + 1
		// the tower defense has grass and road, in that order
		expect(adoptTileset(map, ['grass', 'road'])).toEqual(['sand'])
		expect(map.tileset).toEqual(['grass', 'road', 'sand'])
		expect(tileAt(map, 12, 4)).toBe('road')
		expect(map.tiles[4 * map.width + 12]).toBe(2)
		expect(tileAt(map, 3, 3)).toBe('sand')
		// written and read again, as it is
		expect(parseMap(JSON.parse(JSON.stringify(serializeMap(map)))).tileset).toEqual(['grass', 'road', 'sand'])
		// a world has the game's: sand is plain ground there
		const paint = tilesFor(map, ['grass', 'road'])
		expect(paint[4 * map.width + 12]).toBe(2)
		expect(paint[sandAt]).toBe(0)
		// in line already: nothing changes, and a tile nobody painted with is not kept
		const before = map.tiles.slice()
		expect(adoptTileset(map, ['grass', 'road'])).toEqual(['sand'])
		expect(map.tiles).toEqual(before)
		map.tiles[sandAt] = 0
		expect(adoptTileset(map, ['grass', 'road'])).toEqual([])
		expect(map.tileset).toEqual(['grass', 'road'])
	})

	it('paint the world by the game: the same map, in the order of its tiles', async () => {
		const map = mapOfFormat(2)
		const reversed: Rules = { ...fixture, tiles: [...(fixture.tiles ?? [])].reverse() }
		const world = await createWorldFromMap({ map, rules: reversed, seed: 1 })
		const road = world.registry.tile('road')
		expect(road).toBe(reversed.tiles!.length - LEGACY_TILESET.indexOf('road'))
		expect(world.terrain.tiles[4 * map.width + 12]).toBe(road)
	})

	it('are named by the game, once each', () => {
		const registry = createRegistry(fixture)
		expect(registry.tileIds).toEqual(LEGACY_TILESET)
		expect(registry.tile('road')).toBe(4)
		expect(() => registry.tile('lava')).toThrow(/Unknown tile "lava"/)
		expect(() => createRegistry({ ...fixture, tiles: [defineTile({ id: 'a', name: 'A' }), defineTile({ id: 'a', name: 'A' })] })).toThrow(
			/"a" is there twice/
		)
		// a game without tiles has none, and paints nothing
		expect(createRegistry({ ...fixture, tiles: undefined }).tileIds).toEqual([])
	})

	it("look as the game says, the client's preset where it takes it, or as not known", () => {
		const registry = createRegistry({ ...fixture, tiles: [...(fixture.tiles ?? []), defineTile({ id: 'lava', name: 'Lava' })] })
		const colors = tileColors(registry, { ...TILE_LOOKS, road: { color: [1, 0, 0] } })
		expect(colors[registry.tile('road')]).toEqual([1, 0, 0])
		expect(colors[registry.tile('sand')]).toEqual(TILE_LOOKS.sand.color)
		expect(colors[registry.tile('lava')]).toEqual(UNKNOWN_TILE)
		// nothing of the preset laid on a game that does not take it
		expect(tileColors(registry, {})[registry.tile('sand')]).toEqual(UNKNOWN_TILE)
		// a map's own list, with a tile the game does not have after the game's
		expect(tileColors(registry, {}, ['grass', 'moss'])[2]).toEqual(UNKNOWN_TILE)
	})
})

describe('the editor on a game', () => {
	it('opens a map in the terms of the game: its tiles, then those it does not have', () => {
		const map = mapOfFormat(1)
		const editor = new MapEditor(map, createRegistry(fixed))
		expect(editor.map.tileset).toEqual(['grass', 'road'])
		expect(editor.strangeTiles).toEqual([])
		expect(tileAt(editor.map, 12, 4)).toBe('road')
		// adopting is no step: there is nothing to undo
		expect(editor.canUndo).toBe(false)
	})

	it("shows the game's players, when the game decides who they are, and lets only their starts be set", () => {
		const map = createMap({ width: 48, depth: 48, players: 4 })
		map.players[0].start = { x: 10, z: 10 }
		const editor = new MapEditor(map, createRegistry(fixed))
		expect(editor.map.players.map((player) => [player.id, player.name])).toEqual([
			[1, 'Defender'],
			[2, 'Invaders']
		])
		// the defender is player 1, who had a start: it is kept
		expect(editor.map.players[0].start).toEqual({ x: 10, z: 10 })
		expect(editor.players.addPlayer()).toBeNull()
		editor.players.removePlayer(2)
		editor.players.updatePlayer(1, { name: 'Me', team: 5 })
		expect(editor.map.players.map((player) => [player.name, player.team])).toEqual([
			['Defender', 1],
			['Invaders', 2]
		])
		expect(editor.canUndo).toBe(false)
		editor.players.setStart(2, { x: 40, z: 40 })
		expect(editor.map.players[1].start).toEqual({ x: 40, z: 40 })
		// and as a function of the map
		const byMap: Rules = { ...fixture, editor: { players: (map) => [{ id: 1, name: map.name, team: 1, color: [1, 1, 1] }] } }
		expect(new MapEditor(createMap({ name: 'Solo', width: 32, depth: 32 }), createRegistry(byMap)).map.players).toEqual([
			{ id: 1, name: 'Solo', team: 1, color: [1, 1, 1] }
		])
		// open slots when the game does not decide
		const open = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture))
		expect(open.fixedPlayers).toBeUndefined()
		expect(open.players.addPlayer()?.id).toBe(3)
	})

	it('scatters what the game says, trees when it does not, and anything at all', () => {
		expect(new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture)).info.scatterTypes()).toEqual(['tree'])
		const rocky: Rules = {
			...fixture,
			editor: {
				scatter: (registry) => [
					'soldier',
					'dragon',
					...registry.units
						.all()
						.filter((def) => def.id === 'supply')
						.map((def) => def.id)
				]
			}
		}
		const editor = new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(rocky))
		// what the game does not have is left out
		expect(editor.info.scatterTypes()).toEqual(['soldier', 'supply'])
		editor.brushes.beginStroke('scatter', { x: 24, z: 24 }, { radius: 4, strength: 1, tile: 0, scatter: 'supply', looks: [], variance: 0 })
		editor.brushes.endStroke()
		expect(editor.map.objects.length).toBeGreaterThan(2)
		expect(editor.map.objects.every((object) => object.type === 'supply' && object.owner === MAP_NEUTRAL)).toBe(true)
		expect(editor.steps.undo).toEqual(['Scatter'])
	})

	it('has camps when the game has creeps, unless it says', () => {
		expect(new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture)).info.hasCamps).toBe(true)
		expect(new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixed)).info.hasCamps).toBe(false)
	})

	it('says what the game finds wrong with a map', () => {
		// as melee does: someone with a start to play, an error without, and someone to play against, a warning without
		const checked: Rules = {
			...fixture,
			editor: {
				check(map) {
					const starts = map.players.filter((player) => player.start)
					if (!starts.length) return [{ message: 'no town hall for anyone', error: true }]
					if (starts.length < 2) return [{ message: 'nobody to play against', at: starts[0].start }]
					return []
				}
			}
		}
		const editor = new MapEditor(createMap({ width: 48, depth: 48 }), createRegistry(checked))
		expect(editor.info.problems()).toEqual([expect.objectContaining({ error: true, message: expect.stringMatching(/no town hall for anyone/) })])
		editor.players.setStart(1, { x: 10, z: 10 })
		expect(editor.info.problems()).toEqual([
			expect.objectContaining({ message: expect.stringMatching(/nobody to play against/), at: { x: 10, z: 10 } })
		])
		expect(editor.info.problems()[0].error).toBeUndefined()
		editor.players.setStart(2, { x: 40, z: 40 })
		expect(editor.info.problems()).toEqual([])
		// a game that says nothing finds nothing wrong
		expect(new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry({ ...fixture, editor: undefined })).info.problems()).toEqual([])
	})
})
