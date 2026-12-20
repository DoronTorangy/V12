/**
 * A session over a wire (item 22): a host runs the world, a player connects over a transport that carries only text,
 * and the screen's questions are answered on the player's side
 */
import { commandHandled, commandRejected } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	type GameSession,
	connect,
	fromRuns,
	LocalSession,
	loopback,
	playFx,
	type PlayerCommand,
	type RemoteSession,
	SessionHost,
	type Snapshot,
	toRuns,
	type World
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { ENEMY, PLAYER, testWorld } from './helpers'

/** A small fixtureGame() world with a soldier of the player's, and an order that sends it east */
async function withSoldier() {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	const move: PlayerCommand = { type: 'order', entities: [soldier.id], order: { type: 'move', point: { x: 30, z: 10 } } }
	return { world, soldier, move }
}

/** Lets the timers of the transport go off */
const settle = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms + 1))

/** A host on a world, and a player connected to it, with the welcome in */
async function seated(world: World, player: number, game = fixtureGame(), options: Parameters<typeof loopback>[0] = {}) {
	const host = new SessionHost(world)
	const [client, server] = loopback(options)
	host.connect(player, server)
	const session = await connect(client, { rules: game })
	return { host, session }
}

/** Steps the host and lets what it sent arrive: the snapshots the player got */
async function play(host: SessionHost, session: RemoteSession, seconds: number, wait = 0): Promise<Snapshot[]> {
	const got: Snapshot[] = []
	for (let t = 0; t < seconds; t += 0.1) {
		host.update(0.1)
		await settle(wait)
		got.push(...session.update(0.1))
	}
	return got
}

describe('runs of fog', () => {
	it('come back as the cells they were', () => {
		const cells = Uint8Array.from([0, 0, 1, 1, 1, 0, 1, 0, 0, 0])
		expect(toRuns(cells)).toEqual([2, 3, 1, 1, 3])
		expect([...fromRuns(toRuns(cells), new Uint8Array(cells.length))]).toEqual([...cells])
		expect(toRuns(Uint8Array.from([1, 1]))).toEqual([0, 2])
	})
})

