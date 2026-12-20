/**
 * The Run panel drawn (EDF5): the scripts with their state and last lines, started and stopped; the game opened in a tab,
 * watched over the channel and closed; what the scripts print in the Console
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createSignal } from 'solid-js'
import { RUN_CHANNEL, type RunMessage } from '@v12-engine/client'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { createLogRing } from '@v12-engine/engine'
import { EditorRun, type RunHost } from '#editor/editor/parts/run'
import { RunPanel } from '#editor/ui/RunPanel.tsx'
import type { EditorPanelProps } from '#editor/editor/panels'
import type { RunScript } from '#editor/editor/project'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

async function until<T>(what: () => T | null | undefined | false): Promise<T> {
	for (let i = 0; i < 300; i++) {
		const found = what()
		if (found) return found
		await new Promise((resolve) => setTimeout(resolve, 10))
	}
	throw new Error('never')
}

const stopped = (script: string, more: Partial<RunScript> = {}): RunScript => ({
	script,
	command: `node ${script}.js`,
	state: 'stopped',
	lines: [],
	...more
})

function open(scripts: RunScript[] = [stopped('dev'), stopped('server')], has = true) {
	const said: string[] = []
	const startScript = vi.fn(async (script: string) => {
		if (script === 'broken') throw new Error('no such script')
		return scripts.map((each) => (each.script === script ? { ...each, state: 'running' as const } : each))
	})
	const stopScript = vi.fn(async () => scripts)
	const [known] = createSignal(has)
	const logs = createLogRing(50)
	const host = {
		logs,
		say: (words: string) => void said.push(words),
		project: { has: known, runScripts: vi.fn(async () => scripts), startScript, stopScript }
	} as unknown as RunHost
	const run = new EditorRun(host)
	undo.push(run.listen())
	const overview = {
		loaded: () => true,
		load: async () => {},
		scenes: () => [
			{ id: 'play', name: 'The game', kind: 'game' },
			{ id: 'editor', name: 'The editor', kind: 'editor' }
		],
		maps: () => [{ name: 'road' }, { name: 'kept', stored: 'id-1' }]
	}
	const editor = { ...host, run, overview, scenes: { editor: 'editor' } }
	const place = document.createElement('div')
	document.body.append(place)
	const panel = { run: (_what: string, work: Promise<unknown>) => work } as unknown as EditorPanelProps['panel']
	undo.push(
		render(
			place,
			() => (
				<OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>
					<RunPanel editor={editor as unknown as EditorPanelProps['editor']} panel={panel} />
				</OverlayPlaceContext.Provider>
			),
			{}
		)
	)
	const at = (selector: string) => place.querySelector<HTMLElement>(selector)
	return { at, place, run, said, logs, startScript, stopScript }
}

describe('the Run panel: scripts', () => {
	it('lists the scripts with their state, and starts one', async () => {
		const { at, startScript } = open()
		const dev = await until(() => at('[data-run-script=dev]'))
		expect(dev.dataset.state).toBe('stopped')
		expect(at('[data-run-script=server] [data-run-state]')!.textContent).toBe('stopped')
		at('[data-run-script=dev] [data-run-start]')!.click()
		await until(() => at('[data-run-script=dev] [data-run-stop]'))
		expect(startScript).toHaveBeenCalledWith('dev')
		expect(at('[data-run-script=dev]')!.dataset.state).toBe('running')
	})

	it('stops one that runs, shows its last lines, and how it ended', async () => {
		const { at, stopScript, run } = open([
			stopped('dev', { state: 'running', lines: ['a', 'b'] }),
			stopped('quick', { code: 3 }),
			stopped('fine', { code: 0 })
		])
		await until(() => at('[data-run-script=dev] [data-run-stop]'))
		expect(at('[data-run-script=dev] [data-run-lines]')!.textContent).toBe('a\nb')
		expect(at('[data-run-script=quick] [data-run-state]')!.textContent).toBe('ended, code 3')
		expect(at('[data-run-script=fine] [data-run-state]')!.textContent).toBe('ended')
		at('[data-run-stop]')!.click()
		await until(() => stopScript.mock.calls.length)
		expect(stopScript).toHaveBeenCalledWith('dev')
		expect(run.scripts().length).toBe(3)
	})

	it('cannot start what package.json does not have', async () => {
		const { at } = open([{ script: 'app', state: 'stopped', lines: [] }])
		await until(() => at('[data-run-script=app]'))
		expect(at('[data-run-script=app] [data-run-state]')!.textContent).toBe('not in package.json')
		expect((at('[data-run-script=app] [data-run-start]') as HTMLButtonElement).disabled).toBe(true)
	})

	it('says why a script did not start', async () => {
		const { run, said } = open([stopped('broken')])
		expect(await run.start('broken')).toBe(false)
		expect(said.at(-1)).toBe('no such script')
	})

	it('says how to let scripts run where the project lists none, and that there is no project where there is none', async () => {
		const none = open([])
		await until(() => none.place.textContent?.includes("run: ['dev', 'server', 'app']"))
		const away = open([], false)
		await until(() => away.place.textContent?.includes('There is no project'))
	})
})

describe('the Run panel: the game in a tab', () => {
	let tab: { closed: boolean; close: () => void }
	let opened: string[]
	let talk: BroadcastChannel
	const heard: RunMessage[] = []
	beforeEach(() => {
		heard.length = 0
		opened = []
		tab = { closed: false, close: vi.fn(() => (tab.closed = true)) }
		vi.spyOn(window, 'open').mockImplementation((url) => (opened.push(String(url)), tab as unknown as Window))
		talk = new BroadcastChannel(RUN_CHANNEL)
		talk.onmessage = (event: MessageEvent<RunMessage>) => void heard.push(event.data)
		undo.push(() => talk.close())
	})

	it('opens the game at what is chosen, under a name of its own', async () => {
		const { run } = open()
		const game = run.openGame({ scene: 'play', map: 'road' })!
		const url = new URL(opened[0])
		expect(url.searchParams.get('scene')).toBe('play')
		expect(url.searchParams.get('map')).toBe('road')
		expect(url.searchParams.get('run')).toBe(game.id)
		run.openGame()
		expect(new URL(opened[1]).search).toMatch(/^\?run=[^&]+$/)
	})

	it('opens at the scene it starts with where nothing is chosen', async () => {
		const { at } = open()
		await until(() => at('[data-run-open]'))
		at('[data-run-open]')!.click()
		await until(() => opened.length)
		expect(new URL(opened[0]).searchParams.has('scene')).toBe(false)
	})

	it('shows what the page says, marks it quiet when it says nothing, and closes it', async () => {
		const { at, run } = open()
		const { id } = run.openGame({ scene: 'play' })!
		const row = await until(() => at(`[data-run-game="${id}"]`))
		expect(row.dataset.state).toBe('opening')
		talk.postMessage({ kind: 'beat', id, scene: 'play', fps: 59, hidden: false } satisfies RunMessage)
		await until(() => at(`[data-run-game="${id}"]`)!.dataset.state === 'alive')
		expect(at('[data-run-game-words]')!.textContent).toBe('play · 59 fps')
		// the close goes over the channel, and to the tab
		at(`[data-run-game="${id}"] [data-run-close]`)!.click()
		await until(() => heard.some((message) => message.kind === 'close' && message.id === id))
		expect(tab.close).toHaveBeenCalled()
		// a closed tab leaves the list
		await until(() => !at(`[data-run-game="${id}"]`))
		expect(run.games()).toEqual([])
	})

	it('a page that goes leaves the list, and one the editor did not open shows when it speaks', async () => {
		const { run } = open()
		talk.postMessage({ kind: 'beat', id: 'from-before', fps: 30, hidden: true } satisfies RunMessage)
		await until(() => run.games().some((game) => game.id === 'from-before'))
		expect(run.games()[0]).toMatchObject({ state: 'alive', fps: 30, hidden: true })
		talk.postMessage({ kind: 'gone', id: 'from-before' } satisfies RunMessage)
		await until(() => !run.games().length)
	})

	it('a game that says nothing goes quiet', async () => {
		const { run } = open()
		const now = Date.now()
		const { id } = run.openGame()!
		const clock = vi.spyOn(Date, 'now').mockReturnValue(now + 6000)
		await until(() => run.games().find((game) => game.id === id)?.state === 'quiet')
		clock.mockRestore()
	})

	it('says so where the browser will not open it', () => {
		vi.spyOn(window, 'open').mockReturnValue(null)
		const { run, said } = open()
		expect(run.openGame()).toBeUndefined()
		expect(said.at(-1)).toContain('would not open')
		expect(run.games()).toEqual([])
	})
})
