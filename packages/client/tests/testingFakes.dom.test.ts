/**
 * The fakes of `@v12-engine/client/testing` (C14): a client for a part that is handed one, a renderer's kit, a fake of
 * anything by its members, and a session that plays the snapshots it is given to a real `GameState`
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Settings } from '#client/client/settings'
import { fake, fakeKit, scriptedSession, testClient } from '#client/api/testing'
import type { RtsCamera } from '#client/lite/camera/RtsCamera'
import { PLAYER, testWorld } from './helpers'

beforeEach(() => localStorage.clear())

describe('the client of a test', () => {
	it('has a HUD’s state, keys that are its own, a log and the view given; the rest as the test gives it', () => {
		const client = testClient({ view: { hud: { hide: ['clock'] } }, blood: false })
		expect(client.view.units.looks).toEqual({})
		expect(client.view.hud?.hide).toEqual(['clock'])
		expect(client.keys.context).toBe(client)
		expect(client.ui.idleWorkers()).toBe(0)
		expect(client.blood).toBe(false)
		expect(client.saves).toBeUndefined()
		client.log.warn('client', 'heard by nobody')
	})

	it('is what a part handed a client takes: the settings put to use on it', async () => {
		const camera = { edgePan: true, panSpeed: 40 }
		const client = testClient({ camera, layers: { root: document.createElement('div') }, sounds: { level: () => 1, setLevel: () => {} } })
		const settings = new Settings(client, undefined)
		await settings.ready
		settings.set('scrollSpeed', 80)
		expect(camera.panSpeed).toBe(80)
	})
})

describe('a fake', () => {
	it('is the members given, and nothing more', () => {
		const camera = fake<RtsCamera>({ shakes: false, lookAt: () => 'looked' })
		expect(camera.shakes).toBe(false)
		expect(camera.lookAt({ x: 1, z: 1 })).toBe('looked')
		expect(camera.focus).toBeUndefined()
	})

	it('of a kit draws no ring unless asked', () => {
		const kit = fakeKit({ drawn: () => undefined })
		expect(kit.ring).toBeTypeOf('function')
		expect(kit.drawn(1)).toBeUndefined()
	})
})

describe('a scripted session', () => {
	it('plays its snapshots in order, one an update, to a real GameState, and keeps what is sent', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
		world.step()
		const seen = new LocalSession(world, PLAYER).snapshot()
		const session = scriptedSession([{ entities: [] }, { entities: seen.entities.filter((entity) => entity.id === soldier.id) }], {
			registry: world.registry
		})
		const state = new GameState(session.registry, session.playerId, session.team)
		state.apply(session.snapshot())
		expect(state.entities.size).toBe(0)
		for (const snapshot of session.update(0.05)) state.apply(snapshot)
		expect([...state.entities.keys()]).toEqual([soldier.id])
		expect(session.update(0.05)).toEqual([])
		session.push({ outcome: 'victory' })
		expect(session.update(0.05).map((snapshot) => [snapshot.tick, snapshot.outcome])).toEqual([[2, 'victory']])
		session.send({ type: 'stop', entities: [soldier.id] })
		expect(session.sent).toEqual([{ type: 'stop', entities: [soldier.id] }])
		expect(session.fog().visible.every((cell) => cell === 1)).toBe(true)
		expect(session.terrain.width).toBe(64)
	})
})
