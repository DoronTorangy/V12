/**
 * The editor's own with a map (master plan FC1): things hidden or locked by id and the groups, kept under
 * the map's editor table (`GameMap.editor`) and saved with the map; what is isolated, not kept; a game is given the map without it; the map
 * editor's picking refuses what is hidden or locked by id; a thing deleted is pruned
 */
import { createMap, createRegistry, type Rules, mapText, parseMap, withoutEditor } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { editorDataOf, EditorState, targetFromKey, targetKey } from '#editor/editor/map/editorData'
import { MapEditor } from '#editor/editor/MapEditor'
import type { Operation } from '#editor/editor/history'

const game: Rules = {
	id: 'state-test',
	name: 'State',
	units: [{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 }],
	victory: null
}
const registry = createRegistry(game)

function stateOver(editor: MapEditor) {
	let redrawn = 0
	const state = new EditorState({
		map: () => editor.map,
		changed: () => editor.changed(),
		redraw: () => redrawn++
	})
	return { state, redrawn: () => redrawn }
}

describe('the editor’s own with a map', () => {
	it('keys a thing one way, and reads it back', () => {
		expect(targetKey({ object: 12 })).toBe('object:12')
		expect(targetKey({ thing: 3, kind: 'spawn' })).toBe('thing:spawn:3')
		expect(targetFromKey('doodad:7')).toEqual({ doodad: 7 })
		expect(targetFromKey('thing:spawn:3')).toEqual({ thing: 3, kind: 'spawn' })
		expect(targetFromKey('kind:units')).toBeUndefined()
		expect(targetFromKey('object:x')).toBeUndefined()
	})

	it('hides and locks things by id, kept with the map and counted as a change, and nothing of it reaches a game', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const b = editor.objects.place('footman', 1, { x: 4, z: 2 })!
		const oak = editor.markers.addDoodad('trees/oak.glb', { x: 6, z: 6 })!
		const { state, redrawn } = stateOver(editor)
		const version = editor.version
		const steps = editor.steps.undo.length
		state.setHidden([{ object: a.id }, { doodad: oak.id }], true)
		state.setLocked([{ object: b.id }], true)
		expect(state.isHidden({ object: a.id })).toBe(true)
		expect(state.isHidden({ object: b.id })).toBe(false)
		expect(state.isLocked({ object: b.id })).toBe(true)
		expect(state.isHidden({ doodad: oak.id })).toBe(true)
		expect(redrawn()).toBe(2)
		expect(editor.version).toBeGreaterThan(version)
		// no step of the history: undo has nothing more to bring back than before
		expect(editor.steps.undo.length).toBe(steps)
		// kept with the map, as plain data
		expect(editor.map.editor).toEqual({ hidden: [{ object: a.id }, { doodad: oak.id }], locked: [{ object: b.id }] })
		expect(editorDataOf(parseMap(JSON.parse(mapText(editor.map))))).toEqual(editor.map.editor)
		// a game is given the map without it
		expect(withoutEditor(editor.map).editor).toBeUndefined()
		expect(withoutEditor(editor.map).objects).toBe(editor.map.objects)
		// shown and unlocked again: nothing is left in the data
		state.setHidden([{ object: a.id }, { doodad: oak.id }], false)
		state.setLocked([{ object: b.id }], false)
		expect(editor.map.editor).toBeUndefined()
	})

	it('forgets what is taken off the map in the step that takes it, and an undo puts both back (ED1)', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const b = editor.objects.place('footman', 1, { x: 4, z: 2 })!
		const oak = editor.markers.addDoodad('trees/oak.glb', { x: 6, z: 6 })!
		const { state } = stateOver(editor)
		state.setHidden([{ object: a.id }], true)
		state.setLocked([{ doodad: oak.id }], true)
		const group = state.createGroup([{ object: a.id }, { object: b.id }], { name: 'gate' })
		// a and the oak deleted, each as a step, as the selection's Delete and a doodad's are
		editor.objects.removeObjects([a.id])
		editor.markers.removeDoodads([oak.id])
		expect(state.isHidden({ object: a.id })).toBe(false)
		expect(state.isLocked({ doodad: oak.id })).toBe(false)
		expect(state.membersOf(group.id)).toEqual([{ object: b.id }])
		expect(editor.map.editor?.hidden ?? []).toEqual([])
		// a thing made later is not hidden, nor in the group, for the one that was
		const later = editor.objects.place('footman', 1, { x: 8, z: 8 })!
		expect(state.isHidden({ object: later.id })).toBe(false)
		editor.undo()
		editor.undo()
		editor.undo()
		expect(state.isHidden({ object: a.id })).toBe(true)
		expect(state.isLocked({ doodad: oak.id })).toBe(true)
		expect(state.membersOf(group.id)).toEqual([{ object: a.id }, { object: b.id }])
		editor.redo()
		expect(state.isHidden({ object: a.id })).toBe(false)
		expect(state.membersOf(group.id)).toEqual([{ object: b.id }])
	})

	it('is no part of a step that puts the map’s data back: undo leaves what was hidden since as it is (bug 1)', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const b = editor.objects.place('footman', 1, { x: 4, z: 2 })!
		const { state } = stateOver(editor)
		state.setHidden([{ object: a.id }], true)
		// a step that keeps the map's data as it was (the rules' data, the look...)
		editor.info.setData('waves', 3)
		state.setHidden([{ object: b.id }], true)
		state.setLocked([{ object: a.id }], true)
		editor.undo()
		expect(editor.map.data.waves).toBeUndefined()
		expect(state.isHidden({ object: a.id })).toBe(true)
		expect(state.isHidden({ object: b.id })).toBe(true)
		expect(state.isLocked({ object: a.id })).toBe(true)
		editor.redo()
		expect(editor.map.data.waves).toBe(3)
		expect(state.isHidden({ object: b.id })).toBe(true)
		// and a step of the whole map (a resize) the same
		editor.ground.resize({ left: 0, right: 4, top: 0, bottom: 4 })
		state.setHidden([{ object: b.id }], false)
		editor.undo()
		expect(editor.map.width).toBe(16)
		expect(state.isHidden({ object: b.id })).toBe(false)
		expect(state.isHidden({ object: a.id })).toBe(true)
	})

	it('is in no step at all: a step holds what it changed, thing by thing and value by value (D4)', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry, undefined, {
			kinds: [{ id: 'spawner', name: 'Spawner' }]
		})
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const spawner = editor.things.addThing('spawner', { x: 5, z: 5 })!
		const lamp = editor.look.addLight({ x: 8, z: 8 })
		const other = editor.look.addLight({ x: 9, z: 9 })
		const { state } = stateOver(editor)
		const operations: Operation[] = []
		editor.onOperation((operation) => operations.push(operation))
		// hide, move a thing of the game's own and a light, hide again, undo both moves: both are still hidden
		state.setHidden([{ object: a.id }], true)
		editor.things.setThing('spawner', spawner.id, { x: 6 })
		editor.look.setLight(lamp.id, { x: 10 })
		state.setHidden([{ thing: spawner.id, kind: 'spawner' }, { light: lamp.id }], true)
		editor.undo()
		editor.undo()
		expect(editor.things.thing('spawner', spawner.id)!.x).toBe(5)
		expect(editor.look.lights.find((light) => light.id === lamp.id)!.x).toBe(8)
		expect(state.isHidden({ object: a.id })).toBe(true)
		expect(state.isHidden({ thing: spawner.id, kind: 'spawner' })).toBe(true)
		expect(state.isHidden({ light: lamp.id })).toBe(true)
		editor.redo()
		editor.redo()
		expect(editor.look.lights.find((light) => light.id === lamp.id)!.x).toBe(10)
		// each step holds the one thing it changed, by its kind: not the map's data or its look whole
		const [moved, lit] = operations
		expect(moved.items).toEqual({
			'kind:spawner': [{ id: spawner.id, before: expect.objectContaining({ x: 5 }), after: expect.objectContaining({ x: 6 }) }]
		})
		expect(moved.values).toEqual([])
		expect(lit.items).toEqual({ lights: [{ id: lamp.id, before: expect.objectContaining({ x: 8 }), after: expect.objectContaining({ x: 10 }) }] })
		expect(lit.items.lights!.some((patch) => patch.id === other.id)).toBe(false)
		// a key of the data is that key alone
		editor.info.setData('waves', 3)
		expect(operations.at(-1)).toMatchObject({ items: {}, values: [{ key: 'data:waves', after: 3 }] })
		expect(operations.at(-1)!.values).toHaveLength(1)
		// and what the editor keeps of its own is in none of them
		expect(JSON.stringify(operations)).not.toContain('hidden')
	})

	it('keeps the instances of prefabs one by one: a rename is undone without taking back what was hidden since', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const file = { name: 'pair', version: 1, contents: editor.batch.copy({ objects: [a.id] }) }
		const placed = editor.prefabs.placePrefab(file, { x: 8, z: 8 })!
		const { state } = stateOver(editor)
		const operations: Operation[] = []
		editor.onOperation((operation) => operations.push(operation))
		editor.prefabs.renamePrefabInstances('pair', 'twins')
		expect(operations.at(-1)!.items).toEqual({ prefabs: [expect.objectContaining({ id: placed.id })] })
		state.setHidden([{ object: a.id }], true)
		editor.undo()
		expect(editor.prefabs.prefabInstance(placed.id)!.prefab).toBe('pair')
		expect(state.isHidden({ object: a.id })).toBe(true)
	})

	it('keeps the views on the keys with the map: set, read back, kept through what is pruned, and none for a key with none', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const { state } = stateOver(editor)
		expect(state.view(3)).toBeUndefined()
		const pose = { x: 8, z: 5, distance: 20, yaw: 0.4, pitch: 0.9 }
		state.setView(3, pose)
		state.setView(7, { ...pose, x: 1 })
		expect(state.view(3)).toEqual(pose)
		expect(state.view(7)?.x).toBe(1)
		// a copy: changing what was read changes nothing kept
		state.view(3)!.x = 99
		expect(state.view(3)?.x).toBe(8)
		expect(editor.map.editor).toEqual({ views: { '3': pose, '7': { ...pose, x: 1 } } })
		// a key kept again is the later one
		state.setView(3, { ...pose, distance: 40 })
		expect(state.view(3)?.distance).toBe(40)
		// with what is hidden, which a prune of what is gone does not take away
		state.setHidden([{ object: a.id }], true)
		state.prune(() => false)
		expect(state.view(3)?.distance).toBe(40)
		expect(editorDataOf(parseMap(JSON.parse(mapText(editor.map)))).views!['7'].x).toBe(1)
		// nothing of it reaches a game
		expect(withoutEditor(editor.map).editor).toBeUndefined()
	})

	it('isolates a few: everything else is hidden until it stops, and nothing of it is kept', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const a = editor.objects.place('footman', 1, { x: 2, z: 2 })!
		const b = editor.objects.place('footman', 1, { x: 4, z: 2 })!
		const { state } = stateOver(editor)
		state.isolate([{ object: a.id }])
		expect(state.isolating).toBe(true)
		expect(state.isHidden({ object: a.id })).toBe(false)
		expect(state.isHidden({ object: b.id })).toBe(true)
		expect(state.isolatedTargets()).toEqual([{ object: a.id }])
		expect(editor.map.editor).toBeUndefined()
		state.stopIsolating()
		expect(state.isHidden({ object: b.id })).toBe(false)
		// isolating nothing is no isolating
		state.isolate([])
		expect(state.isolating).toBe(false)
	})

	it('groups things, one level deep: made, renamed, added to, taken out of, ungrouped with its members free', () => {
		const editor = new MapEditor(createMap({ width: 16, depth: 16, tileset: [] }), registry)
		const [a, b, c] = [2, 4, 6].map((x) => editor.objects.place('footman', 1, { x, z: 2 })!)
		const { state } = stateOver(editor)
		const camp = state.createGroup([{ object: a.id }, { object: b.id }])
		expect(camp).toMatchObject({ id: 1, name: 'Group 1', members: [{ object: a.id }, { object: b.id }] })
		expect(state.groupOf({ object: a.id })?.id).toBe(1)
		expect(state.groupOf({ object: c.id })).toBeUndefined()
		state.renameGroup(1, ' Camp ')
		expect(state.group(1)?.name).toBe('Camp')
		// a group in the group: its members leave the groups they were in
		const inner = state.createGroup([{ object: b.id }], { name: 'Guards', parent: 1 })
		expect(inner.parent).toBe(1)
		expect(state.group(1)?.members).toEqual([{ object: a.id }])
		expect(state.membersOf(1)).toEqual([{ object: a.id }])
		expect(state.membersOf(1, true)).toEqual([{ object: a.id }, { object: b.id }])
		expect(state.childGroups(1).map((group) => group.id)).toEqual([2])
		// no deeper than one level: a group under the inner one goes at the top
		expect(state.createGroup([{ object: c.id }], { parent: 2 }).parent).toBeUndefined()
		state.addToGroup(1, [{ object: c.id }])
		expect(state.group(3)?.members).toEqual([])
		expect(state.membersOf(1)).toEqual([{ object: a.id }, { object: c.id }])
		state.removeFromGroups([{ object: c.id }])
		expect(state.membersOf(1)).toEqual([{ object: a.id }])
		// the whole group taken away: the inner one goes up a level
		state.ungroup(1)
		expect(state.group(1)).toBeUndefined()
		expect(state.group(2)?.parent).toBeUndefined()
		expect(state.groupOf({ object: a.id })).toBeUndefined()
		// what is gone from the map is pruned
		state.setHidden([{ object: b.id }], true)
		editor.objects.removeObjects([b.id])
		state.prune((target) => !('object' in target) || editor.map.objects.some((object) => object.id === target.object))
		expect(state.hidden()).toEqual([])
		expect(state.group(2)?.members).toEqual([])
	})
})
