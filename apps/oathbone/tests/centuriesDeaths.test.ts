/** What a death in The Red Centuries is told by, and the time there is for a last hit */
import type { Entity } from '@v12-engine/engine'
import { run } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'
import { LAST_HIT, MINION_BLOWS } from '../src/centuries/numbers'
import { report } from '../src/centuries/report'
import { match, meet, THEM, US } from './centuriesMatch'

describe('who fell', () => {
	it('tells who is down who did it, by what, and nobody else', async () => {
		const { world, us, them } = await match()
		meet(world, us, them, 3)
		world.damage(us, 100, them, { attack: true })
		world.damage(us, 60, them, { ability: 'fanquill' })
		world.kill(us, them)
		const { fell, news } = report(world, US).match
		expect(fell?.killer).toEqual({ type: them.def.id, player: THEM })
		expect(fell?.blows).toHaveLength(1)
		expect(Object.keys(fell!.blows[0].by).sort()).toEqual(['attack', 'fanquill'])
		expect(fell!.blows[0].by.attack).toBeGreaterThan(fell!.blows[0].by.fanquill)
		expect(news).toMatchObject([{ victim: { player: US }, killer: { player: THEM } }])
		expect(report(world, THEM).match.fell).toBeUndefined()
		// news grows old, and who is back is told nothing of it any more
		run(world, 60, () => us.alive)
		run(world, 9)
		expect(report(world, US).match.fell).toBeUndefined()
		expect(report(world, US).match.news).toEqual([])
		world.dispose()
	})

	it('forgets a blow of long ago', async () => {
		const { world, us, them } = await match()
		world.damage(us, 50, them, { ability: 'fanquill' })
		run(world, 14)
		world.kill(us, them)
		expect(report(world, US).match.fell?.blows).toEqual([])
		world.dispose()
	})
})

describe('last hits', () => {
	it('has minions go easy on each other, above all on one that is nearly down, and a hero’s blow count for more', async () => {
		const { world, us } = await match()
		const one = world.spawn('shoalguard', THEM, { x: 56, z: 22 })
		const minion = world.spawn('shoalguard', US, { x: 57, z: 22 })
		const took = (source: Entity) => {
			const before = one.health
			world.damage(one, 20, source, { attack: true })
			return before - one.health
		}
		world.place(us, { x: 52, z: 22 })
		world.step()
		expect(took(us)).toBeCloseTo(20 + LAST_HIT.more)
		expect(took(minion)).toBeCloseTo(20 * MINION_BLOWS.minion)
		one.health = one.maxHealth * MINION_BLOWS.nearly - 1
		expect(took(minion)).toBeCloseTo(20 * MINION_BLOWS.nearlyDown)
		// with nobody there to take it, they are in earnest
		world.place(us, { x: 20, z: 22 })
		world.step()
		expect(took(minion)).toBeCloseTo(20 * MINION_BLOWS.alone)
		world.dispose()
	})
})
