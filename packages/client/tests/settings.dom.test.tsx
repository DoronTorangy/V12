/**
 * Settings and a pause menu (S8): what a player sets is kept for them, read and set in code, the game's own among the
 * client's; Esc opens a menu once there is nothing else to put away, and a game played in this page waits under it
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createUi } from '#client/client/ui'
import { createPauseMenu } from '#client/client/screens/menu'
import { Settings, type SettingsRecord } from '#client/client/settings'
import { ClientRuntime } from '#client/client/runtime'
import type { Store } from '#client/client/store'
import { Actions } from '#client/client/actions'
import { testClient } from '#client/api/testing'
import type { GameClientApi } from '#client/client/clientApi'
import type { GameClient } from '#client/client/GameClient'
import type { GameView } from '#client/client/view'
import { PauseMenuScreen } from '#client/ui/hud/PauseMenu.tsx'
import { render } from '#client/ui/kit/index'

beforeEach(() => localStorage.clear())
let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** As much of a client as the settings and the menu use: what the client's own settings act on */
function standIn(view: Partial<GameView> = {}, session: object = { can: {} }, runtime?: ClientRuntime) {
	const levels: Record<string, number> = { master: 1, music: 0.6, effects: 1, voice: 0.8, ambience: 0.5, interface: 0.8 }
	const camera = { edgePan: true, edgeSize: 12, panSpeed: 40, shakes: true }
	const root = document.createElement('div')
	// the pause menu's screen is handed it as the HUD's client, which reaches the minimap
	const client = testClient<Pick<GameClient, 'attachMinimap' | 'root'>>({
		view,
		root,
		ui: createUi(),
		session,
		camera,
		// the game's element, which the setting of motion sets its pace on
		layers: { root },
		showAllBars: false,
		blood: true,
		renderScale: 1,
		sounds: { level: (bus: string) => levels[bus], setLevel: (bus: string, level: number) => (levels[bus] = level) },
		keys: new Actions<GameClientApi>([{ id: 'worker.idle', label: 'Next idle worker', group: 'selection', default: ['F8'] }]),
		attachMinimap: () => () => {},
		...(runtime && { runtime })
	})
	return { client, levels, camera }
}

