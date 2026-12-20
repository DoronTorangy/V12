/**
 * The debug tools as commands (item 26): refused to whoever may not use them, and for whoever may, the cheats, the fog,
 * the time of day, the speed, creating and clearing things, resources, experience and deaths; the same over a wire.
 * A game's own debug commands (the example's sandbox) are its own tests'
 */
import { describe, expect, it } from 'vitest'
import { connect, LocalSession, loopback, SessionHost, type SessionEvent, heroOf, slotsOf } from '@v12-engine/engine'
import {
	cheatCommand,
	experienceCommand,
	exploreCommand,
	giveCommand,
	giveItemCommand,
	hourCommand,
	killCommand,
	loseCommand,
	paintCommand,
	researchCommand,
	revealCommand,
	setLevelCommand,
	setOwnerCommand,
	spawnCommand,
	spawnPrefabCommand,
	speedCommand,
	teleportCommand,
	winCommand
} from '@v12-engine/engine/debug'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const ENEMY = 2

/** The fixture's map starts unexplored already */
const unexplored = <T>(world: T): T => world

const messages = (events: SessionEvent[]) =>
	events.filter((event) => event.type === 'message').map((event) => (event as { message: { key: string } }).message.key)

describe('a debug command', () => {
	it('is refused to a player who may not use them, and changes nothing', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER)
		session.send(cheatCommand.make({ cheat: 'noCooldowns', on: true }))
		session.send(spawnCommand.make({ unitType: 'soldier', owner: PLAYER, point: { x: 10, z: 10 } }))
		run(world, 0.1)
		expect(world.cheats.noCooldowns).toBe(false)
		expect(world.find({ type: 'soldier' })).toHaveLength(0)
		const snapshot = session.snapshot()
		expect(messages(snapshot.events)).toEqual(['debugNotAllowed', 'debugNotAllowed'])
		expect(snapshot.debug).toBeUndefined()
	})

	it('explores the whole map for everyone, the fog staying over what is not seen now, and back', async () => {
		const world = unexplored(await testWorld(fixtureGame()))
		const team = world.player(PLAYER).team
		new LocalSession(world, PLAYER).send(exploreCommand.make({ on: true }))
		run(world, 0.1)
		expect(world.fog.cells(team)!.explored.every((cell) => cell === 1)).toBe(false)
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(exploreCommand.make({ on: true }))
		run(world, 0.1)
		const { explored, visible } = world.fog.cells(team)!
		expect(explored.every((cell) => cell === 1)).toBe(true)
		expect(visible.every((cell) => cell === 1)).toBe(false)
		expect(world.fog.isRevealed(team)).toBe(false)
		expect(session.snapshot().debug?.explored).toBe(true)
		// off: what each team sees now is what it has explored
		session.send(exploreCommand.make({ on: false }))
		run(world, 0.1)
		const after = world.fog.cells(team)!
		expect(after.explored.every((cell, i) => cell === after.visible[i])).toBe(true)
		expect(session.snapshot().debug?.explored).toBe(false)
	})

	it('does what it says for a player who may, and the snapshot tells them how the switches stand', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		const send = session.send.bind(session)
		send(cheatCommand.make({ cheat: 'noManaCosts', on: true }))
		send(revealCommand.make({ on: true }))
		send(hourCommand.make({ hour: 21 }))
		send(giveCommand.make({ amount: 500 }))
		send(spawnCommand.make({ unitType: 'soldier', owner: ENEMY, point: { x: 30, z: 30 }, count: 4 }))
		send(spawnCommand.make({ unitType: 'supply', owner: PLAYER, point: { x: 10, z: 10 } }))
		run(world, 0.1)
		expect(world.cheats.noManaCosts).toBe(true)
		expect(world.fog.isRevealed(world.player(PLAYER).team)).toBe(true)
		expect(world.find({ owner: ENEMY, type: 'soldier' })).toHaveLength(4)
		expect(world.find({ owner: PLAYER, type: 'supply' })).toHaveLength(1)
		expect(world.player(PLAYER).resources.gold).toBe(1500)
		// (the fixture's maps start unexplored)
		expect(session.snapshot().debug).toEqual({ noCooldowns: false, noManaCosts: true, invulnerable: false, speed: 1, explored: false })

		// no room where something stands: said so
		send(spawnCommand.make({ unitType: 'supply', owner: PLAYER, point: { x: 10, z: 10 } }))
		send(killCommand.make({ entities: world.find({ owner: ENEMY }).map((entity) => entity.id) }))
		run(world, 0.1)
		expect(messages(session.snapshot().events)).toContain('noRoomHere')
		expect(world.find({ owner: ENEMY })).toHaveLength(0)
	})

	it('paints what stands on the grid, and clears it again', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(paintCommand.make({ unitType: 'tree', owner: NEUTRAL, point: { x: 24, z: 24 }, radius: 4, erase: false }))
		run(world, 0.1)
		const planted = world.find({ type: 'tree' }).length
		expect(planted).toBeGreaterThan(10)
		session.send(paintCommand.make({ unitType: 'tree', owner: NEUTRAL, point: { x: 24, z: 24 }, radius: 6, erase: true }))
		run(world, 0.1)
		expect(world.find({ type: 'tree' })).toHaveLength(0)
	})

	it('gives the heroes experience', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
		session.send(experienceCommand.make({ amount: 500 }))
		run(world, 0.1)
		expect(heroOf(hero)!.level).toBeGreaterThan(1)
	})

	it('moves units, hands them to another player, gives an item, a level and a research', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		const soldiers = [world.spawn('soldier', PLAYER, { x: 20, z: 20 }), world.spawn('soldier', PLAYER, { x: 22, z: 20 })]
		const hero = world.spawn('hero', PLAYER, { x: 24, z: 24 })
		const where = (entity: { pos: { x: number; z: number } }) => ({ x: Math.round(entity.pos.x), z: Math.round(entity.pos.z) })
		session.send(teleportCommand.make({ entities: [soldiers[0].id], point: { x: 40, z: 40 } }))
		session.send(setOwnerCommand.make({ entities: [soldiers[1].id], owner: ENEMY }))
		session.send(giveItemCommand.make({ entity: hero.id, item: 'sword' }))
		session.send(giveItemCommand.make({ entity: hero.id, item: 'nothing' }))
		session.send(setLevelCommand.make({ entities: [hero.id], level: 4 }))
		session.send(researchCommand.make({ upgrade: 'armour', level: 1 }))
		run(world, 0.1)
		expect(where(soldiers[0])).toEqual({ x: 40, z: 40 })
		expect(soldiers[1].owner).toBe(ENEMY)
		expect(
			slotsOf(hero)!
				.filter(Boolean)
				.map((item) => item!.item)
		).toEqual(['sword'])
		expect(heroOf(hero)!.level).toBe(4)
		expect(world.player(PLAYER).upgrades.get('armour')).toBe(1)
		// no level asked: its last
		session.send(researchCommand.make({ upgrade: 'armour' }))
		run(world, 0.1)
		expect(world.player(PLAYER).upgrades.get('armour')).toBe(2)
	})

	it('puts a prefab down for the sender', async () => {
		const world = await testWorld({
			...fixtureGame(),
			prefabs: [{ id: 'test.pair', contents: { objects: [{ type: 'soldier', x: 0, z: 0, owner: 'owner' }] } }]
		})
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(spawnPrefabCommand.make({ prefab: 'test.pair', at: { x: 30, z: 30 } }))
		session.send(spawnPrefabCommand.make({ prefab: 'test.none', at: { x: 30, z: 30 } }))
		run(world, 0.1)
		expect(world.find({ owner: PLAYER, type: 'soldier' })).toHaveLength(1)
		expect(messages(session.snapshot().events)).toContain('unknownPrefab')
	})

	it('ends the game for the sender: won, or lost', async () => {
		const lost = await testWorld(fixtureGame())
		new LocalSession(lost, PLAYER, { debug: true }).send(loseCommand.make({}))
		run(lost, 0.1)
		expect(lost.player(PLAYER).defeated).toBe(true)
		expect(lost.winner).toBeNull()

		const won = await testWorld(fixtureGame())
		new LocalSession(won, PLAYER, { debug: true }).send(winCommand.make({}))
		run(won, 0.1)
		expect(won.player(ENEMY).defeated).toBe(true)
		expect(won.player(PLAYER).defeated).toBe(false)
		expect(won.winner).toBe(won.player(PLAYER).team)
	})

	it('keeps what those who may use the debug tools own from harm, and only theirs', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		const mine = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const theirs = world.spawn('soldier', ENEMY, { x: 30, z: 30 })
		session.send(cheatCommand.make({ cheat: 'invulnerable', on: true }))
		run(world, 0.1)
		expect(session.snapshot().debug?.invulnerable).toBe(true)
		world.damage(mine, mine.health * 2)
		world.damage(theirs, 1)
		expect(mine.alive).toBe(true)
		expect(mine.health).toBe(mine.maxHealth)
		expect(theirs.health).toBeLessThan(theirs.maxHealth)
		// off: hurt as before
		session.send(cheatCommand.make({ cheat: 'invulnerable', on: false }))
		run(world, 0.1)
		world.damage(mine, 1)
		expect(mine.health).toBeLessThan(mine.maxHealth)
	})

	it('sets the speed, which a session and a host both go by', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(speedCommand.make({ speed: 0 }))
		session.update(0.1)
		const tick = world.tick
		session.update(1)
		expect(world.tick).toBe(tick)
		const host = new SessionHost(world)
		host.update(1)
		expect(world.tick).toBe(tick)
		world.cheats.speed = 2
		session.update(1)
		// twice as many ticks a second, give or take the one the accumulator still holds
		expect(world.tick).toBeGreaterThanOrEqual(tick + 2 * world.tickRate - 1)
	})
})

