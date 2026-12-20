/**
 * Layers of cells (features-plan G1): a game's own values per cell, where the bushes are. Kept with the map and its
 * file, in the world's ground, its saves and welcomes, and set while the game runs for every player to see
 */
import { cellsChanged } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	connect,
	createMap,
	createWorldFromMap,
	decodeSave,
	encodeSave,
	groundHash,
	isGroundChanges,
	loadWorld,
	loopback,
	mapText,
	parseMap,
	type RemoteSession,
	SessionHost,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { editedGame } from './game'
import { createRegistry, resizeMap } from '@v12-engine/engine'
import { MapEditor, type BrushOptions } from '#editor/editor/MapEditor'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const settle = () => new Promise((resolve) => setTimeout(resolve, 1))

/** The fixture game with an empty field among its maps, and a world of it there: its ground is saved as what changed of the map */
const FIELD = 'Field'
const fieldMap = createMap({ width: 64, depth: 64, game: 'fixture', name: FIELD })
const game = { ...fixture, maps: [fieldMap] }
const field = () => createWorldFromMap({ rules: game, map: structuredClone(fieldMap) })

async function play(host: SessionHost, session: RemoteSession, seconds: number) {
	for (let t = 0; t < seconds; t += 0.1) {
		host.update(0.1)
		await settle()
		session.update(0.1)
	}
}

describe('layers of cells', () => {
	it('go through a map file and into the ground of a world made from it', async () => {
		const map = createMap({ width: 32, depth: 32, game: 'fixture', name: 'Bushes' })
		map.cells = { bush: new Uint8Array(32 * 32) }
		map.cells.bush[5 * 32 + 7] = 1
		map.cells.bush[6 * 32 + 7] = 2
		// a layer with nothing in it is not written
		map.cells.empty = new Uint8Array(32 * 32)
		const text = mapText(map)
		expect(text).toContain('"cells": {')
		expect(text).not.toContain('"empty"')
		const back = parseMap(JSON.parse(text))
		expect([...back.cells!.bush]).toEqual([...map.cells.bush])
		const world = await createWorldFromMap({ rules: fixture, map: back })
		expect(world.terrain.cellAt('bush', 7.5, 5.5)).toBe(1)
		expect(world.terrain.cellAt('bush', 7.2, 6.9)).toBe(2)
		expect(world.terrain.cellAt('bush', 8.5, 5.5)).toBe(0)
		// a layer nobody has: 0 everywhere, off the ground too
		expect(world.terrain.cellAt('lava', 7.5, 5.5)).toBe(0)
		expect(world.terrain.cellAt('bush', -1, 5)).toBe(0)
		world.dispose()
	})

	it('leave the hash of a ground with none as it was', async () => {
		const world = await field()
		const before = groundHash(world.terrain)
		world.terrain.cellLayer('bush')
		expect(groundHash(world.terrain)).toBe(before)
		world.terrain.cells.bush[3] = 1
		expect(groundHash(world.terrain)).not.toBe(before)
		world.dispose()
	})

	it('are set while the game runs, in a shape or by cell, told as an event, and kept in a save as what changed', async () => {
		const world = await field()
		const told: { layer: string; cells: number[]; value: number }[] = []
		world.events.on(cellsChanged, (change) => told.push(change))
		const changed = world.setCells('bush', { kind: 'circle', x: 10, z: 10, radius: 2 }, 1)
		expect(changed.length).toBeGreaterThan(8)
		expect(world.terrain.cellAt('bush', 10.2, 10.2)).toBe(1)
		// what holds the value already is no change
		expect(world.setCells('bush', [changed[0]], 1)).toEqual([])
		world.setCells('bush', [changed[0]], 0)
		expect(told.map((change) => change.cells.length)).toEqual([changed.length, 1])
		expect(() => world.setCells('bush', [1], 300)).toThrow()

		const save = saveWorld(world)
		expect(isGroundChanges(save.terrain)).toBe(true)
		if (!isGroundChanges(save.terrain)) return
		expect(save.terrain.map).toBe(FIELD)
		expect(save.terrain.cells?.bush.count).toBe(changed.length - 1)
		const loaded = await loadWorld(decodeSave(encodeSave(save)), { rules: game })
		expect([...loaded.terrain.cells.bush]).toEqual([...world.terrain.cells.bush])
		world.dispose()
		loaded.dispose()
	})

	it('reach a player over a wire: in the welcome, and as they are set', async () => {
		const world: World = await field()
		// a player whose team sees the whole map: one is told of cells out of sight as they come into it (RV7)
		world.fog.setRevealed(1, true)
		world.setCells('bush', [40, 41], 1)
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(1, server)
		const session = await connect(client, { rules: game })
		expect(session.terrain.cells.bush[40]).toBe(1)
		expect(session.terrain.cells.bush[41]).toBe(1)
		world.setCells('bush', [41], 0)
		world.setCells('bush', { kind: 'rect', x: 20.5, z: 20.5, width: 3, depth: 3 }, 2)
		await play(host, session, 0.5)
		expect(session.terrain.cells.bush[41]).toBe(0)
		expect(session.terrain.cellAt('bush', 20.5, 20.5)).toBe(2)
		expect([...session.terrain.cells.bush]).toEqual([...world.terrain.cells.bush])
	})
})

