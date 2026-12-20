/**
 * Four ways for every piece of the interface (S45), on a page: each piece that had no way in for a game's own
 * component, or for an element of its own, takes both: a part of the HUD, what floats (a tooltip, a toast, a dialog, a
 * menu), the loading screen, the end of a game, a menu, a campaign's menu
 */
import { afterEach, describe, expect, it } from 'vitest'
import { pageRuntime } from '#client/client/runtime'
import { createGame, type Rules } from '@v12-engine/engine'
import { createScenes, defineCampaign, type MenuDef, menuScene, type Scene, startApp } from '@v12-engine/client/app'
import { testHudClient } from '#client/api/testing'
import type { GameClient } from '#client/client/GameClient'
import type { HudSession } from '#client/client/hudClient'
import type { OverlayLooks } from '#client/client/overlays'
import type { GameView } from '#client/client/view'
import { GameMount } from '#client/ui/GameMount.tsx'
import { runGame } from '#client/client/run'
import { WidgetFrame } from '#client/ui/hud/widget.tsx'
import { Outcome } from '#client/ui/hud/Outcome.tsx'
import { createOverlays, OverlayRoot, render } from '#client/ui/kit/index'
import { sceneRef } from '#client/app/types'
import type { JSX } from 'solid-js'
import { render as solidRender } from 'solid-js/web'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 1500
	for (;;) {
		const value = found()
		if (value) return value
		if (Date.now() > end) throw new Error('waited too long')
		await wait(5)
	}
}

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function place(): HTMLElement {
	const element = document.createElement('div')
	document.body.append(element)
	return element
}

function show(draw: () => unknown, into = place()): HTMLElement {
	undo.push(render(into, draw as never, {}))
	return into
}

/** What of a client a part of the HUD reads: its view, and its state */
function standIn(view: Partial<GameView>) {
	return testHudClient({ view, session: { registry: { game: 'melee' } } as HudSession })
}

describe('a part of the HUD', () => {
	it('is the client’s, left out, an element of the game’s, or a component of the game’s around the client’s', () => {
		const taken: string[] = []
		const client = standIn({
			hud: {
				hide: ['clock'],
				widgets: [
					// an element: any HTML, and what takes it away
					{
						id: 'minimap',
						mount: (element, given) => {
							element.textContent = `the game's minimap for ${given.session.registry.game}`
							return () => taken.push('minimap')
						}
					},
					// a component: given the client's own part, to wrap
					{
						id: 'card',
						component: (props) => (
							<section data-mine={props.widget}>
								<h2>Orders</h2>
								{props.children}
							</section>
						)
					},
					// or to stand for it, the client's left out
					{ id: 'dialog', component: () => <p data-mine='dialog'>…</p> }
				]
			}
		})
		const page = show(() => (
			<>
				<WidgetFrame client={client} name='clock' section={false}>
					<i data-stock='clock' />
				</WidgetFrame>
				<WidgetFrame client={client} name='minimap' section={false}>
					<i data-stock='minimap' />
				</WidgetFrame>
				<WidgetFrame client={client} name='card' section={false}>
					<i data-stock='card' />
				</WidgetFrame>
				<WidgetFrame client={client} name='dialog' section={false}>
					<i data-stock='dialog' />
				</WidgetFrame>
				<WidgetFrame client={client} name='chat' section={false}>
					<i data-stock='chat' />
				</WidgetFrame>
			</>
		))
		expect(page.querySelector('[data-stock="clock"]')).toBeNull()
		expect(page.querySelector('[data-hud-part="minimap"]')!.textContent).toBe("the game's minimap for melee")
		expect(page.querySelector('[data-stock="minimap"]')).toBeNull()
		expect(page.querySelector('[data-mine="card"] [data-stock="card"]')).not.toBeNull()
		expect(page.querySelector('[data-mine="dialog"]')).not.toBeNull()
		expect(page.querySelector('[data-stock="dialog"]')).toBeNull()
		expect(page.querySelector('[data-stock="chat"]')).not.toBeNull()
		// hidden and shown again while the game runs
		client.ui.setHiddenParts(new Set(['chat']))
		expect(page.querySelector('[data-stock="chat"]')).toBeNull()
		undo.pop()!()
		expect(taken).toEqual(['minimap'])
	})
})

