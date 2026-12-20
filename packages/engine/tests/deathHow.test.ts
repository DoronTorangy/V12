/**
 * Why a thing died (effects plan D1): how, as the blow says (an attack's or an ability's `how`, a word or decided for
 * each hit) and as the `death` hook changes it; why, when it was not of damage (`cancelled`, `expired`, `felled`, a
 * game's own); both to the screen with the death
 */
import { describe, expect, it } from 'vitest'
import { defineHook, LocalSession, type World } from '@v12-engine/engine'
import { fixtureGame, run, testWorld } from '@v12-engine/engine/testing'

const PLAYER = 1
const ENEMY = 2

const deaths = (session: LocalSession) => session.snapshot().events.filter((event) => event.type === 'death')

/** A soldier's attack, said otherwise for a test: the world's own definition is changed and put back */
function withAttack(world: World, how: unknown): () => void {
	const attack = world.registry.unit('soldier').attacks![0] as { how?: unknown }
	const before = attack.how
	attack.how = how
	return () => (attack.how = before)
}

describe('how a thing died', () => {
	it('is what the blow says, the `death` hook having the last say', async () => {
		const world = await testWorld(fixtureGame())
		// (the side that loses them sees them die)
		const session = new LocalSession(world, ENEMY)
		const a = world.spawn('soldier', ENEMY, { x: 20, z: 20 })
		const b = world.spawn('soldier', ENEMY, { x: 22, z: 20 })
		world.damage(a, 1e6, undefined, { how: 'burnt', tags: ['fire'] })
		world.hooks.add(
			defineHook({
				hook: 'death',
				id: 'test.shatter',
				run: (_world, death) => {
					if (death.cause?.crit) death.how = 'shattered'
				}
			})
		)
		world.damage(b, 1e6, undefined, { crit: true, how: 'cut' })
		const told = deaths(session)
		expect(told).toMatchObject([
			{ id: a.id, how: 'burnt', tags: ['fire'] },
			{ id: b.id, how: 'shattered', crit: true }
		])
		expect(told.some((death) => 'reason' in death)).toBe(false)
	})

	it('comes from an attack: its word, or one decided for each blow', async () => {
		const world = await testWorld(fixtureGame())
		const restore = withAttack(world, (hit: { crit: boolean; damage: number }) => (hit.damage > 0 ? 'hacked' : undefined))
		try {
			const killer = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
			const victim = world.spawn('soldier', ENEMY, { x: 21, z: 20 })
			victim.health = 1
			const session = new LocalSession(world, PLAYER)
			run(world, 4)
			expect(deaths(session).find((death) => death.id === victim.id)).toMatchObject({ how: 'hacked', killer: killer.id, attack: true })
		} finally {
			restore()
		}
	})

	it('says why when it was not of damage: called off, out of time, or the game’s own word', async () => {
		const world = await testWorld(fixtureGame())
		const session = new LocalSession(world, PLAYER)
		const ward = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		world.setLifetime(ward, 0.1)
		const sold = world.spawn('soldier', PLAYER, { x: 24, z: 20 })
		const reasons: string[] = []
		world.hooks.add(defineHook({ hook: 'death', id: 'test.reasons', run: (_world, death) => void reasons.push(death.reason) }))
		run(world, 0.5)
		world.kill(sold, undefined, false, 'sold')
		expect(deaths(session).map((death) => [death.id, death.reason])).toEqual([
			[ward.id, 'expired'],
			[sold.id, 'sold']
		])
		expect(reasons).toEqual(['expired', 'sold'])
	})
})
