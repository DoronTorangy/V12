/**
 * Find references and Replace with (master plan FB4): where a thing is named over the map (placed objects, camps and
 * their @groups, random groups, the game's fields), the prefabs, the cinematics and what the game says; a reference
 * read from words; a type, a model and a prefab replaced with another as one step, what is kept and what is refused
 */
import { createMap, createRegistry, type Rules } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import type { CinematicDef } from '@v12-engine/client'
import { MapEditor, type PrefabFile } from '#editor/editor/MapEditor'
import { findReferences, referenceFromWords, referenceLabel, referenceOf, referenceTargets } from '#editor/editor/references'

const game: Rules = {
	id: 'refs-test',
	name: 'Refs',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8 },
		{ id: 'knight', name: 'Knight', kind: 'unit', radius: 0.6, stats: { health: 200, moveSpeed: 5 }, sight: 8 },
		{ id: 'farm', name: 'Farm', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 400 }, sight: 6 },
		{ id: 'tower', name: 'Tower', kind: 'building', radius: 1.5, footprint: { w: 3, d: 3 }, stats: { health: 600 }, sight: 8 }
	],
	victory: null,
	editor: {
		fields: [
			{ id: 'spawns', name: 'Spawns', kind: 'unit', for: ['tower'] },
			{ id: 'area', name: 'Area', kind: 'region', for: 'camp' }
		],
		// what the game names on its own: a wave of knights
		references: (ref) => ('type' in ref && ref.type === 'knight' ? [{ what: 'wave', where: 'wave 3' }] : [])
	}
}
const registry = createRegistry(game)

/** A map with footmen, a knight, a tower that spawns footmen, a camp of footmen and elites in a region, two oaks */
function mapWith() {
	const editor = new MapEditor(createMap({ width: 40, depth: 40, tileset: [] }), registry)
	const footmen = [10, 12, 14].map((x) => editor.objects.place('footman', 1, { x, z: 10 }, 1.5)!)
	footmen[0].name = 'Aldric'
	const knight = editor.objects.place('knight', 2, { x: 20, z: 10 })!
	const tower = editor.objects.place('tower', 1, { x: 30, z: 30 })!
	tower.data = { spawns: 'footman' }
	const region = editor.markers.addRegion({ kind: 'rect', x: 4, z: 20, width: 6, depth: 6 }, 'Gate')!
	const camp = editor.objects.addCamp({ x: 6, z: 22 }, ['footman', '@elites'])!
	camp.data = { area: region.id }
	editor.info.setRandomGroups([{ name: 'elites', choices: [{ type: 'knight', weight: 1 }] }])
	const oaks = [
		{ x: 5, z: 5 },
		{ x: 7, z: 5 }
	].map((at) => editor.markers.addDoodad('trees/oak.glb', at, { yaw: 1 })!)
	return { editor, footmen, knight, tower, region, camp, oaks }
}

const prefabOf = (editor: MapEditor, name: string, ids: number[]): PrefabFile => ({
	name,
	version: 1,
	contents: editor.batch.copy({ objects: ids })
})