describe('a remote session', () => {
	it('lets go of a player that says nothing for long, and keeps one that answers (L10)', async () => {
		const { world } = await withSoldier()
		const host = new SessionHost(world, { dropSilentAfter: 5 })
		// one that answers, and one that takes everything in and never says it got it
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		const [, silent] = loopback()
		host.connect(PLAYER, silent)
		expect(host.players).toBe(2)
		await play(host, session, 8)
		expect(host.players).toBe(1)
		expect(session.disconnected).toBe(false)
	})

	it('drops what a player sends that is not as it should be, and plays on (L1)', async () => {
		const { world } = await withSoldier()
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		for (const text of [
			'null',
			'7',
			'{"type":"ack","tick":"1"}',
			'{"type":"ping","at":null}',
			'{"type":"command","command":null}',
			'{"type":"command","command":[]}',
			'{"type":"command","command":{"type":7}}',
			'{"type":"command","seq":"x","command":{"type":"stop","units":"all"}}'
		])
			client.send(text)
		await settle()
		expect(host.players).toBe(1)
		expect((await play(host, session, 1)).length).toBeGreaterThan(0)
	})

	it('starts from the welcome: the same map, game and state as a seat in the page', async () => {
		const { world } = await withSoldier()
		const { session } = await seated(world, PLAYER)
		const local = new LocalSession(world, PLAYER)
		expect(session.registry.hash).toBe(world.registry.hash)
		expect([session.terrain.width, session.terrain.depth]).toEqual([world.terrain.width, world.terrain.depth])
		expect([...session.terrain.heights]).toEqual([...world.terrain.heights])
		expect(session.snapshot().entities.map((entity) => entity.id)).toEqual(local.snapshot().entities.map((entity) => entity.id))
		expect(session.team).toBe(local.team)
	})

	it('sends commands and gets the snapshots that follow, all of it as text', async () => {
		const { world, soldier, move } = await withSoldier()
		const { host, session } = await seated(world, PLAYER, fixtureGame(), { latency: 5, jitter: 5 })
		session.send(move)
		const got = await play(host, session, 1, 10)
		expect(soldier.pos.x).toBeGreaterThan(11)
		expect(got.length).toBeGreaterThan(3)
		// in order, whatever the jitter
		const ticks = got.map((snapshot) => snapshot.tick)
		expect(ticks).toEqual([...ticks].sort((a, b) => a - b))
	})

	it('has the fog of its team, sent when it changes', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		const { host, session } = await seated(world, PLAYER, fixtureGame())
		await play(host, session, 0.5)
		const local = new LocalSession(world, PLAYER).fog()
		expect([...session.fog().visible]).toEqual([...local.visible])
		expect([...session.fog().explored]).toEqual([...local.explored])
	})

	it('answers where it can build from the structures the player knows, and explored ground', async () => {
		const world = await testWorld()
		world.spawn('worker', PLAYER, { x: 20, z: 20 })
		const supply = world.spawn('supply', PLAYER, { x: 24, z: 20 })
		// an enemy supply far off in the dark
		const hidden = world.spawn('supply', ENEMY, { x: 50, z: 50 })
		const { host, session } = await seated(world, PLAYER, fixtureGame())
		await play(host, session, 0.3)
		expect(session.canPlace('supply', supply.pos)).toBe(false)
		expect(session.canPlace('supply', { x: 18, z: 16 })).toBe(true)
		// never seen: not the player's to build on, and nothing there to know of
		expect(session.canPlace('supply', hidden.pos)).toBe(false)
		world.kill(supply)
		await play(host, session, 0.3)
		expect(session.canPlace('supply', supply.pos)).toBe(true)
	})

	it('finds paths around what the player knows, and not around what it does not', async () => {
		const world = await testWorld()
		world.fog.setRevealed(1, true)
		const wall = world.spawn('hall', ENEMY, { x: 30, z: 20 })
		world.spawn('worker', PLAYER, { x: 20, z: 20 })
		const { host, session } = await seated(world, PLAYER, fixtureGame())
		await play(host, session, 0.3)
		const around = session.findPath({ x: 22, z: 20 }, { x: 38, z: 20 })!
		// a straight line would go through the middle of the hall
		const through = (path: { x: number; z: number }[]) =>
			path.some((point) => Math.abs(point.x - wall.pos.x) < 1.5 && Math.abs(point.z - wall.pos.z) < 1.5)
		expect(around.length).toBeGreaterThan(2)
		expect(through(around)).toBe(false)
	})

	it('shows the game a little behind, between two snapshots, smoothly through latency and jitter', async () => {
		const world = await testWorld()
		const { host, session } = await seated(world, PLAYER, fixtureGame(), { latency: 150, jitter: 20 })
		host.start()
		const shown: number[] = []
		const alphas: number[] = []
		let last = performance.now()
		// a second and a half of frames at 60 a second, the way the screen asks
		for (let i = 0; i < 90; i++) {
			await settle(15)
			const now = performance.now()
			session.update((now - last) / 1000)
			last = now
			shown.push(session.shownAt)
			alphas.push(session.alpha)
		}
		host.dispose()
		const steady = alphas.slice(45)
		expect(alphas.every((alpha) => alpha >= 0 && alpha <= 1)).toBe(true)
		// the screen's clock only goes forward
		expect(shown.slice(30).every((tick, i, all) => i === 0 || tick >= all[i - 1])).toBe(true)
		// once settled, it is seldom stuck at the end of a gap waiting for the next snapshot
		expect(steady.filter((alpha) => alpha === 1).length / steady.length).toBeLessThan(0.2)
		// about two snapshots behind the newest, and room for the jitter
		expect(session.delay).toBeGreaterThan(2)
		expect(session.delay).toBeLessThan(12)
	})

	it('loses snapshots on a lossy line, never the welcome or the commands', async () => {
		const { world, soldier, move } = await withSoldier()
		// each snapshot draws for the loss, then for the jitter: every other one is lost
		let n = 0
		const { host, session } = await seated(world, PLAYER, fixtureGame(), { loss: 0.5, random: () => [0.1, 0.1, 0.9, 0.9][n++ % 4] })
		session.send(move)
		const got = await play(host, session, 1)
		expect(soldier.pos.x).toBeGreaterThan(11)
		expect(got.length).toBeGreaterThan(0)
		expect(got.length).toBeLessThan(10)
	})

	it('is refused by a host running another version of the game', async () => {
		const { world } = await withSoldier()
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		await expect(connect(client, { rules: { ...fixtureGame(), buffs: [] } })).rejects.toThrow(/not the same game/)
	})

	it('ends when the host goes', async () => {
		const world = await testWorld()
		const { host, session } = await seated(world, PLAYER, fixtureGame())
		expect(host.players).toBe(1)
		host.dispose()
		await settle()
		expect(session.disconnected).toBe(true)
	})
})

