/**
 * Screens as a controller and a view (S46), on a page: the client's view of a screen draws its controller, and a
 * game's own view in its place is given the same controller, so that it writes how the screen looks and nothing of
 * what it does
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { pageRuntime } from '#client/client/runtime'
import { createSignal, type JSX } from 'solid-js'
import { render as solidRender } from 'solid-js/web'
import { createGame, type Rules } from '@v12-engine/engine'
import {
	createScenes,
	defineCampaign,
	replaysScene,
	ReplayBar,
	ReplaysScreen,
	SavesWindow,
	SharePanel,
	sharePanel,
	WatchWaiting
} from '@v12-engine/client/app'
import { createWatching, type GameShare, type ReplayPlayback, type ReplaysController, type SavesController } from '@v12-engine/client'
import type { GameClient } from '#client/client/GameClient'
import type { GameClientApi } from '#client/client/clientApi'
import type { ReplaySummary } from '#client/client/replays'
import type { SavedGameSummary } from '#client/client/saves'
import { createOverlays, Mounted, OverlayPlaceContext, render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** How a scene is given to draw a component: in a root of its own, as the app's own tree is not there */
const drawn = (element: HTMLElement, component: () => JSX.Element) => solidRender(component, element)

function place(): HTMLElement {
	const element = document.createElement('div')
	document.body.append(element)
	return element
}

/** What the screens asked the player before doing it (a delete): answered yes */
const confirmed: string[] = []
afterEach(() => (confirmed.length = 0))

function show(draw: () => unknown): HTMLElement {
	const into = place()
	const overlays = {
		...createOverlays(),
		confirm: async (options: { title: string }) => {
			confirmed.push(options.title)
			return true
		}
	}
	undo.push(render(into, () => <OverlayPlaceContext.Provider value={{ overlays }}>{(draw as () => never)()}</OverlayPlaceContext.Provider>, {}))
	return into
}

/** A button by its words, or by its name where it shows a picture */
const button = (within: Element, label: string) =>
	[...within.querySelectorAll('button')].find((each) => each.textContent?.trim() === label || each.getAttribute('aria-label') === label)!

/** A controller of replays that keeps a list in the test, and says what was asked of it */
function replays(kept: ReplaySummary[]) {
	const [list, setList] = createSignal(kept)
	const [said, setSaid] = createSignal('')
	const asked: string[] = []
	const controller: ReplaysController = {
		list,
		said,
		refresh: async () => void asked.push('refresh'),
		watch: (id) => void asked.push(`watch ${id}`),
		open: async () => void setSaid('That file is not a replay'),
		download: async (id) => void asked.push(`download ${id}`),
		remove: async (id) => {
			asked.push(`remove ${id}`)
			setList(list().filter((replay) => replay.id !== id))
		}
	}
	return { controller, asked }
}

const kept: ReplaySummary[] = [
	{ id: 'a1', name: 'Melee', game: 'melee', at: 1_700_000_000_000, seconds: 247, size: 20_480 },
	{ id: 'b2', name: 'Tower defense', game: 'td', at: 1_700_000_100_000, seconds: 65, size: 1024 }
] as ReplaySummary[]

