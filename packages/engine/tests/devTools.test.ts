/**
 * Dev tools (item 58): an entity as the rules have it, a number of it changed, and the events and hooks of the last
 * seconds with what ran on them. All of it plain data, read through the session
 */
import { entitySpawned } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, defineComponent, defineEvent, defineHook, defineListener, type Rules, LocalSession } from '@v12-engine/engine'
import { EventLog, inspect, listWorld, setInspected, summarize } from '@v12-engine/engine/debug'
import { fixtureGame, flatTerrain, order, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

const loot = defineComponent<{ gold: number; from: string; rich: boolean }>({ id: 'test.loot', replicate: 'owner' })

/** The fixture with things of a game's own: state of the world, an event a listener of it emits, a hook on whom to attack */
/** The fixture with the loot its tests set */
const lootGame = () => ({ ...fixtureGame(), components: [loot] })
const tally = defineComponent<{ wave: number }>({ id: 'test.tally', default: () => ({ wave: 0 }) })
const soldierCame = defineEvent<{ unit: string }>({ id: 'test.soldierCame', replicate: 'everyone' })
const greet = defineListener({
	event: entitySpawned,
	id: 'test.greet',
	run(world, entity) {
		if (entity.def.id === 'soldier') world.events.emit(soldierCame, { unit: entity.def.id })
	}
})
const weakestFirst = defineHook({ hook: 'targetScore', id: 'test.weakestFirst', run: (_world, event) => void (event.score = -event.target.health) })
const ownGame: Rules = {
	...fixtureGame(),
	components: [tally],
	events: [soldierCame],
	listeners: [greet],
	hooks: [weakestFirst]
}
async function ownWorld() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: ownGame,
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
	world.setState(tally, { wave: 1 })
	return world
}

/** Plain data, the way it would come over a network */
const plain = (value: unknown) => expect(structuredClone(value)).toEqual(value)

describe('the inspector', () => {
	it('shows an entity as the rules have it: its numbers, stats, orders and the game’s own components', async () => {
		const world = await testWorld(lootGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		soldier.set(loot, { gold: 12, from: 'camp', rich: false })
		order(world, [soldier], { type: 'move', point: { x: 30, z: 30 } })
		run(world, 0.2)

		const seen = inspect(world, { entity: soldier.id })!
		plain(seen)
		expect(seen.about).toContain('soldier')
		const section = (title: string) => seen.sections.find((candidate) => candidate.title === title)
		expect(section('State')!.value).toMatchObject({ health: soldier.health, facing: expect.any(Number) })
		expect(section('Stats')!.path).toBeUndefined()
		expect(section('Orders')!.value).toMatchObject([{ type: 'move' }])
		expect(section('Movement')!.value).toMatchObject({ status: 'moving' })
		expect(section('test.loot')).toMatchObject({ value: { gold: 12, from: 'camp', rich: false }, own: true, path: ['components', 'test.loot'] })
		expect(inspect(world, { entity: 9999 })).toBeNull()
	})

	it('changes a number where it showed it, keeps health to what it can have, and kills with none left', async () => {
		const world = await testWorld(lootGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		soldier.set(loot, { gold: 12, from: 'camp', rich: false })

		expect(setInspected(world, { entity: soldier.id }, ['components', 'test.loot', 'gold'], 40)).toBe(true)
		expect(soldier.get(loot)!.gold).toBe(40)
		// a switch is changed with a switch, a number with a number
		expect(setInspected(world, { entity: soldier.id }, ['components', 'test.loot', 'rich'], true)).toBe(true)
		expect(soldier.get(loot)!.rich).toBe(true)
		expect(setInspected(world, { entity: soldier.id }, ['components', 'test.loot', 'rich'], 1)).toBe(false)
		expect(setInspected(world, { entity: soldier.id }, ['components', 'test.loot', 'gold'], true)).toBe(false)
		expect(setInspected(world, { entity: soldier.id }, ['health'], 1e6)).toBe(true)
		expect(soldier.health).toBe(soldier.maxHealth)
		// not numbers, not its own, not there
		expect(setInspected(world, { entity: soldier.id }, ['components', 'test.loot', 'from'], 3)).toBe(false)
		expect(setInspected(world, { entity: soldier.id }, ['pos', 'x'], 3)).toBe(false)
		expect(setInspected(world, { entity: soldier.id }, ['movement', 'nothing'], 3)).toBe(false)
		expect(soldier.pos.x).toBe(10)

		expect(setInspected(world, { entity: soldier.id }, ['health'], 0)).toBe(true)
		expect(soldier.alive).toBe(false)
	})

	it('names what an entity has to do with, both ways: what it goes for, and who is after it', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const enemy = world.spawn('soldier', ENEMY, { x: 14, z: 10 })
		// seen first: what is out of sight cannot be ordered at
		run(world, 0.1)
		order(world, [soldier], { type: 'attack', target: enemy.id })
		run(world, 0.1)
		const related = (id: number) => inspect(world, { entity: id })!.sections.find((section) => section.title === 'Related')!.value
		expect(related(soldier.id)).toMatchObject({ 'orders[0] attack': `soldier#${enemy.id}` })
		expect(Object.values(related(enemy.id) as object)).toContain(`soldier#${soldier.id}`)
	})

	it('shows a player and the world, the game’s own state among it, and changes their numbers', async () => {
		const world = await ownWorld()
		const upgrade = 'armour'
		const player = inspect(world, { player: PLAYER })!
		plain(player)
		const resources = player.sections.find((section) => section.title === 'Resources')!
		expect(resources.path).toEqual(['resources'])
		expect(setInspected(world, { player: PLAYER }, ['resources', 'gold'], 999)).toBe(true)
		expect(world.player(PLAYER).resources.gold).toBe(999)
		expect(setInspected(world, { player: PLAYER }, ['upgrades', upgrade], 2)).toBe(true)
		expect(world.player(PLAYER).upgrades.get(upgrade)).toBe(2)

		const all = inspect(world, { world: true })!
		plain(all)
		const waves = all.sections.find((section) => section.title === 'test.tally')!
		expect(waves).toMatchObject({ own: true, path: ['state', 'test.tally'] })
		expect(all.sections.map((section) => section.title)).toEqual(expect.arrayContaining(['World', 'Timers', 'Systems']))
		expect(setInspected(world, { world: true }, ['state', 'test.tally', 'wave'], 4)).toBe(true)
		expect((inspect(world, { world: true })!.sections.find((section) => section.title === 'test.tally')!.value as { wave: number }).wave).toBe(4)
		// the timers are not changed by hand: a save holds what they are
		expect(setInspected(world, { world: true }, ['state', 'core.timers', 'next'], 1)).toBe(false)
		expect(inspect(world, { player: 99 })).toBeNull()
	})

	it('says entities and definitions by name, and cuts what is long short', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(summarize({ who: soldier, many: Array.from({ length: 20 }, (_, i) => i), half: 1 / 3 })).toEqual({
			who: `soldier#${soldier.id}`,
			many: [...Array.from({ length: 12 }, (_, i) => i), '… 8 more'],
			half: 0.333
		})
	})
})

