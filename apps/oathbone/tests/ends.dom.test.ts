/** The screen a mission ends on: after the film that tells of it, in its own time, and gone without a trace when the mission is played again */
import type { HudClient } from '@v12-engine/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { ends } from '../src/look/ends'
import { en } from '../src/words/en'

let heard: (string | undefined)[] = []
let frozen = 0

function setUp() {
	const root = document.createElement('main')
	document.body.append(root)
	const client = {
		root,
		speed: 1.5,
		freeze: () => (frozen++, () => void frozen--),
		sounds: { play: (name?: string) => void heard.push(name) },
		words: { text: (key: string) => (en as Record<string, string>)[key] ?? key, message: (text: string) => text },
		menu: { scene: () => ({ restart: () => {}, leave: { label: 'Home', run: () => {} } }) },
		view: { hud: {} },
		session: { playerId: 1, can: {} },
		state: { players: new Map() },
		ui: { objectives: () => [{ required: true, status: 'failed', reason: 'The king is dead.' }] }
	} as unknown as HudClient
	return { root, client, screen: () => root.querySelector<HTMLElement>('[data-end]') }
}

beforeEach(() => {
	heard = []
	frozen = 0
	vi.useFakeTimers()
	vi.stubGlobal('matchMedia', () => ({ matches: false }))
})
afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
	document.body.replaceChildren()
})

describe('the screen of an end', () => {
	it('lost: the world slows, the blow, the word, and only then why and what can be done', () => {
		const { root, client, screen } = setUp()
		const away = ends.mount(root, client, 'defeat')
		expect(root.dataset.ended).toBe('defeat')
		expect(client.speed).toBeCloseTo(0.33)
		vi.advanceTimersByTime(1100)
		expect([screen()!.dataset.struck, screen()!.dataset.word, screen()!.dataset.ready]).toEqual(['', '', undefined])
		expect(screen()!.textContent).toBe('')
		vi.advanceTimersByTime(900)
		expect([client.speed, frozen]).toEqual([0, 1])
		vi.advanceTimersByTime(1400)
		expect(screen()!.textContent).toContain('The king is dead.')
		expect(document.activeElement?.textContent).toBe(en['ui.outcome.again' as keyof typeof en] ?? 'ui.outcome.again')
		expect(heard).toEqual(['time-slows', 'hard-blow', 'heartbeat', 'defeat'])
		away()
		expect([client.speed, frozen, root.dataset.ended, screen()]).toEqual([1.5, 0, undefined, null])
	})

	it('waits for the film that tells of it', () => {
		const { root, client, screen } = setUp()
		const film = document.createElement('div')
		film.dataset.cinematicFrame = ''
		root.append(film)
		const away = ends.mount(root, client, 'defeat')
		vi.advanceTimersByTime(5000)
		expect([screen(), client.speed]).toEqual([null, 1.5])
		film.remove()
		vi.advanceTimersByTime(200)
		expect(screen()).toBeTruthy()
		away()
	})

	it('a key brings the rest at once, when the word is there', () => {
		const { root, client, screen } = setUp()
		const away = ends.mount(root, client, 'defeat')
		dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
		expect(screen()!.dataset.ready).toBeUndefined()
		vi.advanceTimersByTime(1100)
		dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
		expect(screen()!.dataset.ready).toBe('')
		away()
	})

	it('won: no blood, and the world goes on', () => {
		const { root, client, screen } = setUp()
		const away = ends.mount(root, client, 'victory')
		vi.advanceTimersByTime(3000)
		expect(screen()!.querySelector('.oathbone-end-burst')).toBeNull()
		expect([client.speed, frozen]).toEqual([1.5, 0])
		expect(heard).toEqual(['victory'])
		away()
	})
})
