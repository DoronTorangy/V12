/**
 * What a placed thing starts as: the properties the engine knows (hurt, at a level, with items), and the fields of a
 * game's own, which the editor sets and the game is handed as the world is made
 */
import { describe, expect, it } from 'vitest'
import {
	campsOf,
	createMap,
	createRegistry,
	createWorldFromMap,
	defineHook,
	defineMapField,
	type Entity,
	type Rules,
	MAP_NEUTRAL,
	parseMap,
	serializeMap,
	slotsOf,
	underConstruction,
	heroOf,
	deposit
} from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

/** What the game was handed for each thing on the map, by its name or its type */
const handed: Record<string, Record<string, unknown>> = {}
/** Who is told to guard what, as the game made of its field */
const guards = new Map<Entity, string>()

/** The fixture game with fields of its own on what is placed: how a guard behaves, a wave for a barracks, how often a camp comes back */
const game: Rules = {
	...fixture,
	editor: {
		fields: [
			defineMapField({
				id: 'behavior',
				name: 'Behavior',
				kind: 'choice',
				for: (def) => def.kind === 'unit',
				options: ['guard', 'patrol', 'ambush'],
				default: 'guard'
			}),
			defineMapField({ id: 'wave', name: 'Wave', kind: 'number', for: ['barracks'], min: 1, max: 20, default: 1 }),
			defineMapField({ id: 'sends', name: 'Sends', kind: 'unit', for: ['barracks'] }),
			defineMapField({ id: 'open', name: 'Open', kind: 'toggle', for: ['tower'], default: false }),
			defineMapField({ id: 'note', name: 'Note', kind: 'text', for: ['tower'] }),
			defineMapField({ id: 'respawn', name: 'Respawn', kind: 'number', for: 'camp', min: 0, default: 0 })
		]
	},
	hooks: [
		...(fixture.hooks ?? []),
		defineHook({
			hook: 'mapObject',
			id: 'test.fields',
			run(_world, { entity, object, data }) {
				handed[object.name ?? object.type] = { ...data }
				if (data.behavior !== 'guard') guards.set(entity, String(data.behavior))
			}
		}),
		defineHook({ hook: 'mapCamp', id: 'test.campFields', run: (_world, { camp, data }) => void (handed[`camp ${camp.id}`] = { ...data }) })
	]
}
const registry = createRegistry(game)
const editorFor = () => new MapEditor(createMap({ width: 64, depth: 64 }), registry)
/** The world a game would make from the map, through a file */
const play = (editor: MapEditor) => createWorldFromMap({ map: parseMap(JSON.parse(JSON.stringify(serializeMap(editor.map)))), rules: game, seed: 1 })