describe('an observer', () => {
	it('knows every entity, sees the whole map and every player, from a side all the same', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 5, z: 5 })
		const far = world.spawn('soldier', ENEMY, { x: 42, z: 42 })
		world.step()
		const player = new LocalSession(world, PLAYER)
		const observer = new LocalSession(world, PLAYER, { observer: true })
		expect(player.snapshot().entities.some((entity) => entity.id === far.id)).toBe(false)
		const seen = observer.snapshot()
		expect(seen.entities.find((entity) => entity.id === far.id)).toBeDefined()
		expect(observer.fog().revealed).toBe(true)
		expect(seen.players.filter((each) => each.own).map((each) => each.id)).toEqual([PLAYER, ENEMY])
		expect(seen.players.find((each) => each.id === ENEMY)!.relation).toBe('enemy')
		// not beaten for having nothing on the map: it only watches
		const neutral = new LocalSession(world, 0, { observer: true })
		expect(neutral.snapshot().outcome).toBe('playing')
	})
})

describe('the time to the host and back', () => {
	it('is measured by the player’s side, and is nothing in the page', async () => {
		const world = await testWorld()
		const { session } = await seated(world, PLAYER, fixtureGame(), { latency: 20 })
		await settle(80)
		expect(session.ping).toBeGreaterThanOrEqual(35)
		expect(session.ping).toBeLessThan(150)
		expect((new LocalSession(world, PLAYER) as GameSession).ping).toBeUndefined()
		session.dispose()
	})
})

describe('a watcher over the wire', () => {
	it('is told it only watches, and gets every player’s resources for its bar', async () => {
		const world = await testWorld()
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(0, server, { readOnly: true, observer: true })
		const session = await connect(client, { rules: fixtureGame() })
		expect(session.observer).toBe(true)
		const state = new GameState(world.registry, 0, session.team)
		state.apply(session.snapshot())
		const ui = createUi()
		const controller = new Hands(session, state, ui, {
			units: { looks: {} }
		})
		controller.sync()
		expect(ui.resources().players?.map((player) => [player.id, player.amounts.find((amount) => amount.id === 'gold')?.amount])).toEqual([
			[PLAYER, 1000],
			[ENEMY, 1000]
		])
		session.dispose()
	})
})

/** Hurts the soldier a little each tenth, healed again: an event every send */
const hurting = (world: World, soldier: ReturnType<World['spawn']>) => () => {
	world.damage(soldier, 1)
	soldier.health = soldier.maxHealth
}

describe('buffers that stay bounded (A9)', () => {
	it('a screen that stops asking keeps a few seconds of snapshots, their events folded into the next', async () => {
		const { world, soldier } = await withSoldier()
		const { host, session } = await seated(world, PLAYER)
		const hurt = hurting(world, soldier)
		// a minute in the background: what comes in is taken and answered, the screen asks for nothing
		for (let t = 0; t < 60; t += 0.1) {
			hurt()
			host.update(0.1)
			await settle()
		}
		expect(session.waiting).toBeLessThanOrEqual(64)
		// back: the screen jumps to the newest, and is given each hurt once, the folded ones' with the rest
		const given = [...session.update(0.1), ...session.update(1)]
		expect(given.length).toBeLessThanOrEqual(64)
		const damages = given.flatMap((snapshot) => snapshot.events).filter((event) => event.type === 'damage')
		expect(damages).toHaveLength(600)
		expect(session.waiting).toBe(0)
	})

	it('a host keeps what a player that hears but never answers has not said it got, only so far', async () => {
		const { world, soldier } = await withSoldier()
		const host = new SessionHost(world, { dropSilentAfter: Infinity, keptEvents: 50 })
		const [, deaf] = loopback()
		host.connect(PLAYER, deaf)
		const hurt = hurting(world, soldier)
		for (let t = 0; t < 20; t += 0.1) {
			hurt()
			host.update(0.1)
		}
		const [seat] = host.kept()
		expect(host.players).toBe(1)
		expect(seat.events).toBeLessThanOrEqual(51)
	})

	it('a world takes so many commands of a player between two ticks, and says once that it let the rest go', async () => {
		const { world, move } = await withSoldier()
		world.commandLimit = 10
		const rejected: string[] = []
		const handled: number[] = []
		const refused: number[] = []
		world.events.on(commandRejected, ({ reason }) => void rejected.push(reason))
		world.events.on(commandHandled, ({ seq, refusal }) => void (refusal?.key === 'tooManyCommands' ? refused : handled).push(seq))
		for (let seq = 0; seq < 25; seq++) world.issue({ ...move, player: PLAYER, seq })
		world.step()
		expect(handled).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8, 9])
		// the rest answered, refused (RV14)
		expect(refused).toEqual([10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24])
		expect(rejected).toEqual(['tooManyCommands: 15 past the 10 a tick takes'])
		// counted again from the next tick on
		world.issue({ ...move, player: PLAYER, seq: 99 })
		world.step()
		expect(handled.at(-1)).toBe(99)
		expect(rejected).toHaveLength(1)
	})
})

