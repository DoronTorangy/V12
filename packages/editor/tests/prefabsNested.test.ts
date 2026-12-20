/**
 * Nested prefabs and variants (EQ18): a prefab inside a prefab, unpacked into the instance as it is placed and
 * followed by an update when the prefab inside changes; a variant, its source's parts with fields of its own; a prefab
 * that holds itself and a variant of a prefab with no file, said
 */
import { describe, expect, it } from 'vitest'
import { createMap, createRegistry, nestedPartId } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import {
	overridesOf,
	ownParts,
	prefabBehind,
	prefabFileProblems,
	type PrefabFile,
	prefabsWithin,
	resolvePrefab,
	resolvePrefabs
} from '#editor/editor/map/prefabs'
import { editedGame } from './game'

const registry = createRegistry(editedGame())

/** A tower with a flag beside it, around its middle: the same ids each time */
const towerFile: PrefabFile = (() => {
	const one = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
	const made = one.objects.place('tower', 1, { x: 10, z: 10 })!
	const flag = one.markers.addDoodad('props/flag.glb', { x: 12, z: 10 })
	return { name: 'tower', version: 1, contents: one.batch.copy({ objects: [made.id], doodads: [flag.id] }) }
})()
const tower = (): PrefabFile => structuredClone(towerFile)

const empty = () => ({ kind: 'v12-clip' as const, objects: [], camps: [], regions: [], points: [], paths: [], doodads: [] })

/** A gate: two of the tower prefab, one turned a half, and a camp of its own between them */
const gate = (): PrefabFile => {
	const one = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
	const camp = one.objects.addCamp({ x: 10, z: 10 }, ['creep'])!
	return {
		name: 'gate',
		version: 1,
		contents: one.batch.copy({ camps: [camp.id] }),
		prefabs: [
			{ id: 1, prefab: 'tower', x: -6, z: 0 },
			{ id: 2, prefab: 'tower', x: 6, z: 0, turn: Math.PI }
		]
	}
}

const files = (...list: PrefabFile[]) => resolvePrefabs(new Map(list.map((file) => [file.name, file])))

describe('a prefab inside a prefab', () => {
	it('is read through: its parts in the outer one’s copy, where it says, under ids of their own', () => {
		const read = files(tower(), gate())
		const outer = read.get('gate')!
		// its own camp, and two towers and two flags of the prefab inside it
		expect(outer.contents.camps).toHaveLength(1)
		expect(outer.contents.objects).toHaveLength(2)
		expect(outer.contents.doodads).toHaveLength(2)
		expect(outer.own!.objects).toHaveLength(0)
		expect(outer.sources).toEqual({ tower: 1 })
		const towerId = tower().contents.objects[0].id
		expect(outer.contents.objects.map((o) => o.id).sort()).toEqual([nestedPartId(1, towerId), nestedPartId(2, towerId)].sort())
		// each where it says, the turned one's flag on its other side: both flags between the towers
		const flags = outer.contents.doodads.map((d) => d.x).sort((a, b) => a - b)
		const towers = outer.contents.objects.map((o) => o.x).sort((a, b) => a - b)
		expect(towers[0]).toBeCloseTo(-7, 1)
		expect(towers[1]).toBeCloseTo(7, 1)
		expect(flags[0]).toBeCloseTo(-5, 1)
		expect(flags[1]).toBeCloseTo(5, 1)
		// ids below the own ones, that do not meet, a level down too; the same each time
		expect(nestedPartId(2, 5)).toBeLessThan(0)
		expect(nestedPartId(2, 5)).toBe(nestedPartId(2, 5))
		expect(new Set([nestedPartId(2, 5), nestedPartId(5, 2), nestedPartId(3, nestedPartId(2, 5)), nestedPartId(2, nestedPartId(3, 5))]).size).toBe(4)
		expect(ownParts(outer.contents).camps).toHaveLength(1)
		expect(ownParts(outer.contents).objects).toHaveLength(0)
		expect(prefabsWithin(outer, (name) => read.get(name))).toEqual(new Set(['tower']))
	})

	it('is placed with the outer one as one instance; the prefab inside changed, the instance is behind and follows, keeping what was changed here', () => {
		let read = files(tower(), gate())
		const map = new MapEditor(createMap({ width: 96, depth: 96 }), registry)
		const instance = map.prefabs.placePrefab(read.get('gate')!, { x: 40, z: 40 })!
		expect(map.map.objects).toHaveLength(2)
		expect(instance.sources).toEqual({ tower: 1 })
		expect(prefabBehind(instance, read.get('gate'))).toBe(false)
		// the designer turns the first tower of this instance
		const towerId = tower().contents.objects[0].id
		const first = instance.parts.objects![nestedPartId(1, towerId)]
		map.objects.transform([first], { facing: 1 })
		// the tower prefab, a version on: a barracks
		const next = tower()
		next.version = 2
		next.contents.objects[0].type = 'barracks'
		read = files(next, gate())
		expect(read.get('gate')!.version).toBe(1)
		expect(read.get('gate')!.sources).toEqual({ tower: 2 })
		expect(prefabBehind(instance, read.get('gate'))).toBe(true)
		expect(map.prefabs.prefabProblems(read).map((problem) => problem.rule)).toEqual(['prefab-behind'])
		map.prefabs.updatePrefab(instance, read.get('gate')!)
		const updated = map.prefabs.prefabInstance(instance.id)!
		expect(map.map.objects.map((o) => o.type)).toEqual(['barracks', 'barracks'])
		expect(map.objects.object(first)!.facing).toBe(1)
		expect(updated.sources).toEqual({ tower: 2 })
		expect(prefabBehind(updated, read.get('gate'))).toBe(false)
		expect(map.prefabs.prefabProblems(read)).toEqual([])
		// one step: undone, the towers again
		map.undo()
		expect(map.map.objects.map((o) => o.type)).toEqual(['tower', 'tower'])
	})

	it('is made from a whole instance among what is saved: where it stands, turned, and what was changed of it', () => {
		const read = files(tower())
		const map = new MapEditor(createMap({ width: 96, depth: 96 }), registry)
		const inner = map.prefabs.placePrefab(read.get('tower')!, { x: 30, z: 40 }, { turn: Math.PI / 2 })!
		const own = map.objects.place('tower', 1, { x: 50, z: 40 })!
		// the instance's flag taken away here: the prefab inside the new one leaves it out
		map.markers.removeDoodads([...map.prefabs.instanceParts(inner).doodads!])
		const ids = { objects: [own.id, ...map.prefabs.instanceParts(inner).objects!] }
		expect(map.prefabs.wholeInstances(ids).map((instance) => instance.id)).toEqual([inner.id])
		const { middle } = map.batch.copied(ids)
		const nested = map.prefabs.nestedOf(inner, 1, middle)
		expect(nested.prefab).toBe('tower')
		expect(nested.x).toBeCloseTo(30 - middle.x, 1)
		expect(nested.turn).toBeCloseTo(Math.PI / 2, 2)
		expect(nested.without).toEqual({ doodads: [tower().contents.doodads[0].id] })
		expect(nested.over).toBeUndefined()
	})

	it('that holds itself is said, and not read through past the first', () => {
		const loop: PrefabFile = { name: 'loop', version: 1, contents: empty(), prefabs: [{ id: 1, prefab: 'ring', x: 0, z: 0 }] }
		const ring: PrefabFile = { name: 'ring', version: 1, contents: tower().contents, prefabs: [{ id: 1, prefab: 'loop', x: 4, z: 0 }] }
		const all = new Map([
			['loop', loop],
			['ring', ring]
		])
		const resolved = resolvePrefab(loop, (name) => all.get(name))
		expect(resolved.problems.map((problem) => problem.rule)).toContain('prefab-loop')
		expect(resolved.contents.objects).toHaveLength(1)
		const problems = prefabFileProblems(all)
		expect(problems.map((problem) => problem.rule)).toEqual(['prefab-loop', 'prefab-loop'])
		expect(problems[0].message).toMatch(/loop › ring › loop/)
		// a prefab inside of one that has no file
		const lost: PrefabFile = { name: 'lost', version: 1, contents: empty(), prefabs: [{ id: 1, prefab: 'gone', x: 0, z: 0 }] }
		expect(prefabFileProblems(new Map([['lost', lost]]))[0]).toMatchObject({
			rule: 'prefab-source-missing',
			message: 'The prefab lost holds gone, which has no file'
		})
	})
})

