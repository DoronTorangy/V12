/**
 * Editing several things at once (S27): the kit's slider shows that several things differ (`mixed`), its thumb faded
 * where the first one is and its number saying so, and is a slider like any once it is moved
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createSignal } from 'solid-js'
import { render, Slider } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

describe('a slider of things that differ', () => {
	it('says mixed while they do, and shows the value once they do not', () => {
		const host = document.createElement('div')
		document.body.append(host)
		const [mixed, setMixed] = createSignal(true)
		undo.push(
			render(host, Slider, {
				min: 0,
				max: 10,
				value: 4,
				get mixed() {
					return mixed()
				}
			})
		)
		const root = host.querySelector('[data-scope=slider][data-part=root]')!
		expect(root.hasAttribute('data-mixed')).toBe(true)
		expect(host.textContent).toContain('mixed')
		setMixed(false)
		expect(root.hasAttribute('data-mixed')).toBe(false)
		expect(host.textContent).toContain('4')
		expect(host.textContent).not.toContain('mixed')
	})
})
