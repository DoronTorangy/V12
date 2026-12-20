/**
 * Names: what the editor names on a map, the rules find by that name (`world.named`), and so with what code names
 * itself. No coordinates copied from the editor into a game's code
 */
import { describe, expect, it } from 'vitest'
import {
	campNamed,
	createMap,
	createRegistry,
	createWorldFromMap,
	decodeSave,
	defineHook,
	encodeSave,
	loadWorld,
	MAP_NEUTRAL,
	parseMap,
	saveWorld,
	serializeMap
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { run, testWorld } from '@v12-engine/engine/testing'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()
const PLAYER = 1

const registry = createRegistry(fixture)
const editorFor = () => new MapEditor(createMap({ width: 48, depth: 48 }), registry)

describe('names in a world', () => {
	it('find what was named when it was made, for as long as it lives', async () => {
		const world = await testWorld(fixture)
		const gate = world.spawn('tower', PLAYER, { x: 20, z: 20 }, { name: 'gate' })
		const other = world.spawn('soldier', PLAYER, { x: 25, z: 25 })
		expect(world.named('gate')).toBe(gate)
		expect(world.nameOf(gate)).toBe('gate')
		expect(world.nameOf(other)).toBeUndefined()
		expect(world.named('bridge')).toBeUndefined()
		world.kill(gate)
		expect(world.named('gate')).toBeUndefined()
		// the name of the dead is free
		const rebuilt = world.spawn('tower', PLAYER, { x: 30, z: 20 }, { name: 'gate' })
		run(world, 1)
		expect(world.named('gate')).toBe(rebuilt)
	})

	it('are given and taken in code, one name to one entity', async () => {
		const world = await testWorld(fixture)
		const a = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const b = world.spawn('soldier', PLAYER, { x: 22, z: 20 })
		world.setName(a, 'scout')
		expect(world.named('scout')).toBe(a)
		expect(() => world.setName(b, 'scout')).toThrow(/"scout" is the name of soldier#\d+ already/)
		// another name for it: the first is free again
		world.setName(a, 'runner')
		expect(world.named('scout')).toBeUndefined()
		world.setName(b, 'scout')
		expect([world.nameOf(a), world.nameOf(b)]).toEqual(['runner', 'scout'])
		world.setName(a, undefined)
		expect(world.named('runner')).toBeUndefined()
		expect(world.nameOf(a)).toBeUndefined()
	})

	it('are known to the hooks that run when something appears', async () => {
		const seen: (string | undefined)[] = []
		const game = {
			...fixture,
			hooks: [...(fixture.hooks ?? []), defineHook({ hook: 'spawn', id: 'test.names', run: (world, entity) => void seen.push(world.nameOf(entity)) })]
		}
		const map = createMap({ width: 48, depth: 48 })
		map.objects.push({ id: 1, type: 'tower', owner: 1, x: 20, z: 20, facing: 0, scale: 1, name: 'gate' })
		await createWorldFromMap({ map, rules: game, seed: 1 })
		expect(seen).toEqual(['gate'])
	})

	it('come back from a save', async () => {
		const world = await testWorld(fixture)
		const gate = world.spawn('tower', PLAYER, { x: 20, z: 20 }, { name: 'gate' })
		run(world, 0.5)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixture })
		expect(loaded.named('gate')?.id).toBe(gate.id)
		expect(loaded.named('gate')?.def.id).toBe('tower')
	})
})

