/**
 * A game run on a page from its load to its end, with nothing drawn (design review U10): what `launch`, a scene of a
 * game and the editor's Play here each make, and `GameMount` draws. Its lifecycle is tested here, without a component
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { LocalSession, Logger, type WorldSave } from '@v12-engine/engine'
import type { ClientStop } from '#client/client/crash'
import type { GameClient } from '#client/client/GameClient'
import { type GameRunPlace, runGame } from '#client/client/run'
import { createUi } from '#client/client/ui'

const settled = (ms = 10) => new Promise((resolve) => setTimeout(resolve, ms))
const place = (): GameRunPlace => ({
	canvas: document.createElement('canvas'),
	overlay: document.createElement('canvas'),
	root: document.createElement('div')
})

afterEach(() => vi.restoreAllMocks())

/** What of a client a run uses: no engine, no WebGL. `preload` waits for `files` to be let go */
function standIn() {
	const listeners = new Set<(stop: ClientStop) => void>()
	const said: string[] = []
	let files!: () => void
	const client = {
		ui: createUi(),
		log: new Logger(),
		session: { registry: { game: 'melee' } },
		view: {},
		menu: { setScene: (scene: { name?: string }) => said.push(`scene ${scene.name}`) },
		preload: (_what: undefined, progress: (progress: { done: number; total: number }) => void) =>
			new Promise<void>((resolve) => {
				progress({ done: 1, total: 3 })
				files = resolve
			}),
		prepare: async () => void said.push('prepare'),
		start: () => void said.push('start'),
		dispose: () => void said.push('dispose'),
		onStop(listener: (stop: ClientStop) => void) {
			listeners.add(listener)
			return () => listeners.delete(listener)
		}
	}
	return {
		client: client as unknown as GameClient,
		said,
		letFilesIn: () => files(),
		stop: (stopped: ClientStop) => listeners.forEach((listener) => listener(stopped))
	}
}

