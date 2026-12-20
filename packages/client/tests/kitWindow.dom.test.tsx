/**
 * The kit's window over a long list (master plan FB3): a page drawn at first, a page more as the end comes into view,
 * from the top again as the items change, and up to a given item for one revealed deep in the list
 */
import { createSignal, For } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { createWindow, render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

describe('a window over a long list', () => {
	it('draws a page of thousands, more on asking, from the top again as the list changes, and up to an item', () => {
		const [items, setItems] = createSignal(Array.from({ length: 3000 }, (_, i) => `item ${i}`))
		let window!: ReturnType<typeof createWindow<string>>
		const host = document.createElement('div')
		document.body.append(host)
		undo.push(
			render(
				host,
				() => {
					window = createWindow(items, { page: 120 })
					return (
						<div>
							<For each={window.shown()}>{(item) => <p>{item}</p>}</For>
							<i ref={window.sentinel} />
						</div>
					)
				},
				{}
			)
		)
		const drawn = () => host.querySelectorAll('p').length
		expect(drawn()).toBe(120)
		expect(window.left()).toBe(2880)
		window.more()
		expect(drawn()).toBe(240)
		window.upTo(1000)
		expect(drawn()).toBe(1120)
		expect(host.querySelectorAll('p')[1000].textContent).toBe('item 1000')
		// the list changed: from the top
		setItems((was) => was.slice(0, 500))
		expect(drawn()).toBe(120)
		expect(window.left()).toBe(380)
		// a short list is drawn whole
		setItems(['a', 'b'])
		expect(drawn()).toBe(2)
		expect(window.left()).toBe(0)
	})
})
