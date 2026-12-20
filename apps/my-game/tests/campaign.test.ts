/** The campaign of Books I and II, tested with no page: seventeen missions in order, each carrying on to the next */
import { readCampaignFile } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import campaignFile from '../src/campaign.json'
import { carryLedger } from '../src/game/carry'
import { firstshipCarry } from '../src/game/missions/b1/firstship'
import { rate, starsFor, starsOf } from '../src/game/rating'
import { mission, standing } from './mission'
import { PLAYER, UNIT } from '../src/rules'

describe('the campaign', () => {
	it('is Book I: the chapter and its eight missions in order, each on its map', async () => {
		const file = readCampaignFile(campaignFile)
		expect(file.chapters![0].missions).toEqual([
			'b1-firstship',
			'b1-saltground',
			'b1-herd',
			'b1-fever',
			'b1-fire',
			'b1-gift',
			'b1-flood',
			'b1-compact'
		])
		expect(file.missions.slice(0, 8).map((each) => each.map)).toEqual([
			'b1-01-firstship',
			'b1-02-saltground',
			'b1-03-kraal',
			'b1-04-spirehalls',
			'b1-05-firstfire',
			'b1-06-queensgift',
			'b1-07-caulflood',
			'b1-08-compact'
		])
		expect(file.difficulties).toEqual(['warden', 'kinsman', 'ledger'])
		for (const each of file.missions) expect(each.briefing && 'text' in each.briefing && each.briefing.text.length).toBeGreaterThan(40)
	})

	it('rates a mission by its stars: three with all the design asks, two with all but one', async () => {
		expect(starsFor([true, true, true])).toBe(3)
		expect(starsFor([true, false, true])).toBe(2)
		expect(starsFor([false, false, true])).toBe(1)
		const world = await mission('b1-02-saltground')
		rate(world, 2)
		const stat = { id: 'warden.stars', value: world.state((await import('../src/game/rating')).stars) }
		expect(starsOf({ stats: [stat] })).toBe(2)
		expect(starsOf({ stats: [] })).toBe(1)
		world.dispose()
	})

	it('carries the people landed from the first ship to Salt Ground, and the Ledger with them', async () => {
		const first = await mission('b1-01-firstship')
		const carried = { ...carryLedger(first), ...firstshipCarry(first), landed: 300, named: 5 }
		first.dispose()
		const salt = await mission('b1-02-saltground', { data: carried })
		const crowds = standing(salt, UNIT.civilian, PLAYER).length
		expect(crowds).toBe(Math.round((300 - 70) / 20))
		const { ledgerOf } = await import('../src/game/systems/ledger')
		expect(ledgerOf(salt).named).toBe(5)
		salt.dispose()
	})

	it('is Book II too: its chapter and nine missions in order, each on its map, the last ending the book', async () => {
		const file = readCampaignFile(campaignFile)
		expect(file.chapters![1].missions).toEqual([
			'b2-fences',
			'b2-well',
			'b2-thirdship',
			'b2-dykecut',
			'b2-spire',
			'b2-moot',
			'b2-harvest',
			'b2-after',
			'b2-watch'
		])
		expect(file.missions.slice(8).map((each) => each.map)).toEqual([
			'b2-01-fences',
			'b2-02-well',
			'b2-03-thirdship',
			'b2-04-dykecut',
			'b2-05-spire',
			'b2-06-moot',
			'b2-07-harvest',
			'b2-08-after',
			'b2-09-watch'
		])
		const { MISSION_CODE } = await import('../src/campaign')
		const watch = MISSION_CODE.find((each) => each.id === 'b2-watch') as {
			next?: (progress: never, outcome: { seconds: number }) => string | undefined
		}
		expect(watch.next).toBeDefined()
		expect(watch.next!({} as never, { seconds: 0 })).toBeUndefined()
	})

	it('leaves out the cast the story has lost: Tomas is not in After, whatever was carried in (D17)', async () => {
		const { MISSION_CODE } = await import('../src/campaign')
		const { createWorldFromMap } = await import('@v12-engine/engine')
		const { mapNamed } = await import('../src/maps')
		const { rules } = await import('../src/rules')
		const world = await createWorldFromMap({ map: mapNamed('b2-08-after'), rules, seed: 1 })
		// carried in by the campaign, as heroes are
		world.spawn(UNIT.tomas, PLAYER, { x: 60, z: 60 })
		world.spawn(UNIT.halvan, PLAYER, { x: 62, z: 60 })
		MISSION_CODE.find((each) => each.id === 'b2-after')!.onStart(world, { fresh: true, progress: { data: {} } })
		expect(standing(world, UNIT.tomas, PLAYER)).toHaveLength(0)
		expect(standing(world, UNIT.halvan, PLAYER)).toHaveLength(0)
		world.dispose()
	})
})
