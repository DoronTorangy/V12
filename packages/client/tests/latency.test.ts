/**
 * Latency (item 24): every command told back with how it went, by its number, in the page and over the wire; and what
 * the screen shows at once while it waits for the answer
 */
import { describe, expect, it } from 'vitest'
import { connect, LocalSession, loopback, SessionHost, type SessionEvent } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { fixtureGame } from '@v12-engine/engine/testing'
import { PLAYER, run, testWorld } from './helpers'

const answers = (events: SessionEvent[]) => events.filter((event) => event.type === 'command')

describe('a command', () => {
	it('is told back by its number: carried out, or refused with why', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.spawn('supply', PLAYER, { x: 26, z: 20 })
		// supply is counted at the tick
		world.step()
		const session = new LocalSession(world, PLAYER)
		const ok = session.send({ type: 'train', buildings: [hall.id], unitType: 'worker' })
		world.step()
		world.player(PLAYER).resources.gold = 0
		const refused = session.send({ type: 'train', buildings: [hall.id], unitType: 'worker' })
		const broken = session.send({ type: 'train' } as never)
		run(world, 0.1)
		const told = answers(session.snapshot().events)
		expect(told.map((event) => event.seq)).toEqual([ok, refused, broken])
		expect(told[0]).not.toHaveProperty('refusal')
		expect(told[1]).toMatchObject({ refusal: { key: 'notEnough' } })
		expect(told[2]).toHaveProperty('refusal')
	})

	it('is told back over the wire too', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.spawn('supply', PLAYER, { x: 26, z: 20 })
		world.step()
		world.player(PLAYER).resources.gold = 0
		const host = new SessionHost(world)
		const [client, server] = loopback({ latency: 5 })
		host.connect(PLAYER, server)
		const session = await connect(client, { rules: fixtureGame() })
		const seq = session.send({ type: 'train', buildings: [hall.id], unitType: 'worker' })
		const events: SessionEvent[] = []
		for (let i = 0; i < 20 && !answers(events).length; i++) {
			await new Promise((resolve) => setTimeout(resolve, 10))
			host.update(0.05)
			await new Promise((resolve) => setTimeout(resolve, 10))
			// past the buffer at once: what matters here is what comes
			for (const snapshot of session.update(1)) events.push(...snapshot.events)
		}
		expect(answers(events)).toEqual([{ type: 'command', seq, refusal: expect.objectContaining({ key: 'notEnough' }) }])
		host.dispose()
	})
})

describe('the screen while a command waits', () => {
	it('shows the button pressed as waiting, until the answer', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.step()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const controller = new Hands(session, state, createUi(), {
			units: { looks: {} }
		})
		controller.select([hall.id])
		const answered: boolean[] = []
		controller.onAnswered = (_seq, _pending, refused) => void answered.push(refused)
		controller.press('train:worker')
		expect(controller.card().find((button) => button.id === 'train:worker')?.pending).toBe(true)
		run(world, 0.1)
		for (const event of answers(session.snapshot().events)) controller.answered(event.seq, !!event.refusal)
		expect(controller.card().find((button) => button.id === 'train:worker')?.pending).toBeFalsy()
		expect(answered).toEqual([false])
	})

	it('stops waiting for an answer that never comes', async () => {
		const world = await testWorld()
		const hall = world.spawn('hall', PLAYER, { x: 20, z: 20 })
		world.step()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const controller = new Hands(session, state, createUi(), {
			units: { looks: {} }
		})
		controller.select([hall.id])
		controller.press('train:worker')
		expect(controller.pending.size).toBe(1)
		controller.expire(performance.now() + 10_000)
		expect(controller.pending.size).toBe(0)
	})
})