describe('what a placed thing starts as', () => {
	it('is hurt, low on mana, at a level, with what it learned and carries', async () => {
		const editor = editorFor()
		const hero = editor.objects.place('hero', 1, { x: 20, z: 20 })!
		const soldier = editor.objects.place('soldier', 1, { x: 24, z: 20 })!
		const plain = editor.objects.place('hero', 2, { x: 40, z: 40 })!
		editor.names.setName({ object: hero.id }, 'hero')
		editor.names.setName({ object: soldier.id }, 'soldier')
		editor.names.setName({ object: plain.id }, 'plain')
		editor.objects.setProperties([hero.id], { level: 5, abilities: { heal: 2, guard: 1 }, items: ['potion', 'sword'], mana: 0.5 })
		editor.objects.setProperties([hero.id, soldier.id], { health: 0.25 })
		const world = await play(editor)
		const [a, b, c] = ['hero', 'soldier', 'plain'].map((name) => world.named(name)!)
		expect(heroOf(a)).toMatchObject({ level: 5, points: 5 - 3 })
		// of what it learns, not counting the spells every hero brings along
		const learns = new Set(a.def.hero!.learns)
		expect(a.abilities.filter((ability) => learns.has(ability.id) && ability.level > 0).map((ability) => [ability.id, ability.level])).toEqual([
			['heal', 2],
			['guard', 1]
		])
		expect(slotsOf(a)!.map((slot) => slot?.item ?? null)).toEqual(['potion', 'sword', null, null, null, null])
		// a level 5 hero has more health than a level 1, and a quarter of that
		expect(a.maxHealth).toBeGreaterThan(c.maxHealth)
		expect(a.health).toBe(Math.round(a.maxHealth * 0.25))
		expect(a.mana).toBe(Math.round(a.maxMana * 0.5))
		expect(b.health).toBe(Math.round(b.maxHealth * 0.25))
		// the one nothing was said about is as its type starts
		expect(heroOf(c)).toMatchObject({ level: 1, points: 1 })
		expect(c.health).toBe(c.maxHealth)
	})

	it('is a mine with less in it, a site to be built, something that does not last', async () => {
		const editor = editorFor()
		const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 20, z: 20 })!
		const supply = editor.objects.place('supply', 1, { x: 30, z: 20 })!
		const ghost = editor.objects.place('soldier', 1, { x: 40, z: 20 })!
		editor.names.setName({ object: mine.id }, 'mine')
		editor.names.setName({ object: supply.id }, 'supply')
		editor.names.setName({ object: ghost.id }, 'ghost')
		editor.objects.setProperties([mine.id], { amount: 300 })
		editor.objects.setProperties([supply.id], { underConstruction: true })
		editor.objects.setProperties([ghost.id], { lifetime: 2 })
		const world = await play(editor)
		expect(world.named('mine')!.get(deposit)!.amount).toBe(300)
		expect(underConstruction(world.named('supply')!)).toBeTruthy()
		for (let i = 0; i < world.tickRate * 3; i++) world.step()
		expect(world.named('ghost')).toBeUndefined()
	})

	it('is kept only where it means something, made to fit, and not at all when it is what the type starts with', () => {
		const editor = editorFor()
		const hero = editor.objects.place('hero', 1, { x: 20, z: 20 })!
		const soldier = editor.objects.place('soldier', 1, { x: 24, z: 20 })!
		const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 40, z: 40 })!
		expect(editor.objects.properties('hero')).toEqual(['health', 'mana', 'level', 'abilities', 'items', 'lifetime', 'orders'])
		expect(editor.objects.properties('soldier')).toEqual(['health', 'lifetime', 'orders'])
		expect(editor.objects.properties('mine')).toEqual(['amount'])
		expect(editor.objects.properties('supply')).toEqual(['health', 'underConstruction'])
		expect(editor.objects.properties('dragon')).toEqual([])
		// a level for everything selected goes to the hero only
		editor.objects.setProperties([hero.id, soldier.id, mine.id], { level: 99, health: 7, amount: 500.7 })
		expect(hero).toMatchObject({ level: 10 })
		expect(hero).not.toHaveProperty('health')
		expect(soldier).not.toHaveProperty('level')
		expect(mine).toMatchObject({ amount: 500 })
		expect(mine).not.toHaveProperty('health')
		editor.objects.setProperties([hero.id], { abilities: { heal: 2, fireball: 3, guard: 0 }, items: Array(9).fill('sword') })
		expect(hero.abilities).toEqual({ heal: 2 })
		expect(hero.items).toHaveLength(6)
		// back to what the type starts with: nothing is written
		editor.objects.setProperties([hero.id, mine.id], { level: 1, abilities: {}, items: [], amount: 10000 })
		expect(Object.keys(hero).sort()).toEqual(['facing', 'id', 'owner', 'scale', 'type', 'x', 'z'])
		expect(mine).not.toHaveProperty('amount')
		expect(editor.steps.undo.slice(0, 3)).toEqual([
			'Set what of 2 objects start as',
			'Set what of 1 object start as',
			'Set what of 3 objects start as'
		])
		editor.objects.setProperties([soldier.id], { health: 0.5 })
		expect(editor.steps.undo[0]).toBe('Set the health of 1 object')
		editor.undo()
		expect(soldier.id && editor.objects.object(soldier.id)).not.toHaveProperty('health')
	})
})

describe('what a placed unit does as the game begins (campaign plan MS2)', () => {
	it('is its own first orders, kept as set, offered for what moves, and given as the world is made', async () => {
		const editor = editorFor()
		editor.map.paths.push({ id: 900, name: 'wall', points: [{ x: 10, z: 10 }, { x: 30, z: 10 }], width: 2 })
		const sentry = editor.objects.place('soldier', 1, { x: 10, z: 12 })!
		const mine = editor.objects.place('mine', MAP_NEUTRAL, { x: 50, z: 50 })!
		editor.names.setName({ object: sentry.id }, 'sentry')
		expect(editor.objects.properties('soldier')).toContain('orders')
		expect(editor.objects.properties('mine')).not.toContain('orders')
		editor.objects.setProperties([sentry.id, mine.id], {
			orders: [
				{ kind: 'move', point: { x: 12.3456, z: 14 } },
				{ kind: 'patrol', path: 'wall', point: { x: 1, z: 1 } },
				{ kind: 'hold' }
			]
		})
		// a point rounded, a path's order with no point of its own; a mine has none
		expect(editor.map.objects.find((object) => object.id === sentry.id)!.orders).toEqual([
			{ kind: 'move', point: { x: 12.35, z: 14 } },
			{ kind: 'patrol', path: 'wall' },
			{ kind: 'hold' }
		])
		expect(editor.map.objects.find((object) => object.id === mine.id)!.orders).toBeUndefined()
		const world = await play(editor)
		expect(world.named('sentry')!.orders.map((order) => order.type)).toEqual(['move', 'patrolPath', 'hold'])
		// none: as it was
		editor.objects.setProperties([sentry.id], { orders: [] })
		expect(editor.map.objects.find((object) => object.id === sentry.id)!.orders).toBeUndefined()
	})
})