describe('what floats', () => {
	it('has the game’s own box, as a component or an element, where and when the client shows it', async () => {
		const game = place()
		const overlays = createOverlays()
		const closed: string[] = []
		const own: OverlayLooks = {
			tooltip: { component: (props) => <b data-mine='tip'>{typeof props.tip.content === 'string' ? props.tip.content : ''}</b> },
			toast: {
				mount(element, { toast, close }) {
					element.dataset.mine = 'toast'
					element.textContent = `${toast.tone}: ${toast.message}`
					element.onclick = close
				}
			},
			dialog: {
				component: (props) => (
					<div data-mine='dialog'>
						{props.dialog.title}
						<button onClick={() => props.dialog.close('mine')}>Mine</button>
					</div>
				)
			},
			menu: {
				mount(element, { menu, close }) {
					element.dataset.mine = 'menu'
					for (const item of menu.items) {
						const line = document.createElement('button')
						line.textContent = item.label
						line.onclick = () => (item.run?.(), close())
						element.append(line)
					}
					return () => closed.push('menu')
				}
			}
		}
		undo.push(render(game, OverlayRoot, { overlays, mount: game, own }))

		// a tooltip
		const button = document.createElement('button')
		button.dataset.tip = 'Attack'
		button.dataset.tipDelay = '0'
		game.append(button)
		button.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }))
		const tip = await until(() => game.querySelector<HTMLElement>('[data-mine="tip"]'))
		expect(tip.textContent).toBe('Attack')
		// the box is the game's, in Ark's tooltip: the kit's look is not on it
		expect(tip.closest('[role="tooltip"]')!.className).not.toContain('bg-panel-deep')

		// a toast
		overlays.toast('Gold mine collapsed', { tone: 'danger', seconds: Infinity })
		const toast = await until(() => game.querySelector<HTMLElement>('[data-mine="toast"]'))
		expect(toast.textContent).toBe('danger: Gold mine collapsed')
		expect(toast.closest('[data-scope="toast"][data-part="root"]')).not.toBeNull()

		// a dialog: answered by the game's own button
		const answer = overlays.openDialog({ title: 'Leave?' })
		const dialog = await until(() => game.querySelector<HTMLElement>('[data-mine="dialog"]'))
		expect(dialog.closest('[role="dialog"]')!.getAttribute('aria-label')).toBe('Leave?')
		dialog.querySelector('button')!.click()
		expect(await answer).toBe('mine')

		// a menu
		const ran: string[] = []
		overlays.openMenu({ x: 10, y: 10 }, [{ label: 'Rename', run: () => ran.push('rename') }])
		const menu = await until(() => game.querySelector<HTMLElement>('[data-mine="menu"]'))
		menu.querySelector('button')!.click()
		await until(() => closed.length === 1)
		expect(ran).toEqual(['rename'])
		expect(overlays.menu()).toBeUndefined()
	})
})

