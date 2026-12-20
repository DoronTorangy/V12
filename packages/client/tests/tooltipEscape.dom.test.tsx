/**
 * A tooltip open closes on Escape and lets the key go on to what has the keyboard (CL10's `assets` spec: the pointer
 * left over a card, Escape on the grid closed the card's tooltip and kept the cards picked, as Ark's tooltip stopped it)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import { Tooltip } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

describe('a tooltip open', () => {
	it('closes on Escape, and what has the keyboard hears it', { timeout: 30_000 }, async () => {
		const page = document.createElement('div')
		document.body.append(page)
		const heard: string[] = []
		undo.push(
			render(
				() => (
					<div>
						<Tooltip content='Says something' ark={{ openDelay: 0 }}>
							<button type='button'>Over it</button>
						</Tooltip>
						<div tabindex='0' data-grid onKeyDown={(event) => heard.push(event.key)} />
					</div>
				),
				page
			)
		)
		const trigger = page.querySelector('[data-scope="tooltip"][data-part="trigger"]') as HTMLElement
		trigger.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerType: 'mouse' }))
		// asked until it is so, not once after a wait: a busy machine opens and closes it later
		const content = () => document.querySelector('[data-scope="tooltip"][data-part="content"]')
		await expect.poll(content, { timeout: 10_000 }).not.toBeNull()
		const grid = page.querySelector('[data-grid]') as HTMLElement
		grid.focus()
		grid.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
		expect(heard).toEqual(['Escape'])
		await expect.poll(content, { timeout: 10_000 }).toBeNull()
	})
})