describe("a game's own fields", () => {
	it('are the fields of what the game says they are', () => {
		const editor = editorFor()
		const soldier = editor.objects.place('soldier', 1, { x: 20, z: 20 })!
		const barracks = editor.objects.place('barracks', 1, { x: 30, z: 20 })!
		const camp = editor.objects.addCamp({ x: 50, z: 50 }, ['creep'])!
		const ids = (target: Parameters<MapEditor['names']['fields']>[0]) => editor.names.fields(target).map((field) => field.id)
		expect(ids({ object: soldier.id })).toEqual(['behavior'])
		expect(ids({ object: barracks.id })).toEqual(['wave', 'sends'])
		expect(ids({ camp: camp.id })).toEqual(['respawn'])
		// a game without fields has none
		expect(new MapEditor(createMap({ width: 32, depth: 32 }), createRegistry(fixture)).names.fields({ camp: 1 })).toEqual([])
	})

	it('are set in the editor, kept with the object, and handed to the game as the world is made', async () => {
		const editor = editorFor()
		const sentry = editor.objects.place('soldier', 1, { x: 20, z: 20 })!
		const walker = editor.objects.place('soldier', 1, { x: 22, z: 20 })!
		const barracks = editor.objects.place('barracks', 1, { x: 30, z: 20 })!
		const tower = editor.objects.place('tower', 1, { x: 40, z: 20 })!
		const camp = editor.objects.addCamp({ x: 50, z: 50 }, ['creep'])!
		for (const [object, name] of [
			[sentry, 'sentry'],
			[walker, 'walker'],
			[barracks, 'barracks'],
			[tower, 'tower']
		] as const) {
			editor.names.setName({ object: object.id }, name)
		}
		expect(editor.names.setField({ objects: [walker.id] }, 'behavior', 'patrol')).toBeNull()
		expect(editor.names.setField({ objects: [barracks.id] }, 'wave', 3)).toBeNull()
		expect(editor.names.setField({ objects: [barracks.id] }, 'sends', 'soldier')).toBeNull()
		expect(editor.names.setField({ objects: [tower.id] }, 'open', true)).toBeNull()
		expect(editor.names.setField({ objects: [tower.id] }, 'note', 'the east gate')).toBeNull()
		expect(editor.names.setField({ camps: [camp.id] }, 'respawn', 90)).toBeNull()
		expect(walker.data).toEqual({ behavior: 'patrol' })
		expect(barracks.data).toEqual({ wave: 3, sends: 'soldier' })
		expect(editor.steps.undo[0]).toBe('Set the respawn of 1 camp')
		// what is left at its default is not in the file: the game is handed the default
		expect(sentry).not.toHaveProperty('data')
		const world = await play(editor)
		expect(handed.sentry).toEqual({ behavior: 'guard' })
		expect(handed.walker).toEqual({ behavior: 'patrol' })
		expect(handed.barracks).toEqual({ wave: 3, sends: 'soldier' })
		expect(handed.tower).toEqual({ open: true, note: 'the east gate' })
		expect(handed[`camp ${campsOf(world)[0].id}`]).toEqual({ respawn: 90 })
		// and what the game made of it is the game's
		expect(guards.get(world.named('walker')!)).toBe('patrol')
		expect(guards.has(world.named('sentry')!)).toBe(false)
	})

	it('are made to fit their kind, and refused when they cannot be', () => {
		const editor = editorFor()
		const soldier = editor.objects.place('soldier', 1, { x: 20, z: 20 })!
		const barracks = editor.objects.place('barracks', 1, { x: 30, z: 20 })!
		const steps = editor.steps.undo.length
		expect(editor.names.setField({ objects: [soldier.id] }, 'behavior', 'dance')).toMatch(/Behavior cannot be "dance"/)
		expect(editor.names.setField({ objects: [barracks.id] }, 'sends', 'dragon')).toMatch(/unit type of the game/)
		expect(editor.names.setField({ objects: [barracks.id] }, 'wave', 'many')).toMatch(/Wave is a number/)
		expect(editor.names.setField({ objects: [soldier.id] }, 'wave', 3)).toMatch(/no field "wave"/)
		expect(editor.steps.undo).toHaveLength(steps)
		// within what the field allows
		editor.names.setField({ objects: [barracks.id] }, 'wave', 99)
		expect(barracks.data).toEqual({ wave: 20 })
		// several at once, each where it is a field: the barracks has no behavior
		editor.names.setField({ objects: [soldier.id, barracks.id] }, 'behavior', 'ambush')
		expect(soldier.data).toEqual({ behavior: 'ambush' })
		expect(barracks.data).toEqual({ wave: 20 })
		// back to the default, by saying so or by setting it: nothing is kept
		editor.names.setField({ objects: [soldier.id] }, 'behavior', 'guard')
		expect(soldier).not.toHaveProperty('data')
		editor.names.setField({ objects: [barracks.id] }, 'wave', undefined)
		expect(barracks).not.toHaveProperty('data')
		editor.undo()
		expect(editor.objects.object(barracks.id)!.data).toEqual({ wave: 20 })
	})
})
