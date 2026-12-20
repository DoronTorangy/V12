/**
 * A field of the Data panel that is a value of more than one kind (E2E-PLAN B45): `origin.caster` yes, no or `otherwise`,
 * a missile's `pierce` yes, no or a number. Its row is a select of what it may be, a number's field beside it where one is
 * picked; on a row that has nothing there yet, it says none and is set from the select
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { EitherRow } from '#editor/ui/rows.tsx'
import { render } from '@v12-engine/client/kit'

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))

/** Waits until `found` gives something, a second at most */
async function until<T>(found: () => T | null | undefined | false): Promise<T> {
	const end = Date.now() + 1000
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

/** A row of an either, kept as a field of the panel keeps its value: what it is told is what it then shows */
function mount(start: unknown, more: { options?: readonly string[]; orNumber?: 'number' | 'integer'; min?: number }) {
	const target = document.body.appendChild(document.createElement('div'))
	const [value, setValue] = createSignal<unknown>(start)
	const said: unknown[] = []
	undo.push(
		render(target, EitherRow, {
			label: 'Caster',
			get value() {
				return value()
			},
			...more,
			onChange: (to: unknown) => {
				said.push(to)
				setValue(to)
			}
		})
	)
	return { target, said }
}

/** The options of its select, opened */
async function open(target: HTMLElement): Promise<HTMLElement[]> {
	const trigger = await until(() => target.querySelector<HTMLElement>('[role="combobox"]'))
	trigger.click()
	return until(() => {
		const all = document.querySelectorAll<HTMLElement>('[role="option"]')
		return all.length ? [...all] : null
	})
}

describe('a field of yes, no or a word (origin.caster)', () => {
	it('says none where nothing is there, offers yes, no and its words and no number, and sets each as it is', async () => {
		const { target, said } = mount(undefined, { options: ['otherwise'] })
		const trigger = await until(() => target.querySelector<HTMLElement>('[role="combobox"]'))
		expect(trigger.textContent).toContain('none')
		expect(target.querySelector('[role="spinbutton"]')).toBeNull()
		const options = await open(target)
		expect(options.map((option) => option.textContent?.replace('✓', '').trim())).toEqual(['yes', 'no', 'otherwise'])
		options[0].click()
		await until(() => said.length === 1)
		expect(said).toEqual([true])
		;(await open(target))[2].click()
		await until(() => said.length === 2)
		expect(said[1]).toBe('otherwise')
		await until(() => trigger.textContent?.includes('otherwise'))
		;(await open(target))[1].click()
		await until(() => said.length === 3)
		expect(said[2]).toBe(false)
	})
})

describe('a field of yes, no or a number (pierce)', () => {
	it('shows a number as a number, its field beside it, and a number picked starts at its least', async () => {
		const { target, said } = mount(2, { orNumber: 'integer', min: 0 })
		const trigger = await until(() => target.querySelector<HTMLElement>('[role="combobox"]'))
		expect(trigger.textContent).toContain('a number')
		const input = await until(() => target.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		expect(input.value).toBe('2')
		// yes: the number's field goes
		const options = await open(target)
		expect(options.map((option) => option.textContent?.replace('✓', '').trim())).toEqual(['yes', 'no', 'a number'])
		options[0].click()
		await until(() => said.length === 1)
		expect(said).toEqual([true])
		await until(() => !target.querySelector('[role="spinbutton"]'))
		// a number again: its least, and its field back
		;(await open(target))[2].click()
		await until(() => said.length === 2)
		expect(said[1]).toBe(0)
		const again = await until(() => target.querySelector<HTMLInputElement>('[role="spinbutton"]'))
		expect(again.value).toBe('0')
		// a number typed is told
		again.focus()
		again.dispatchEvent(new InputEvent('beforeinput', { bubbles: true }))
		again.value = '3'
		again.dispatchEvent(new InputEvent('input', { bubbles: true }))
		again.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		await until(() => said.length === 3)
		expect(said[2]).toBe(3)
	})
})