describe('the replays', () => {
	it('are listed by the client’s screen, which asks its controller for everything it does', async () => {
		const { controller, asked } = replays(kept)
		let left = 0
		const page = show(() => <ReplaysScreen replays={controller} leave={() => left++} />)
		expect(asked).toEqual(['refresh'])
		const rows = [...page.querySelectorAll<HTMLElement>('[data-replay]')]
		expect(rows.map((row) => row.dataset.replay)).toEqual(['a1', 'b2'])
		expect(rows[0].textContent).toContain('4:07')
		button(rows[0], 'Watch').click()
		button(rows[1], 'Delete').click()
		// asked first (RV90), then deleted
		await new Promise((resolve) => setTimeout(resolve))
		expect(confirmed).toEqual([`Delete ${kept[1].name}?`])
		expect(asked.slice(1)).toEqual(['watch a1', 'remove b2'])
		// what the controller knows changed, and the screen with it
		expect(page.querySelectorAll('[data-replay]')).toHaveLength(1)
		button(page, 'Back').click()
		expect(left).toBe(1)
	})

	it('are drawn by a game’s own screen in its place, given the same controller', () => {
		const went: unknown[] = []
		const scene = replaysScene({
			component: (props) => (
				<ul data-mine='replays'>
					<li>
						<button onClick={() => props.replays.watch('a1')}>Watch the first</button>
					</li>
					<li>
						<button onClick={() => props.leave()}>Out</button>
					</li>
				</ul>
			)
		})
		const page = place()
		undo.push(
			scene.open(page, { args: {}, goTo: (...to: unknown[]) => void went.push(to), scenes: createScenes(), runtime: pageRuntime, render: drawn, hold: () => () => {} })
		)
		const mine = page.querySelector('[data-mine="replays"]')!
		button(mine, 'Watch the first').click()
		button(mine, 'Out').click()
		// the controller did the work: the scene that plays one, with which, and the way out
		expect(went).toEqual([[{ id: 'replay' }, { id: 'a1' }], []])
	})

	it('one played has a bar that follows what plays it', () => {
		const [playing, setPlaying] = createSignal(true)
		const [speed, setSpeed] = createSignal(1)
		const [seconds, setSeconds] = createSignal(10)
		let disposed = 0
		const [apart, setApart] = createSignal<number | null>(null)
		const [catchingUp, setCatchingUp] = createSignal<number | null>(null)
		const playback: ReplayPlayback = {
			length: 30,
			speeds: [1, 2],
			playing,
			speed,
			seconds,
			toggle: () => setPlaying(!playing()),
			setSpeed,
			seek: setSeconds,
			step: () => (setPlaying(false), setSeconds(seconds() + 1 / 30)),
			apart,
			catchingUp,
			dispose: () => void disposed++
		}
		const page = show(() => <ReplayBar playback={playback} />)
		expect(page.textContent).toContain('0:10 / 0:30')
		button(page, '⏸').click()
		expect(playing()).toBe(false)
		expect(button(page, '▶')).toBeDefined()
		button(page, '2×').click()
		expect(button(page, '2×').className).toContain('border-accent')
		setSeconds(20)
		expect(page.textContent).toContain('0:20 / 0:30')
		expect(page.querySelector('[role="slider"]')!.getAttribute('aria-valuenow')).toBe('20')
		// a tick on, held (OH6), and where it came apart from the game recorded, when it does
		page.querySelector<HTMLButtonElement>('[data-replay-step]')!.click()
		expect(playing()).toBe(false)
		expect(page.querySelector('[data-replay-apart]')).toBeNull()
		setApart(14)
		expect(page.querySelector('[data-replay-apart]')!.textContent).toContain('0:14')
		// catching up to a moment far off (RV76): a bar of how far it has come
		expect(page.querySelector('[data-replay-catching-up]')).toBeNull()
		setCatchingUp(0.4)
		const bar = page.querySelector('[data-replay-catching-up] [role="progressbar"]')!
		expect(bar.getAttribute('aria-valuenow')).toBe('0.4')
		expect(bar.textContent).toBe('Catching up')
		undo.pop()!()
		expect(disposed).toBe(1)
	})
})

describe('the saves', () => {
	function saves(listed: SavedGameSummary[]) {
		const [list, setList] = createSignal(listed)
		const [said, setSaid] = createSignal('')
		const asked: string[] = []
		const controller: SavesController = {
			list,
			said,
			canSave: () => true,
			defaultName: () => 'The crossing, 4:07',
			problem: (saved) => (saved.problem ? 'Saved by a newer version of the game' : undefined),
			refresh: async () => void asked.push('refresh'),
			save: async (name) => {
				asked.push(`save ${name}`)
				setSaid(`Saved: ${name || 'The crossing, 4:07'}`)
				return undefined
			},
			load: async (id) => void asked.push(`load ${id}`),
			remove: async (id) => {
				asked.push(`remove ${id}`)
				setList(list().filter((saved) => saved.id !== id))
			}
		}
		return { controller, asked }
	}
	const listed = [
		{ id: 's1', name: 'Before the bridge', scene: 'road-mission', args: {}, at: 1, seconds: 125 },
		{ id: 's2', name: 'From the future', scene: 'road-mission', args: {}, at: 2, seconds: 30, problem: { reason: 'newer', message: 'format 9' } }
	] as SavedGameSummary[]

	it('have a window on the HUD that draws their controller: saving, loading, and why one is not loaded', async () => {
		const { controller, asked } = saves(listed)
		const page = show(() => <SavesWindow saves={controller} />)
		expect(document.querySelector('[role="dialog"][aria-label="Saves"]')).toBeNull()
		button(page, 'Saves').click()
		await new Promise((resolve) => setTimeout(resolve))
		expect(asked).toEqual(['refresh'])
		// the kit's popover (RV65): over everything, in the page's body
		const window = document.querySelector<HTMLElement>('[role="dialog"][aria-label="Saves"]')!
		const rows = [...window.querySelectorAll<HTMLElement>('[data-save]')]
		expect(rows.map((row) => row.dataset.save)).toEqual(['s1', 's2'])
		expect(rows[1].dataset.refused).toBe('')
		expect(rows[1].textContent).toContain('Saved by a newer version of the game')
		expect(button(rows[1], 'Load').disabled).toBe(true)
		expect(window.querySelector<HTMLInputElement>('input')!.placeholder).toBe('The crossing, 4:07')
		button(rows[0], 'Load').click()
		button(window, 'Save').click()
		expect(asked.slice(1)).toEqual(['load s1', 'save '])
		expect(window.textContent).toContain('Saved: The crossing, 4:07')
	})

	it('are the client’s, for a part of the game’s own in the window’s place', () => {
		// a game that puts its own in the place of the HUD's part reads the same controller, off the client
		const { controller } = saves(listed)
		const client = { saves: controller } as GameClientApi
		expect(client.saves!.list().map((saved) => saved.name)).toEqual(['Before the bridge', 'From the future'])
	})
})

