/** The game put together, tested with no page: its rules, its words, its campaign's file */
import { checkRules } from '@v12-engine/engine'
import { loadGame, readCampaignFile } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import campaignFile from '../src/campaign.json'
import { MISSIONS } from '../src/game/missions'
import { CINE, MSG, SPEAKER } from '../src/ids'
import { rules } from '../src/rules'
import { speakers } from '../src/cast'
import { en } from '../src/words/en'

describe('the game', () => {
	it('fits together: every id its rules name is theirs (checkRules)', () => {
		expect(checkRules(rules).filter((problem) => problem.level === 'error')).toEqual([])
		expect(rules.id).toBe('warden')
	})

	it('fits its look: the view names nothing the rules have not (its check as the view is fetched, `checkView`)', async () => {
		const { game } = await import('../src/game')
		const loaded = await loadGame(game)
		expect(loaded.rules).toBe(game.toRules())
		expect(loaded.id).toBe('warden')
	})

	it('has words for every key, and a look for every speaker', () => {
		for (const key of Object.values(MSG)) expect(en[key]).toBeTruthy()
		for (const speaker of Object.values(SPEAKER)) expect(speakers[speaker]?.name).toBeTruthy()
	})

	it('has Books I and II in its campaign: two chapters, seventeen missions, each on a map with a mission of the rules', () => {
		const file = readCampaignFile(campaignFile)
		expect(file.chapters?.map((chapter) => chapter.name)).toEqual(['I. The Landing', 'II. The Small Wars'])
		expect(file.missions).toHaveLength(17)
		for (const mission of file.missions) expect(MISSIONS[mission.map]).toBeTypeOf('function')
		expect(Object.keys(CINE).filter((id) => id.endsWith('.intro'))).toHaveLength(17)
	})
})
