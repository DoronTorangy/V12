/**
 * The screen of the keys (S9): every action with the keys it is on, one more picked by pressing it, each taken off,
 * the way back to those it comes with, and two actions on one key said
 */
import { afterEach, describe, expect, it } from 'vitest'
import { type ActionDef, Actions, setLayoutMap } from '#client/client/actions'
import { KeysList } from '#client/ui/hud/Keys.tsx'
import { render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
	setLayoutMap()
})

const DEFS: ActionDef[] = [
	{ id: 'camera.follow', label: 'Keep the view on what is selected', group: 'camera', default: ['Space'], held: true },
	{ id: 'worker.idle', label: 'Next idle worker', group: 'selection', default: ['F8'] },
	{ id: 'bars.peek', label: 'Show the health of everything', group: 'selection', default: ['AltLeft'], held: true },
	{ id: 'order', label: 'Order', group: 'orders', default: ['MouseRight'], pointer: true, shift: 'after what is already ordered' },
	{ id: 'hero.ability.1', label: 'First ability', group: 'heroes', default: ['Q'], when: 'hero' },
	{ id: 'td.sell', label: 'Sell the tower', group: 'Towers', default: ['Delete'] }
]

function show() {
	const keys = new Actions(DEFS)
	const page = document.createElement('div')
	document.body.append(page)
	undo.push(render(page, KeysList, { keys }))
	const row = (id: string) => page.querySelector(`[data-action="${id}"]`)!
	const add = (id: string) => row(id).querySelector<HTMLButtonElement>('button[aria-label^="Another key"]')!
	const press = (code: string, init: KeyboardEventInit = {}) => {
		const down = new KeyboardEvent('keydown', { code, bubbles: true, cancelable: true, ...init })
		window.dispatchEvent(down)
		return down
	}
	return { keys, page, row, add, press }
}

