/** The difficulties, tested with no page: what Ledger makes harder in the missions that name it */
import { describe, expect, it } from 'vitest'
import { atDifficulty, difficultyOf } from '../src/game/difficulty'
import { floodState } from '../src/game/missions/b1/flood'
import { GIFT, giftState } from '../src/game/missions/b1/gift'
import { SALTGROUND, saltgroundState } from '../src/game/missions/b1/saltground'
import { dogsWake } from '../src/game/systems/alarm'
import { tide } from '../src/game/systems/tide'
import { titheState } from '../src/game/systems/tithe'
import { DYKECUT } from '../src/game/missions/b2/dykecut'
import { SPIRE } from '../src/game/missions/b2/spire'
import { ALLY, ENEMY, UNIT } from '../src/rules'
import { mission, standing } from './mission'

describe('the difficulties', () => {
	it('are Kinsman, Warden and Ledger, Warden for any other name', () => {
		expect(difficultyOf('ledger')).toBe('ledger')
		expect(difficultyOf(undefined)).toBe('warden')
		expect(difficultyOf('normal')).toBe('warden')
		expect(atDifficulty('kinsman', { warden: 2, ledger: 3 })).toBe(2)
		expect(atDifficulty('ledger', { warden: 2, ledger: 3 })).toBe(3)
	})

	it('make Salt Ground’s tide come every four minutes, and the writ’s tax double, on Ledger', async () => {
		const world = await mission('b1-02-saltground', { difficulty: 'ledger' })
		expect(world.state(tide).schedule?.period).toBe(240)
		expect(world.state(saltgroundState).tax).toBe(SALTGROUND.tax * 2)
		world.dispose()
		const warden = await mission('b1-02-saltground')
		expect(warden.state(tide).schedule?.period).toBe(SALTGROUND.tide.period)
		warden.dispose()
	})

	it('give The Queen’s Gift eight agents, the tide at nine minutes and the dogs asleep for three, on Ledger', async () => {
		const world = await mission('b1-06-queensgift', { difficulty: 'ledger' })
		expect(standing(world, UNIT.agent, ENEMY)).toHaveLength(8)
		expect(world.state(giftState).midnight).toBe(GIFT.ledgerMidnight)
		expect(world.state(dogsWake)).toBeGreaterThanOrEqual(180)
		world.dispose()
	})

	it('take The Caul’s bridge in the third hour, and leave the clerk past arguing, on Ledger', async () => {
		const world = await mission('b1-07-caulflood', { difficulty: 'ledger' })
		expect(world.state(floodState)).toMatchObject({ bridgeAt: 2, argue: false })
		world.dispose()
	})

	it('make Fences’ tithe a seventh and the meadow fuller of cattle, on Ledger (the design’s)', async () => {
		const world = await mission('b2-01-fences', { difficulty: 'ledger' })
		expect(world.state(titheState).share).toBeCloseTo(1 / 7)
		const cattle = standing(world, UNIT.cow, ALLY).length
		world.dispose()
		const warden = await mission('b2-01-fences')
		expect(warden.state(titheState).share).toBeCloseTo(0.1)
		expect(cattle).toBeGreaterThan(standing(warden, UNIT.cow, ALLY).length)
		warden.dispose()
	})

	it('put twelve picks at each cut of the Dyke Cut, and nine agents in the Spire, on Ledger (the session’s)', async () => {
		const cut = await mission('b2-04-dykecut', { difficulty: 'ledger' })
		expect(standing(cut, UNIT.pickRider, ENEMY)).toHaveLength(DYKECUT.ledgerRiders)
		cut.dispose()
		const spire = await mission('b2-05-spire', { difficulty: 'ledger' })
		expect(standing(spire, UNIT.agent, ENEMY)).toHaveLength(SPIRE.ledgerAgents)
		spire.dispose()
	})
})
