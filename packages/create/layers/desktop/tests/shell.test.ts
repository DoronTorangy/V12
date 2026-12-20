// @if tests
// @vitest-environment happy-dom
/** The page's side of the shell (`src/shell.ts`), on a pretend bridge in the place of `electron/preload.cjs`'s */
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
	autosaveOnClose,
	canQuit,
	checkForUpdate,
	createErrorLog,
	fileStore,
	gameFullscreen,
	inShell,
	quit,
	setWindowed,
	watchWindowed
} from '../src/shell'

function pretendBridge() {
	const files = new Map<string, string>()
	const calls: unknown[] = []
	const listeners = { resized: [] as (() => void)[], close: [] as (() => void)[] }
	let over = false
	let update: { version: string; notes?: string } | undefined
	const bridge = {
		fullscreen: async (on?: boolean) => {
			calls.push(['fullscreen', on])
			if (on !== undefined) over = on
			return over
		},
		close: async () => void calls.push(['close']),
		destroy: async () => void calls.push(['destroy']),
		onResized: (listener: () => void) => (listeners.resized.push(listener), () => (listeners.resized.length = 0)),
		onCloseRequested: (listener: () => void) => (listeners.close.push(listener), () => (listeners.close.length = 0)),
		openFolder: async (folder: string) => void calls.push(['openFolder', folder]),
		records: {
			list: async (folder: string) => [...files].filter(([key]) => key.startsWith(`${folder}/`)).map(([, text]) => text),
			read: async (folder: string, id: string) => files.get(`${folder}/${id}`),
			write: async (folder: string, id: string, text: string) => void files.set(`${folder}/${id}`, text),
			remove: async (folder: string, id: string) => void files.delete(`${folder}/${id}`)
		},
		log: { append: async () => undefined, size: async () => 0, rename: async () => undefined },
		updates: {
			check: async () => (calls.push(['check']), update),
			install: async () => void calls.push(['install'])
		}
	}
	;(window as any).v12Shell = bridge
	return { files, calls, listeners, found: (version: typeof update) => (update = version) }
}

afterEach(() => {
	delete (window as any).v12Shell
})

describe('in a browser', () => {
	it('is nothing of the shell', async () => {
		expect(inShell()).toBe(false)
		expect(canQuit()).toBe(false)
		expect(await gameFullscreen(true)).toBe(false)
		await quit()
		expect(await checkForUpdate()).toBeUndefined()
	})
})

describe('in the shell', () => {
	it('asks it for the screen, and is told which it is', async () => {
		const { calls } = pretendBridge()
		expect(inShell()).toBe(true)
		expect(await gameFullscreen(true)).toBe(true)
		expect(await gameFullscreen()).toBe(true)
		await setWindowed(true)
		expect(calls).toEqual([
			['fullscreen', true],
			['fullscreen', undefined],
			['fullscreen', false]
		])
	})

	it('keeps records as JSON, and leaves out one that does not read', async () => {
		const { files } = pretendBridge()
		const store = fileStore<{ id: string; n: number }>('saves')
		await store.write({ id: 'a', n: 1 })
		files.set('saves/broken', '{ cut sho')
		expect(await store.read('a')).toEqual({ id: 'a', n: 1 })
		expect(await store.read('broken')).toBeUndefined()
		expect(await store.list()).toEqual([{ id: 'a', n: 1 }])
		await store.remove('a')
		expect(await store.read('a')).toBeUndefined()
	})

	it('saves as the window closes and only then lets it close, and not for longer than the limit', async () => {
		const { calls, listeners } = pretendBridge()
		let saved = false
		const client = {
			saves: {
				canSave: () => true,
				refresh: async () => undefined,
				list: () => [],
				save: async () => ((saved = true), { id: 's', name: 'Autosave' }),
				remove: async () => undefined
			}
		}
		await autosaveOnClose(() => client as never)
		await listeners.close[0]!()
		expect(saved).toBe(true)
		expect(calls).toEqual([['destroy']])

		const hung = pretendBridge()
		vi.useFakeTimers()
		await autosaveOnClose(() => ({ saves: { ...client.saves, save: () => new Promise(() => undefined) } }) as never, { limit: 50 })
		const closing = hung.listeners.close[0]!() as unknown as Promise<void>
		await vi.advanceTimersByTimeAsync(60)
		await closing
		vi.useRealTimers()
		expect(hung.calls).toEqual([['destroy']])
	})

	it('keeps the Windowed setting to the window', async () => {
		pretendBridge()
		const values = new Map<string, boolean>([['windowed', true]])
		const client = { settings: { get: (id: string) => values.get(id), set: (id: string, on: boolean) => values.set(id, on) } }
		let heard = () => undefined as unknown
		await watchWindowed(client as never, { onResized: async (handler) => ((heard = handler), () => undefined) }, async () => true)
		await new Promise((resolve) => setTimeout(resolve, 0))
		vi.useFakeTimers({ now: Date.now() + 5000 })
		await heard()
		vi.useRealTimers()
		expect(values.get('windowed')).toBe(false)
	})

	it('writes the error log in order, and a failing log does not throw', async () => {
		const lines: string[] = []
		const log = createErrorLog(
			{ append: async (_file, text) => void lines.push(text), size: async () => 0, rename: async () => undefined },
			{ now: () => new Date(0) }
		)
		await log.write('here', 'it broke')
		expect(lines).toEqual(['1970-01-01T00:00:00.000Z [here] it broke\n'])
		await createErrorLog({ append: () => Promise.reject(new Error('no')), size: async () => 0, rename: async () => undefined }).write('x', 'y')
	})

	it('offers a version the shell found, and installs it by the shell', async () => {
		const { calls, found } = pretendBridge()
		expect(await checkForUpdate()).toBeUndefined()
		found({ version: '1.2.0', notes: 'What is new' })
		const update = await checkForUpdate()
		expect(update).toMatchObject({ version: '1.2.0', notes: 'What is new' })
		await update!.install()
		expect(calls).toEqual([['check'], ['check'], ['install']])
	})
})
// @end
