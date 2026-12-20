/**
 * Dialog (item 51): the rules say a line is said, to whom and for how long, so every player hears it at the same
 * moment and a save knows where a conversation was. A conversation is a sequence; skipping a line is a command
 */
import { lineEnded, lineSaid } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import {
	createWorld,
	decodeSave,
	defineSequence,
	encodeSave,
	type Rules,
	loadWorld,
	LocalSession,
	saveWorld,
	talk,
	wait,
	type World
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, run } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const chat = defineSequence({ id: 'test.chat', steps: talk(PLAYER, [
		{ speaker: 'test.ann', text: 'one', seconds: 1 },
		{ speaker: 'test.bo', text: 'two', seconds: 1 },
		{ speaker: 'test.ann', text: 'three', seconds: 1 }
	]) })

const game: Rules = { ...fixtureGame(), id: 'test-dialog', sequences: [chat] }

async function setup() {
	return createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 1,
		players: [
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
}

/** The lines a world says, by the tick they were said at */
function said(world: World): string[] {
	const lines: string[] = []
	world.events.on(lineSaid, ({ text }) => lines.push(`${world.tick}: ${text.key}`))
	return lines
}

describe('dialog', () => {
	it('is heard by whom it is said to, and only them', async () => {
		const world = await setup()
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		world.dialog.say(PLAYER, { speaker: 'test.ann', text: 'secret' })
		world.dialog.say('everyone', { speaker: 'test.ann', text: 'public', seconds: 2 })
		world.step()
		const lines = (session: LocalSession) =>
			session
				.snapshot()
				.events.filter((event) => event.type === 'line')
				.map((event) => event.type === 'line' && event.line.text.key)
		expect(lines(mine)).toEqual(['secret', 'public'])
		expect(lines(theirs)).toEqual(['public'])
	})

	it('carries the unit that says it and its mood to the screen (DL1): its face talks in the portrait box', async () => {
		const world = await setup()
		const mine = new LocalSession(world, PLAYER)
		world.dialog.say(PLAYER, { speaker: 'test.ann', text: 'hold', unit: 'gatekeeper', emotion: 'angry' })
		world.dialog.say(PLAYER, { speaker: 'test.bo', text: 'plain' })
		world.step()
		const lines = mine
			.snapshot()
			.events.flatMap((event) => (event.type === 'line' ? [{ unit: event.line.unit, emotion: event.line.emotion }] : []))
		expect(lines).toEqual([{ unit: 'gatekeeper', emotion: 'angry' }, { unit: undefined, emotion: undefined }])
	})

	it('goes a line at a time in a conversation, each for its seconds', async () => {
		const world = await setup()
		const lines = said(world)
		world.sequences.start(chat)
		run(world, 4)
		const ticks = lines.map((line) => Number(line.split(':')[0]))
		expect(lines.map((line) => line.split(': ')[1])).toEqual(['one', 'two', 'three'])
		// heard at the end of the tick each is said in: the first was said outside one, at once. A second apart
		expect(ticks[2] - ticks[1]).toBe(world.tickRate)
		expect(ticks[1] - ticks[0]).toBeCloseTo(world.tickRate, -1)
	})

	it('goes on to the next line at once when the one heard is skipped', async () => {
		const world = await setup()
		const lines = said(world)
		const session = new LocalSession(world, PLAYER)
		world.sequences.start(chat)
		run(world, 0.2)
		session.send({ type: 'skipLine' })
		world.step()
		expect(lines.map((line) => line.split(': ')[1])).toEqual(['one', 'two'])
		expect(session.snapshot().events.filter((event) => event.type === 'lineEnded')).toHaveLength(1)
	})

	it('skips only a line that is still heard, never the wait after it (L11)', async () => {
		const beforeTheWave = defineSequence({ id: 'test.beforeTheWave', steps: [
			...talk(PLAYER, [{ speaker: 'test.ann', text: 'soon', seconds: 1 }]),
			wait(60),
			(world) => world.dialog.say(PLAYER, { speaker: 'test.ann', text: 'now' })
		] })
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...game, id: 'test-dialog-wait', sequences: [chat, beforeTheWave] },
			seed: 1,
			players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
		})
		const lines = said(world)
		world.sequences.start(beforeTheWave)
		run(world, 3)
		// the line is over: skipping once cut the minute short
		world.issue({ type: 'skipLine', player: PLAYER })
		run(world, 5)
		expect(lines.map((line) => line.split(': ')[1])).toEqual(['soon'])
		run(world, 60)
		expect(lines.map((line) => line.split(': ')[1])).toEqual(['soon', 'now'])
	})

	it('cannot be skipped by one of several who hear it', async () => {
		const world = await setup()
		world.dialog.say([PLAYER, ENEMY], { speaker: 'test.ann', text: 'both' })
		let ended = 0
		world.events.on(lineEnded, () => ended++)
		world.issue({ type: 'skipLine', player: PLAYER })
		world.step()
		expect(ended).toBe(0)
	})

	it('comes back from a save in the middle of a conversation, and goes on the same', async () => {
		const world = await setup()
		world.sequences.start(chat)
		run(world, 1.2)
		const loaded = await loadWorld(decodeSave(encodeSave(saveWorld(world))), { rules: game })
		const before = said(world)
		const after = said(loaded)
		run(world, 3)
		run(loaded, 3)
		expect(after).toEqual(before)
		expect(after.map((line) => line.split(': ')[1])).toEqual(['three'])
	})
})
