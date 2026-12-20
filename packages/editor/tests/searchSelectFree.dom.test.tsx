/**
 * The kit's search select, free (`free`): what is typed may be picked as it is, a line of its own first while it is no
 * option's value (an effect named as the code will have it)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { render, SearchSelect } from '@v12-engine/client/kit'

const disposers: (() => void)[] = []
afterEach(() => {
	disposers.splice(0).forEach((dispose) => dispose())
	document.body.innerHTML = ''
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

async function typed(words: string, free?: string): Promise<{ lines: string[] }> {
	const root = document.createElement('div')
	document.body.append(root)
	disposers.push(
		render(root, SearchSelect, {
			value: '',
			free,
			options: [
				{ value: 'fire', label: 'fire', detail: 'Game' },
				{ value: 'fireball', label: 'fireball', detail: 'Ready-made' }
			],
			onValue: () => {}
		})
	)
	const input = root.querySelector('input')!
	input.focus()
	input.value = words
	input.dispatchEvent(new InputEvent('input', { bubbles: true, data: words }))
	await settle()
	const lines = [...document.querySelectorAll('[data-part="item"]')].map((line) => line.textContent ?? '')
	return { lines }
}

describe('SearchSelect, free', () => {
	it('offers what is typed first, while no option is it', async () => {
		const { lines } = await typed('fire-of-mine', 'Of the code')
		expect(lines[0]).toBe('fire-of-mineOf the code')
	})
	it('offers no line of its own for an option typed', async () => {
		expect((await typed('fireball', 'Of the code')).lines).toEqual(['fireballReady-made'])
	})
	it('offers none when it is not free', async () => {
		expect((await typed('fire-of-mine')).lines).toEqual([])
	})
})
