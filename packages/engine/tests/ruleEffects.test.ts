/**
 * Effects from the rules (effects plan A3): `world.fx` goes to the screens of the players who see where it is (or
 * those it is for, or over the fog), with a seed that is the same on every screen; `world.stopFx` goes to whom saw
 * it start. Nothing of it is in the world's state
 */
import { describe, expect, it } from 'vitest'
import { LocalSession, PROTOCOL_VERSION, saveWorld } from '@v12-engine/engine'
import type { Terrain } from '@v12-engine/engine'
import { fixtureGame, run, testWorld as worldOf } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2
const testWorld = (terrain?: Terrain) => worldOf(fixtureGame(), { terrain })

const fx = (session: LocalSession) => session.snapshot().events.filter((event) => event.type === 'fx' || event.type === 'fxStop')

describe('an effect the rules play', () => {
	it('goes to who sees the place, with its knobs and a seed the same on every screen', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.spawn('soldier', ENEMY, { x: 100, z: 100 })
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		// what each side sees is worked out as the world goes
		run(world, 0.2)
		mine.snapshot()
		theirs.snapshot()
		const id = world.fx('mine.blast', { at: { x: 21, z: 20 }, params: { size: 2 } })
		const [seen] = fx(mine)
		expect(seen).toMatchObject({ type: 'fx', id, fx: 'mine.blast', x: 21, z: 20, params: { size: 2 } })
		expect(typeof (seen as { seed: number }).seed).toBe('number')
		// the enemy sees nothing of where it went off
		expect(fx(theirs)).toEqual([])
	})

	it('goes over the fog to whom it is for, and follows an entity they know', async () => {
		const world = await testWorld()
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		mine.snapshot()
		theirs.snapshot()
		world.fx('shrine.awake', { at: { x: 60, z: 60 }, overFog: true, to: ENEMY })
		world.fx('burning', { on: soldier, point: 'overhead' })
		expect(fx(theirs).map((event) => (event as { fx: string }).fx)).toEqual(['shrine.awake'])
		expect(fx(mine)).toMatchObject([{ type: 'fx', fx: 'burning', on: soldier.id, point: 'overhead' }])
	})

	it('stops on the screens that saw it start, and nowhere else', async () => {
		const world = await testWorld()
		world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		const mine = new LocalSession(world, PLAYER)
		const theirs = new LocalSession(world, ENEMY)
		run(world, 0.2)
		const id = world.fx('fire', { at: { x: 20, z: 21 } })
		mine.snapshot()
		theirs.snapshot()
		world.stopFx(id, { fade: 2 })
		expect(fx(mine)).toEqual([{ type: 'fxStop', id, fade: 2 }])
		expect(fx(theirs)).toEqual([])
	})

	it('has the same seed wherever the same game runs, and leaves the world as it was but for how many were played', async () => {
		const seeds = async () => {
			const world = await testWorld()
			world.spawn('soldier', PLAYER, { x: 20, z: 20 })
			const session = new LocalSession(world, PLAYER)
			world.tick = 40
			session.snapshot()
			const before = saveWorld(world).state
			world.fx('a', { at: { x: 20, z: 20 }, overFog: true })
			world.fx('b', { at: { x: 20, z: 20 }, seed: 7, overFog: true })
			// the count is the world's, for the next one's id and seed after a load (sideState.test): nothing else of it
			expect(saveWorld(world).state).toEqual({ ...before, 'core.effectsPlayed': 2 })
			const events = fx(session) as { seed: number }[]
			return events.map((event) => event.seed)
		}
		const first = await seeds()
		expect(first[1]).toBe(7)
		expect(await seeds()).toEqual(first)
	})

	it('takes only plain data for its knobs, as they go to every screen', async () => {
		const world = await testWorld()
		expect(() => world.fx('x', { at: { x: 1, z: 1 }, params: { fn: () => 1 } })).toThrow(/plain/i)
		// raised by the view (AI plan A2): an entity carries its name (`EntityState.name`)
		// raised by cinematic plan A4: the rules cue a cinematic (`cinematicCue`)
		// raised by indicators-plan F0: experience, mana and a game's pools as events (`xp`, `mana`, `resource`); and (P1, not
		// yet out) a ping's audience (`to`)
		// raised for the bushes: one hidden moving in a layer of cells, told where (`rustle`)
		// raised by OB1: what a unit carries, its items and a worker's load, are components (`inventorySlots`, `gathering`)
		// raised by OB3: a hero's level, experience and what it can learn are a component (`heroState`); OB2's site and
		// queue with it
		// raised by design review E11: the lobby's messages are of the wire's one union, the relay's to a watcher with them
		// raised by RV14: events go in batches numbered apart from ticks, talk between two ticks a batch of its own
		expect(PROTOCOL_VERSION).toBe(13)
	})
})
