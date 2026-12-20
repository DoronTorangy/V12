// @vitest-environment happy-dom
/**
 * The desktop app as it is in its shell (campaign plan SH2): the campaign's game saved through the file store into the
 * app's folder and found there again, the settings kept the same way, the game being played told to the app so that
 * the window's closing saves it, and the campaign's view with Windowed, Quit and the folders, and the start menu's Exit. The
 * shell is pretended: what the page asks of it through the preload script's bridge (`window.v12Shell`) is answered here,
 * on files in memory, as `electron/app.mjs` answers it on the disk
 */
import { createWorldFromMap } from '@v12-engine/engine'
import { type GameClient, listSaves, loadSave, saveGame } from '@v12-engine/client'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { beforeEach, describe, expect, it } from 'vitest'
import type { ShellBridge } from '../src/shell'

const read = (path: string) => readFileSync(join(import.meta.dirname, '..', path), 'utf8')

/** The files of the pretend app folder, by path */
const files = new Map<string, string>()
/** What the pretend window was asked, and its close handler */
const shown = { over: false, onClose: undefined as undefined | (() => Promise<void> | void), destroyed: 0, closed: 0 }

const bridge: ShellBridge = {
	fullscreen: async (on) => {
		if (on !== undefined) shown.over = on
		return shown.over
	},
	close: async () => void shown.closed++,
	destroy: async () => void shown.destroyed++,
	onResized: () => () => undefined,
	onCloseRequested: (listener) => {
		shown.onClose = listener
		return () => undefined
	},
	openFolder: async () => undefined,
	records: {
		list: async (folder) => [...files].filter(([path]) => path.startsWith(`${folder}/`)).map(([, text]) => text),
		read: async (folder, id) => files.get(`${folder}/${id}.json`),
		write: async (folder, id, text) => void files.set(`${folder}/${id}.json`, text),
		remove: async (folder, id) => void files.delete(`${folder}/${id}.json`)
	},
	log: {
		append: async (file, text) => void files.set(`logs/${file}`, (files.get(`logs/${file}`) ?? '') + text),
		size: async (file) => files.get(`logs/${file}`)?.length ?? 0,
		rename: async () => undefined
	},
	updates: { check: async () => undefined, install: async () => undefined }
}

// the page is in the shell: the preload script says so on the window, before anything of the app's is read
Object.assign(window, { v12Shell: bridge })
const { desktop, desktopView } = await import('../src/desktop')
const { campaignGame } = await import('../src/campaign/game')
const { mapNamed } = await import('../src/maps')
const rules = campaignGame.toRules()

/** The world of a mission, as the page starts it (the game's `onStart`: the mission of its map) */
async function mission(name: string) {
	const map = mapNamed(name)
	const world = await createWorldFromMap({ map, rules, seed: 1 })
	await campaignGame.toStart()?.(world, { map })
	for (let i = 0; i < 20; i++) world.step()
	return world
}

describe('the desktop app in its shell', () => {
	beforeEach(() => files.clear())

	it("keeps the campaign's saves as files of the app's folder, through the file store, and finds them again", async () => {
		const { stores } = desktop().options
		const saves = stores!.saves!
		const world = await mission('homestead')
		const saved = await saveGame(world, 'campaign-mission', { mission: 'homecoming' }, 'Before the ford', saves)
		// one file a save, in the saves folder, named by its id
		expect([...files.keys()].filter((path) => path.startsWith('saves/'))).toEqual([`saves/${saved.id}.json`])
		const listed = await listSaves(['campaign-mission'], world.registry, saves)
		expect(listed.map((each) => [each.name, each.problem])).toEqual([['Before the ford', undefined]])
		const loaded = await loadSave(saved.id, saves)
		expect(loaded?.args).toEqual({ mission: 'homecoming' })
		expect(loaded?.from.tick).toBe(world.tick)
		await saves.remove(saved.id)
		expect(await listSaves(undefined, undefined, saves)).toEqual([])
	})

	it('keeps the settings as a file too, and starts over the whole screen with no frame unless they say Windowed', async () => {
		const { stores } = desktop().options
		await stores!.settings!.write({ id: 'settings', values: { windowed: true, playerName: 'Ada' } })
		expect(JSON.parse(files.get('settings/settings.json')!)).toEqual({ id: 'settings', values: { windowed: true, playerName: 'Ada' } })
		desktop()
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(shown.over).toBe(false)
		files.clear()
		desktop()
		await new Promise((resolve) => setTimeout(resolve, 0))
		expect(shown.over).toBe(true)
	})

	it('tells the start menu it can quit, and quitting closes the window, which is what saves the game', async () => {
		const shell = desktop()
		expect(shell.canQuit()).toBe(true)
		const before = shown.closed
		await shell.quit()
		expect(shown.closed).toBe(before + 1)
		expect(read('src/main.ts')).toContain('after: [exitButton(shell)]')
	})

	it('saves the game being played as the window closes, and nothing once it was left', async () => {
		const { onGame } = desktop().options
		const kept: string[] = []
		const client = {
			settings: { get: () => true, set: () => undefined },
			saves: {
				canSave: () => true,
				list: () => [],
				refresh: async () => undefined,
				save: async (name?: string) => (kept.push(name ?? ''), { id: 'x', name }),
				remove: async () => undefined
			}
		} as unknown as GameClient
		const ended = onGame!(client)
		const close = () => shown.onClose!()
		await close()
		expect(kept).toEqual(['Autosave'])
		expect(shown.destroyed).toBeGreaterThan(0)
		;(ended as () => void)()
		await close()
		expect(kept).toEqual(['Autosave'])
	})

	it("gives the campaign's view Windowed, the folders and Quit, and leaves the rest as it was", async () => {
		const view = (await campaignGame.toView()) as ReturnType<typeof desktopView>
		expect(view.hud?.hide).toContain('fullscreen')
		const entries = view.hud?.menu?.entries
		expect((Array.isArray(entries) ? entries : []).map((entry) => entry.id)).toEqual(['savesFolder', 'logFolder', 'quit'])
		expect(view.hud?.settings?.add?.map((setting) => setting.id)).toContain('windowed')
		expect(view.hud?.settings?.change?.keepPointer?.default).toBe('always')
		// the campaign's own HUD is still there
		expect(view.hud?.messages?.waveComing).toBe('Wave {wave} is coming')
		// a view with entries of its own, as a function, keeps them before the app's
		const own = desktopView({ units: { looks: {} }, hud: { menu: { entries: () => [{ id: 'mine', label: 'Mine', run: () => undefined }] } } })
		const made = own.hud!.menu!.entries as (client: never) => { id: string }[]
		expect(made(undefined as never).map((entry) => entry.id)).toEqual(['mine', 'savesFolder', 'logFolder', 'quit'])
	})
})