describe('the list of everything', () => {
	it('has every player and every entity, scenery and the hidden too, in a few numbers each', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', ENEMY, { x: 40, z: 40 })
		const listing = listWorld(world)
		plain(listing)
		expect(listing.players.map((player) => player.id)).toEqual([NEUTRAL, PLAYER, ENEMY])
		expect(listing.entities).toContainEqual(expect.objectContaining({ id: soldier.id, type: 'soldier', owner: ENEMY, health: Math.ceil(soldier.health) }))
		world.kill(soldier)
		expect(listWorld(world).entities.some((row) => row.id === soldier.id)).toBe(false)
	})
})

describe('the event log', () => {
	it('lists the events of the game, its own among them, with the listeners that ran on them', async () => {
		const world = await ownWorld()
		const log = new EventLog()
		log.attach(world)
		world.spawn('soldier', ENEMY, { x: 20, z: 20 })
		run(world, 0.2)

		const spawned = log.entries.find((entry) => entry.name === 'entitySpawned')!
		expect(spawned).toMatchObject({ kind: 'event', own: false })
		expect(spawned.ran).toContain('test.greet')
		const came = log.entries.find((entry) => entry.name === 'test.soldierCame')!
		expect(came).toMatchObject({ kind: 'event', own: true, detail: { unit: 'soldier' } })
		// in the tick it happened in, the one the soldier came in
		expect(came.tick).toBe(spawned.tick)
		plain(log.entries)
	})

	it('lists a hook once a tick, with how many times it ran and its handlers', async () => {
		const world = await ownWorld()
		const log = new EventLog()
		log.attach(world)
		world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.spawn('soldier', ENEMY, { x: 21.5, z: 20 })
		world.spawn('soldier', ENEMY, { x: 21.5, z: 21 })
		run(world, 1)

		const scores = log.entries.filter((entry) => entry.name === 'targetScore')
		expect(scores.length).toBeGreaterThan(0)
		expect(scores[0].ran).toContain('test.weakestFirst')
		const ticks = scores.map((entry) => entry.tick)
		expect(new Set(ticks).size).toBe(ticks.length)
		expect(Math.max(...scores.map((entry) => entry.count!))).toBeGreaterThanOrEqual(2)
	})

	it('keeps the last seconds only, and nothing once it stops following', async () => {
		const world = await testWorld(fixtureGame())
		const log = new EventLog(1)
		log.attach(world)
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const grunt = world.spawn('soldier', ENEMY, { x: 11, z: 10 })
		run(world, 3)
		expect(log.entries.length).toBeGreaterThan(0)
		expect(world.tick - log.entries[0].tick).toBeLessThanOrEqual(world.tickRate + 1)

		log.detach()
		const count = log.entries.length
		world.kill(soldier)
		world.kill(grunt)
		run(world, 0.5)
		expect(log.entries.length).toBe(count)
		expect(world.trace).toBeNull()
	})
})

describe('the session’s debug access', () => {
	it('follows an entity as the game goes on, changes it, and logs only while asked', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER)
		const debug = session.debug
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		expect(debug.inspection).toBeNull()

		debug.inspect({ entity: soldier.id })
		expect(debug.inspection?.target).toEqual({ entity: soldier.id })
		debug.set(['health'], 100)
		expect(soldier.health).toBe(100)
		expect(debug.inspection!.sections[0].value).toMatchObject({ health: 100 })

		world.damage(soldier, 30)
		const hp = soldier.health
		expect(hp).toBeLessThan(100)
		session.update(0.1)
		expect(debug.inspection!.sections[0].value).toMatchObject({ health: summarize(hp) })

		expect(debug.log()).toEqual([])
		debug.logging = true
		world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		session.update(0.1)
		expect(debug.log().some((entry) => entry.name === 'entitySpawned')).toBe(true)
		debug.logging = false
		debug.clearLog()
		expect(debug.log()).toEqual([])

		debug.inspect(null)
		expect(debug.inspection).toBeNull()

		// the list comes while asked for, and goes on with the game
		expect(debug.world).toBeNull()
		debug.listing = true
		const count = debug.world!.entities.length
		world.spawn('soldier', ENEMY, { x: 32, z: 30 })
		session.update(0.5)
		expect(debug.world!.entities.length).toBe(count + 1)
		debug.listing = false
		expect(debug.world).toBeNull()
		session.dispose()
	})
})