describe('the editor’s brush for layers of cells', () => {
	const brush: BrushOptions = { radius: 2, strength: 4, tile: 1, scatter: 'tree', looks: [], variance: 0 }

	it('paints a layer of the game’s, takes it away, and is undone as one step', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture))
		editor.brushes.beginStroke('cells', { x: 10, z: 10 }, { ...brush, cellLayer: 'bush', cellValue: 1 })
		editor.brushes.continueStroke({ x: 16, z: 10 }, 0.1)
		editor.brushes.endStroke()
		const bush = editor.map.cells!.bush
		expect(bush[10 * 32 + 10]).toBe(1)
		expect(bush[10 * 32 + 13]).toBe(1)
		expect(bush[20 * 32 + 20]).toBe(0)
		// the ground the editor shows has it too
		expect(editor.terrain.cellAt('bush', 13.5, 10.5)).toBe(1)
		expect(editor.steps.undo).toEqual(['Paint a layer of cells'])

		editor.brushes.beginStroke('cells', { x: 13, z: 10 }, { ...brush, radius: 1, cellLayer: 'bush', cellValue: 0 })
		editor.brushes.endStroke()
		expect(bush[10 * 32 + 13]).toBe(0)
		expect(bush[10 * 32 + 10]).toBe(1)
		editor.undo()
		expect(editor.map.cells!.bush[10 * 32 + 13]).toBe(1)
		editor.undo()
		expect(editor.map.cells!.bush.every((value) => value === 0)).toBe(true)
		expect(editor.terrain.cellAt('bush', 10.5, 10.5)).toBe(0)
		editor.redo()
		expect(editor.map.cells!.bush[10 * 32 + 10]).toBe(1)

		// and the file has it
		expect(parseMap(JSON.parse(mapText(editor.map))).cells?.bush[10 * 32 + 10]).toBe(1)
	})

	it('paints nothing without a layer to paint', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture))
		editor.brushes.beginStroke('cells', { x: 10, z: 10 }, brush)
		editor.brushes.endStroke()
		expect(editor.map.cells).toBeUndefined()
	})

	it('is resized with the map', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture))
		editor.brushes.beginStroke('cells', { x: 4, z: 4 }, { ...brush, radius: 1, cellLayer: 'bush', cellValue: 1 })
		editor.brushes.endStroke()
		// four more cells on the left and on top: what was at 4, 4 is at 8, 8
		const bigger = resizeMap(editor.map, { left: 4, right: 0, top: 4, bottom: 0 })
		expect(bigger.cells!.bush.length).toBe(36 * 36)
		expect(bigger.cells!.bush[8 * 36 + 8]).toBe(1)
		expect(bigger.cells!.bush[4 * 36 + 4]).toBe(0)
	})
})