describe('a game the debug tools paused', () => {
	it('does what they ask, going on included, by one tick each, and no other command moves it', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER, { debug: true })
		session.send(speedCommand.make({ speed: 0 }))
		session.update(0.1)
		expect(world.cheats.speed).toBe(0)
		const tick = world.tick
		session.send(revealCommand.make({ on: true }))
		session.update(0.016)
		expect(world.fog.isRevealed(world.player(PLAYER).team)).toBe(true)
		expect(world.tick).toBe(tick + 1)
		session.update(1)
		expect(world.tick).toBe(tick + 1)
		// held by the session itself (a menu's pause, a tool's): it waits
		session.speed = 0
		session.send(revealCommand.make({ on: false }))
		session.update(1)
		expect(world.tick).toBe(tick + 1)
		session.speed = 1
		session.update(0.016)
		session.send(speedCommand.make({ speed: 1 }))
		session.update(0.016)
		expect(world.cheats.speed).toBe(1)
	})

	it('goes on for a host too', async () => {
		const world = await testWorld(fixtureGame())
		world.debugPlayers.add(PLAYER)
		world.cheats.speed = 0
		const host = new SessionHost(world)
		const tick = world.tick
		world.issue({ ...speedCommand.make({ speed: 1 }), player: PLAYER } as Parameters<typeof world.issue>[0])
		host.update(0.016)
		expect(world.cheats.speed).toBe(1)
		expect(world.tick).toBe(tick + 1)
	})
})

