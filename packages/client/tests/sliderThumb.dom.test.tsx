/**
 * The kit's slider (ED11): its thumb is there when it was made while its panel was shut, where nothing is laid out and
 * Ark never measured it
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render, Slider } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** A slider drawn into a panel that is not shown (so nothing of it has a size) */
function inShutPanel(ark?: object): HTMLElement {
	const panel = document.createElement('div')
	panel.style.display = 'none'
	document.body.append(panel)
	undo.push(render(panel, (() => <Slider value={3} min={0} max={10} ark={ark} />) as never, {}))
	return panel.querySelector('[data-part=thumb]') as HTMLElement
}

describe('the kit’s slider', () => {
	it('has its thumb shown, though nothing measured it', () => {
		const thumb = inShutPanel()
		expect(thumb).not.toBeNull()
		expect(thumb.style.visibility).toBe('visible')
	})

	it('lets a game say a thumb size of its own', () => {
		const thumb = inShutPanel({ thumbSize: { width: 20, height: 20 } })
		expect((thumb.closest('[data-part=root]') as HTMLElement).style.getPropertyValue('--slider-thumb-width')).toBe('20px')
	})
})
