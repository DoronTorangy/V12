/**
 * The kit's search field (editor-panels C1): words typed told as they come, a clear button, Escape that empties it,
 * and Ctrl+F or `/` that put the keyboard in it while its panel has it; and a panel's own (`panel.filter()`)
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { EditorBus } from '#editor/editor/bus'
import type { EditorClient } from '#editor/editor/EditorClient'
import { EditorPanels, PanelHandle } from '#editor/editor/panels'
import { kit, render } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'

const disposers: (() => void)[] = []
afterEach(() => {
	disposers.splice(0).forEach((dispose) => dispose())
	document.body.innerHTML = ''
})

/** A panel of the dock, as the field finds it: an element with `data-panel-root` that can take the keyboard */
function panelRoot(): HTMLElement {
	const root = document.createElement('div')
	root.dataset.panelRoot = 'test'
	root.tabIndex = -1
	document.body.append(root)
	return root
}

const press = (target: Element, init: KeyboardEventInit) =>
	target.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, ...init }))

describe('SearchField', () => {
	it('tells of the words typed, clears with its button or Escape, and gives the keyboard back to the panel', () => {
		const root = panelRoot()
		const [value, setValue] = createSignal('')
		disposers.push(
			render(root, SearchField, {
				get value() {
					return value()
				},
				onValue: setValue,
				placeholder: 'Find'
			})
		)
		const input = root.querySelector('input')!
		expect(input.placeholder).toBe('Find')
		expect(root.querySelector('[data-search-clear]')).toBeNull()
		input.value = 'gate'
		input.dispatchEvent(new Event('input', { bubbles: true }))
		expect(value()).toBe('gate')
		expect(root.querySelector('[data-search-clear]')).not.toBeNull()
		;(root.querySelector('[data-search-clear]') as HTMLButtonElement).click()
		expect(value()).toBe('')
		expect(document.activeElement).toBe(input)
		// Escape: the words gone first, then the keyboard back to the panel
		setValue('wall')
		press(input, { key: 'Escape' })
		expect(value()).toBe('')
		expect(document.activeElement).toBe(input)
		press(input, { key: 'Escape' })
		expect(document.activeElement).toBe(root)
	})

	it('takes the keyboard on Ctrl+F or / while its panel has it, not while another field there is typed in', () => {
		const root = panelRoot()
		const other = document.createElement('input')
		root.append(other)
		disposers.push(render(root, SearchField, { value: '', onValue: () => {} }))
		const input = root.querySelector('input[type=search]') as HTMLInputElement
		root.focus()
		expect(press(root, { key: 'f', code: 'KeyF', ctrlKey: true })).toBe(false)
		expect(document.activeElement).toBe(input)
		root.focus()
		expect(press(root, { key: '/', code: 'Slash' })).toBe(false)
		expect(document.activeElement).toBe(input)
		// typed in another field of the panel: the slash is a slash
		other.focus()
		expect(press(other, { key: '/', code: 'Slash' })).toBe(true)
		expect(document.activeElement).toBe(other)
		// but Ctrl+F is the search's from anywhere in the panel
		expect(press(other, { key: 'f', code: 'KeyF', metaKey: true })).toBe(false)
		expect(document.activeElement).toBe(input)
		// a field with no panel around it: no keys of its own
		const alone = document.createElement('div')
		document.body.append(alone)
		disposers.push(render(alone, SearchField, { value: '', onValue: () => {} }))
		expect(press(alone, { key: '/', code: 'Slash' })).toBe(true)
	})
})

describe('panel.filter', () => {
	it('is one per panel: the words, read in Solid or not, set from code, and the field as an element', () => {
		const bus = new EditorBus()
		const editor = { game: 'td', changes: { mark: () => {} }, bus, panels: new EditorPanels([], () => {}, bus) } as unknown as EditorClient
		const panel = new PanelHandle({ id: 'td.waves' }, editor, { focus: () => {}, close: () => {}, retitle: () => {} })
		const filter = panel.filter({ placeholder: 'Find a wave' })
		expect(panel.filter()).toBe(filter)
		expect(filter()).toBe('')
		const root = panelRoot()
		root.append(filter.element())
		expect(filter.element()).toBe(filter.element())
		const input = root.querySelector('input')!
		expect(input.placeholder).toBe('Find a wave')
		expect(input.closest('[data-panel-filter]')?.getAttribute('data-panel-filter')).toBe('td.waves')
		input.value = 'boss'
		input.dispatchEvent(new Event('input', { bubbles: true }))
		expect(filter.get()).toBe('boss')
		filter.set('late')
		expect(input.value).toBe('late')
		filter.clear()
		expect(filter()).toBe('')
		expect(input.value).toBe('')
		panel.dispose()
	})

	it('kit.searchField: the same for plain DOM', () => {
		const heard: string[] = []
		const field = kit.searchField((value) => heard.push(value), { placeholder: 'Search' })
		document.body.append(field)
		const input = field.querySelector('input')!
		input.value = 'a'
		input.dispatchEvent(new Event('input', { bubbles: true }))
		field.set('b')
		field.set('b')
		expect(heard).toEqual(['a', 'b'])
		expect(input.value).toBe('b')
		expect(field.querySelector('[data-search-clear]')).not.toBeNull()
	})
})