describe('find references', () => {
	it('finds a type where it is placed, in camps and their @groups, in random groups, in the game’s fields, in prefabs, in cinematics and as the game says', () => {
		const { editor, footmen, knight, tower, camp } = mapWith()
		const prefabs = new Map([['outpost', prefabOf(editor, 'outpost', [knight.id])]])
		const cinematic = {
			id: 'intro',
			lanes: [],
			markers: [],
			refs: { foe: { query: { type: 'knight', near: 'Aldric' } } }
		} as unknown as CinematicDef
		const source = { map: editor.map, registry, prefabs, cinematics: new Map([['intro', cinematic]]), game: game.editor!.references }
		const of = (ref: Parameters<typeof findReferences>[0]) => findReferences(ref, source).map((use) => `${use.what}@${use.where}`)
		expect(of({ type: 'footman' })).toEqual(['placed@New map', 'placed@New map', 'placed@New map', 'camp@New map', 'field Spawns@New map'])
		expect(findReferences({ type: 'footman' }, source).map((use) => use.select)).toEqual([
			{ object: footmen[0].id },
			{ object: footmen[1].id },
			{ object: footmen[2].id },
			{ camp: camp.id },
			{ object: tower.id }
		])
		expect(of({ type: 'knight' })).toEqual([
			'placed@New map',
			'random group@elites',
			'camp of @elites@New map',
			'prefab@outpost',
			'cinematic@intro',
			'wave@wave 3'
		])
		expect(referenceTargets(findReferences({ type: 'knight' }, source))).toEqual([{ object: knight.id }, { camp: camp.id }])
	})

	it('finds a path in the first orders that follow it, and a region in the look’s places over it and the detail levels that name it', () => {
		const { editor, footmen, oaks } = mapWith()
		editor.markers.addPath(
			[
				{ x: 10, z: 10 },
				{ x: 30, z: 10 }
			],
			'road'
		)
		editor.objects.setProperties([footmen[1].id], { orders: [{ kind: 'patrol', path: 'road' }] })
		const mist = editor.look.add('mistAreas', { shape: { region: 'Gate' }, density: 0.5 })
		editor.look.add('mistAreas', { shape: { kind: 'circle', x: 30, z: 30, radius: 3 }, density: 0.5 })
		editor.markers.setDoodad(oaks[0].id, { detail: { levels: [{}, { draw: 'none', region: '!Gate' }] } })
		editor.look.setEnvironment({ detail: { models: { 'trees/oak.glb': [{}, { draw: 'impostor', load: { region: 'Gate' } }] } } })
		const source = { map: editor.map, registry }
		expect(findReferences({ path: 'road' }, source)).toEqual([
			expect.objectContaining({ what: 'first orders', where: 'New map', select: { object: footmen[1].id } })
		])
		const uses = findReferences({ region: 'Gate' }, source)
		expect(uses).toContainEqual(expect.objectContaining({ what: 'mist area', select: { mistArea: mist.id } }))
		expect(uses).toContainEqual(expect.objectContaining({ what: 'detail level', select: { doodad: oaks[0].id } }))
		expect(uses).toContainEqual({ what: 'detail level of trees/oak.glb', where: 'New map' })
		expect(uses.filter((use) => use.what === 'mist area')).toHaveLength(1)
	})

	it('finds an item’s type in the map’s item tables, and what drops from them (ED2)', () => {
		const { editor, knight } = mapWith()
		const map = editor.map
		map.itemTables = [
			{ name: 'boss loot', items: [{ item: 'farm', weight: 1 }] },
			{ name: 'trash', items: [{ item: 'tower', weight: 1 }] }
		]
		knight.drops = 'boss loot'
		const uses = findReferences({ type: 'farm' }, { map, registry })
		expect(uses).toContainEqual({ what: 'item table', where: 'boss loot' })
		expect(uses).toContainEqual(expect.objectContaining({ what: 'drops from boss loot', select: { object: knight.id } }))
		expect(uses.some((use) => use.where === 'trash')).toBe(false)
	})

	it('finds a model, a region, and a thing named on the map', () => {
		const { editor, footmen, oaks, camp } = mapWith()
		const cinematic = {
			id: 'intro',
			lanes: [],
			markers: [],
			refs: { hero: { name: 'Aldric' }, zone: { region: 'Gate' } },
			preload: { models: ['trees/oak.glb'] }
		} as unknown as CinematicDef
		const source = { map: editor.map, registry, cinematics: new Map([['intro', cinematic]]) }
		const of = (ref: Parameters<typeof findReferences>[0]) => findReferences(ref, source).map((use) => `${use.what}@${use.where}`)
		expect(of({ model: 'trees/oak.glb' })).toEqual(['doodad@New map', 'doodad@New map', 'cinematic@intro'])
		expect(findReferences({ model: 'trees/oak.glb' }, source)[1].select).toEqual({ doodad: oaks[1].id })
		expect(of({ region: 'Gate' })).toEqual(['field Area@New map', 'cinematic@intro'])
		expect(findReferences({ region: 'Gate' }, source)[0].select).toEqual({ camp: camp.id })
		expect(of({ name: 'Aldric' })).toEqual(['named@New map', 'cinematic@intro'])
		expect(findReferences({ name: 'Aldric' }, source)[0].select).toEqual({ object: footmen[0].id })
		expect(of({ region: 'Nowhere' })).toEqual([])
		// what a selected thing is referred to by
		expect(referenceOf({ region: editor.map.regions[0].id }, editor.map)).toEqual({ region: 'Gate' })
		expect(referenceOf({ object: footmen[0].id }, editor.map)).toEqual({ name: 'Aldric' })
		expect(referenceOf({ object: footmen[1].id }, editor.map)).toBeUndefined()
		expect(referenceLabel({ type: 'footman' }, registry)).toBe('Footman')
		expect(referenceLabel({ model: 'trees/oak.glb' })).toBe('oak.glb')
	})

	it('reads a reference from words: a type by id or name, a model, a prefab, a region, a named thing', () => {
		const { editor } = mapWith()
		const source = { map: editor.map, registry, prefabs: new Map([['outpost', prefabOf(editor, 'outpost', [])]]) }
		expect(referenceFromWords('footman', source)).toEqual({ type: 'footman' })
		expect(referenceFromWords(' Knight ', source)).toEqual({ type: 'knight' })
		expect(referenceFromWords('trees/oak.glb', source)).toEqual({ model: 'trees/oak.glb' })
		expect(referenceFromWords('outpost', source)).toEqual({ prefab: 'outpost' })
		expect(referenceFromWords('Gate', source)).toEqual({ region: 'Gate' })
		expect(referenceFromWords('Aldric', source)).toEqual({ name: 'Aldric' })
		expect(referenceFromWords('nothing-like-this', source)).toBeUndefined()
	})
})

