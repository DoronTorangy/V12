/**
 * What the HUD shows of what the rules tell the player (campaign plan CP5): an objective that says more, opened under
 * itself; the timers shown, counted down; a hint, its own kind, gone where the player turned hints off
 */
import { describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import { createUi } from '#client/client/ui'
import type { HudClient } from '#client/client/hudClient'
import { Objectives, Timers } from '#client/ui/hud/Objectives.tsx'

const show = (component: (props: { client: HudClient }) => unknown, client: HudClient) => {
	const element = document.createElement('div')
	document.body.append(element)
	const dispose = render(() => component({ client }) as never, element)
	return { element, dispose }
}

describe('what the rules tell the player, on the HUD', () => {
	it('opens an objective that says more under itself, and only that one', () => {
		const ui = createUi()
		ui.setObjectives([
			{ id: 'hold', text: 'Hold the fort', required: true, status: 'open', detail: 'Five waves come at night.\nThe gate must stand.' },
			{ id: 'find', text: 'Find the caravan', required: false, status: 'open' }
		])
		const { element, dispose } = show(Objectives, { ui } as unknown as HudClient)
		expect(element.querySelector('[data-objective-detail]')).toBeNull()
		expect(element.querySelector('[data-objective-open="find"]')).toBeNull()
		;(element.querySelector('[data-objective-open="hold"]') as HTMLElement).click()
		expect(element.querySelector('[data-objective-detail]')?.textContent).toBe('Five waves come at night.\nThe gate must stand.')
		;(element.querySelector('[data-objective-open="hold"]') as HTMLElement).click()
		expect(element.querySelector('[data-objective-detail]')).toBeNull()
		dispose()
		ui.dispose()
	})

	it('counts down the timers shown, the last ten seconds marked', () => {
		const ui = createUi()
		ui.setTimers([
			{ id: 1, label: 'The wave comes', seconds: 75 },
			{ id: 2, label: 'Reinforcements', seconds: 9 }
		])
		const { element, dispose } = show(Timers, { ui } as unknown as HudClient)
		const rows = [...element.querySelectorAll('[data-timer]')].map((row) => row.textContent)
		expect(rows).toEqual(['The wave comes1:15', 'Reinforcements0:09'])
		expect(element.querySelector('[data-timer="2"] .text-danger')).not.toBeNull()
		ui.setTimers([])
		expect(element.querySelector('[data-timers]')).toBeNull()
		dispose()
		ui.dispose()
	})

	it('shows a hint as its own kind, and none where hints are turned off', () => {
		const ui = createUi()
		ui.pushMessage('Build a farm for more food', 'hint', 8)
		expect(ui.messages()).toMatchObject([{ text: 'Build a farm for more food', kind: 'hint', seconds: 8 }])
		ui.setHints(false)
		ui.pushMessage('Train a footman', 'hint')
		ui.pushMessage('Not enough gold')
		expect(ui.messages().map((message) => message.text)).toEqual(['Build a farm for more food', 'Not enough gold'])
		expect(ui.hints()).toBe(false)
		ui.dispose()
	})
})