describe('the settings', () => {
	it('are kept in the store the app gives (`RuntimeOptions.stores`), not the browser, where it gives one', async () => {
		const kept = new Map<string, SettingsRecord>([['settings', { id: 'settings', values: { playerName: 'Ada' } }]])
		const files: Store<SettingsRecord> = {
			list: async () => [...kept.values()],
			read: async (id) => kept.get(id),
			write: async (record) => void kept.set(record.id, record),
			remove: async (id) => void kept.delete(id)
		}
		const runtime = new ClientRuntime({ storagePrefix: 'shell', stores: { settings: files } })
		expect(new ClientRuntime().stores).toEqual({})
		const { client } = standIn({}, { can: {} }, runtime)
		const settings = new Settings(client, undefined)
		await settings.ready
		expect(settings.get('playerName')).toBe('Ada')
		settings.set('playerName', 'Bo')
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(kept.get('settings')?.values.playerName).toBe('Bo')
		// the browser keeps none of it
		expect(localStorage.getItem('shell:settings')).toBeNull()
	})

	it('are read again where another game of the page has set them: only what changed is put to use', async () => {
		const [menu, mission] = [standIn(), standIn()]
		const [shown, played] = [new Settings(menu.client, undefined), new Settings(mission.client, undefined)]
		await Promise.all([shown.ready, played.ready])
		played.set('scrollSpeed', 80)
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(menu.camera.panSpeed).toBe(40)
		menu.camera.edgeSize = 99
		await shown.reread()
		expect(shown.get('scrollSpeed')).toBe(80)
		expect(menu.camera.panSpeed).toBe(80)
		expect(menu.camera.edgeSize).toBe(99)
	})

	it('are the client’s and the game’s, put to use, made to fit, kept, and told', async () => {
		const { client, levels } = standIn({
			hud: {
				settings: {
					add: [{ id: 'td.confirmSell', label: 'Ask before selling', kind: 'toggle', default: true }],
					hide: ['blood'],
					change: { scrollSpeed: { default: 60 } }
				}
			}
		})
		const settings = new Settings(client, client.view.hud?.settings)
		settings.applyAll()
		expect(settings.list().map((def) => def.id)).toContain('td.confirmSell')
		expect(settings.def('blood')).toBeUndefined()
		expect(client.camera.panSpeed).toBe(60)
		const heard: unknown[] = []
		settings.onChange((id, value) => heard.push([id, value]))
		settings.set('scrollSpeed', 500)
		expect(client.camera.panSpeed).toBe(120)
		settings.set('masterVolume', 0.5)
		expect(levels.master).toBe(0.5)
		settings.set('td.confirmSell', false)
		expect(heard).toEqual([
			['scrollSpeed', 120],
			['masterVolume', 0.5],
			['td.confirmSell', false]
		])
		expect(() => settings.set('nothing', 1)).toThrow(/no setting/)

		// the next game, the next time: as the player left them
		const again = new Settings(standIn().client, client.view.hud?.settings)
		await again.ready
		expect([again.get('scrollSpeed'), again.get('td.confirmSell')]).toEqual([120, false])
		again.reset()
		expect(again.get('scrollSpeed')).toBe(60)
	})

	it('shake the view or not, move the interface less or more than the system says, and lay subtitles and a text speed over the game’s dialog (RV91)', async () => {
		const { client, camera } = standIn()
		const settings = new Settings(client, undefined)
		settings.applyAll()
		const root = client.layers.root
		expect(camera.shakes).toBe(true)
		expect(root.style.getPropertyValue('--vg-motion')).toBe('')
		expect(client.ui.dialogPrefs()).toEqual({ textSpeed: 1, subtitles: undefined })
		settings.set('screenShake', false)
		expect(camera.shakes).toBe(false)
		// how far the wheel takes the view: a share of the game's limit, half of it at least
		expect((camera as { playerZoom?: number }).playerZoom).toBe(1)
		settings.set('zoom', 0.1)
		expect((camera as { playerZoom?: number }).playerZoom).toBe(0.5)
		settings.set('motion', 'less')
		expect(root.style.getPropertyValue('--vg-motion')).toBe('0')
		settings.set('motion', 'full')
		expect(root.style.getPropertyValue('--vg-motion')).toBe('1')
		settings.set('motion', 'system')
		expect(root.style.getPropertyValue('--vg-motion')).toBe('')
		settings.set('subtitles', 'on')
		settings.set('textSpeed', '2')
		expect(client.ui.dialogPrefs()).toEqual({ subtitles: true, textSpeed: 2 })
		settings.set('textSpeed', 'instant')
		settings.set('subtitles', 'off')
		expect(client.ui.dialogPrefs()).toEqual({ subtitles: false, textSpeed: Infinity })
	})

	it('keep what has a screen of its own, the player’s keys, and leave it when the others are put back (S9)', async () => {
		const { client } = standIn()
		const settings = new Settings(client, undefined)
		settings.applyAll()
		// as the client does: the keys are kept with the settings
		client.keys.onChange((kept) => settings.set('keys', JSON.stringify(kept)))
		expect(settings.def('keys')).toMatchObject({ kind: 'text', hidden: true })
		client.keys.bind('worker.idle', ['Ctrl+KeyI'])
		expect(JSON.parse(settings.get<string>('keys'))).toEqual({ 'worker.idle': ['Ctrl+KeyI'] })
		settings.set('scrollSpeed', 90)
		settings.reset()
		expect(settings.get('scrollSpeed')).toBe(40)
		expect(client.keys.key('worker.idle')).toBe('Ctrl + I')

		// the next game: on the keys the player put it on
		const next = standIn().client
		const again = new Settings(next, undefined)
		expect(next.keys.key('worker.idle')).toBe('F8')
		await again.ready
		expect(next.keys.bindings('worker.idle')).toEqual([{ ctrl: true, code: 'KeyI' }])
		// what was kept and is no list of keys leaves those the actions come with
		again.set('keys', 'not this')
		expect(next.keys.key('worker.idle')).toBe('F8')
	})

	it('have a volume for every bus of the mix: voices, ambience and the interface too (campaign plan SV4)', async () => {
		const { client, levels } = standIn()
		const settings = new Settings(client, undefined)
		await settings.ready
		const sound = settings
			.list()
			.filter((def) => def.section === 'sound')
			.map((def) => def.id)
		expect(sound).toEqual(['masterVolume', 'musicVolume', 'effectsVolume', 'voiceVolume', 'ambienceVolume', 'interfaceVolume'])
		settings.set('voiceVolume', 0.3)
		settings.set('ambienceVolume', 0.1)
		settings.set('interfaceVolume', 0)
		expect(levels).toMatchObject({ voice: 0.3, ambience: 0.1, interface: 0 })
	})

	it('start from what was kept before there were settings: the HUD’s size, the mix', async () => {
		localStorage.setItem('v12:hud-size', '1.3')
		const { client, levels } = standIn()
		levels.music = 0.2
		const settings = new Settings(client, undefined)
		await settings.ready
		expect(settings.get('hudSize')).toBe(1.3)
		expect(settings.get('musicVolume')).toBe(0.2)
	})

	it('are kept where the store says, and read from it before the game starts', async () => {
		const { client } = standIn({
			hud: { settings: { add: [{ id: 'td.confirmSell', label: 'Ask', kind: 'toggle', default: true }] } }
		})
		const records = new Map<string, { id: string; values: Record<string, unknown> }>()
		records.set('settings', { id: 'settings', values: { scrollSpeed: 90, 'other.game': 'kept' } })
		const store = {
			list: async () => [...records.values()],
			read: async (id: string) => records.get(id),
			write: async (record: { id: string; values: Record<string, unknown> }) => void records.set(record.id, record),
			remove: async (id: string) => void records.delete(id)
		}
		const settings = new Settings(client, client.view.hud?.settings, store as never)
		// the defaults until what was kept is read: `ready` is what the client waits for
		await settings.ready
		expect(settings.get('scrollSpeed')).toBe(90)
		expect(client.camera.panSpeed).toBe(90)
		// a setting is written with the values of other games, which this game does not know, and kept
		settings.set('td.confirmSell', false)
		expect(records.get('settings')!.values).toMatchObject({ scrollSpeed: 90, 'other.game': 'kept', 'td.confirmSell': false })
	})

	it('leave the defaults in place, and say so, when the store cannot be read', async () => {
		const { client } = standIn()
		const warned: string[] = []
		Object.assign(client, { log: { warn: (_scope: string, message: string) => void warned.push(message) } })
		const store = {
			list: async () => [],
			read: async () => {
				throw new Error('no disk')
			},
			write: async () => {},
			remove: async () => {}
		}
		const settings = new Settings(client, undefined, store as never)
		await expect(settings.ready).resolves.toBeUndefined()
		expect(settings.get('scrollSpeed')).toBe(40)
		expect(warned).toEqual(['the settings could not be read: the defaults are used'])
	})
})