describe('a game run', () => {
	it('loads, preloads, prepares and starts its client, telling its progress, then has it', async () => {
		const { client, said, letFilesIn } = standIn()
		const loaded = vi.fn()
		const asked: unknown[] = []
		const run = runGame({
			name: 'Melee',
			load: async (context) => (asked.push(context.client), client),
			restart: () => {},
			saves: { slot: 'melee', args: {}, name: () => 'Melee', open: () => {} },
			errorPolicy: 'end',
			onLoaded: loaded
		})
		run.start(place())
		await settled()
		// what the run asks of the client, given to it as it is made
		expect(asked).toEqual([{ saves: expect.objectContaining({ slot: 'melee' }), errorPolicy: 'end' }])
		expect(run.progress()).toEqual({ done: 1, total: 3 })
		expect(run.client()).toBeUndefined()
		letFilesIn()
		await settled()
		expect(said).toEqual(['scene Melee', 'prepare', 'start'])
		expect(run.client()).toBe(client)
		expect(loaded).toHaveBeenCalledWith(client)
		run.dispose()
		expect(said.at(-1)).toBe('dispose')
	})

	it('ended while it loads, takes its client away and starts nothing', async () => {
		const { client, said, letFilesIn } = standIn()
		const loaded = vi.fn()
		const run = runGame({ name: 'Melee', load: async () => client, restart: () => {}, onLoaded: loaded })
		run.start(place())
		await settled()
		run.dispose()
		letFilesIn()
		await settled()
		expect(said).toEqual(['scene Melee', 'dispose'])
		expect(loaded).not.toHaveBeenCalled()
		expect(run.client()).toBeUndefined()
	})

	it('a client made after it ended is disposed at once', async () => {
		const { client, said } = standIn()
		let made!: (client: GameClient) => void
		const run = runGame({ name: 'Melee', load: () => new Promise((resolve) => (made = resolve)), restart: () => {} })
		run.start(place())
		run.dispose()
		made(client)
		await settled()
		expect(said).toEqual(['dispose'])
	})

	it('could not be loaded: says why, as a report, and tells whoever asked', async () => {
		vi.spyOn(console, 'error').mockImplementation(() => {})
		const crashes: string[] = []
		const errors: unknown[] = []
		const restarted: (WorldSave | undefined)[] = []
		const run = runGame({
			name: 'Melee',
			load: () => Promise.reject(new Error('the map is not there')),
			restart: (from) => void restarted.push(from),
			back: { label: 'Back', run: () => {} },
			onCrash: (report) => void crashes.push(`${report.kind}: ${report.message}`),
			onError: (error) => void errors.push(error)
		})
		run.start(place())
		await settled()
		expect(run.failed()).toMatchObject({ kind: 'load', message: 'the map is not there', game: { name: 'Melee' } })
		expect(crashes).toEqual(['load: the map is not there'])
		expect(errors).toHaveLength(1)
		const actions = run.actions()
		expect(actions.back?.label).toBe('Back')
		actions.loadAgain()
		expect(restarted).toEqual([undefined])
		expect(await actions.lastSave()).toBeUndefined()
	})

	it('a lost device that came back loads the game again from where it stood; one that did not is a crash', async () => {
		const { client, letFilesIn, stop } = standIn()
		const restarted: (WorldSave | undefined)[] = []
		const crashes: string[] = []
		const run = runGame({
			name: 'Melee',
			load: async () => client,
			restart: (from) => void restarted.push(from),
			onCrash: (report) => void crashes.push(report.kind)
		})
		run.start(place())
		await settled()
		letFilesIn()
		await settled()
		const save = { format: 1 } as unknown as WorldSave
		const report = { kind: 'device' as const, message: 'lost', game: { name: 'Melee' }, logs: [], time: 0 }
		stop({ report, save, restored: true })
		expect(restarted).toEqual([save])
		expect(crashes).toEqual([])
		stop({ report, save })
		expect(crashes).toEqual(['device'])
		run.dispose()
	})

	it('is started once', async () => {
		const load = vi.fn(() => new Promise<GameClient>(() => {}))
		const run = runGame({ name: 'Melee', load, restart: () => {} })
		run.start(place())
		run.start(place())
		expect(load).toHaveBeenCalledOnce()
		run.dispose()
	})
	/** A stand-in whose session is a local game at `tick`: what the run waits on for a game's opening */
	function localStandIn(tick: number) {
		const made = standIn()
		const world = { tick }
		const session = Object.assign(Object.create(LocalSession.prototype), { registry: { game: 'melee' }, speed: 1 })
		Object.defineProperty(session, 'world', { value: world })
		const cinematics: { current: object | null; shown: boolean } = { current: null, shown: false }
		Object.assign(made.client, { session, cinematics, hush: (on: boolean) => void made.said.push(on ? 'hush' : 'heard') })
		return { ...made, world, cinematics }
	}

	it('keeps the loading screen up until the cinematic the rules open with has drawn, with nothing heard', async () => {
		const made = localStandIn(0)
		const run = runGame({ name: 'Mission', load: async () => made.client, restart: () => {} })
		run.start(place())
		await settled()
		made.letFilesIn()
		await settled(60)
		// started, quiet, and not handed over: its rules have not said what they open with
		expect(made.said).toEqual(['scene Mission', 'prepare', 'start', 'hush'])
		expect(run.client()).toBeUndefined()
		made.world.tick = 2
		made.cinematics.current = {}
		await settled(300)
		// it plays, and has not shown anything of its own yet: the map still lies under its bars
		expect(run.client()).toBeUndefined()
		made.cinematics.shown = true
		await settled(400)
		expect(made.said.at(-1)).toBe('heard')
		expect(run.client()).toBe(made.client)
		run.dispose()
	})

	it('does not wait for a cinematic its scene began before the game started, though it never takes the camera', async () => {
		const made = localStandIn(0)
		// (a menu's backdrop: its cinematic holds the game for good and cuts nowhere)
		made.cinematics.current = {}
		Object.assign(made.client.session, { speed: 0 })
		const run = runGame({ name: 'Backdrop', load: async () => made.client, restart: () => {} })
		run.start(place())
		await settled()
		made.letFilesIn()
		await settled(300)
		expect(made.cinematics.shown).toBe(false)
		expect(run.client()).toBe(made.client)
		run.dispose()
	})

	it('waits for one that says it gets ready until it begins, its scene’s own too', async () => {
		const made = localStandIn(0)
		const cut = { preparing: true }
		made.cinematics.current = { cut }
		Object.assign(made.client.session, { speed: 0 })
		const run = runGame({ name: 'Title', load: async () => made.client, restart: () => {} })
		run.start(place())
		await settled()
		made.letFilesIn()
		await settled(400)
		expect(run.client()).toBeUndefined()
		expect(made.said.at(-1)).toBe('hush')
		cut.preparing = false
		await settled(200)
		expect(made.said.at(-1)).toBe('heard')
		expect(run.client()).toBe(made.client)
		run.dispose()
	})

	it('a game that opens with no cinematic is handed over after its first ticks', async () => {
		const made = localStandIn(0)
		const run = runGame({ name: 'Mission', load: async () => made.client, restart: () => {} })
		run.start(place())
		await settled()
		made.letFilesIn()
		await settled(60)
		expect(run.client()).toBeUndefined()
		made.world.tick = 4
		await settled(250)
		expect(run.client()).toBe(made.client)
		run.dispose()
	})

	it('a save loaded in the middle is handed over at once: its opening is long over', async () => {
		const made = localStandIn(300)
		const run = runGame({ name: 'Mission', load: async () => made.client, restart: () => {} })
		run.start(place())
		await settled()
		made.letFilesIn()
		await settled()
		expect(made.said).toEqual(['scene Mission', 'prepare', 'start'])
		expect(run.client()).toBe(made.client)
		run.dispose()
	})
})
