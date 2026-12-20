/**
 * A game kept as its start and its commands (`recordCommands`), and run again (`runReplay`, `playCommands`): the same
 * world comes out, a hash kept every so often tells where a game played back comes apart from the one recorded, a
 * command is given at the tick it was, and a session can watch the game being played back
 */
import {
	createWorld,
	defineComponent,
	type Rules,
	playCommands,
	recordCommands,
	runReplay,
	saveDifference,
	saveWorld,
	type UnitTypeDef
} from '@v12-engine/engine'
import { flatTerrain, order, run, TEST_PLAYERS, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it, vi } from 'vitest'
import { worldFingerprint } from '#engine/determinism'
import { spawnCommand } from '@v12-engine/engine/debug'
import { LocalSession } from '@v12-engine/engine'

const scout: UnitTypeDef = { id: 'scout', name: 'Scout', kind: 'unit', radius: 0.4, stats: { health: 50, moveSpeed: 5 }, sight: 8 }
const game: Rules = { id: 'replay', name: 'Replay', units: [scout] }

/** A world with a scout, recorded as it goes to a point, and what is told it halfway */
async function recorded(every = 30, checkpoints?: number) {
	const world = await testWorld(game)
	const scoutA = world.spawn('scout', 1, { x: 10, z: 10 })
	world.step()
	const recorder = recordCommands(world, { player: 1, every, checkpoints })
	order(world, [scoutA], { type: 'move', point: { x: 40, z: 10 } })
	run(world, 2)
	order(world, [scoutA], { type: 'move', point: { x: 40, z: 40 } })
	run(world, 2)
	const replay = recorder.stop()
	return { world, scoutA, recorder, replay }
}

describe('a recorded game', () => {
	it('keeps who could use the debug tools, so what they did is done the same played back', async () => {
		const world = await testWorld(game)
		const session = new LocalSession(world, 1, { debug: true })
		const recorder = recordCommands(world, { player: 1, every: 10 })
		session.send(spawnCommand.make({ unitType: 'scout', owner: 1, point: { x: 20, z: 20 }, count: 3 }))
		run(world, 2)
		const replay = recorder.stop()
		expect(replay.debug).toEqual([1])
		const { world: again, apart } = await runReplay(replay, { rules: game })
		expect(apart).toBeNull()
		expect(again.find({ type: 'scout' })).toHaveLength(3)
		// without it, the cheat is refused, and the game played back comes apart
		const { apart: without } = await runReplay({ ...replay, debug: undefined }, { rules: game })
		expect(without).not.toBeNull()
	})

	it('keeps where it started, the commands at the ticks they were given, and a hash every so often', async () => {
		const { world, replay } = await recorded()
		expect(replay).toMatchObject({ format: 2, kind: 'commands', game: 'replay', player: 1, tickRate: 30, from: 1, to: world.tick })
		expect(replay.commands).toHaveLength(2)
		expect(replay.commands[0][0]).toBe(1)
		expect(replay.commands[1][0]).toBe(61)
		// a hash each 30 ticks from the start: ticks 31, 61, 91, 121
		expect(replay.hashes.map(([tick]) => tick)).toEqual([31, 61, 91, 121])
		expect(replay.hashes[0][1]).toMatch(/\S/)
		world.dispose()
	})

	it('says how many ticks it has run, and gives the same replay when stopped again', async () => {
		const { world, recorder, replay } = await recorded()
		expect(recorder.ticks).toBe(120)
		expect(recorder.stop()).toBe(replay)
		world.dispose()
	})
})

