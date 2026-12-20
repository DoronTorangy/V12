/**
 * A game that could not be loaded, or stopped (ship-plan S3): a failed start had a line of text on its loading
 * screen, and a game that stopped after (a frame that threw, a lost graphics device) had nothing at all: a picture
 * that stood still. One error screen says either, with what there is to do (load again, the last save, out), and is
 * the game's to change: its words, worked out in code, a component, or an element of its own. Whoever launched the
 * game is told, with a report (`onCrash`)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createLogRing, Logger, type WorldSave } from '@v12-engine/engine'
import type { ClientStop, CrashReport } from '#client/client/crash'
import type { GameClient } from '#client/client/GameClient'
import { createUi } from '#client/client/ui'
import { type GameRunOptions, runGame } from '#client/client/run'
import { GameMount, type GameMountProps } from '#client/ui/GameMount.tsx'
import { render } from '#client/ui/kit/index'

const settled = (ms = 20) => new Promise((resolve) => setTimeout(resolve, ms))
const button = (target: HTMLElement, label: string) => [...target.querySelectorAll('button')].find((each) => each.textContent?.includes(label))

beforeEach(() => {
	// what goes wrong is said in the log, which writes to the console
	vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
	document.body.replaceChildren()
	vi.restoreAllMocks()
})

/** What of a client the mount uses without its HUD: no engine, no WebGL */
function standIn() {
	const ui = createUi()
	const listeners = new Set<(stop: ClientStop) => void>()
	const log = new Logger()
	const logs = createLogRing()
	log.to(logs.sink)
	const client = {
		ui,
		log,
		logs,
		session: { registry: { game: 'melee' } },
		view: {
			units: { looks: {} }
		},
		// told where the game is played, as soon as it is loaded
		menu: { setScene: () => {} },
		preload: async () => {},
		prepare: async () => {},
		start: () => {},
		dispose: () => {},
		onStop(listener: (stop: ClientStop) => void) {
			listeners.add(listener)
			return () => listeners.delete(listener)
		}
	}
	const stop = (stopped: ClientStop) => {
		if (!stopped.restored) ui.setStopped(stopped)
		for (const listener of listeners) listener(stopped)
	}
	return { client: client as unknown as GameClient, stop }
}

function mount(props: Partial<GameRunOptions> & Pick<GameMountProps, 'error'>) {
	const target = document.createElement('div')
	document.body.append(target)
	const restarted: (WorldSave | undefined)[] = []
	const crashes: CrashReport[] = []
	const { error, ...given } = props
	const run = runGame({
		name: 'Melee',
		load: () => Promise.reject(new Error('the map is not there')),
		restart: (from) => void restarted.push(from),
		onCrash: (report) => void crashes.push(report),
		...given
	})
	const unmount = render(target, GameMount, { run, hud: false, error })
	return { target, restarted, crashes, unmount }
}

const report = (kind: CrashReport['kind'], message: string): CrashReport => ({ kind, message, game: { name: 'Melee' }, logs: [], time: 0 })

describe('a game that could not be loaded', () => {
	it('says so on the error screen, with a way to load it again and a way out, and tells whoever launched it', async () => {
		const back = vi.fn()
		const { target, restarted, crashes } = mount({ back: { label: 'Back to the scenes', run: back } })
		await settled()
		const screen = target.querySelector('[data-error-screen="load"]')!
		expect(screen.textContent).toContain('Melee could not be loaded')
		expect(screen.textContent).toContain('The map is not there')
		button(target, 'Load again')!.click()
		expect(restarted).toEqual([undefined])
		button(target, 'Back to the scenes')!.click()
		expect(back).toHaveBeenCalledOnce()
		expect(crashes).toHaveLength(1)
		expect(crashes[0]).toMatchObject({
			kind: 'load',
			message: 'the map is not there',
			error: { message: 'the map is not there' },
			game: { name: 'Melee' }
		})
		// with what was said while it loaded: here, that it could not be
		expect(crashes[0].logs.map((entry) => entry.message)).toContain('the game could not be loaded')
	})

	it('takes the game’s words, declared or worked out from the report', async () => {
		const { target } = mount({ error: { title: 'Oh no', text: (said) => `${said.kind}: ${said.message}` } })
		await settled()
		const screen = target.querySelector('[data-error-screen]')!
		expect(screen.textContent).toContain('Oh no')
		expect(screen.textContent).toContain('load: the map is not there')
	})

	it('is a component of the game’s, or an element it fills itself, with the report and what there is to do', async () => {
		const { target, restarted } = mount({
			error: {
				mount(element, said, actions) {
					element.innerHTML = `<p>${said.kind}</p><button>Again</button>`
					element.querySelector('button')!.onclick = () => actions.loadAgain()
					return () => element.replaceChildren()
				}
			}
		})
		await settled()
		expect(target.querySelector('[data-error-screen="load"] p')!.textContent).toBe('load')
		button(target, 'Again')!.click()
		expect(restarted).toEqual([undefined])

		const other = mount({ error: { component: (props) => `${props.name} broke: ${props.report.message}` } })
		await settled()
		expect(other.target.textContent).toContain('Melee broke: the map is not there')
	})
})

