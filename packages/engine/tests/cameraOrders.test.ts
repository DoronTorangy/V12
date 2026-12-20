/**
 * The rules saying something of one player's camera (end-to-end plan CA2): on that player's screen alone, a seat speaking
 * for its own alone, what lasts in the world and so in a save, a pan in a replay, and nothing of it in the game
 */
import {
	cameraFor,
	cameraStep,
	commandHandled,
	defineSequence,
	type Rules,
	LocalSession,
	playCommands,
	recordCommands,
	runReplay,
	saveWorld,
	loadWorld
} from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it, vi } from 'vitest'
import { worldFingerprint } from '#engine/determinism'

const game: Rules = { id: 'camera', name: 'Camera', units: [] }
const AREA = { minX: 10, minZ: 10, maxX: 30, maxZ: 30 }

const cameraEvents = (session: LocalSession) =>
	session
		.update(1)
		.flatMap((snapshot) => snapshot.events)
		.filter((event) => event.type === 'camera')

const last = (session: LocalSession) => session.update(1).at(-1)

describe('the rules on a camera', () => {
	it('tell a pan and a shake to that player alone', async () => {
		const world = await testWorld(game)
		const one = new LocalSession(world, 1)
		const two = new LocalSession(world, 2)
		cameraFor(world, 1, { pan: { x: 40, z: 60, seconds: 2, ease: 'outQuad' }, shake: { strength: 0.5 } })
		run(world, 1)
		expect(cameraEvents(one)).toEqual([{ type: 'camera', pan: { x: 40, z: 60, seconds: 2, ease: 'outQuad' }, shake: { strength: 0.5 } }])
		expect(cameraEvents(two)).toEqual([])
	})

	it('keep what lasts in what that player is told, till they let it go', async () => {
		const world = await testWorld(game)
		const one = new LocalSession(world, 1)
		const two = new LocalSession(world, 2)
		cameraFor(world, 1, { lock: AREA })
		run(world, 1)
		expect(last(one)?.camera).toEqual({ lock: AREA })
		expect(last(two)?.camera).toBeUndefined()
		cameraFor(world, 1, { bounds: AREA, lock: null })
		run(world, 1)
		expect(last(one)?.camera).toEqual({ bounds: AREA })
		cameraFor(world, 1, { bounds: null })
		run(world, 1)
		expect(last(one)?.camera).toBeUndefined()
	})

	it('do not take what is not a part of the map', async () => {
		const world = await testWorld(game)
		expect(() => cameraFor(world, 1, { lock: { minX: 30, minZ: 0, maxX: 10, maxZ: 5 } })).toThrow('minimum under its maximum')
		expect(() => cameraFor(world, 1, { shake: { strength: -1 } })).toThrow('not under 0')
	})

	it('come from a sequence as a step', async () => {
		const look = defineSequence({ id: 'look', steps: [cameraStep(1, { shake: { strength: 1 } })] })
		const world = await testWorld({ ...game, sequences: [look] })
		const one = new LocalSession(world, 1)
		world.sequences.start(look)
		run(world, 1)
		expect(cameraEvents(one)).toEqual([{ type: 'camera', shake: { strength: 1 } }])
	})

	it('change nothing of the game: the same world with them and without', async () => {
		const plain = await testWorld(game)
		const told = await testWorld(game)
		const seat = new LocalSession(told, 1)
		seat.send({ type: 'camera', pan: { x: 1, z: 1 }, shake: { strength: 1 } })
		run(plain, 5)
		run(told, 5)
		expect(worldFingerprint(told)).toEqual(worldFingerprint(plain))
	})

	it('are kept in a save', async () => {
		const world = await testWorld(game)
		cameraFor(world, 1, { lock: AREA })
		run(world, 1)
		const back = await loadWorld(saveWorld(world), { rules: game })
		const one = new LocalSession(back, 1)
		back.step()
		expect(one.update(1).at(-1)?.camera).toEqual({ lock: AREA })
	})
})

describe('the camera command', () => {
	it('is carried out for the seat that sends it', async () => {
		const world = await testWorld(game)
		const one = new LocalSession(world, 1)
		one.send({ type: 'camera', pan: { x: 5, z: 6 } })
		one.send({ type: 'camera', seat: 1, lock: AREA })
		run(world, 1)
		const [snapshot] = one.update(1).slice(-1)
		expect(snapshot!.camera).toEqual({ lock: AREA })
		expect(snapshot!.events.filter((event) => event.type === 'camera')).toEqual([{ type: 'camera', pan: { x: 5, z: 6 } }])
	})

	it('is refused for another seat, with nothing done to it', async () => {
		const world = await testWorld(game)
		const one = new LocalSession(world, 1)
		const two = new LocalSession(world, 2)
		const refusals: (string | undefined)[] = []
		world.events.on(commandHandled, ({ refusal }) => refusals.push(refusal?.key))
		one.send({ type: 'camera', seat: 2, pan: { x: 5, z: 6 }, lock: AREA })
		run(world, 1)
		expect(refusals).toEqual(['cannotDoThat'])
		const [snapshot] = two.update(1).slice(-1)
		expect(snapshot!.camera).toBeUndefined()
		expect(snapshot!.events.filter((event) => event.type === 'camera')).toEqual([])
	})

	it('is checked, as what comes from a player is', async () => {
		const world = await testWorld(game)
		const one = new LocalSession(world, 1)
		one.send({ type: 'camera', lock: { minX: 30, minZ: 0, maxX: 10, maxZ: 5 } })
		run(world, 1)
		expect(one.update(1).at(-1)?.camera).toBeUndefined()
	})

	it('is in a replay, and comes out the same', async () => {
		const world = await testWorld(game)
		const seat = new LocalSession(world, 1)
		const recorder = recordCommands(world, { player: 1, every: 10 })
		run(world, 1)
		seat.send({ type: 'camera', pan: { x: 7, z: 8 }, lock: AREA })
		run(world, 1)
		const replay = recorder.stop()
		const { apart } = await runReplay(replay, { rules: game })
		expect(apart).toBeNull()
		expect(replay.commands.map(([, command]) => command.type)).toEqual(['camera'])
		// watched as it plays back, the player's screen hears it again
		const player = playCommands(replay, { rules: game })
		const session = await player.session
		const heard: unknown[] = []
		player.skipTo(replay.to)
		await vi.waitFor(() => {
			for (const snapshot of session.update(1 / 30)) heard.push(...snapshot.events.filter((event) => event.type === 'camera'))
			expect(player.behind).toBe(0)
			expect(heard.length).toBeGreaterThan(0)
		})
		expect(heard).toEqual([{ type: 'camera', pan: { x: 7, z: 8 } }])
	})
})
