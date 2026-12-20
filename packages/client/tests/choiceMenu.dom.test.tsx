/**
 * The choice menu (cinematic plan C3), on a page: the question, the answers with their keys, a click picking one, a bar
 * of the time left on a timed choice; a menu of the game's own in its place (`GameView.cinematics.choice.component`)
 */
import { afterEach, describe, expect, it } from 'vitest'
import type { ChoiceProps } from '#client/client/cinematics/choice'
import { testHudClient } from '#client/api/testing'
import { Choice } from '#client/ui/hud/Choice.tsx'
import { render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function standIn(view: Record<string, unknown> = {}) {
	const client = testHudClient({ view })
	const ui = client.ui
	const picked: string[] = []
	const element = document.createElement('div')
	document.body.append(element)
	undo.push(render(element, () => <Choice client={client} />, {}))
	const ask = (seconds?: number) =>
		ui.setChoice({
			name: 'answer',
			question: 'The giant waits.',
			options: [
				{ id: 'fight', label: 'Fight', key: '1' },
				{ id: 'pay', label: 'Pay him', key: '2' }
			],
			...(seconds && { seconds }),
			since: performance.now(),
			pick: (id) => void picked.push(id)
		})
	return { ui, element, picked, ask }
}

describe('the choice menu', () => {
	it('shows the question and the answers with their keys; a click picks', () => {
		const { element, picked, ask } = standIn()
		ask()
		const menu = element.querySelector<HTMLElement>('[data-choice="answer"]')!
		expect(menu.textContent).toContain('The giant waits.')
		expect([...menu.querySelectorAll('[data-answer]')].map((answer) => answer.textContent)).toEqual(['1Fight', '2Pay him'])
		expect(menu.querySelector('[data-choice-time]')).toBeNull()
		menu.querySelector<HTMLButtonElement>('[data-answer="pay"]')!.click()
		expect(picked).toEqual(['pay'])
	})

	it('has a bar of the time left on a timed choice, and is gone with the choice', () => {
		const { ui, element, ask } = standIn()
		ask(3)
		expect(element.querySelector('[data-choice-time]')).not.toBeNull()
		ui.setChoice(null)
		expect(element.querySelector('[data-choice]')).toBeNull()
	})

	it('is the game’s own where its look gives one', () => {
		const Own = (props: ChoiceProps) => (
			<div data-own-choice>
				{props.menu.options.map((option) => (
					<button onClick={() => props.pick(option.id)}>{option.label}</button>
				))}
			</div>
		)
		const { element, picked, ask } = standIn({ cinematics: { choice: { component: Own } } })
		ask()
		expect(element.querySelector('[data-choice]')).toBeNull()
		element.querySelector<HTMLButtonElement>('[data-own-choice] button')!.click()
		expect(picked).toEqual(['fight'])
	})
})
