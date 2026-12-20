/**
 * Replays (rts-features F9, determinism D4): a game recorded as its start and its players' commands, and played back by
 * running it again; or as the frames an observer was sent. Either played back through a watcher's session, at any speed
 * and on from any tick. A replay of melee's dev sandbox against the computer is the example's
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type CommandReplay, type FramesReplay, playReplay, recordGame, type Replay, runReplay } from '@v12-engine/engine'
import { fixtureGame, testWorld as worldOf, worldHash } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const fixture = fixtureGame()
const testWorld = () => worldOf(fixture)

// the recorder and the player keep time by the clock: the tests keep it, so that a busy machine records the same game
// (a real one under the load of the whole suite let fewer of the recorder's beats in)
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)

/** A game of a few seconds, with a unit walking across: recorded while it plays, as frames or as commands */
async function recorded(
	kind: 'frames' | 'commands' = 'frames'
): Promise<{ replay: Replay; walker: { x: number; z: number }; id: number; hash: string }> {
	const world = await testWorld()
	const walker = world.spawn('soldier', PLAYER, { x: 6, z: 6 })
	world.spawn('soldier', ENEMY, { x: 40, z: 40 })
	world.issue({ type: 'order', player: PLAYER, entities: [walker.id], order: { type: 'move', point: { x: 30, z: 6 } } })
	const recorder = recordGame(world, { player: PLAYER, kind, every: 30 })
	// played as it would be: a tick each thirtieth of a second
	for (let i = 0; i < 90; i++) {
		world.step()
		await wait(1000 / world.tickRate)
	}
	await wait(60)
	// kept as a file would keep it
	const replay = JSON.parse(JSON.stringify(recorder.stop())) as Replay
	return { replay, walker: { x: walker.pos.x, z: walker.pos.z }, id: walker.id, hash: worldHash(world) }
}

