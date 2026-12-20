/**
 * A crash report of a game played in the page (RV79): the world as it stood, as a save, and the game's replay so far,
 * where it was recorded; a report without either where the world will not save, or nothing recorded it
 */
import { describe, expect, it } from 'vitest'
import { createLogRing, LocalSession, Logger, recordGame } from '@v12-engine/engine'
import { LiteGameClient as GameClient } from '#client/lite/client/LiteGameClient'
import { PLAYER, run, testWorld } from './helpers'

async function client(recorded: boolean) {
	const world = await testWorld()
	world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	const recorder = recorded ? recordGame(world, { player: PLAYER }) : undefined
	run(world, 0.5)
	const logs = createLogRing()
	const log = new Logger()
	log.to(logs.sink)
	const made = Object.create(GameClient.prototype) as GameClient
	Object.assign(made, { session: new LocalSession(world, PLAYER), state: { tick: world.tick }, logs, log, recorder })
	return { made, world }
}

describe('a crash report of a game played in the page', () => {
	it('has the world as it stood and the replay so far', async () => {
		const { made, world } = await client(true)
		const report = made.report('frame', 'Something went wrong while the game was drawn', { where: 'the frame' })
		expect(report.save).toMatchObject({ tick: world.tick })
		expect(report.replay).toMatchObject({ kind: 'commands', to: world.tick })
		expect(report).toMatchObject({ kind: 'frame', where: 'the frame', tick: world.tick })
	})

	it('has no replay where nothing recorded the game, and no save where the world will not save', async () => {
		const { made, world } = await client(false)
		expect(made.report('frame', 'x')).not.toHaveProperty('replay')
		;(world as unknown as { entities: unknown }).entities = null
		const report = made.report('rules', 'The game stopped')
		expect(report).not.toHaveProperty('save')
		expect(report.logs.at(-1)).toMatchObject({ level: 'warn', message: 'the game could not be saved into its crash report' })
	})
})
