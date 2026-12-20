/**
 * Views of a map saved under names (`MapCamera`): kept in its file, saved, renamed and taken away in the editor with
 * the players whose view starts at them following, and handed to every screen
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, createWorldFromMap, LocalSession, mapText, parseMap, resizeMap } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const pose = { x: 20, z: 30, distance: 40.123, yaw: 0.5, pitch: 1.0004 }

describe('cameras of a map', () => {
	it('are saved, named, renamed and taken away in the editor, each a step, and kept in the file', () => {
		const editor = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const first = editor.markers.addCamera(pose)!
		expect(first).toMatchObject({ name: 'camera-1', distance: 40.12, pitch: 1 })
		const gate = editor.markers.addCamera({ ...pose, x: 100 }, 'gate')!
		expect(gate.x).toBe(64)
		expect(editor.markers.addCamera(pose, 'gate')).toBeNull()
		editor.players.setPlayerCamera(1, 'gate')
		expect(editor.map.players[0].camera).toBe('gate')
		// a player follows a renamed camera
		expect(editor.markers.setCamera(gate.id, { name: 'pass' })).toBeNull()
		expect(editor.map.players[0].camera).toBe('pass')
		expect(editor.markers.setCamera(gate.id, { name: 'camera-1' })).toMatch(/already/)
		expect(parseMap(JSON.parse(mapText(editor.map))).cameras).toEqual(editor.map.cameras)
		editor.markers.removeCamera(gate.id)
		expect(editor.map.players[0]).not.toHaveProperty('camera')
		editor.undo()
		expect(editor.map.players[0].camera).toBe('pass')
		expect(editor.map.cameras.map((camera) => camera.name)).toEqual(['camera-1', 'pass'])
	})

	it('stay on the map when it is cut, and reach the screen of a game', async () => {
		const map = createMap({ width: 64, depth: 64 })
		map.cameras.push({ id: 1, name: 'gate', ...pose, x: 60 })
		expect(resizeMap(map, { left: 0, right: -16, top: 0, bottom: 0 }).cameras[0].x).toBe(48)
		const world = await createWorldFromMap({ map, rules: fixture, seed: 1 })
		expect(new LocalSession(world, 1).cameras).toEqual(map.cameras)
	})
})