describe('a game shared, and one watched', () => {
	function sharing() {
		const [watchers, setWatchers] = createSignal<number | undefined>(undefined)
		const [note, setNote] = createSignal('')
		const share = {
			name: 'The Long Road',
			relay: 'ws://localhost:8788',
			watchers,
			note,
			start: async () => void setWatchers(0),
			stop: () => setWatchers(undefined)
		} as GameShare
		return { share, setWatchers, setNote }
	}

	it('has a panel that says how many watch, and starts and stops it', () => {
		const { share, setWatchers, setNote } = sharing()
		const page = show(() => <SharePanel share={share} />)
		setNote('Connecting…')
		expect(page.textContent).toContain('Connecting…')
		button(page, 'Let others watch').click()
		expect(page.textContent).toContain('Shared: 0 watching')
		setWatchers(1)
		expect(page.textContent).toContain('Shared: 1 watching')
		button(page, 'Stop sharing').click()
		expect(button(page, 'Let others watch')).toBeDefined()
	})

	it('has the game’s own panel in its place, given the sharing', () => {
		const { share, setWatchers } = sharing()
		const element = place()
		const panel = sharePanel(share, {
			mount(into, props) {
				into.textContent = `mine: ${props.share.name}, ${props.share.watchers() ?? 'not shared'}`
			}
		})
		undo.push(panel.mount!(element, {} as GameClient))
		expect(element.textContent).toBe('mine: The Long Road, not shared')
		setWatchers(3)
		// an element drawn once shows what was so then: what changes after is the game's to follow (`watch`, S47)
		expect(share.watchers()).toBe(3)
	})

	it('says what a page that watches waits for', () => {
		const watching = createWatching('The Long Road')
		const page = show(() => <WatchWaiting watching={watching} />)
		expect(page.textContent).toContain('The Long Road')
		watching.say('Waiting for the game to be shared')
		expect(page.textContent).toContain('Waiting for the game to be shared')
	})
})

describe('a campaign’s menu', () => {
	it('is the client’s, on the campaign’s controller: the mission to go on with, and the ones locked', async () => {
		const game = { id: 'road', name: 'The Long Road', units: [] } as Rules
		const went: unknown[] = []
		const scenes = defineCampaign({
			id: 'road',
			name: 'The Long Road',
			game: createGame(game).view({ units: { looks: {} } }),
			missions: [
				{ id: 'crossing', name: 'The crossing', map: () => ({}) as never },
				{ id: 'homecoming', name: 'Homecoming', map: () => ({}) as never }
			],
			store: { load: () => undefined, save: () => {}, clear: () => {} },
			menu: { title: 'Onward' }
		})
		// mounted as the app mounts a scene of its own: inside its place, with its overlays
		const page = show(() => (
			<Mounted
				mount={(element) =>
					scenes.menu.open(element, {
						args: {},
						goTo: (...to: unknown[]) => void went.push(to),
						scenes: createScenes(),
						runtime: pageRuntime,
						render: drawn,
						hold: () => () => {}
					})
				}
			/>
		))
		// the client's menu is fetched as it is first shown
		const menu = await vi.waitFor(() => {
			const shown = page.querySelector('[data-scene="campaign"]')
			if (!shown) throw new Error('the menu is not there yet')
			return shown
		})
		expect(menu.querySelector('h1')!.textContent).toBe('Onward')
		expect(menu.textContent).toContain('Begin with')
		const homecoming = button(menu, 'Homecoming')
		expect(homecoming.disabled).toBe(true)
		button(menu, 'The crossing').click()
		expect(went).toEqual([[expect.objectContaining({ id: 'road-mission' }), { mission: 'crossing' }]])
	})
})