describe('a game that stopped', () => {
	it('shows the screen over its last picture: a lost device goes on from where the game stood', async () => {
		const { client, stop } = standIn()
		const { target, restarted, crashes } = mount({ load: async () => client })
		await settled()
		expect(target.querySelector('[data-error-screen]')).toBeNull()
		const save = { format: 1 } as unknown as WorldSave
		stop({ report: report('device', 'The graphics device that drew the game stopped. The game is as it was'), save })
		await settled()
		const screen = target.querySelector('[data-error-screen="device"]')!
		expect(screen.textContent).toContain('The picture was lost')
		button(target, 'Load again')!.click()
		expect(restarted).toEqual([save])
		expect(crashes.map((each) => each.kind)).toEqual(['device'])
	})

	it('loads again by itself when the device comes back, and tells no one of a crash for it', async () => {
		const { client, stop } = standIn()
		const { restarted, crashes } = mount({ load: async () => client })
		await settled()
		const save = { format: 1 } as unknown as WorldSave
		stop({ report: report('device', 'lost'), save, restored: true })
		expect(restarted).toEqual([save])
		expect(crashes).toEqual([])
	})

	it('after its rules threw, offers to play again from the start', async () => {
		const { client, stop } = standIn()
		const { target, restarted } = mount({ load: async () => client })
		await settled()
		stop({ report: report('rules', 'The game stopped: the system "waves" failed') })
		await settled()
		const screen = target.querySelector('[data-error-screen="rules"]')!
		expect(screen.textContent).toContain('The game stopped')
		expect(screen.textContent).toContain('The system "waves" failed')
		button(target, 'Play again')!.click()
		expect(restarted).toEqual([undefined])
	})

	it('folds the report away under Details: what threw, copied whole or downloaded with the save and the replay (RV79)', async () => {
		const { client, stop } = standIn()
		const { target } = mount({ load: async () => client })
		await settled()
		const written: string[] = []
		Object.defineProperty(navigator, 'clipboard', { value: { writeText: async (text: string) => void written.push(text) }, configurable: true })
		const urls: Blob[] = []
		vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => (urls.push(blob as Blob), 'blob:report'))
		vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
		const clicked = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
		const thrown: CrashReport = {
			...report('rules', 'The game stopped: the system "waves" failed'),
			error: { name: 'TypeError', message: 'wave is undefined', stack: 'at waves (rules.ts:12)' },
			where: 'the system "waves"',
			tick: 412,
			save: { format: 1 } as unknown as WorldSave,
			replay: { kind: 'commands' } as never
		}
		stop({ report: thrown })
		await settled()
		button(target, 'Details')!.click()
		await settled()
		const details = target.querySelector('[data-crash-details]')!
		expect(details.textContent).toContain('Melee, tick 412')
		expect(details.textContent).toContain('TypeError: wave is undefined')
		button(target, 'Copy report')!.click()
		await settled()
		expect(JSON.parse(written[0]!)).toMatchObject({ kind: 'rules', tick: 412, save: { format: 1 }, replay: { kind: 'commands' } })
		expect(button(target, 'Copied')).toBeDefined()
		button(target, 'Download, with the save and the replay')!.click()
		expect(clicked).toHaveBeenCalled()
		expect(JSON.parse(await urls[0]!.text())).toMatchObject({ kind: 'rules', where: 'the system "waves"' })
	})

	it('hears of an error nothing in the page caught, in its log, and goes on', async () => {
		const { client } = standIn()
		const { target } = mount({ load: async () => client })
		await settled()
		window.dispatchEvent(new ErrorEvent('error', { message: 'a button of the page broke', error: new Error('a button of the page broke') }))
		expect(client.logs.entries().at(-1)).toMatchObject({
			level: 'error',
			category: 'page',
			fields: { error: { message: 'a button of the page broke' } }
		})
		expect(target.querySelector('[data-error-screen]')).toBeNull()
	})
})
