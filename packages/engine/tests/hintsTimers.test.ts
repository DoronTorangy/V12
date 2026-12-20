/**
 * What the rules tell a player beside their objectives (campaign plan CP5): more about an objective, a hint, and a
 * timer shown on their screen, counted down to the tick it goes off at, kept in a save
 */
import { defineObjective, defineTimer, type Rules, LocalSession, messageSent, saveWorld, loadWorld } from '@v12-engine/engine'
import { run, testWorld } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const waveComes = defineTimer({ id: 'test.wave', run: () => {} })
const game: Rules = { id: 'tell', name: 'Tell', units: [], timers: [waveComes] }

describe('what the rules tell a player', () => {
	it('is an objective with more about it, kept with it and sent to the player’s screen', async () => {
		const world = await testWorld(game)
		world.objectives.add(1, defineObjective({ id: 'hold', text: 'obj.hold', detail: { key: 'obj.hold.detail', params: { waves: 5 } } }))
		expect(world.objectives.get(1, 'hold').detail).toEqual({ key: 'obj.hold.detail', params: { waves: 5 } })
		const session = new LocalSession(world, 1)
		expect(session.snapshot().players.find((player) => player.id === 1)?.own?.objectives[0].detail).toEqual({
			key: 'obj.hold.detail',
			params: { waves: 5 }
		})
		world.dispose()
	})

	it('is a hint, a message of its own kind for as long as it says', async () => {
		const world = await testWorld(game)
		const said: unknown[] = []
		world.events.on(messageSent, (message) => said.push(message))
		world.hint(1, 'hint.build', { seconds: 8 })
		world.hint(2, { key: 'hint.gold' })
		expect(said).toEqual([
			{ player: 1, message: { key: 'hint.build' }, kind: 'hint', seconds: 8 },
			{ player: 2, message: { key: 'hint.gold' }, kind: 'hint' }
		])
		world.dispose()
	})

	it('is a timer shown on a player’s screen until it goes off, hidden when said, and kept in a save', async () => {
		const world = await testWorld(game)
		const id = world.timers.after(10, waveComes)
		world.timers.show(1, id, { label: 'timer.wave' })
		const at = world.tick + 10 * world.tickRate
		expect(world.timers.shownTo(1)).toEqual([{ id, label: { key: 'timer.wave' }, at }])
		expect(world.timers.shownTo(2)).toEqual([])
		const session = new LocalSession(world, 1)
		expect(session.snapshot().players.find((player) => player.id === 1)?.own?.timers).toEqual([{ id, label: { key: 'timer.wave' }, at }])
		const loaded = await loadWorld(await saveWorld(world), { rules: game })
		expect(loaded.timers.shownTo(1)).toEqual([{ id, label: { key: 'timer.wave' }, at }])
		run(world, 11)
		expect(world.timers.shownTo(1)).toEqual([])
		const again = world.timers.after(5, waveComes)
		world.timers.show(1, again, { label: 'timer.wave' })
		world.timers.hide(1, again)
		expect(world.timers.shownTo(1)).toEqual([])
		world.dispose()
		loaded.dispose()
	})
})
