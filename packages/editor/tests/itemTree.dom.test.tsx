/**
 * The item tree and the Data panel's lists in the page (items-and-spells plan, phase 9): a column per tier, a price
 * under its parts' marked, a search by tag lighting what has it, a × on a line taking a part out, several items picked
 * and tagged at once; a default set chosen to start empty, a tag given a name
 */
import { afterEach, describe, expect, it } from 'vitest'
import { createRegistry, defaultItemSet, type Rules, useDefaults } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createOverlays, OverlayPlaceContext, render } from '@v12-engine/client/kit'
import { EditorChanges } from '#editor/editor/changes'
import { type DataHost, EditorData } from '#editor/editor/data'
import type { PanelClient } from '#editor/editor/panels'
import { ItemTreeDialog } from '#editor/ui/ItemTree.tsx'
import { SetsList, TagsList } from '#editor/ui/DataLists.tsx'

afterEach(() => document.body.replaceChildren())

const game: Rules = useDefaults({ ...fixtureGame(), editable: 'all' }, [defaultItemSet])

function clientOf() {
	const changes = new EditorChanges()
	const registry = createRegistry(game)
	const project = {
		has: () => true,
		saveData: async () => ({ file: 'data.json', values: {} }),
		removeData: async () => ({ file: 'data.json' }),
		saveRaceAi: async () => ({ file: 'data.json' }),
		saveRules: async () => ({ file: 'data.json' })
	}
	const shown: string[] = []
	const data = new EditorData({ registry, game: 'test', project, say: () => {} } as DataHost, () => changes.mark('data'))
	const realShow = data.show.bind(data)
	data.show = (kind, id) => (shown.push(`${kind}:${id}`), realShow(kind, id))
	const said: string[] = []
	const client = { changes, registry, data, said: (result: { ok: boolean; why?: string }) => !result.ok && said.push(result.why!) } as unknown as PanelClient
	return { client, data, registry, shown, said }
}

const mount = (element: () => unknown) => {
	const host = document.createElement('div')
	document.body.append(host)
	render(host, () => <OverlayPlaceContext.Provider value={{ overlays: createOverlays() }}>{element() as never}</OverlayPlaceContext.Provider>, {})
}

const type = (input: HTMLInputElement, text: string) => {
	input.value = text
	input.dispatchEvent(new Event('input', { bubbles: true }))
}

describe('the item tree in the page', () => {
	it('draws a column per tier, prices, and lights what a tag finds', () => {
		const { client } = clientOf()
		mount(() => <ItemTreeDialog client={client} open close={() => {}} />)
		const columns = [...document.querySelectorAll('[data-item-column]')].map((each) => each.getAttribute('data-item-column'))
		expect(columns).toEqual(['consumable', 'starter', 'basic', 'intermediate', 'legendary', 'relic'])
		expect(document.querySelectorAll('[data-item-node]').length).toBe(defaultItemSet.defs.length + 2) // and the fixture's sword and potion
		expect(document.querySelector('[data-item-node="huntersKnife"] [data-item-price]')?.textContent).toContain('1000')
		type(document.querySelector<HTMLInputElement>('input[data-item-find]')!, '#movement')
		const found = [...document.querySelectorAll('[data-item-node][data-item-found]')].map((each) => each.getAttribute('data-item-node'))
		expect(found.length).toBeGreaterThan(0)
		expect(found).toContain('boots')
		expect(found).not.toContain('ironSword')
	})

	it('takes a part out with the × on its line, as a change of the data', () => {
		const { client, registry, data } = clientOf()
		mount(() => <ItemTreeDialog client={client} open close={() => {}} />)
		const line = document.querySelector('[data-item-edge="chainVest>stoneheart"]')!
		line.dispatchEvent(new PointerEvent('pointerenter'))
		const unpart = document.querySelector<SVGElement>('[data-item-unpart="chainVest>stoneheart"]')!
		expect(unpart).not.toBeNull()
		unpart.dispatchEvent(new MouseEvent('click', { bubbles: true }))
		expect(registry.item('stoneheart').from).toEqual(['giantsBelt', 'paddedCoat'])
		expect(data.isChanged('items', 'stoneheart', 'from')).toBe(true)
	})

	it('picks several with Shift and tags them at once', () => {
		const { client, registry } = clientOf()
		mount(() => <ItemTreeDialog client={client} open close={() => {}} />)
		const press = (id: string) => {
			const node = document.querySelector(`[data-item-node="${id}"]`)!
			node.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, button: 0, clientX: 5, clientY: 5 }))
			window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, button: 0, clientX: 5, clientY: 5, shiftKey: true }))
		}
		press('ironSword')
		press('quickDagger')
		expect(document.querySelectorAll('[data-item-node][data-item-picked]').length).toBe(2)
		type(document.querySelector<HTMLInputElement>('input[data-item-tagging]')!, 'early')
		document.querySelector<HTMLButtonElement>('[data-item-tag-add]')!.click()
		expect(registry.item('ironSword').tags).toContain('early')
		expect(registry.item('quickDagger').tags).toContain('early')
	})
})

describe('the Data panel’s lists', () => {
	it('chooses a set to start empty, and names a tag', () => {
		const { client, registry, data } = clientOf()
		mount(() => (
			<>
				<SetsList client={client} open={() => {}} />
				<TagsList client={client} find={() => {}} />
			</>
		))
		expect(document.querySelector('[data-data-set="items"] [data-data-set-taken]')?.textContent).toBe(`${defaultItemSet.defs.length} of ${defaultItemSet.defs.length}`)
		data.setChoice('items', 'none')
		expect(document.querySelector('[data-data-set="items"] [data-data-set-taken]')?.textContent).toBe(`0 of ${defaultItemSet.defs.length}`)
		expect(registry.items.has('ironSword')).toBe(false)
		type(document.querySelector<HTMLInputElement>('input[data-data-tag-new]')!, 'burn')
		document.querySelector<HTMLInputElement>('input[data-data-tag-new]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
		expect(registry.tags.find('burn')?.name).toBe('burn')
		expect(document.querySelector('[data-data-tag="burn"]')).not.toBeNull()
	})
})
