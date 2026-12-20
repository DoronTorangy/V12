/**
 * The simulation off the page's thread (S54): a game served in a worker (`serveWorld`) and played from the page
 * (`workerSession`) is the game the page's thread would play, for the same seed; its pace is held and stepped, it is
 * saved, its checkpoint, its log and the debug tools' view come over, and a world that cannot be made is refused with
 * the reason. The worker here is a channel of messages in one thread: what crosses is what crosses to a real one
 */
import { MessageChannel } from 'node:worker_threads'
import { afterEach, describe, expect, it } from 'vitest'
import {
	createMap,
	createWorldFromMap,
	encodeSave,
	type GameMap,
	Logger,
	saveWorld,
	serveWorld,
	type WorkerSession,
	workerSession,
	type World,
	type WorldSave,
	type WorldWorkerLike
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'

const fixture = fixtureGame()

const PLAYER = 1

/** A small map of the fixture game, with a start for the player */
function field(): GameMap {
	const map = createMap({ width: 32, depth: 32, game: fixture.id })
	map.players = [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], start: { x: 16, z: 16 } }]
	return map
}

/** What the game does on a new world: a soldier for the player, and a checkpoint at tick 10 */
function start(world: World): void {
	world.spawn('soldier', PLAYER, { x: 16, z: 16 })
	world.addSystem({ name: 'test.checkpoint', update: (w) => void (w.tick === 10 && w.checkpoint('Ten')) })
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))
const until = async (so: () => boolean, ms = 5000) => {
	const end = Date.now() + ms
	while (!so() && Date.now() < end) await wait(10)
	expect(so()).toBe(true)
}

const open: (() => void)[] = []
afterEach(() => {
	for (const close of open.splice(0)) close()
})

/** A worker of the fixture game, as its file would make it, and the page's end of it */
function worker(): WorldWorkerLike {
	const { port1, port2 } = new MessageChannel()
	serveWorld(fixture, {
		port: port2 as never,
		onStart: (world) => {
			world.log.info('game', 'the field is ready')
			start(world)
		},
		// what the page cannot reach into the world for: said once, as the game starts
		about: (world, { player, args }) => ({ started: world.systems.some((system) => system.name === 'test.checkpoint'), player, args })
	})
	open.push(() => (port1.close(), port2.close()))
	return port1 as never
}

/** The newest tick the page has heard of */
const tick = (session: WorkerSession) => {
	session.update(1)
	return session.snapshot().tick
}

