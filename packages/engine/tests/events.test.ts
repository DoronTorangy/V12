/**
 * A game's own events, listeners, hook types and areas (item 48): what a game declares, the world takes part in the
 * same way it does for the engine's own. Listeners are subscribed by the world, so a loaded save has them too;
 * who is in an area is kept in the world, so a save knows it; replicated events reach the screen, as plain data
 */
import { enteredArea, leftArea } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	composeGame,
	createWorld,
	decodeSave,
	defineArea,
	defineEvent,
	defineHook,
	defineHookType,
	defineListener,
	type ModDef,
	encodeSave,
	type Entity,
	type Rules,
	loadWorld,
	LocalSession,
	saveWorld,
	type World
} from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain, order, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const field = defineArea({ id: 'test.field', shape: { kind: 'rect', x: 30, z: 20, width: 6, depth: 6 } })
const pond = defineArea({ id: 'test.pond', shape: { kind: 'circle', x: 10, z: 30, radius: 3 } })

/** What the listeners heard, in order. Kept in the world, as a game would keep it */
const heard = new WeakMap<World, string[]>()
const log = (world: World, line: string) => {
	if (!heard.has(world)) heard.set(world, [])
	heard.get(world)!.push(line)
}

const counted = defineEvent<{ count: number }>({ id: 'test.counted' })
const toEnemies = defineEvent<{ id: number }>({ id: 'test.toEnemies', replicate: (_payload, view) => view.player === ENEMY })
const leaky = defineEvent<{ who: Entity }>({ id: 'test.leaky', replicate: 'everyone' })
const doubled = defineHookType<{ value: number; cancelled: boolean }>({ id: 'test.doubled' })

const game: Rules = {
	...fixtureGame(),
	id: 'test-events',
	areas: [field, pond],
	events: [counted, toEnemies, leaky],
	listeners: [
		defineListener({ event: enteredArea, id: 'test.in', run: (world, { area, entity }) => log(world, `in ${area} ${entity.def.id}`) }),
		defineListener({ event: leftArea, id: 'test.out', run: (world, { area, entity }) => log(world, `out ${area} ${entity.def.id}`) }),
		defineListener({ event: counted, id: 'test.counted', run: (world, { count }) => log(world, `counted ${count}`) })
	]
}

async function setup(module = game) {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: module,
		seed: 3,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
	return world
}

const lines = (world: World) => heard.get(world) ?? []

describe('events of a game of its own', () => {
	it('are heard by its listeners at the end of the tick, not before', async () => {
		const world = await setup()
		let during: string[] = []
		world.addSystem({
			name: 'test.counter',
			update(world) {
				world.events.emit(counted, { count: world.tick })
				// held: nobody has heard it while the tick goes on
				during = [...lines(world)]
			}
		})
		world.step()
		expect(during).toEqual([])
		expect(lines(world)).toEqual([`counted ${world.tick - 1}`])
	})

	it('reach the screen of whom they are for, as plain data', async () => {
		const world = await setup()
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.addSystem({ name: 'test.tell', update: (world) => world.events.emit(toEnemies, { id: 7 }) })
		world.step()
		const own = mine.snapshot()
		const other = theirs.snapshot()
		expect(own.events.filter((event) => event.type === 'game')).toEqual([])
		expect(other.events.filter((event) => event.type === 'game')).toEqual([{ type: 'game', event: 'test.toEnemies', payload: { id: 7 } }])
	})

	it('may not carry an entity to the screen: a network could not', async () => {
		const world = await setup()
		const unit = world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		new LocalSession(world, PLAYER)
		world.addSystem({ name: 'test.leak', update: (world) => world.events.emit(leaky, { who: unit }) })
		setDebugChecks(true)
		try {
			expect(() => world.step()).toThrow(/Event "test.leaky": who is a Entity, which is not plain data/)
		} finally {
			setDebugChecks(false)
		}
	})
})

describe('hooks of a game of its own', () => {
	it('run the handlers on the event, in their order, for the game to read back', async () => {
		const world = await setup()
		world.hooks.add(defineHook({ hook: doubled, id: 'test.double', run: (_world, event) => (event.value *= 2) }))
		world.hooks.add(defineHook({ hook: doubled, id: 'test.first', priority: -1, run: (_world, event) => (event.value += 1) }))
		expect(world.hooks.run(doubled, { value: 3, cancelled: false }).value).toBe(8)
		expect(world.hooks.handlers(doubled)).toEqual(['test.first', 'test.double'])
	})
})

describe('areas', () => {
	it('tell who walks in and who walks out', async () => {
		const world = await setup()
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		order(world, [soldier], { type: 'move', point: { x: 30, z: 20 } })
		run(world, 5, () => lines(world).length > 0)
		expect(lines(world)).toEqual(['in test.field soldier'])
		expect(world.areas.inside(field.id)).toEqual([soldier])
		order(world, [soldier], { type: 'move', point: { x: 40, z: 20 } })
		run(world, 5, () => lines(world).length > 1)
		expect(lines(world)).toEqual(['in test.field soldier', 'out test.field soldier'])
		expect(world.areas.contains(field.id, soldier)).toBe(false)
	})

	it('do not say that what died in them left', async () => {
		const world = await setup()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 30 })
		world.step()
		world.kill(soldier)
		run(world, 1)
		expect(lines(world)).toEqual(['in test.pond soldier'])
		expect(world.areas.inside(pond.id)).toEqual([])
	})

	it('know after a save who was in them, and listeners are there after loading', async () => {
		const world = await setup()
		const soldier = world.spawn('soldier', PLAYER, { x: 30, z: 20 })
		world.step()
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const again = loaded.get(soldier.id)!
		run(loaded, 0.5)
		// already in: not said again
		expect(lines(loaded)).toEqual([])
		order(loaded, [again], { type: 'move', point: { x: 40, z: 20 } })
		run(loaded, 5, () => lines(loaded).length > 0)
		expect(lines(loaded)).toEqual(['out test.field soldier'])
	})
})

describe('a hook of the game', () => {
	it('can be handled by a mod, which the game is put together with', async () => {
		const doubler: ModDef = {
			id: 'doubler',
			version: '1.0.0',
			requires: ['test-events'],
			apply(game) {
				game.hooks.add(defineHook({ hook: doubled, id: 'doubler.double', run: (_world, event) => (event.value *= 2) }))
			}
		}
		const world = await setup(composeGame(game, [doubler]))
		expect(world.hooks.run(doubled, { value: 3, cancelled: false }).value).toBe(6)
		expect(world.hooks.handlers(doubled)).toEqual(['doubler.double'])
	})
})