describe('a variant of a prefab', () => {
	it('is its source’s parts with the fields it overrides, less what it leaves out, with what it adds; its source changed, it follows', () => {
		const source = tower()
		const towerId = source.contents.objects[0].id
		const flagId = source.contents.doodads[0].id
		const extra = { ...source.contents.objects[0], id: 7, type: 'supply', x: 0, z: 4 }
		const variant: PrefabFile = {
			name: 'red-tower',
			version: 1,
			contents: { ...empty(), objects: [extra] },
			variant: { of: 'tower', over: { objects: { [towerId]: { owner: 2 } } }, without: { doodads: [flagId] } }
		}
		let read = files(source, variant)
		const made = read.get('red-tower')!
		expect(made.contents.objects.map((o) => [o.type, o.owner])).toEqual([
			['tower', 2],
			['supply', 1]
		])
		expect(made.contents.doodads).toHaveLength(0)
		expect(made.sources).toEqual({ tower: 1 })
		// placed, then the source moves its tower: the variant's instance is behind, and follows, its owner its own still
		const map = new MapEditor(createMap({ width: 64, depth: 64 }), registry)
		const instance = map.prefabs.placePrefab(made, { x: 30, z: 30 })!
		const next = tower()
		next.version = 2
		next.contents.objects[0].look = 'stone'
		read = files(next, variant)
		expect(prefabBehind(instance, read.get('red-tower'))).toBe(true)
		map.prefabs.updatePrefab(instance, read.get('red-tower')!)
		const placed = map.objects.object(instance.parts.objects![towerId])!
		expect(placed.look).toBe('stone')
		expect(placed.owner).toBe(2)
	})

	it('is written as what it sets apart from its source: overrides, parts left out, parts added', () => {
		const source = tower().contents
		const now = structuredClone(source)
		now.objects[0].owner = 2
		now.objects[0].facing = (now.objects[0].facing ?? 0) + 1e-9
		now.doodads = []
		now.camps.push({ id: 5, x: 0, z: 3, units: ['creep'] })
		const { over, without, added } = overridesOf(source, now)
		// a facing turned there and back is no change
		expect(over).toEqual({ objects: { [source.objects[0].id]: { owner: 2 } } })
		expect(without).toEqual({ doodads: [source.doodads[0].id] })
		expect(added.camps).toEqual([{ id: 5, x: 0, z: 3, units: ['creep'] }])
	})

	it('of a prefab that has no file is said', () => {
		const variant: PrefabFile = { name: 'orphan', version: 1, contents: empty(), variant: { of: 'nowhere' } }
		expect(prefabFileProblems(new Map([['orphan', variant]]))).toEqual([
			{ rule: 'prefab-source-missing', message: 'The prefab orphan is a variant of nowhere, which has no file' }
		])
	})
})