describe('a game in a worker', () => {
	it('is the game the page’s thread would play, for the same seed: held, stepped and saved', async () => {
		const session = await workerSession(worker(), { rules: fixture, map: field(), player: PLAYER, seed: 1 })
		open.push(() => session.dispose())
		expect(session.playerId).toBe(PLAYER)
		await until(() => tick(session) > 20)
		// held: it goes no further
		session.speed = 0
		expect(session.speed).toBe(0)
		await wait(120)
		const held = (await session.save()).tick
		await wait(150)
		expect((await session.save()).tick).toBe(held)
		// a step is a tick, three are three
		session.advance(3)
		await wait(150)
		const save = await session.save()
		expect(save.tick).toBe(held + 3)
		await until(() => tick(session) === held + 3)

		// the same world, made and stepped in this thread: the same, but for what the seat's team remembers having seen
		// (`core.memory`), which is of the snapshots a seat was given and nothing of the rules, and the empty list of
		// objectives a seat's snapshot asks its player for
		const world = await createWorldFromMap({ map: field(), rules: fixture, seed: 1 })
		start(world)
		while (world.tick < save.tick) world.step()
		const rules = (saved: WorldSave) => {
			const { 'core.memory': _memory, ...state } = saved.state
			const made = JSON.parse(encodeSave({ ...saved, state })) as { players: { state: Record<string, unknown> }[] }
			for (const player of made.players) if (JSON.stringify(player.state['core.objectives']) === '[]') delete player.state['core.objectives']
			return made
		}
		expect(rules(save)).toEqual(rules(saveWorld(world)))
		world.dispose()
		// and on it goes
		session.speed = 1
		await until(() => tick(session) > held + 6)
	})

	it('tells the page of its world as the game starts: what the worker’s file says of it, after the game’s start', async () => {
		const session = await workerSession(worker(), { rules: fixture, map: field(), player: PLAYER, seed: 1, args: { hard: true } })
		open.push(() => session.dispose())
		// (the system is the start's: said of the world as it stands once started)
		expect(session.about).toEqual({ started: true, player: PLAYER, args: { hard: true } })
	})

	it('runs the worker’s code before play, new or loaded, and tells the page what that code tells, in order with the ticks', async () => {
		const { port1, port2 } = new MessageChannel()
		const asked: boolean[] = []
		serveWorld(fixture, {
			port: port2 as never,
			onStart: (world, { tell }) => {
				start(world)
				// told before the page has a session: heard by its first listener
				tell({ started: world.tick })
			},
			beforePlay: (world, { fresh, args, tell }) => {
				asked.push(fresh)
				world.addSystem({ name: 'test.tell', update: (w) => void (w.tick === 15 && tell({ tick: w.tick, args })) })
			}
		})
		open.push(() => (port1.close(), port2.close()))
		const session = await workerSession(port1 as never, { rules: fixture, map: field(), player: PLAYER, seed: 1, args: { mission: 'm1' } })
		const told: unknown[] = []
		session.onTold((data) => told.push(data))
		await until(() => told.length === 2)
		expect(told).toEqual([{ started: 0 }, { tick: 15, args: { mission: 'm1' } }])
		expect(asked).toEqual([true])
		// a game loaded from a save: no start, but before play, told it is not new
		const save = await session.save()
		session.dispose()
		const loaded = await workerSession(port1 as never, { rules: fixture, from: save, player: PLAYER })
		open.push(() => loaded.dispose())
		expect(asked).toEqual([true, false])
	})

	it('plays on a new game started before the page let go of the one before: the seat before is cut off from the worker', async () => {
		const port = worker()
		const first = await workerSession(port, { rules: fixture, map: field(), player: PLAYER, seed: 1 })
		await until(() => tick(first) > 5)
		const second = await workerSession(port, { rules: fixture, map: field(), player: PLAYER, seed: 2 })
		open.push(() => second.dispose())
		// the page lets go of the first only now (an app's scene once the next is in): its stop is not the second's
		first.speed = 0
		first.dispose()
		const now = tick(second)
		await until(() => tick(second) > now + 5)
		expect(second.speed).toBe(1)
	})

	it('says what the world says, marks its checkpoint, and shows the debug tools what they follow', async () => {
		const said: string[] = []
		const log = new Logger()
		log.to((entry) => said.push(`${entry.game}: ${entry.message}`))
		const session = await workerSession(worker(), { rules: fixture, map: field(), player: PLAYER, seed: 1, debug: true, log })
		open.push(() => session.dispose())
		expect(said).toContain('fixture: the field is ready')
		// the player may use the debug tools: the snapshots say so
		await until(() => (session.update(1), session.snapshot().debug !== undefined))
		const hall = session.snapshot().entities.find((entity) => entity.owner === PLAYER && entity.type === 'hall')!
		session.debug!.inspect({ entity: hall.id })
		await until(() => session.debug!.inspection !== null)
		expect(JSON.stringify(session.debug!.inspection)).toContain('"title":"Hall')
		session.debug!.listing = true
		await until(() => (session.debug!.world?.entities.length ?? 0) > 0)
		session.debug!.listing = false
		expect(session.debug!.world).toBeNull()
		// the game marks a checkpoint: it comes with a save of that moment
		await until(() => session.checkpoint !== undefined)
		expect(session.checkpoint!.save.game).toBe('fixture')
		expect(session.timing()).toBeUndefined()
		await until(() => session.timing() !== undefined, 3000)
		expect(session.timing()!.tick).toBeGreaterThan(0)
		// the systems' share, once the stats ask for it (RV77): measured where the world runs
		expect(session.timing()!.systems).toEqual([])
		session.can.timing!.profile!(true)
		await until(() => (session.timing()!.systems?.length ?? 0) > 0, 4000)
		expect(session.timing()!.systems!.some((system) => system.name === 'movement')).toBe(true)
	})

	it('without the debug tools has none; a world that cannot be made is refused with the reason; the next game ends the one before', async () => {
		const page = worker()
		await expect(workerSession(page, { rules: fixture })).rejects.toThrow(/needs a map, a save/)
		const first = await workerSession(page, { rules: fixture, map: field(), seed: 1 })
		expect(first.debug).toBeUndefined()
		await until(() => tick(first) > 5)
		// from its save, in the same worker: the one before is ended
		first.speed = 0
		const save = await first.save()
		first.dispose()
		const second = await workerSession(page, { rules: fixture, from: save })
		open.push(() => second.dispose())
		expect(second.snapshot().tick).toBe(save.tick)
		await until(() => tick(second) > save.tick + 3)
	})
})
