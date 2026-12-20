/**
 * The HUD's parts as one list (design review U5): the client's own at their places and orders, the game's added among
 * them by order, one of the client's moved, shown only `when` the game says, or drawn by the game around the client's;
 * parts added while the game runs and taken away again; a part hidden
 */
import { createRoot } from 'solid-js'
import { render } from 'solid-js/web'
import { afterEach, describe, expect, it } from 'vitest'
import { testHudClient } from '#client/api/testing'
import type { HudConsole, HudWidgetDef } from '#client/client/view'
import { clientWidgets, drawnWidgets, HudWidgets, WidgetsAt } from '#client/ui/hud/widgets.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
})

/** The parts as they are drawn, at a place, by id and order */
function drawnAt(parts: HudWidgetDef[], place: string, console?: HudConsole) {
	const client = testHudClient({ view: { hud: { widgets: parts, console } } })
	return createRoot((dispose) => {
		undo.push(dispose)
		const drawn = drawnWidgets(client, clientWidgets())
		return drawn()
			.filter((part) => part.place === place)
			.sort((a, b) => a.order - b.order)
			.map((part) => part.id)
	})
}

describe('the HUD’s parts', () => {
	it('are the client’s at their places, the game’s among them by order, after them without one', () => {
		expect(drawnAt([], 'top-bar-right', 'corners')).toEqual(['resources', 'perf', 'allies', 'chatButton', 'sound', 'settingsButton'])
		const mana: HudWidgetDef = { id: 'td.mana', place: 'top-bar-right', order: 15, component: () => <b>mana</b> }
		const waves: HudWidgetDef = { id: 'td.waves', place: 'top-bar-right', component: () => <b>waves</b> }
		expect(drawnAt([mana, waves], 'top-bar-right', 'corners')).toEqual([
			'resources',
			'td.mana',
			'perf',
			'allies',
			'chatButton',
			'sound',
			'settingsButton',
			'td.waves'
		])
	})

	it('change one of the client’s by its id: another place and order, the rest as the client has it', () => {
		const moved = drawnAt([{ id: 'clock', place: 'top-bar-left', order: 5 }], 'top-bar-left', 'corners')
		expect(moved).toEqual(['clock', 'menuButton', 'objectivesButton', 'logButton', 'title'])
		expect(drawnAt([{ id: 'clock', place: 'top-bar-left', order: 5 }], 'top-bar-center', 'corners')).toEqual([])
	})

	it('put the menu’s button first on the left plaque where the console is centred (the default) too, unless the game says where', () => {
		expect(drawnAt([], 'top-bar-right')).toEqual(['resources', 'perf', 'allies', 'chatButton', 'sound', 'settingsButton'])
		expect(drawnAt([], 'top-bar-left')).toEqual(['menuButton', 'objectivesButton', 'logButton', 'title'])
		expect(drawnAt([], 'top-bar-center')).toEqual(['clock'])
		// the game's place for it holds either way
		expect(drawnAt([{ id: 'menuButton', place: 'top-bar-right', order: 70 }], 'top-bar-right')).toEqual([
			'resources',
			'perf',
			'allies',
			'chatButton',
			'sound',
			'settingsButton',
			'menuButton'
		])
	})

	it('draw what is at a place, the game’s own in an element of its own, as long as `when` says, and not while hidden', () => {
		const client = testHudClient({
			view: {
				hud: {
					widgets: [
						{ id: 'td.waves', place: 'top', section: false, component: (props) => <span data-mine>{props.widget}</span> },
						{
							id: 'td.boss',
							place: 'top',
							order: 1,
							section: false,
							when: () => false,
							mount: (element) => ((element.textContent = 'boss'), () => {})
						}
					]
				}
			}
		})
		const page = document.createElement('div')
		undo.push(
			render(
				() => (
					<HudWidgets client={client} parts={[]}>
						<WidgetsAt client={client} place='top' />
					</HudWidgets>
				),
				page
			)
		)
		expect(page.querySelector('[data-hud-part="td.waves"] [data-mine]')!.textContent).toBe('td.waves')
		expect(page.querySelector('[data-hud-part="td.boss"]')).toBeNull()
		// (a section is the layout's, which a client of the test's has not: see `client.layout`)
		// added while the game runs, after those of the view; taken away by what adding gave back
		const away = client.hud.widgets.add({
			id: 'td.score',
			place: 'top',
			section: false,
			mount: (element) => ((element.textContent = 'score'), () => {})
		})
		expect([...page.querySelectorAll('[data-hud-part]')].map((element) => element.getAttribute('data-hud-part'))).toEqual(['td.waves', 'td.score'])
		away()
		expect(page.querySelector('[data-hud-part="td.score"]')).toBeNull()
		// hidden, as `client.hud.hide` hides it
		client.ui.setHiddenParts(new Set(['td.waves']))
		expect(page.querySelector('[data-hud-part="td.waves"]')).toBeNull()
	})
})