describe('names on a map', () => {
	it('are what the rules find things by in the world made from it', async () => {
		const editor = editorFor()
		const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 20, z: 20 })!
		const tower = editor.objects.place('tower', 1, { x: 30, z: 20 })!
		editor.objects.place('soldier', 1, { x: 32, z: 24 })
		const camp = editor.objects.addCamp({ x: 40, z: 40 }, ['creep', 'creep'])!
		expect(editor.names.setName({ object: mine.id }, 'rich mine')).toBeNull()
		expect(editor.names.setName({ object: tower.id }, 'gate')).toBeNull()
		expect(editor.names.setName({ camp: camp.id }, 'ogres')).toBeNull()
		editor.info.setData('difficulty', 'hard')
		editor.info.describe({ name: 'The pass' })
		// through a file, as a game would have it
		const map = parseMap(JSON.parse(JSON.stringify(serializeMap(editor.map))))
		const world = await createWorldFromMap({ map, rules: fixture, seed: 1 })
		expect(world.named('gate')?.def.id).toBe('tower')
		expect(world.named('gate')?.pos).toMatchObject({ x: tower.x, z: tower.z })
		expect(world.named('rich mine')?.def.id).toBe('mine')
		expect(campNamed(world, 'ogres')?.members).toHaveLength(2)
		expect(campNamed(world, 'gate')).toBeUndefined()
		// and what the map says that is not on it
		expect([world.map.name, world.map.data]).toEqual(['The pass', { difficulty: 'hard' }])
		// the world's own copy: a save has it, and the map is not changed through it
		world.map.data.difficulty = 'easy'
		expect(map.data.difficulty).toBe('hard')
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: fixture })
		expect([loaded.map.name, loaded.map.data]).toEqual(['The pass', { difficulty: 'easy' }])
		expect(loaded.named('gate')?.def.id).toBe('tower')
	})

	it('belong to one thing each, whatever it is', () => {
		const editor = editorFor()
		const a = editor.objects.place('tower', 1, { x: 20, z: 20 })!
		const b = editor.objects.place('tower', 1, { x: 30, z: 20 })!
		const camp = editor.objects.addCamp({ x: 40, z: 40 }, ['creep'])!
		expect(editor.names.setName({ object: a.id }, 'gate')).toBeNull()
		expect(editor.names.setName({ object: b.id }, 'gate')).toMatch(/"gate" is the name of something else/)
		expect(editor.names.setName({ camp: camp.id }, 'gate')).toMatch(/something else/)
		// its own name again is no clash
		expect(editor.names.setName({ object: a.id }, 'gate')).toBeNull()
		expect(editor.names.setName({ object: b.id }, '')).toMatch(/at least one letter/)
		expect(editor.names.setName({ object: b.id }, ' gate ')).toMatch(/no spaces around/)
		expect(editor.names.setName({ object: b.id }, 'x'.repeat(65))).toMatch(/at most 64/)
		expect(editor.names.setName({ object: 99 }, 'nobody')).toMatch(/not on the map/)
		expect(b.name).toBeUndefined()
		expect([...editor.names.all()]).toEqual([['gate', { object: a.id }]])
		// a refused name is no step of the history
		expect(editor.steps.undo[0]).toBe('Name it gate')
		// taken away, it is free for another
		expect(editor.names.setName({ object: a.id }, undefined)).toBeNull()
		expect(a).not.toHaveProperty('name')
		expect(editor.names.setName({ camp: camp.id }, 'gate')).toBeNull()
		expect(editor.steps.undo.slice(0, 2)).toEqual(['Name it gate', 'Take the name of gate away'])
		editor.undo()
		editor.undo()
		expect(editor.objects.object(a.id)!.name).toBe('gate')
		expect(editor.objects.camp(camp.id)).not.toHaveProperty('name')
	})

	it('are told apart in copies', () => {
		const editor = editorFor()
		const gate = editor.objects.place('tower', 1, { x: 20, z: 20 }, 1, { scale: 1.5 })!
		const plain = editor.objects.place('soldier', 2, { x: 30, z: 30 })!
		editor.names.setName({ object: gate.id }, 'gate')
		expect(editor.names.freeName('bridge')).toBe('bridge')
		expect(editor.names.freeName('gate')).toBe('gate-2')
		const [copy, soldier] = editor.batch.duplicate([gate.id, plain.id])
		expect(copy).toMatchObject({ type: 'tower', owner: 1, facing: 1, scale: 1.5, name: 'gate-2' })
		expect(copy.id).not.toBe(gate.id)
		expect(copy.x).not.toBe(gate.x)
		expect(soldier).toMatchObject({ type: 'soldier', owner: 2 })
		expect(soldier).not.toHaveProperty('name')
		// a copy of the copy counts on
		const [third] = editor.batch.duplicate([copy.id])
		expect(third.name).toBe('gate-3')
		expect(editor.steps.undo.slice(0, 2)).toEqual(['Copy 1 object', 'Copy 2 objects'])
		editor.undo()
		editor.undo()
		expect(editor.map.objects.map((object) => object.name)).toEqual(['gate', undefined])
	})
})
