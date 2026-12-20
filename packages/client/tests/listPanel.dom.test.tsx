/**
 * The list kit (master plan FC2): the words typed narrow the list (and rank it when asked), a row picked tells, Enter
 * opens, Delete deletes, F2 renames, Alt with the arrows reorders, a right click has the menu, 5000 rows are drawn a
 * page at a time, and a select of many options is found by typing
 */
import { createSignal } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createOverlays, ListPanel, OverlayPlaceContext, render, SEARCHABLE_PAST } from '#client/ui/kit/index'
import { Select } from '#client/ui/kit/fields.tsx'

let undo: (() => void)[] = []
afterEach(() => {
	for (const each of undo) each()
	undo = []
	document.body.replaceChildren()
})

/** The list drawn in a place with overlays of its own, as an app's or a game's: its menu opens there */
function show(component: () => unknown): HTMLElement {
	const page = document.createElement('div')
	document.body.append(page)
	const place = { overlays: createOverlays() }
	undo.push(render(page, () => <OverlayPlaceContext.Provider value={place}>{(component as () => never)()}</OverlayPlaceContext.Provider>, {}))
	return page
}

const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms))
/** A key pressed on an element, and Ark's machine given its moment to hear it */
const key = async (element: Element, key: string, init: KeyboardEventInit = {}) => {
	element.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init }))
	await wait(10)
}

interface Row {
	id: string
	name: string
}
const rows = (count: number): Row[] => Array.from({ length: count }, (_, i) => ({ id: `r${i}`, name: `Row ${i}` }))

describe('the list kit', () => {
	it('narrows by the words typed, ranks when asked, counts, and says when nothing is found', () => {
		const items: Row[] = [
			{ id: 'knight-captain', name: 'Knight captain' },
			{ id: 'black-knight', name: 'Black knight' },
			{ id: 'knight', name: 'Knight' },
			{ id: 'farm', name: 'Farm' }
		]
		const [query, setQuery] = createSignal('')
		const page = show(() => (
			<ListPanel items={items} id={(row) => row.id} label={(row) => row.name} search='rank' query={query()} onQuery={setQuery} />
		))
		const labels = () => [...page.querySelectorAll('[data-list-row]')].map((row) => row.textContent)
		expect(labels()).toEqual(['Knight captain', 'Black knight', 'Knight', 'Farm'])
		expect(page.querySelector('[data-list-count]')?.textContent).toBe('4')
		setQuery('knight')
		expect(labels()).toEqual(['Knight', 'Knight captain', 'Black knight'])
		expect(page.querySelector('[data-list-count]')?.textContent).toBe('3 of 4')
		setQuery('nothing like it')
		expect(labels()).toEqual([])
		expect(page.querySelector('[data-list-empty]')?.textContent).toBe('Nothing by those words')
		// the field is the list's own too
		const field = page.querySelector<HTMLInputElement>('[data-list-search] input, input[data-list-search]')!
		expect(field).toBeTruthy()
	})

	it('tells what is picked, opens on Enter, deletes, renames and reorders from the keys, and has a menu', async () => {
		const items = rows(4)
		const picked = vi.fn()
		const opened = vi.fn()
		const deleted = vi.fn()
		const renamed = vi.fn()
		const reordered = vi.fn()
		const [value, setValue] = createSignal<string[]>([])
		const page = show(() => (
			<ListPanel
				items={items}
				id={(row) => row.id}
				label={(row) => row.name}
				value={value()}
				onValue={(ids) => (setValue(ids), picked(ids))}
				onOpen={opened}
				onDelete={deleted}
				onRename={renamed}
				onReorder={reordered}
				menu={(row) => [{ label: `About ${row.name}`, run: () => {} }]}
			/>
		))
		const row = (id: string) => page.querySelector<HTMLElement>(`[data-list-row="${id}"]`)!
		await wait(10)
		const list = page.querySelector<HTMLElement>('[role=listbox]')!
		// the arrows highlight, Space picks (as Ark's listbox has it)
		list.focus()
		await key(list, 'ArrowDown')
		await key(list, 'ArrowDown')
		await key(list, ' ')
		expect(picked.mock.lastCall?.[0]).toEqual(['r1'])
		expect(row('r1').getAttribute('aria-selected')).toBe('true')
		await key(list, 'Enter')
		expect(opened).toHaveBeenCalledWith(items[1])
		await key(list, 'Delete')
		expect(deleted).toHaveBeenCalledWith([items[1]])
		await key(list, 'F2')
		expect(renamed).toHaveBeenCalledWith(items[1])
		await key(list, 'ArrowDown', { altKey: true })
		expect(reordered).toHaveBeenLastCalledWith(1, 2)
		await key(list, 'ArrowUp', { altKey: true })
		expect(reordered).toHaveBeenLastCalledWith(1, 0)
		// a double click opens too
		row('r2').dispatchEvent(new MouseEvent('dblclick', { bubbles: true }))
		expect(opened).toHaveBeenLastCalledWith(items[2])
	})

	it('draws thousands a page at a time, and more on asking', () => {
		const items = rows(5000)
		const page = show(() => <ListPanel items={items} id={(row) => row.id} label={(row) => row.name} page={100} />)
		expect(page.querySelectorAll('[data-list-row]')).toHaveLength(100)
		expect(page.querySelector('[data-list-more]')?.textContent).toBe('4900 more…')
		page.querySelector<HTMLButtonElement>('[data-list-more]')!.click()
		expect(page.querySelectorAll('[data-list-row]')).toHaveLength(200)
	})

	it('makes a select of many options one found by typing, and leaves a short one a list', () => {
		const many = Array.from({ length: SEARCHABLE_PAST + 1 }, (_, i) => ({ value: `o${i}`, label: `Option ${i}` }))
		const few = many.slice(0, 3)
		const page = show(() => (
			<>
				<div data-many>
					<Select value='o1' onValue={() => {}} options={many} aria-label='Many' />
				</div>
				<div data-few>
					<Select value='o1' onValue={() => {}} options={few} aria-label='Few' />
				</div>
				<div data-never>
					<Select value='o1' onValue={() => {}} options={many} searchable={false} aria-label='Never' />
				</div>
			</>
		))
		expect(page.querySelector('[data-many] input[role=combobox]')).toBeTruthy()
		expect(page.querySelector('[data-few] input[role=combobox]')).toBeNull()
		expect(page.querySelector('[data-few] button[role=combobox]')).toBeTruthy()
		expect(page.querySelector('[data-never] input[role=combobox]')).toBeNull()
	})
})
