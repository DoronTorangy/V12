/**
 * The letters a search found, marked (`Highlight`): from the words typed, as typed or nearly, or from ranges given;
 * in plain DOM (`kit.highlight`); and in the rows of a `ListPanel`
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it } from 'vitest'
import { createOverlays, Highlight, kit, ListPanel, OverlayPlaceContext, render } from '#client/ui/kit/index'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	const place = { overlays: createOverlays() }
	undo.push(render(page, () => <OverlayPlaceContext.Provider value={place}>{(component as () => never)()}</OverlayPlaceContext.Provider>, {}))
	return page
}

/** What a highlight shows: its text, with the marked letters in brackets */
const marked = (root: Element) =>
	[...root.querySelector('[data-highlight]')!.childNodes].map((node) => (node instanceof HTMLElement ? `[${node.textContent}]` : node.textContent)).join('')

describe('Highlight', () => {
	it('marks the words typed where they are, as typed or nearly, and nothing with nothing typed', () => {
		const [query, setQuery] = createSignal('gate')
		const page = show(() => <Highlight text='North Gate' query={query()} />)
		expect(marked(page)).toBe('North [Gate]')
		setQuery('nor gat')
		expect(marked(page)).toBe('[Nor]th [Gat]e')
		setQuery('gaet')
		expect(marked(page)).toBe('North [Gate]')
		setQuery('wall')
		expect(marked(page)).toBe('North Gate')
		setQuery('')
		expect(marked(page)).toBe('North Gate')
		expect(page.querySelectorAll('[data-highlight-match]')).toHaveLength(0)
	})

	it('marks the ranges given, merged, and no further than the text goes', () => {
		const page = show(() => <Highlight text='Greaves' ranges={[[4, 7], [0, 1], [1, 3], [20, 30]]} markClass='lit' />)
		expect(marked(page)).toBe('[Gre]a[ves]')
		expect(page.querySelector('mark')!.className).toContain('lit')
	})

	it('is had in plain DOM too, by the words or by the ranges', () => {
		const byWords = kit.highlight('Boots of Speed', 'sped')
		expect(byWords.querySelector('[data-highlight-match]')!.textContent).toBe('Speed')
		const byRanges = kit.highlight('Boots of Speed', [[0, 5]])
		expect(byRanges.querySelector('[data-highlight-match]')!.textContent).toBe('Boots')
	})

	it('lights the rows of a list searched by typing, and a typo’s nearest when nothing is as typed', () => {
		const items = [
			{ id: 'k', name: 'Knight' },
			{ id: 'f', name: 'Footman' },
			{ id: 'g', name: 'Grunt' }
		]
		const [query, setQuery] = createSignal('foot')
		const page = show(() => <ListPanel items={items} id={(row) => row.id} label={(row) => row.name} search query={query()} onQuery={setQuery} />)
		const rows = () => [...page.querySelectorAll('[data-list-row]')].map((row) => marked(row))
		expect(rows()).toEqual(['[Foot]man'])
		setQuery('grnut')
		expect(rows()).toEqual(['[Grunt]'])
		setQuery('')
		expect(rows()).toEqual(['Knight', 'Footman', 'Grunt'])
	})
})
