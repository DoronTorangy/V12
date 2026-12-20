/**
 * A page opened from the editor's Run panel (EDF5): it opens where its address asks, says it is alive, what it shows and
 * how fast it draws, and closes when told; a page not being developed, or that names no run, does none of it
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RUN_CHANNEL, runAsked, type RunMessage, watchRun } from '@v12-engine/client'
import { type Scene, startApp } from '@v12-engine/client/app'

const until = async <T,>(what: () => T | undefined | false | null): Promise<T> => {
	for (let i = 0; i < 300; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	history.replaceState(null, '', location.pathname)
	vi.restoreAllMocks()
})

function listen() {
	const said: RunMessage[] = []
	const channel = new BroadcastChannel(RUN_CHANNEL)
	channel.onmessage = (event: MessageEvent<RunMessage>) => void said.push(event.data)
	undo.push(() => channel.close())
	return { said, channel }
}

const opened: { id: string; args: unknown }[] = []
const screen = (id: string): Scene => ({
	id,
	name: id,
	open: (element, context) => {
		opened.push({ id, args: context.args })
		element.textContent = id
		return () => {}
	}
})
const app = (dev: boolean, start?: string) => {
	const target = document.createElement('div')
	document.body.append(target)
	const started = startApp({ target, scenes: [screen('home'), screen('play')], start, dev })
	undo.push(started.dispose)
	return started
}

describe('what the address asks', () => {
	it('is a run, a scene and a map', () => {
		expect(runAsked('?run=a&scene=play&map=road')).toEqual({ id: 'a', scene: 'play', map: 'road' })
		expect(runAsked('?run=a')).toEqual({ id: 'a' })
		expect(runAsked('?scene=play&map=road')).toBeUndefined()
		expect(runAsked('')).toBeUndefined()
	})
})

describe('watchRun', () => {
	it('says it is there, what it shows and how it draws, and that it goes', async () => {
		const { said } = listen()
		const stop = watchRun('one', () => 'play')
		undo.push(stop)
		const beat = await until(() => said.find((message) => message.kind === 'beat'))
		expect(beat).toMatchObject({ kind: 'beat', id: 'one', scene: 'play', hidden: expect.any(Boolean), fps: expect.any(Number) })
		stop()
		await until(() => said.some((message) => message.kind === 'gone' && message.id === 'one'))
	})

	it('closes the page when told, for its own id alone', async () => {
		const close = vi.spyOn(window, 'close').mockImplementation(() => {})
		const { channel } = listen()
		undo.push(watchRun('mine'))
		channel.postMessage({ kind: 'close', id: 'another' } satisfies RunMessage)
		await new Promise((resolve) => setTimeout(resolve, 60))
		expect(close).not.toHaveBeenCalled()
		channel.postMessage({ kind: 'close', id: 'mine' } satisfies RunMessage)
		await until(() => close.mock.calls.length)
	})
})

describe('startApp', () => {
	it('opens the scene and map of a run, and says which it shows', async () => {
		history.replaceState(null, '', '?run=r1&scene=play&map=road')
		opened.length = 0
		const { said } = listen()
		app(true, 'home')
		await until(() => opened.length)
		expect(opened[0]).toEqual({ id: 'play', args: { map: 'road' } })
		const beat = await until(() => said.find((message) => message.kind === 'beat' && message.scene === 'play'))
		expect(beat).toMatchObject({ id: 'r1' })
	})

	it('starts as it starts where the scene is not there, and still says how it goes', async () => {
		history.replaceState(null, '', '?run=r2&scene=nowhere')
		opened.length = 0
		const { said } = listen()
		app(true, 'home')
		await until(() => opened.length)
		expect(opened[0].id).toBe('home')
		await until(() => said.some((message) => message.kind === 'beat' && message.id === 'r2'))
	})

	it('does none of it on a page not being developed', async () => {
		history.replaceState(null, '', '?run=r3&scene=play&map=road')
		opened.length = 0
		const { said } = listen()
		app(false, 'home')
		await until(() => opened.length)
		expect(opened[0].id).toBe('home')
		await new Promise((resolve) => setTimeout(resolve, 80))
		expect(said).toEqual([])
	})

	it('does none of it for an address that names no run', async () => {
		history.replaceState(null, '', '?scene=play')
		opened.length = 0
		const { said } = listen()
		app(true, 'home')
		await until(() => opened.length)
		expect(opened[0].id).toBe('home')
		await new Promise((resolve) => setTimeout(resolve, 80))
		expect(said).toEqual([])
	})
})