describe('a replay run again', () => {
	it('comes out the world it was recorded from: where the scout is, and the world’s fingerprint', async () => {
		const { world, scoutA, replay } = await recorded()
		const played = await runReplay(replay, { rules: game })
		expect(played.apart).toBeNull()
		expect(played.world.tick).toBe(world.tick)
		const again = [...played.world.entities.values()].find((entity) => entity.def.id === 'scout')!
		expect(again.pos.x).toBeCloseTo(scoutA.pos.x, 6)
		expect(again.pos.z).toBeCloseTo(scoutA.pos.z, 6)
		expect(worldFingerprint(played.world)).toBe(worldFingerprint(world))
		played.world.dispose()
		world.dispose()
	})

	it('runs to a tick when it is given one, and no further than the replay goes', async () => {
		const { world, replay } = await recorded()
		const half = await runReplay(replay, { rules: game, to: 61 })
		expect(half.world.tick).toBe(61)
		const past = await runReplay(replay, { rules: game, to: 100_000 })
		expect(past.world.tick).toBe(replay.to)
		half.world.dispose()
		past.world.dispose()
		world.dispose()
	})

	it('says the first tick whose hash differs from the one kept: where the game came apart', async () => {
		const { world, replay } = await recorded()
		const tampered = structuredClone(replay)
		tampered.hashes[2][1] = 'not the hash'
		const played = await runReplay(tampered, { rules: game })
		expect(played.apart).toBe(tampered.hashes[2][0])
		played.world.dispose()
		world.dispose()
	})
})

describe('a replay played as a session', () => {
	it('is watched from the side recorded, skipped to its end, and says it has ended', async () => {
		const { world, replay } = await recorded()
		const player = playCommands(replay, { rules: game })
		const session = await player.session
		expect(session.observer).toBe(true)
		expect(session.playerId).toBe(1)
		expect(player.ended).toBe(false)
		expect(player.tick).toBe(replay.from)
		player.skipTo(replay.to)
		// run a slice a look, the page drawn between them
		await vi.waitFor(() => expect(player.behind).toBe(0))
		expect(player.tick).toBe(replay.to)
		expect(player.ended).toBe(true)
		expect(player.apart).toBeNull()
		player.stop()
		world.dispose()
	})

	it('goes back to its start once at its end: the world made again, and the session watching it there (RV76)', async () => {
		const { world, replay } = await recorded()
		const player = playCommands(replay, { rules: game })
		const session = await player.session
		// what the screen is handed, frame by frame (`update`), as the client draws it
		let shown = replay.from
		const watch = () => {
			for (const snapshot of session.update(1 / 30)) shown = snapshot.tick
			return shown
		}
		player.skipTo(replay.to)
		await vi.waitFor(() => expect(player.behind).toBe(0))
		await vi.waitFor(() => expect(watch()).toBeGreaterThan(replay.to - 10))
		player.skipTo(replay.from)
		await vi.waitFor(() => expect(player.tick).toBeLessThan(replay.from + 10))
		// what is watched goes back too, not only the world played back: shown from before what was shown last
		await vi.waitFor(() => expect(watch()).toBeLessThan(replay.from + 10))
		player.stop()
		world.dispose()
	})

	it('keeps its watcher through a seek longer than a line may stay silent, the page drawing nothing meanwhile', async () => {
		const world = await testWorld(game)
		const scout = world.spawn('scout', 1, { x: 10, z: 10 })
		world.step()
		const recorder = recordCommands(world, { player: 1 })
		order(world, [scout], { type: 'move', point: { x: 40, z: 10 } })
		// (more than the 15 seconds of the game a host lets a player go without an answer)
		run(world, 25)
		const replay = recorder.stop()
		const player = playCommands(replay, { rules: game })
		const session = await player.session
		player.skipTo(replay.to)
		await vi.waitFor(() => expect(player.behind).toBe(0), { timeout: 20_000 })
		let shown = replay.from
		await vi.waitFor(() => {
			for (const snapshot of session.update(1 / 30)) shown = snapshot.tick
			expect(shown).toBeGreaterThan(replay.to - 10)
		}, { timeout: 20_000 })
		player.stop()
		world.dispose()
	})

	it('starts at a tick when asked to, kept within the game', async () => {
		const { world, replay } = await recorded()
		const player = playCommands(replay, { rules: game, at: 61 })
		await player.session
		await vi.waitFor(() => expect(player.behind).toBe(0))
		expect(player.tick).toBe(61)
		player.stop()
		const early = playCommands(replay, { rules: game, at: -5 })
		await early.session
		expect(early.tick).toBe(replay.from)
		early.stop()
		world.dispose()
	})

	it('keeps a checkpoint every so many ticks, and comes out the same world played from one as from its start (OH6)', async () => {
		const { world, replay } = await recorded(30, 40)
		// a save every 40 ticks from the start: ticks 41, 81, 121
		expect(replay.checkpoints?.map(([tick]) => tick)).toEqual([41, 81, 121])
		const whole = await runReplay(replay, { rules: game })
		// from the checkpoint at 81: the command of tick 61 is in it, the hashes after it still checked
		const late = await runReplay(replay, { rules: game, from: 100 })
		expect(late.world.tick).toBe(whole.world.tick)
		expect(worldFingerprint(late.world)).toBe(worldFingerprint(whole.world))
		expect(worldFingerprint(late.world)).toBe(worldFingerprint(world))
		expect(late.apart).toBeNull()
		// a moment between two: from the one before it, to it
		const middle = await runReplay(replay, { rules: game, from: 70, to: 70 })
		const middleWhole = await runReplay(replay, { rules: game, to: 70 })
		expect(worldFingerprint(middle.world)).toBe(worldFingerprint(middleWhole.world))
		// the world at every checkpoint is the one recorded: nothing differs
		expect(whole.difference).toBeNull()
		// none asked for: none kept
		expect((await recorded(30, 0)).replay.checkpoints).toBeUndefined()
		for (const each of [whole, late, middle, middleWhole]) each.world.dispose()
		world.dispose()
	})

	it('says what differed first, by entity and field, at the first checkpoint the world was not the one recorded (RV80)', async () => {
		const { world, scoutA, replay } = await recorded(30, 40)
		// the second order lost: the scout goes on east where it went north, and the checkpoint at 81 says it of the scout
		const lost = { ...replay, commands: replay.commands.slice(0, 1) }
		const played = await runReplay(lost, { rules: game })
		expect(played.difference).toMatchObject({ tick: 81, path: expect.stringMatching(new RegExp(`^entities\\[id ${scoutA.id}\\]\\.`)) })
		expect(played.apart).toBe(81)
		// a replay with no checkpoints says the tick alone
		const bare = await runReplay({ ...lost, checkpoints: undefined }, { rules: game })
		expect(bare.apart).toBe(91)
		expect(bare.difference).toBeNull()
		for (const each of [played, bare]) each.world.dispose()
		world.dispose()
	})
})