describe("the session's limits, set by options", () => {
	it('keptFrames bounds what a host keeps for a player to make a delta against', async () => {
		const { world } = await withSoldier()
		const host = new SessionHost(world, { keptFrames: 4 })
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		await play(host, session, 3)
		const [seat] = host.kept()
		expect(seat.frames).toBeLessThanOrEqual(4)
		expect(seat.sentAt).toBeLessThanOrEqual(4)
	})

	it('keptBytes bounds the bytes a host keeps for a player who says nothing, and the player is sent everything again', async () => {
		const { world, soldier } = await withSoldier()
		// a frame of the fixture's world, alone: what the cap is measured in
		const measure = new SessionHost(world, { dropSilentAfter: Infinity })
		const [, quiet] = loopback()
		measure.connect(PLAYER, quiet)
		measure.update(0.1)
		const [one] = measure.kept()
		measure.dispose()
		expect(one.bytes).toBeGreaterThan(0)
		const cap = (one.bytes / one.frames) * 3.5
		const host = new SessionHost(world, { dropSilentAfter: Infinity, keptBytes: cap })
		const [, deaf] = loopback()
		host.connect(PLAYER, deaf)
		const hurt = hurting(world, soldier)
		for (let t = 0; t < 6; t += 0.1) {
			hurt()
			host.update(0.1)
		}
		const [seat] = host.kept()
		// far fewer than the 64 frames kept by count, and no more than the cap
		expect(seat.frames).toBeLessThanOrEqual(4)
		expect(seat.frames).toBeGreaterThanOrEqual(1)
		expect(seat.bytes).toBeLessThanOrEqual(cap)
		// a player who answers late, past what is kept, is sent the whole of it again and plays on
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		await play(host, session, 3)
		expect(session.snapshot().entities.length).toBeGreaterThan(0)
		session.dispose()
		host.dispose()
	})

	it('keptSnapshots and keptScreenEvents bound what a screen that does not ask is owed', async () => {
		const { world, soldier } = await withSoldier()
		const host = new SessionHost(world)
		const [client, server] = loopback()
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame(), limits: { keptSnapshots: 5, keptScreenEvents: 7 } })
		const hurt = hurting(world, soldier)
		for (let t = 0; t < 10; t += 0.1) {
			hurt()
			host.update(0.1)
			await settle()
		}
		expect(session.waiting).toBeLessThanOrEqual(5)
		const given = [...session.update(0.1), ...session.update(1)]
		const damages = given.flatMap((snapshot) => snapshot.events).filter((event) => event.type === 'damage')
		expect(damages.length).toBeLessThanOrEqual(7 + 5)
		expect(damages.length).toBeGreaterThan(0)
	})

	it('maxJitter bounds how much room the interpolation makes for a late line', async () => {
		const { world } = await withSoldier()
		const host = new SessionHost(world)
		const made = async (maxJitter: number) => {
			const [client, server] = loopback()
			host.connect(PLAYER, server)
			const session = await connect(client, { rules: fixtureGame(), limits: { maxJitter } })
			session.pacing = { jitter: 1 }
			return session
		}
		const none = await made(0)
		const wide = await made(5)
		expect(none.delay).toBeCloseTo(none.pacing.interval * 2, 5)
		expect(wide.delay).toBeGreaterThan(none.delay)
	})

	it('mostEffects bounds the effects a local session keeps for their stop', async () => {
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER, { mostEffects: 3 })
		for (let i = 0; i < 10; i++) playFx(world, 'x', { at: { x: 5, z: 5 }, overFog: true })
		expect(session.keptEffects).toBe(3)
		session.dispose()
	})

	it('a world runs at the tick rate it is made with, 30 when left out', async () => {
		const world = await testWorld()
		expect(world.tickRate).toBe(30)
		const { createWorld } = await import('@v12-engine/engine')
		const slow = await createWorld({
			terrain: world.terrain,
			rules: fixtureGame(),
			tickRate: 20,
			players: [{ id: PLAYER, name: 'P', team: 1, color: [0, 0, 1] }]
		})
		expect(slow.tickRate).toBe(20)
		expect(slow.dt).toBeCloseTo(0.05)
		slow.dispose()
	})
})
