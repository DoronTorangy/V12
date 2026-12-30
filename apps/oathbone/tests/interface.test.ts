/** The interface in play: whose dress it wears, that every picture its style sheets lay on is there, and what the screen of an end offers */
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import type { HudClient } from '@v12-engine/client'
import { describe, expect, it } from 'vitest'
import { CUT, reasonOf, waysOn } from '../src/look/ends'
import { playedBy } from '../src/look/hud'
import { signs } from '../src/look/hudGlyphs'
import { en } from '../src/words/en'

const file = (path: string) => fileURLToPath(new URL(path, import.meta.url))

const state = (race: string | undefined, theirs: (string | undefined)[]) =>
	({
		state: {
			playerId: 1,
			players: new Map([[1, { race }]]),
			entities: new Map(
				[...theirs.map((of) => ({ owner: 1, def: { race: of } })), { owner: 2, def: { race: 'dreadmarrow' } }].map(
					(entity, id) => [id, entity] as const
				)
			)
		}
	}) as unknown as Parameters<typeof playedBy>[0]

describe('the dress of the interface', () => {
	it("is of the race the map says is played, else of most of the player's own", () => {
		expect(playedBy(state('coldforge', ['brinehold']))).toBe('coldforge')
		expect(playedBy(state(undefined, ['windhollow', 'brinehold', 'brinehold', undefined]))).toBe('brinehold')
	})

	it('is not known before anybody is there, and the dead have none', () => {
		expect(playedBy(state(undefined, []))).toBeUndefined()
		expect(playedBy(state('dreadmarrow', []))).toBeUndefined()
	})

	it('has every picture its style sheets lay on', () => {
		const sheets = ['hud', 'hudTips', 'hudMenu', 'hudEnds'].map((name) => readFileSync(file(`../src/look/${name}.css`), 'utf8')).join('\n')
		const asked = [...new Set([...sheets.matchAll(/url\('\/([^']+)'\)/g)].map(([, path]) => path!))]
		expect(asked.length).toBeGreaterThan(80)
		expect(asked.filter((path) => !existsSync(file(`../public/${path}`)))).toEqual([])
	})
})

it('has a picture for every sign that stands for a line drawing', () => {
	const missing = Object.values(signs).filter((src) => !existsSync(file(`../../../packages/folk/public${src}`)))
	expect(missing).toEqual([])
})

describe('the end of a mission', () => {
	const did: string[] = []
	const client = (over: object = {}) =>
		({
			words: { text: (key: string) => (en as Record<string, string>)[key] ?? key, message: (text: string) => text },
			menu: {
				scene: () => ({ restart: (from?: unknown) => did.push(from ? 'last' : 'again'), leave: { label: 'Home', run: () => did.push('leave') } })
			},
			view: { hud: {} },
			session: { playerId: 1, can: { saves: { checkpoint: { label: 'The ford', save: {} } } } },
			state: { players: new Map() },
			ui: { objectives: () => [{ required: true, status: 'failed', reason: 'The king is dead.' }] },
			...over
		}) as unknown as HudClient

	it('has its two words cut as pictures', () => {
		for (const key of ['ui.outcome.defeat', 'ui.outcome.victory'] as const)
			expect(existsSync(file(`../public/images/ui/end/${CUT[en[key]]}.webp`))).toBe(true)
	})

	it('says why it was lost, in the words of what failed', () => {
		expect(reasonOf(client(), 'defeat')).toBe('The king is dead.')
		expect(reasonOf(client({ ui: { objectives: () => [] } }), 'defeat')).toBe(en['ui.outcome.defeat.text'])
	})

	it('offers the last save first, again and the way out; nothing is gone back to from a mission won', () => {
		const ways = waysOn(client(), 'defeat')
		expect(ways.map(({ id }) => id)).toEqual(['last', 'again', 'leave'])
		for (const { run } of ways) run()
		expect(did).toEqual(['last', 'again', 'leave'])
		expect(waysOn(client(), 'victory').map(({ id }) => id)).toEqual(['again', 'leave'])
	})

	it("in a campaign, its own ways stand in the place of the client's", () => {
		const outcome = {
			standard: false,
			buttons: [
				{ label: 'On', when: 'victory', run: () => {} },
				{ label: 'Again', run: () => {} }
			]
		}
		expect(waysOn(client({ view: { hud: { outcome } } }), 'defeat').map(({ id }) => id)).toEqual(['last', 'Again'])
		expect(waysOn(client({ view: { hud: { outcome } } }), 'victory').map(({ id }) => id)).toEqual(['On', 'Again'])
	})
})
