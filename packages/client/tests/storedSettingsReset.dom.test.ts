/**
 * The settings with no game running (`StoredSettings`, a start menu's Settings): what is set one after another at once,
 * as "Reset all" does every setting, is all kept, not only the last of it
 */
import { beforeEach, describe, expect, it } from 'vitest'
import { browserSettings, StoredSettings } from '#client/client/settings'

beforeEach(() => localStorage.clear())

/** What the browser keeps of the settings now */
const kept = () => JSON.parse(localStorage.getItem('v12:settings') ?? '{}') as Record<string, unknown>

describe('the settings with no game running', () => {
	it('keep every setting "Reset all" puts back, not only the last one written', async () => {
		localStorage.setItem('v12:settings', JSON.stringify({ edgeScroll: false, scrollSpeed: 100, playerName: 'Ada' }))
		const settings = new StoredSettings(undefined, browserSettings())
		await settings.ready
		expect(settings.get('scrollSpeed')).toBe(100)
		settings.reset()
		await new Promise((resolve) => setTimeout(resolve, 10))
		expect(kept()).toMatchObject({ edgeScroll: true, scrollSpeed: 40, playerName: 'Player' })
		// what the next screen of them reads is what was put back
		const again = new StoredSettings(undefined, browserSettings())
		await again.ready
		expect(again.get('scrollSpeed')).toBe(40)
		expect(again.get('edgeScroll')).toBe(true)
	})

	it('keep two settings set one right after the other', async () => {
		localStorage.setItem('v12:settings', JSON.stringify({ language: 'fr' }))
		const settings = new StoredSettings(undefined, browserSettings())
		await settings.ready
		settings.set('scrollSpeed', 80)
		settings.set('edgeSize', 20)
		await new Promise((resolve) => setTimeout(resolve, 10))
		// and what was kept of other games stays
		expect(kept()).toEqual({ language: 'fr', scrollSpeed: 80, edgeSize: 20 })
	})
})