describe('replace with', () => {
	it('makes objects another type as one step, keeping owner, facing, name and fields; undone as one', () => {
		const { editor, footmen, tower } = mapWith()
		const done = editor.objects.replaceType(
			footmen.map((each) => each.id),
			'knight'
		)
		expect(done).toEqual({ replaced: footmen.map((each) => each.id), refused: [] })
		const knights = editor.map.objects.filter((object) => footmen.some((each) => each.id === object.id))
		expect(knights.map((object) => [object.type, object.owner, object.facing, object.name])).toEqual([
			['knight', 1, 1.5, 'Aldric'],
			['knight', 1, 1.5, undefined],
			['knight', 1, 1.5, undefined]
		])
		// a building keeps the game's fields
		expect(editor.objects.replaceType([tower.id], 'farm').replaced).toEqual([tower.id])
		expect(editor.map.objects.find((object) => object.id === tower.id)).toMatchObject({ type: 'farm', data: { spawns: 'footman' } })
		editor.undo()
		expect(editor.map.objects.find((object) => object.id === tower.id)?.type).toBe('tower')
		editor.undo()
		expect(editor.map.objects.filter((object) => object.type === 'footman')).toHaveLength(3)
	})

	it('refuses an object whose new footprint does not fit where it stands, and says why', () => {
		const { editor } = mapWith()
		// a farm right beside the tower (cells 29 to 31): as a tower (cells 27 to 29) it would overlap it
		const farm = editor.objects.place('farm', 1, { x: 28, z: 30 })!
		const alone = editor.objects.place('farm', 1, { x: 10, z: 30 })!
		const done = editor.objects.replaceType([farm.id, alone.id], 'tower')
		expect(done.replaced).toEqual([alone.id])
		expect(done.refused).toEqual([{ id: farm.id, why: 'Something is in the way' }])
		expect(editor.map.objects.find((object) => object.id === farm.id)?.type).toBe('farm')
		expect(editor.objects.replaceType([alone.id], 'nothing').refused[0].why).toMatch(/Unknown type/)
	})

	it('gives doodads another model, turned as they were, and prefab instances another prefab, as one step each', () => {
		const { editor, oaks, footmen, knight } = mapWith()
		expect(
			editor.markers.replaceModel(
				oaks.map((each) => each.id),
				'trees/pine.glb'
			)
		).toBe(2)
		expect(editor.map.doodads.map((doodad) => [doodad.model, doodad.yaw])).toEqual([
			['trees/pine.glb', 1],
			['trees/pine.glb', 1]
		])
		editor.undo()
		expect(editor.map.doodads.map((doodad) => doodad.model)).toEqual(['trees/oak.glb', 'trees/oak.glb'])

		const camp = prefabOf(editor, 'camp', [footmen[1].id, footmen[2].id])
		const outpost = prefabOf(editor, 'outpost', [knight.id])
		const instance = editor.prefabs.placePrefab(camp, { x: 20, z: 30 }, { turn: 1 })!
		const before = editor.map.objects.length
		expect(editor.prefabs.replacePrefabInstances([instance.id], outpost)).toBe(1)
		const replaced = editor.prefabs.prefabInstance(instance.id)!
		expect(replaced.prefab).toBe('outpost')
		expect(Object.keys(replaced.parts.objects ?? {})).toHaveLength(1)
		// the two footmen of the camp are gone, the knight of the outpost stands in their place, turned as the camp was
		expect(editor.map.objects.length).toBe(before - 1)
		expect(editor.prefabs.prefabPose(replaced).turn).toBeCloseTo(1, 5)
		editor.undo()
		expect(editor.prefabs.prefabInstance(instance.id)?.prefab).toBe('camp')
		expect(editor.map.objects.length).toBe(before)
	})
})