describe('the pause menu', () => {
	it('has the client’s lines with the game’s among them, and what leaves and restarts', () => {
		const { client } = standIn({
			hud: { menu: { entries: [{ id: 'objectives', label: 'Objectives', run: () => {} }] } }
		})
		const menu = createPauseMenu(client)
		const left: string[] = []
		menu.setScene({ leave: { label: 'Back to the campaign', run: () => left.push('left') }, restart: () => left.push('restart') })
		expect(menu.entries().map((entry) => entry.id)).toEqual(['resume', 'settings', 'keys', 'objectives', 'restart', 'leave'])
		menu.show()
		menu
			.entries()
			.find((entry) => entry.id === 'leave')!
			.run(client)
		expect(left).toEqual(['left'])
		expect(menu.open()).toBe(false)
		// the game's alone
		const own = createPauseMenu(
			standIn({
				hud: { menu: { standard: false, entries: [{ id: 'quit', label: 'Quit', run: () => {} }] } }
			}).client
		)
		expect(own.entries().map((entry) => entry.id)).toEqual(['quit'])
	})

	it('holds a game played in this page while it is open, at the pace it had', () => {
		const pace = { speed: 2, advance() {} }
		const menu = createPauseMenu(standIn({}, { can: { pace } }).client)
		expect(menu.pauses).toBe(true)
		menu.show()
		expect(pace.speed).toBe(0)
		menu.go('settings')
		menu.close()
		expect([pace.speed, menu.page()]).toEqual([2, 'main'])
		expect(createPauseMenu(standIn().client).pauses).toBe(false)
	})

	it("goes on at the player's pace set while it held the game (the setting gameSpeed, OH2), and at what it had else", () => {
		const pace = { speed: 1, advance() {} }
		const client = Object.assign(standIn({}, { can: { pace } }).client, { pace: 1 })
		const menu = createPauseMenu(client)
		menu.show()
		client.pace = 3
		menu.close()
		expect(pace.speed).toBe(3)
		// slowed by something else (a cinematic) as the menu opened: given back as it was
		pace.speed = 0.25
		menu.show()
		client.pace = 2
		menu.close()
		expect(pace.speed).toBe(0.25)
	})

	it('shows the settings on the pages the game lays them out on, one at a time, the rest on a last one', async () => {
		const { client } = standIn()
		const pages = [
			{ id: 'sound', label: 'Sound', settings: ['masterVolume', 'musicVolume'] },
			{ id: 'picture', label: 'Picture', settings: ['blood', 'hitStop', 'nothingOfTheKind'] },
			{ id: 'none', settings: ['nothingOfTheKind'] }
		]
		const settings = new Settings(client, { pages })
		const full = Object.assign(client, { settings, menu: createPauseMenu(client) })
		const page = document.createElement('div')
		document.body.append(page)
		undo.push(render(page, PauseMenuScreen, { client: full }))
		full.menu.show()
		full.menu.go('settings')
		const soon = () => new Promise((resolve) => setTimeout(resolve, 20))
		await soon()
		const shown = () => [...document.querySelectorAll('[data-page-shown] [data-setting]')].map((each) => each.getAttribute('data-setting'))
		// a page with nothing on it is not there
		expect([...document.querySelectorAll('[data-page]')].map((each) => each.textContent)).toEqual(['Sound', 'Picture', 'More'])
		expect(shown()).toEqual(['masterVolume', 'musicVolume'])
		document.querySelector<HTMLElement>('[data-page="picture"]')!.click()
		await soon()
		expect(shown()).toEqual(['blood', 'hitStop'])
		// a choice of few is gone through with its arrows, round from the last to the first, and the page stays as it is
		const row = document.querySelector('[data-setting="hitStop"]')!
		const [before, next] = row.querySelectorAll('button')
		expect(row.querySelector('output')!.textContent).toBe('Full')
		before.click()
		await soon()
		expect(settings.get('hitStop')).toBe('off')
		next.click()
		next.click()
		await soon()
		expect(settings.get('hitStop')).toBe('less')
		expect(document.querySelector('[data-setting="hitStop"]')).toBe(row)
		document.querySelector<HTMLElement>('[data-page="more"]')!.click()
		await soon()
		expect(shown()).toContain('scrollSpeed')
		expect(shown()).not.toContain('blood')
		// the keys too, a group at a time
		full.menu.go('keys')
		await soon()
		expect(document.querySelector('[data-keys="pages"] [data-page-shown="selection"] [data-action="worker.idle"]')).not.toBeNull()
	})

	it('is drawn by the client: its lines, then the settings, each with the kit’s field for its kind', async () => {
		const { client } = standIn()
		// as a game played elsewhere has it: the pace is not the player's, and setting it does nothing
		Object.defineProperty(client, 'pace', { get: () => undefined, set: () => {} })
		const settings = new Settings(client, undefined)
		const full = Object.assign(client, { settings, menu: createPauseMenu(client) })
		const page = document.createElement('div')
		document.body.append(page)
		undo.push(render(page, PauseMenuScreen, { client: full }))
		const { root } = full
		expect(root.hasAttribute('data-menu-open')).toBe(false)
		full.menu.show()
		// (what a game's stylesheet knows the menu by, behind it)
		expect(root.hasAttribute('data-menu-open')).toBe(true)
		const button = (label: string) => [...document.querySelectorAll('button')].find((each) => each.textContent?.trim() === label)!
		await new Promise((resolve) => setTimeout(resolve, 20))
		expect(document.querySelector('[data-pause-menu="main"]')).not.toBeNull()
		button('Settings').click()
		await new Promise((resolve) => setTimeout(resolve, 20))
		const row = document.querySelector('[data-setting="healthBars"]')!
		expect(row.querySelector('input[type="checkbox"]')).not.toBeNull()
		expect(document.querySelector('[data-setting="renderScale"] [role="slider"]')).not.toBeNull()
		;(row.querySelector('input[type="checkbox"]') as HTMLInputElement).click()
		await new Promise((resolve) => setTimeout(resolve, 20))
		expect(settings.get('healthBars')).toBe(true)
		expect(client.showAllBars).toBe(true)
		// what is kept and has a screen of its own is not among them
		expect(document.querySelector('[data-setting="keys"]')).toBeNull()
		// nor one for other games only: a game speed where the pace is not the player's
		expect(document.querySelector('[data-setting="gameSpeed"]')).toBeNull()
		button('Back').click()
		expect(full.menu.page()).toBe('main')
		// the keys are a screen of the menu
		button('Keys').click()
		await new Promise((resolve) => setTimeout(resolve, 20))
		expect(document.querySelector('[data-pause-menu="keys"] [data-action="worker.idle"]')?.textContent).toContain('F8')
	})
})