describe('the debug tools over a wire', () => {
	it('work for a player the host lets use them, the switches told in the snapshots', async () => {
		const world = await testWorld(fixtureGame())
		world.debugPlayers.add(PLAYER)
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		session.send(cheatCommand.make({ cheat: 'noCooldowns', on: true }))
		session.send(spawnCommand.make({ unitType: 'soldier', owner: PLAYER, point: { x: 20, z: 20 } }))
		for (let i = 0; i < 10; i++) {
			await new Promise((resolve) => setTimeout(resolve, 5))
			host.update(0.1)
			await new Promise((resolve) => setTimeout(resolve, 5))
			session.update(1)
		}
		expect(world.find({ type: 'soldier' })).toHaveLength(1)
		expect(session.snapshot().debug?.noCooldowns).toBe(true)
		host.dispose()
	})

	it('show the panel the world as the rules have it, for a player the host lets use them alone (RV77)', async () => {
		const world = await testWorld(fixtureGame())
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.debugPlayers.add(PLAYER)
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		const [otherClient, otherServer] = loopback()
		host.connect(2, otherServer)
		const other = await connect(otherClient, { rules: fixtureGame() })
		const turns = async (count: number) => {
			for (let i = 0; i < count; i++) {
				await new Promise((resolve) => setTimeout(resolve, 5))
				host.update(0.1)
				await new Promise((resolve) => setTimeout(resolve, 5))
				session.update(1)
			}
		}
		// what follows the world over the wire: Inspect, the list of everything, the events
		const debug = session.can.inspect!
		expect(debug).toBeDefined()
		debug.inspect({ entity: soldier.id })
		debug.listing = true
		debug.logging = true
		await turns(4)
		expect(JSON.stringify(debug.inspection)).toContain('Soldier')
		expect(debug.world?.entities.some((entity) => entity.id === soldier.id)).toBe(true)
		expect(debug.log().length).toBeGreaterThan(0)
		// a number of what is followed changed from the panel
		debug.set(['health'], 7)
		await turns(2)
		expect(soldier.health).toBe(7)
		// one the host does not let has none, and asking anyway changes nothing
		expect(other.can.inspect).toBeUndefined()
		otherClient.send(JSON.stringify({ type: 'debug', inspect: { entity: soldier.id }, set: { path: ['health'], value: 1 } }))
		await turns(2)
		expect(soldier.health).toBe(7)
		host.dispose()
	})
})