describe('the screen of the keys', () => {
	it('lists every action under its heading, the client’s first, with its keys as the keyboard has them', () => {
		setLayoutMap([['KeyQ', 'a']])
		const { page, row } = show()
		expect([...page.querySelectorAll('[data-group]')].map((group) => group.getAttribute('data-group'))).toEqual([
			'camera',
			'selection',
			'orders',
			'heroes',
			'Towers'
		])
		expect(row('worker.idle').querySelector('kbd')?.textContent).toBe('F8')
		// a French keyboard has A where the key is
		expect(row('hero.ability.1').querySelector('kbd')?.textContent).toBe('A')
		expect(row('hero.ability.1').textContent).toContain('with a hero')
		expect(row('order').querySelector('kbd')?.textContent).toBe('Right click')
	})

	it('lists what `last` says after the rest, whichever came first', () => {
		const keys = new Actions<unknown>([
			{ id: 'panel.play', label: 'Play', group: 'Panel', default: ['Space'] },
			{ id: 'everywhere', label: 'Undo', group: 'Map', default: ['KeyZ'] },
			{ id: 'panel.stop', label: 'Stop', group: 'Panel', default: [] }
		])
		const page = document.createElement('div')
		document.body.append(page)
		undo.push(render(page, KeysList, { keys, last: (def: ActionDef<unknown>) => def.group === 'Panel' }))
		expect([...page.querySelectorAll('[data-group]')].map((group) => group.getAttribute('data-group'))).toEqual(['Map', 'Panel'])
		expect([...page.querySelectorAll('[data-action]')].map((row) => row.getAttribute('data-action'))).toEqual(['everywhere', 'panel.play', 'panel.stop'])
	})

	it('puts an action on the next key pressed, with what is held with it, and Esc leaves it as it is', () => {
		const { keys, add, press, row } = show()
		add('worker.idle').click()
		expect(add('worker.idle').textContent).toBe('Press a key…')
		// the key is taken from the game and the page while it is picked
		expect(press('KeyI', { ctrlKey: true }).defaultPrevented).toBe(true)
		expect(keys.bindings('worker.idle')).toEqual([{ code: 'F8' }, { ctrl: true, code: 'KeyI' }])
		expect([...row('worker.idle').querySelectorAll('kbd')].map((key) => key.textContent)).toEqual(['F8', 'Ctrl + I'])
		expect(add('worker.idle').textContent).toBe('+')
		// picked no more: the key is the page's again
		expect(press('KeyZ').defaultPrevented).toBe(false)

		add('worker.idle').click()
		press('Escape')
		expect(add('worker.idle').textContent).toBe('+')
		expect(keys.bindings('worker.idle')).toHaveLength(2)

		// a key held with others, alone: it is the key once let go of
		add('bars.peek').click()
		press('AltRight', { altKey: true })
		expect(keys.bindings('bars.peek')).toHaveLength(1)
		window.dispatchEvent(new KeyboardEvent('keyup', { code: 'AltRight' }))
		expect(keys.bindings('bars.peek')).toEqual([{ code: 'AltLeft' }, { code: 'AltRight' }])
	})

	it('takes a key off, and puts an action back on those it comes with', () => {
		const { keys, row } = show()
		row('worker.idle').querySelector<HTMLButtonElement>('button[aria-label^="Take"]')!.click()
		expect(keys.bindings('worker.idle')).toEqual([])
		expect(row('worker.idle').textContent).toContain('no key')
		row('worker.idle').querySelector<HTMLButtonElement>('button[aria-label^="The keys"]')!.click()
		expect(keys.bindings('worker.idle')).toEqual([{ code: 'F8' }])
		expect(row('worker.idle').querySelector('button[aria-label^="The keys"]')).toBeNull()
	})

	it('puts a button’s action on the button pressed on what picks it', () => {
		const { keys, add } = show()
		add('order').dispatchEvent(new PointerEvent('pointerup', { button: 0, bubbles: true }))
		expect(add('order').textContent).toContain('Press the button here')
		// a key is no button
		window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyO', bubbles: true, cancelable: true }))
		expect(keys.bindings('order')).toHaveLength(1)
		add('order').dispatchEvent(new PointerEvent('pointerdown', { button: 1, altKey: true, bubbles: true, cancelable: true }))
		expect(keys.bindings('order')).toEqual([{ button: 2 }, { alt: true, button: 1 }])
	})

	it('says two actions on one key, and finds an action by its name or its key', () => {
		const { keys, row, page } = show()
		expect(page.querySelector('[data-clash]')).toBeNull()
		keys.bind('td.sell', ['F8'])
		expect(row('td.sell').querySelector('[data-clash]')?.textContent).toContain('Next idle worker')
		expect(row('worker.idle').querySelector('[data-clash]')?.textContent).toContain('Sell the tower')
		// each in its own time is no fault, and said of what the player changed
		keys.bind('td.sell', ['KeyQ'])
		expect(row('td.sell').querySelector('[data-clash]')).toBeNull()
		expect(row('td.sell').querySelector('[data-shared]')?.textContent).toContain('First ability')

		const find = page.querySelector<HTMLInputElement>('input')!
		const type = (text: string) => {
			find.value = text
			find.dispatchEvent(new InputEvent('input', { bubbles: true }))
		}
		type('idle')
		expect([...page.querySelectorAll('[data-action]')].map((each) => each.getAttribute('data-action'))).toEqual(['worker.idle'])
		type('q')
		expect([...page.querySelectorAll('[data-action]')].map((each) => each.getAttribute('data-action'))).toEqual(['hero.ability.1', 'td.sell'])
		// a typo finds too (the kit's search)
		type('towre')
		expect([...page.querySelectorAll('[data-action]')].map((each) => each.getAttribute('data-action'))).toEqual(['td.sell'])
		type('')
		// all of them, back on the keys they come with
		;[...page.querySelectorAll('button')].find((button) => button.textContent === 'Put them all back')!.click()
		expect(keys.changed()).toBe(false)
	})
})