describe('the screens of a game', () => {
	const never = () => new Promise<GameClient>(() => {})

	it('loading is the client’s with the game’s words, a component of the game’s, or an element of its own', async () => {
		const stock = show(() => <GameMount run={runGame({ name: 'Melee', load: never, restart: () => {} })} loading={{ text: 'Sharpening swords' }} />)
		expect(stock.querySelector('[data-loading]')!.textContent).toContain('Sharpening swords')
		const mine = show(() => (
			<GameMount
				run={runGame({ name: 'Melee', load: never, restart: () => {} })}
				loading={{ component: (props) => <p data-mine='loading'>{`${props.name}: ${props.progress().done} of ${props.progress().total}`}</p> }}
			/>
		))
		expect(mine.querySelector('[data-mine="loading"]')!.textContent).toBe('Melee: 0 of 0')
		const drawn = show(() => (
			<GameMount
				run={runGame({ name: 'Melee', load: never, restart: () => {} })}
				loading={{ mount: (element, progress) => ((element.textContent = `files: ${progress().total}`), () => {}) }}
			/>
		))
		expect(drawn.querySelector('[data-loading]')!.textContent).toBe('files: 0')
	})

	it('the end of a game is the client’s with the game’s words, a component of the game’s, or an element of its own', () => {
		const restarted: unknown[] = []
		const worded = standIn({
			hud: { outcome: { victory: 'The road held.' } }
		})
		const stock = show(() => <Outcome client={worded} restart={() => {}} />)
		expect(stock.textContent).toBe('')
		worded.ui.setOutcome('victory')
		expect(stock.textContent).toContain('Victory')
		expect(stock.textContent).toContain('The road held.')

		const own = standIn({
			hud: {
				outcome: {
					component: (props) => (
						<button data-mine='outcome' onClick={() => props.restart()}>
							{props.outcome}
						</button>
					)
				}
			}
		})
		own.ui.setOutcome('defeat')
		const mine = show(() => <Outcome client={own} restart={(from) => restarted.push(from)} />)
		const again = mine.querySelector<HTMLElement>('[data-mine="outcome"]')!
		expect(again.textContent).toBe('defeat')
		again.click()
		expect(restarted).toEqual([undefined])

		const drawing = standIn({
			hud: { outcome: { mount: (element, _client, outcome) => ((element.textContent = `it ended in ${outcome}`), () => {}) } }
		})
		drawing.ui.setOutcome('victory')
		const drawn = show(() => <Outcome client={drawing} restart={() => {}} />)
		expect(drawn.querySelector('[data-outcome="victory"]')!.textContent).toBe('it ended in victory')
	})
})

/** How a scene opened alone draws a component: in a root of its own, as there is no app's tree */
const drawnIn = (element: HTMLElement, component: () => JSX.Element) => solidRender(component, element)