describe('two saves compared (saveDifference)', () => {
	it('names the entity and field they first differ in, the rules’ hash and the screens’ memory of the map left out', async () => {
		const world = await testWorld(game)
		const scoutA = world.spawn('scout', 1, { x: 10, z: 10 })
		world.step()
		const before = saveWorld(world, { reseat: false })
		expect(saveDifference(before, { ...structuredClone(before), hash: 'other rules' }, world.registry)).toBeUndefined()
		scoutA.health = 20
		const after = saveWorld(world, { reseat: false })
		expect(saveDifference(before, after, world.registry)).toEqual({ path: `entities[id ${scoutA.id}].health`, a: 50, b: 20 })
		world.dispose()
	})

	it('is run again with what the app kept in the world beside the game’s, without which its saves do not load', async () => {
		// as the client keeps the seat (`mapPlay.player`): not the game's, and not in a scenario
		const seat = defineComponent<{ player?: number }>({ id: 'app.seat', default: () => ({}), portable: false })
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: game,
			seed: 7,
			players: TEST_PLAYERS.map((player) => ({ ...player })),
			components: [seat]
		})
		world.setState(seat, { player: 1 })
		world.spawn('scout', 1, { x: 10, z: 10 })
		world.step()
		const recorder = recordCommands(world, { player: 1 })
		run(world, 1)
		const replay = recorder.stop()
		await expect(runReplay(replay, { rules: game })).rejects.toThrow(/app\.seat/)
		const played = await runReplay(replay, { rules: game, components: [seat] })
		expect(played.apart).toBeNull()
		expect(played.world.state(seat).player).toBe(1)
		played.world.dispose()
		world.dispose()
	})
})
