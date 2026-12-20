/**
 * Whether the editor has a project to keep maps in (L28): asked of the dev server, where it was "whenever developing"
 * (Vite's `DEV`), so that in a game developer's own dev server, without the editor's plugin, saving a map asked a
 * server that did not answer, and the map could not be saved at all
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { answer, type MapFiles } from '../plugin/editorFiles'

afterEach(() => vi.unstubAllGlobals())
beforeEach(() => vi.resetModules())

/** A project of the editor's, anew: it remembers what it found */
const project = async () => new (await import('#editor/editor/project')).Project()

const served = (response: { ok: boolean; json?: () => Promise<unknown> } | Error) =>
	vi.stubGlobal(
		'fetch',
		vi.fn(() => (response instanceof Error ? Promise.reject(response) : Promise.resolve(response)))
	)

describe('a project to keep maps in', () => {
	it('is there where the dev server answers as the editor’s plugin does, asked once', async () => {
		served({ ok: true, json: async () => ({ editor: true }) })
		const made = await project()
		expect(made.has()).toBe(false)
		expect(await made.find()).toBe(true)
		expect(await made.find()).toBe(true)
		expect(made.has()).toBe(true)
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(vi.mocked(fetch).mock.calls[0][0]).toMatch(/__editor\/ping$/)
	})

	it('has the console open the code where there is a project, and not where there is none (`offerCode`)', async () => {
		served({ ok: true, json: async () => ({ editor: true }) })
		const made = await project()
		// the editor's app's runtime, whose console it offers the way to: of the same modules, made anew for each test
		const { ClientRuntime } = await import('@v12-engine/client')
		const runtime = new ClientRuntime()
		const stop = made.offerCode(runtime)
		expect(runtime.openCode).toBeUndefined()
		await made.find()
		const open = runtime.openCode
		expect(open).toBeTypeOf('function')
		open!('src/game/rules.ts', 42)
		expect(vi.mocked(fetch).mock.calls.at(-1)?.[0]).toMatch(/__open-in-editor\?file=src%2Fgame%2Frules\.ts%3A42$/)
		made.set(false)
		expect(runtime.openCode).toBeUndefined()
		made.set(true)
		expect(runtime.openCode).toBe(open)
		// the editor gone: the way goes with it
		stop()
		expect(runtime.openCode).toBeUndefined()
	})

	it('is not there where a server answers anything else, or nothing does', async () => {
		// a dev server without the plugin answers every address with the page
		served({ ok: true, json: async () => Promise.reject(new SyntaxError('<!doctype html> is not JSON')) })
		expect(await (await project()).find()).toBe(false)
		vi.resetModules()
		served({ ok: false })
		expect(await (await project()).find()).toBe(false)
		vi.resetModules()
		served(new Error('no server'))
		const made = await project()
		expect(await made.find()).toBe(false)
		expect(made.has()).toBe(false)
	})

	it('is as a page says, when it says: nothing is asked', async () => {
		served({ ok: true, json: async () => ({ editor: true }) })
		const made = await project()
		made.set(false)
		expect(await made.find()).toBe(false)
		expect(made.has()).toBe(false)
		expect(fetch).not.toHaveBeenCalled()
	})

	it('is what the plugin answers to, before it is asked for any game', async () => {
		expect(await answer({} as MapFiles, process.cwd(), 'GET', 'ping')).toEqual({ status: 200, body: { editor: true } })
	})
})