describe('the screens of an app', () => {
	const menu = (own: Partial<MenuDef>) =>
		menuScene({
			id: 'menu',
			name: 'Menu',
			title: 'The Long Road',
			buttons: [{ label: 'Play', scene: sceneRef('game') }],
			...own
		})
	// what the menu's button goes to: every scene an app names is one of its own (`startApp` says so)
	const game: Scene = { id: 'game', name: 'Game', open: () => () => {} }

	it('a menu is the client’s with its title and buttons, a component of the game’s, or an element of its own', () => {
		const stock = place()
		undo.push(startApp({ target: stock, scenes: [menu({}), game], start: 'menu' }).dispose)
		expect(stock.querySelector('[data-scene="menu"] h1')!.textContent).toBe('The Long Road')
		expect(stock.querySelector('[data-scene="menu"] button')!.textContent).toBe('Play')

		const mine = place()
		undo.push(
			startApp({
				target: mine,
				scenes: [menu({ component: (props) => <nav data-mine='menu'>{props.scene.buttons.map((button) => button.label).join(', ')}</nav> }), game],
				start: 'menu'
			}).dispose
		)
		expect(mine.querySelector('[data-mine="menu"]')!.textContent).toBe('Play')

		const drawn = place()
		const taken: string[] = []
		const app = startApp({
			target: drawn,
			scenes: [menu({ mount: (element, { scene }) => ((element.textContent = `drawn: ${scene.title}`), () => taken.push('menu')) }), game],
			start: 'menu'
		})
		expect(drawn.querySelector('[data-scene="menu"]')!.textContent).toBe('drawn: The Long Road')
		app.dispose()
		expect(taken).toEqual(['menu'])
	})

	it('a campaign’s menu is the client’s, a component of the game’s, or an element of its own, each given what it shows and does', () => {
		const game = { id: 'road', name: 'The Long Road', units: [] } as Rules
		const missions = [{ id: 'crossing', name: 'The crossing', map: () => ({}) as never }]
		const store = { load: () => undefined, save: () => {}, clear: () => {} }
		const campaign = (menu: Parameters<typeof defineCampaign>[0]['menu']) =>
			defineCampaign({
				id: 'road',
				name: 'The Long Road',
				game: createGame(game).view({ units: { looks: {} } }),
				missions: missions as never,
				store,
				menu
			})
		const went: unknown[] = []
		const goTo = (...to: unknown[]) => void went.push(to)

		const mine = place()
		undo.push(
			campaign({
				title: 'Onward',
				component: (props) => (
					<button data-mine='campaign' onClick={() => props.campaign.play(props.campaign.missions[0].id)}>
						{`${props.title}: ${props.campaign.missions.length} mission`}
					</button>
				)
			}).menu.open(mine, { args: {}, goTo, scenes: createScenes(), runtime: pageRuntime, render: drawnIn, hold: () => () => {} })
		)
		const play = mine.querySelector<HTMLElement>('[data-mine="campaign"]')!
		expect(play.textContent).toBe('Onward: 1 mission')
		play.click()
		expect(went).toEqual([[expect.objectContaining({ id: 'road-mission' }), { mission: 'crossing' }]])

		const drawn = place()
		undo.push(
			campaign({
				mount: (element, props) => void (element.textContent = `drawn: ${props.campaign.name}, at ${props.campaign.progress().at}`)
			}).menu.open(drawn, {
				args: {},
				goTo,
				scenes: createScenes(),
				runtime: pageRuntime,
				render: drawnIn,
				hold: () => () => {}
			})
		)
		expect(drawn.textContent).toBe('drawn: The Long Road, at crossing')
	})

	it('a campaign’s briefing and debrief are the client’s, a component of the game’s, or an element of its own, given what they show and do', async () => {
		const game = { id: 'road', name: 'The Long Road', units: [] } as Rules
		const missions = [
			{
				id: 'crossing',
				name: 'The crossing',
				map: () => ({}) as never,
				briefing: { text: 'Over the river.', objectives: ['Cross'] },
				debrief: { text: 'Crossed.' }
			}
		]
		const store = { load: () => undefined, save: () => {}, clear: () => {} }
		const campaign = (screens: Parameters<typeof defineCampaign>[0]['screens']) =>
			defineCampaign({ id: 'road', name: 'The Long Road', game: createGame(game).view({ units: { looks: {} } }), missions: missions as never, store, screens })
		const went: unknown[] = []
		const goTo = (...to: unknown[]) => void went.push(to)
		const open = (scene: Scene, args: object) => {
			const element = place()
			undo.push(scene.open(element, { args, goTo, scenes: createScenes(), runtime: pageRuntime, render: drawnIn, hold: () => () => {} } as never) as () => void)
			return element
		}

		// the client's own, with the mission's words (fetched as it is first drawn)
		const stock = open(campaign(undefined).briefing as Scene, { mission: 'crossing' })
		await until(() => stock.textContent?.includes('Over the river.'))

		// a component of the game's, given the words, the objectives and what Begin does
		const mine = open(
			campaign({
				briefing: {
					component: (props) => (
						<button data-mine='briefing' onClick={props.begin}>
							{`${props.mission}: ${props.text} ${props.objectives?.join()}`}
						</button>
					)
				}
			}).briefing as Scene,
			{ mission: 'crossing' }
		)
		const begin = mine.querySelector<HTMLElement>('[data-mine="briefing"]')!
		expect(begin.textContent).toBe('The crossing: Over the river. Cross')
		begin.click()
		expect(went).toEqual([[expect.objectContaining({ id: 'road-mission' }), { mission: 'crossing' }]])

		// an element of its own for the debrief, given its words, its time and the way on
		const drawn = open(
			campaign({ debrief: { mount: (element, props) => void (element.textContent = `drawn: ${props.text} in ${props.seconds} s`) } })
				.debrief as Scene,
			{ mission: 'crossing', seconds: 95 }
		)
		expect(drawn.textContent).toBe('drawn: Crossed. in 95 s')
	})
})