describe('a replay', () => {
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'performance', 'Date'] })
	})
	afterEach(() => {
		vi.useRealTimers()
	})

	it('keeps what changed, not the whole world each time', async () => {
		const replay = (await recorded('frames')).replay as FramesReplay
		expect(replay.game).toBe(fixture.id)
		expect(replay.to - replay.from).toBe(90)
		const [, ...rest] = replay.frames.map(([, message]) => JSON.parse(message) as { base: number | null })
		expect(rest.length).toBeGreaterThan(5)
		// the welcome has the world; every change after it is against what came before, never the whole of it again
		expect(rest.every((delta) => delta.base !== null)).toBe(true)
		const sizes = replay.frames.slice(2).map(([, message]) => message.length)
		expect(Math.max(...sizes)).toBeLessThan(300)
	})

	it.each(['frames', 'commands'] as const)('of %s plays back to where the game was, everything in sight', async (kind) => {
		const { replay, walker, id } = await recorded(kind)
		const player = playReplay(replay, { rules: fixture })
		const session = await player.session
		expect(session.observer).toBe(true)
		player.skipTo(replay.to)
		// run (or handed over) at the next look, a slice of it
		await wait(40)
		session.update(1)
		const shown = session.snapshot().entities.find((entity) => entity.id === id)!
		expect(Math.abs(shown.x - walker.x)).toBeLessThan(1.5)
		expect(session.snapshot().entities.some((entity) => entity.owner === ENEMY)).toBe(true)
		expect(player.ended).toBe(true)
		player.stop()
	})

	it('of commands has its world’s navigation built as the page says (LD3)', async () => {
		const { replay } = await recorded('commands')
		const get = vi.fn(async () => undefined)
		const player = playReplay(replay, { rules: fixture, navigation: { cache: { get, set: async () => {} } } })
		await player.session
		expect(get).toHaveBeenCalled()
		player.stop()
	})

	it('of commands runs to a moment far ahead a slice a look, the page drawn between them (RV76)', async () => {
		const { replay } = await recorded('commands')
		const player = playReplay(replay, { rules: fixture })
		await player.session
		player.speed = 0
		// a step's work takes time on this clock: a look's slice (`REPLAY_SLICE`) is spent after a few dozen of them
		let clock = performance.now()
		const now = vi.spyOn(performance, 'now').mockImplementation(() => (clock += 4))
		player.skipTo(replay.to)
		await wait(34)
		expect(player.tick).toBeGreaterThan(replay.from)
		expect(player.tick).toBeLessThan(replay.to)
		expect(player.behind).toBe(replay.to - player.tick)
		await wait(34 * 10)
		expect(player.tick).toBe(replay.to)
		expect(player.behind).toBe(0)
		now.mockRestore()
		player.stop()
	})

	it.each(['frames', 'commands'] as const)('of %s goes back in the same session, the game as it was then (RV76)', async (kind) => {
		const { replay, id } = await recorded(kind)
		const player = playReplay(replay, { rules: fixture })
		const session = await player.session
		player.speed = 0
		player.skipTo(replay.to)
		await wait(40)
		session.update(1)
		const end = session.snapshot().entities.find((entity) => entity.id === id)!.x
		player.skipTo(replay.from + 15)
		await wait(34 * 6)
		expect(player.behind).toBe(0)
		expect(player.tick).toBe(replay.from + 15)
		session.update(1)
		const back = session.snapshot()
		expect(back.tick).toBeLessThanOrEqual(replay.from + 15)
		// the walker where it was then: far from where it ended
		expect(end - back.entities.find((entity) => entity.id === id)!.x).toBeGreaterThan(5)
		player.stop()
	})

	it.each(['frames', 'commands'] as const)('of %s plays at its own speed, and holds when told', async (kind) => {
		const { replay } = await recorded(kind)
		const player = playReplay(replay, { rules: fixture })
		await player.session
		player.speed = 0
		const held = player.tick
		await wait(100)
		expect(player.tick).toBe(held)
		player.speed = 8
		await wait(150)
		expect(player.tick).toBeGreaterThan(held + 15)
		player.stop()
	})

	it('of commands keeps the start and what the players said, and runs again to the same world', async () => {
		const { replay, hash } = await recorded('commands')
		const commands = replay as CommandReplay
		expect(commands.format).toBe(2)
		// the walker's order was given before the recording started: it is in the save it starts from, not again here
		expect(commands.commands).toEqual([])
		expect(commands.hashes.map(([tick]) => tick)).toEqual([30, 60, 90].map((tick) => commands.from + tick))
		const { world, apart } = await runReplay(commands, { rules: fixture })
		expect(apart).toBeNull()
		expect(world.tick).toBe(commands.to)
		expect(worldHash(world)).toBe(hash)
		world.dispose()
	})

	it('of commands plays a ping again as it was sent, to whom it was sent (indicators-plan P4)', async () => {
		const world = await testWorld()
		const recorder = recordGame(world, { player: PLAYER, kind: 'commands', every: 30 })
		world.step()
		world.issue({ type: 'ping', player: PLAYER, point: { x: 12, z: 8 }, kind: 'danger', to: 'all' })
		for (let i = 0; i < 30; i++) {
			world.step()
			await wait(1000 / world.tickRate)
		}
		await wait(60)
		const replay = JSON.parse(JSON.stringify(recorder.stop())) as CommandReplay
		expect(replay.commands.map(([, command]) => command)).toMatchObject([{ type: 'ping', kind: 'danger', to: 'all', point: { x: 12, z: 8 } }])
		const { world: again, apart } = await runReplay(replay, { rules: fixture })
		expect(apart).toBeNull()
		again.dispose()
		world.dispose()
	})

	it('of commands says where it came apart, played with rules changed since', async () => {
		const { replay } = await recorded('commands')
		// the soldier a little faster: the game is not the one recorded, from the first hash on
		const faster = {
			...fixture,
			units: fixture.units!.map((unit) =>
				unit.id === 'soldier' ? { ...unit, stats: { ...unit.stats, moveSpeed: (unit.stats.moveSpeed ?? 3) + 1 } } : unit
			)
		}
		const { world, apart } = await runReplay(replay as CommandReplay, { rules: faster })
		expect(apart).toBe((replay as CommandReplay).from + 30)
		world.dispose()
	})
})
