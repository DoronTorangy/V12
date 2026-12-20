/**
 * The drafts of maps being edited (RV101): one each map of a game (`Draft.key`), so that two tabs on two maps keep
 * both, and a save of one forgets its own draft and not the other's; the newest first
 */
import 'fake-indexeddb/auto'
import { describe, expect, it } from 'vitest'
import { clearDraft, type Draft, loadDrafts, saveDraft } from '@v12-engine/client'

const draft = (key: string, at: number): Draft => ({ key, name: `Map ${key}`, map: { name: key }, at })

describe('the drafts of maps being edited', () => {
	it('are kept a map each, the newest first, and a game’s apart from another’s', async () => {
		await saveDraft('drafts-game', draft('file:north', 1))
		await saveDraft('drafts-game', draft('kept:abc', 3))
		await saveDraft('drafts-game', draft('new:x', 2))
		await saveDraft('drafts-game-2', draft('file:north', 4))
		expect((await loadDrafts('drafts-game')).map((each) => each.key)).toEqual(['kept:abc', 'new:x', 'file:north'])
		expect((await loadDrafts('drafts-game-2')).map((each) => each.key)).toEqual(['file:north'])
	})

	it('take the place of the same map’s before, and are forgotten a map at a time', async () => {
		await saveDraft('drafts-two', draft('file:north', 1))
		await saveDraft('drafts-two', draft('file:south', 2))
		await saveDraft('drafts-two', { ...draft('file:north', 5), name: 'North again' })
		expect((await loadDrafts('drafts-two')).map((each) => [each.key, each.name])).toEqual([
			['file:north', 'North again'],
			['file:south', 'Map file:south']
		])
		// a save in one tab: its map's draft, and not the other tab's
		await clearDraft('drafts-two', 'file:north')
		expect((await loadDrafts('drafts-two')).map((each) => each.key)).toEqual(['file:south'])
	})
})
