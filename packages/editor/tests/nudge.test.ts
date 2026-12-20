/**
 * Everyday speed (EQ5): the arrows move what is selected, every kind, a cell, Shift a quarter, Alt ten, along the
 * map's side nearest the view's way, one step of the history for a run of them; the brush made stronger and weaker by
 * its steps; brushes kept by name in the settings, read back as far as they can be
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { Actions } from '@v12-engine/client'
import { editorActionsOf } from '#editor/editor/actions'
import type { EditorClient } from '#editor/editor/EditorClient'
import { MapEditor } from '#editor/editor/MapEditor'
import { parsePrefs } from '#editor/editor/prefs'
import { BRUSH_STRENGTH, strengthenBrush } from '#editor/editor/tools/brush'
import { NUDGE_STEPS, nudgeWay } from '#editor/editor/tools/select'

const game: Rules = {
	id: 'nudge-test',
	name: 'Nudge',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 },
		{ id: 'farm', name: 'Farm', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 400 }, sight: 4 }
	],
	victory: null
}
const registry = createRegistry(game)

const key = (code: string, held: { shift?: boolean; alt?: boolean } = {}, repeat = false) =>
	({ code, key: '', ctrlKey: false, altKey: !!held.alt, shiftKey: !!held.shift, metaKey: false, repeat }) as KeyboardEvent

describe('the arrows on what is selected', () => {
	it('go along the map’s side nearest the view’s way, so far', () => {
		expect(nudgeWay('right', 0, 1)).toEqual({ x: 1, z: 0 })
		expect(nudgeWay('up', 0, 1)).toEqual({ x: 0, z: 1 })
		expect(nudgeWay('left', 0, 0.25)).toEqual({ x: -0.25, z: 0 })
		expect(nudgeWay('down', 0, 10)).toEqual({ x: 0, z: -10 })
		// the view turned a quarter: its right is down the map
		expect(nudgeWay('right', Math.PI / 2, 1)).toEqual({ x: 0, z: -1 })
		expect(nudgeWay('up', Math.PI / 2, 1)).toEqual({ x: 1, z: 0 })
		// a little turned: the nearest side
		expect(nudgeWay('right', 0.3, 1)).toEqual({ x: 1, z: 0 })
	})

	it('move a cell, Shift a quarter, Alt ten, with the select tool and something selected; the view scrolls otherwise', () => {
		const moved: [{ x: number; z: number }, { run?: boolean }][] = []
		let selected = true
		const on = {
			tool: { picked: { kind: 'select' } },
			camera: { yaw: 0 },
			nudgeSelection: (by: { x: number; z: number }, options: { run?: boolean }) => (moved.push([by, options]), selected)
		}
		const keys = new Actions<EditorClient>(editorActionsOf({}))
		keys.context = on as unknown as EditorClient
		keys.keyDown(key('ArrowRight'))
		keys.keyDown(key('ArrowRight', {}, true))
		keys.keyUp(key('ArrowRight'))
		keys.keyDown(key('ArrowUp', { shift: true }))
		keys.keyDown(key('ArrowLeft', { alt: true }))
		expect(moved).toEqual([
			[{ x: NUDGE_STEPS.plain, z: 0 }, { run: true }],
			[{ x: NUDGE_STEPS.plain, z: 0 }, { run: true }],
			[{ x: 0, z: NUDGE_STEPS.shift }, { run: true }],
			[{ x: -NUDGE_STEPS.alt, z: 0 }, { run: true }]
		])
		expect(keys.held('camera.left')).toBe(false)
		// nothing selected: the camera's
		selected = false
		keys.keyDown(key('ArrowDown'))
		expect(keys.held('camera.down')).toBe(true)
		keys.keyUp(key('ArrowDown'))
		// another tool: the camera's
		on.tool.picked.kind = 'brush'
		const before = moved.length
		keys.keyDown(key('ArrowLeft'))
		expect(moved.length).toBe(before)
		expect(keys.held('camera.left')).toBe(true)
	})

	it('move every kind selected, one step for a run of them, and nothing where the objects would not fit', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32, tileset: [] }), registry)
		const footman = editor.objects.place('footman', 1, { x: 10, z: 10 })!.id
		const ring = editor.markers.addRegion({ kind: 'circle', x: 20, z: 10, radius: 2 }, 'ring')!.id
		const point = editor.markers.addPoint({ x: 4, z: 8 }, 0, 'spot')!.id
		const steps = editor.steps.undo.length
		const ids = { objects: [footman], regions: [ring], points: [point] }
		// a run, as the arrows held make one: begun, moved again and again, committed as the key is let go of
		editor.begin('Move 3 things')
		expect(editor.batch.moveBy(ids, { x: 1, z: 0 })).toBe(true)
		expect(editor.batch.moveBy(ids, { x: 0.25, z: -4 })).toBe(true)
		editor.commit()
		expect(editor.steps.undo.length).toBe(steps + 1)
		expect(editor.objects.object(footman)).toMatchObject({ x: 11.25, z: 6 })
		expect(editor.map.regions[0].shape).toMatchObject({ x: 21.25, z: 6 })
		expect(editor.map.points[0]).toMatchObject({ x: 5.25, z: 4 })
		editor.undo()
		expect(editor.objects.object(footman)).toMatchObject({ x: 10, z: 10 })
		expect(editor.map.regions[0].shape).toMatchObject({ x: 20, z: 10 })
		// a building into another: it stays, and nothing else moves without it
		const farm = editor.objects.place('farm', 1, { x: 4.5, z: 20.5 })!.id
		editor.objects.place('farm', 1, { x: 8.5, z: 20.5 })
		const before = { ...editor.objects.object(farm)! }
		expect(editor.batch.moveBy({ objects: [farm], regions: [ring] }, { x: 4, z: 0 })).toBe(false)
		expect(editor.objects.object(farm)).toMatchObject({ x: before.x, z: before.z })
		expect(editor.map.regions[0].shape).toMatchObject({ x: 20, z: 10 })
	})
})

describe('the brush’s strength', () => {
	it('goes up and down by its steps on ; and ’, within what a brush can be', () => {
		const host = { tool: { brush: { strength: 2 } }, changes: { mark: () => undefined } } as unknown as Parameters<typeof strengthenBrush>[0]
		strengthenBrush(host, 1)
		expect(host.tool.brush.strength).toBe(2 + BRUSH_STRENGTH.step)
		strengthenBrush(host, -100)
		expect(host.tool.brush.strength).toBe(BRUSH_STRENGTH.min)
		strengthenBrush(host, 100)
		expect(host.tool.brush.strength).toBe(BRUSH_STRENGTH.max)
		const keys = new Actions<EditorClient>(editorActionsOf({}))
		keys.context = { ...host, tool: { ...host.tool, picked: { kind: 'brush', brush: 'raise' } } } as unknown as EditorClient
		const brush = (keys.context as unknown as typeof host).tool.brush
		brush.strength = 4
		keys.keyDown(key('Semicolon'))
		expect(brush.strength).toBe(3.5)
		keys.keyDown(key('Quote'))
		keys.keyDown(key('Quote', {}, true))
		expect(brush.strength).toBe(4.5)
	})
})

describe('brushes kept by name', () => {
	it('are read back from the settings as far as they can be', () => {
		expect(parsePrefs(null).brushes).toBeUndefined()
		const kept = parsePrefs(
			JSON.stringify({
				brushes: [
					{ name: 'Hills', kind: 'raise', size: 6, strength: 3, softness: 0.5, shape: 'round' },
					// a shape it cannot be, and no softness: as at first
					{ name: 'Road', kind: 'paint', size: 2, strength: 1, shape: 'hexagon' },
					// no name: left out
					{ name: ' ', kind: 'lower', size: 2, strength: 1 },
					{ kind: 'lower', size: 2, strength: 1 }
				]
			})
		).brushes
		expect(kept).toEqual([
			{ name: 'Hills', kind: 'raise', size: 6, strength: 3, softness: 0.5, shape: 'round' },
			{ name: 'Road', kind: 'paint', size: 2, strength: 1, softness: 1, shape: 'round' }
		])
	})
})
