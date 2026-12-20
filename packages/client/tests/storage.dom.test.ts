/**
 * What is kept in the browser, by app and by game (L20, C8): keys with no name in front (`hud-size`), others with the
 * app's (`v12:`), and saves that did not say which game they were of. Each app keeps under its runtime's name: two
 * on one origin, or on one page, each their own
 */
import { afterEach, describe, expect, it } from 'vitest'
import { KeptStorage, pageStorage } from '#client/client/storage'
import { ClientRuntime, pageRuntime } from '#client/client/runtime'
import { browserSettings } from '#client/client/settings'
import { newCampaignProgress } from '@v12-engine/engine'
import { browserCampaigns } from '#client/client/screens/campaign'
import { HudLayout } from '#client/client/layout'

afterEach(() => {
	localStorage.clear()
	sessionStorage.clear()
})

describe('what an app keeps', () => {
	it('is under the app’s name, its runtime’s: two apps on one page each their own', async () => {
		const page = new ClientRuntime()
		const mine = new ClientRuntime({ storagePrefix: 'my-game' })
		page.storage.keep('mix', 'a')
		mine.storage.keep('mix', 'b')
		expect(localStorage.getItem('v12:mix')).toBe('a')
		expect(localStorage.getItem('my-game:mix')).toBe('b')
		expect(page.storage.read('mix')).toBe('a')
		expect(mine.storage.read('mix')).toBe('b')
		expect(mine.storage.database('saves')).toBe('my-game-saves')
		expect(page.storage).toBe(pageStorage)
		expect(pageRuntime.storage.prefix).toBe('v12')
		expect(() => new KeptStorage('a b')).toThrow()
		// what each app's settings and campaigns keep, apart
		await browserSettings(mine.storage).write({ id: 'settings', values: { playerName: 'Bo' } })
		expect((await browserSettings(page.storage).read('settings'))?.values.playerName).toBeUndefined()
		expect((await browserSettings(mine.storage).read('settings'))?.values.playerName).toBe('Bo')
		browserCampaigns(mine.storage).save(newCampaignProgress('road', 'crossing'))
		expect(browserCampaigns(page.storage).load('road')).toBeUndefined()
		expect(browserCampaigns(mine.storage).load('road')?.campaign).toBe('road')
	})

	it('reads what was kept before it had the name, and forgets', () => {
		localStorage.setItem('hud-size', '1.2')
		expect(pageStorage.read('hud-size', { legacy: 'hud-size' })).toBe('1.2')
		pageStorage.keep('hud-size', '0.9')
		expect(pageStorage.read('hud-size', { legacy: 'hud-size' })).toBe('0.9')
		pageStorage.keep('hud-size', null)
		expect(localStorage.getItem(pageStorage.key('hud-size'))).toBeNull()
		pageStorage.keep('seat', 'token', { where: 'session' })
		expect(sessionStorage.getItem('v12:seat')).toBe('token')
	})

	it('keeps a HUD’s layout by game, under the app’s name', () => {
		localStorage.setItem('hud-layout:td', JSON.stringify({ minimap: { dx: 30 } }))
		const layout = new HudLayout(pageStorage.key('hud-layout:td'), undefined, 'hud-layout:td')
		expect(layout.get('minimap').dx).toBe(30)
	})
})
