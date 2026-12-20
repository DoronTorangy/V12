/**
 * Snapping: whether it is on (the handles' setting, the other way round with Ctrl) and where a unit put down lands
 */
import { createMap, createRegistry } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { PlaceTool } from '#editor/editor/tools/place'
import { onGrid, snapsNow } from '#editor/editor/tools/snapping'
import type { ToolHost } from '#editor/editor/tools/types'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

describe('whether a drag or a placement snaps', () => {
	it('is the setting, turned over by Ctrl', () => {
		expect(snapsNow(true, false)).toBe(true)
		expect(snapsNow(false, false)).toBe(false)
		expect(snapsNow(true, true)).toBe(false)
		expect(snapsNow(false, true)).toBe(true)
	})
})

describe('a point on the grid', () => {
	it('goes to the nearest crossing', () => {
		expect(onGrid({ x: 3.3, z: 7.8 }, 0.5)).toEqual({ x: 3.5, z: 8 })
		expect(onGrid({ x: 3.3, z: 7.8 }, 1)).toEqual({ x: 3, z: 8 })
		expect(onGrid({ x: 3.3, z: 7.8 }, 0.25)).toEqual({ x: 3.25, z: 7.75 })
	})

	it('stays where it is with no grid', () => {
		const point = { x: 3.3, z: 7.8 }
		expect(onGrid(point, 0)).toBe(point)
	})
})

describe('a unit put down with the place tool', () => {
	const place = (snap: boolean, ctrl: boolean) => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		const host = {
			doc: editor,
			registry,
			prefs: { grid: 0.5 },
			tool: { picked: { kind: 'place', type: 'worker', owner: 1 }, gizmo: { snap }, facing: 0, placing: { randomTurn: false, randomSize: 0 } },
			changed: () => {},
			say: () => {}
		} as unknown as ToolHost
		new PlaceTool(host).pointerDown({ x: 0, y: 0, ground: { x: 10.3, z: 12.8 }, shift: false, ctrl })
		const [object] = editor.map.objects
		return object && { x: object.x, z: object.z }
	}

	it('stands on the grid while snapping is on', () => {
		expect(place(true, false)).toEqual({ x: 10.5, z: 13 })
	})

	it('stands where it was clicked while snapping is off', () => {
		expect(place(false, false)).toEqual({ x: 10.3, z: 12.8 })
	})

	it('does the other with Ctrl held', () => {
		expect(place(true, true)).toEqual({ x: 10.3, z: 12.8 })
		expect(place(false, true)).toEqual({ x: 10.5, z: 13 })
	})
})
