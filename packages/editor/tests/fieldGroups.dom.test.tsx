/**
 * The Inspector's fields laid out and found: consecutive fields of a group side by side (`groupRuns`, `GroupedFields`,
 * a lane's `groupFields`), and the words typed showing only the rows they are in (`filterFields`, `SearchedFields`)
 */
import { afterEach, describe, expect, it } from 'vitest'
import { groupFields, type LaneField } from '@v12-engine/client'
import { render as renderInto } from 'solid-js/web'
import { createSignal } from 'solid-js'
import { FieldGroup, filterFields, GroupedFields, groupRuns, SearchedFields } from '#editor/ui/fieldGroups.tsx'
import { NumberRow, Fold } from '#editor/ui/rows.tsx'
import type { PanelFilter } from '#editor/editor/panels'

const disposers: (() => void)[] = []
afterEach(() => {
	disposers.splice(0).forEach((dispose) => dispose())
	document.body.innerHTML = ''
})

const settle = () => new Promise((resolve) => setTimeout(resolve, 0))

describe('fields side by side', () => {
	it('are the consecutive fields of one group, the rest alone, in order', () => {
		const fields = [{ k: 'video' }, { k: 'x', g: 'Box' }, { k: 'y', g: 'Box' }, { k: 'fit' }, { k: 'width', g: 'Box' }]
		expect(groupRuns(fields, (field) => field.g).map((run) => `${run.group ?? '-'}:${run.fields.map((field) => field.k).join(',')}`)).toEqual([
			'-:video',
			'Box:x,y',
			'-:fit',
			'Box:width'
		])
	})

	it("are a lane's fields by their keys, a field's own group kept", () => {
		const fields: LaneField[] = [
			{ key: 'x', kind: 'number' },
			{ key: 'y', kind: 'number' },
			{ key: 'z', kind: 'number', group: 'Its own' }
		]
		expect(groupFields(fields, { Box: ['x', 'y', 'z'] }).map((field) => field.group)).toEqual(['Box', 'Box', 'Its own'])
	})

	it('are drawn in a grid of two under the group’s name, one alone drawn as the others', () => {
		const root = document.createElement('div')
		document.body.append(root)
		const fields = [
			{ k: 'x', g: 'Box' },
			{ k: 'y', g: 'Box' },
			{ k: 'fit', g: 'Fit' }
		]
		disposers.push(
			renderInto(
				() => (
					<GroupedFields fields={fields} group={(field) => field.g}>
						{(field) => <NumberRow label={field.k} value={1} onChange={() => {}} />}
					</GroupedFields>
				),
				root
			)
		)
		const groups = [...root.querySelectorAll('[data-field-group]')]
		expect(groups.map((group) => group.getAttribute('data-field-group'))).toEqual(['Box'])
		expect(groups[0].querySelectorAll('.field-row')).toHaveLength(2)
		expect(root.querySelectorAll('.field-row')).toHaveLength(3)
	})
})

describe('the search of the fields', () => {
	function page() {
		const root = document.createElement('div')
		document.body.append(root)
		disposers.push(
			renderInto(
				() => (
					<div>
						<FieldGroup label='Box'>
							<NumberRow label='X' value={1} onChange={() => {}} />
							<NumberRow label='Y' value={1} onChange={() => {}} />
						</FieldGroup>
						<div data-field-section='Look'>
							<h3>Look</h3>
							<NumberRow label='Brightness' value={1} onChange={() => {}} />
							<div data-field='contrast'>
								<span>Contrast</span>
							</div>
						</div>
						<div data-row>
							<span>A game's own row</span>
						</div>
					</div>
				),
				root
			)
		)
		return root
	}
	const shown = (root: Element) =>
		[...root.querySelectorAll('.field-row, [data-field], [data-row]')]
			.filter((row) => !row.closest('[data-filtered-out]'))
			.map((row) => row.textContent?.replace(/[▲▼]/g, '').trim())

	it('shows the rows the words are all in, and what holds them; nothing typed, everything', () => {
		const root = page()
		expect(filterFields(root, 'bright')).toBe(1)
		expect(shown(root)).toEqual(['Brightness'])
		expect(root.querySelector('[data-field-group]')!.hasAttribute('data-filtered-out')).toBe(true)
		expect(root.querySelector('[data-field-section]')!.hasAttribute('data-filtered-out')).toBe(false)
		// a row of a game's marked as one, by its words or its `data-field`
		filterFields(root, 'game own')
		expect(shown(root)).toEqual(["A game's own row"])
		filterFields(root, 'contrast')
		expect(shown(root)).toEqual(['Contrast'])
		expect(filterFields(root, '')).toBe(5)
		expect(root.querySelectorAll('[data-filtered-out]')).toHaveLength(0)
	})

	it('shows the rows that nearly have the words, where none has them as typed', () => {
		const root = page()
		expect(filterFields(root, 'brigtness')).toBe(1)
		expect(shown(root)).toEqual(['Brightness'])
		// a holder's name, nearly, shows all of it
		filterFields(root, 'lokk')
		expect(shown(root)).toEqual(['Brightness', 'Contrast'])
		expect(filterFields(root, 'nothing like it')).toBe(0)
	})

	it('shows every row of a group or a part whose own name has the words', () => {
		const root = page()
		filterFields(root, 'box')
		expect(shown(root)).toEqual(['X', 'Y'])
		filterFields(root, 'look')
		expect(shown(root)).toEqual(['Brightness', 'Contrast'])
	})

	it('opens a fold while searching, and its rows are found', async () => {
		const root = document.createElement('div')
		document.body.append(root)
		const [query, setQuery] = createSignal('')
		const filter = (() => query()) as PanelFilter
		filter.get = query
		filter.set = setQuery
		filter.clear = () => setQuery('')
		filter.Field = () => <input aria-label='Find a field' />
		filter.element = () => document.createElement('input')
		disposers.push(
			renderInto(
				() => (
					<SearchedFields filter={filter}>
						<div>
							<Fold title='Fog'>
								<NumberRow label='Density' value={1} onChange={() => {}} />
							</Fold>
							<NumberRow label='Height' value={1} onChange={() => {}} />
						</div>
					</SearchedFields>
				),
				root
			)
		)
		expect(root.textContent).not.toContain('Density')
		setQuery('dens')
		await settle()
		await new Promise((resolve) => requestAnimationFrame(resolve))
		await settle()
		expect(root.textContent).toContain('Density')
		expect(shown(root)).toEqual(['Density'])
	})
})
