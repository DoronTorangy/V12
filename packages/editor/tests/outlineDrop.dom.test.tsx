/**
 * A row of the Hierarchy dropped on a field that takes a thing of the map (EDF7): the drag says the kinds it carries, which a
 * field reads while the row is over it; a region, point or path field takes one of its kind (outlined meanwhile) and keeps its
 * id, a unit field takes an object and keeps its type, and neither takes a thing of another kind
 */
import { createMap, createRegistry, defineMapField, type MapFieldDef } from '@v12-engine/engine'
import { afterEach, describe, expect, it } from 'vitest'
import type { PanelClient } from '#editor/editor/panels'
import { MapEditor } from '#editor/editor/MapEditor'
import { draggedOutlineHas, droppedOutline, outlineKindDragType } from '#editor/editor/outlineDrop'
import { OUTLINE_DRAG } from '#editor/editor/outlinerModel'
import { outlineDrop } from '#editor/ui/outlineDrop'
import { GameFields } from '#editor/ui/rows.tsx'
import { render } from '@v12-engine/client/kit'
import { editedGame } from './game'

afterEach(() => document.body.replaceChildren())

const registry = createRegistry(editedGame())

/** What a row of the Hierarchy puts on its drag (`OutlinerRow`): the things' keys, and a type for each kind beside them */
function draggedFrom(...keys: [kind: string, key: string][]) {
	const data: Record<string, string> = { [OUTLINE_DRAG]: JSON.stringify(keys.map(([, key]) => key)) }
	for (const [kind] of keys) data[outlineKindDragType(kind as 'regions')] = ''
	return { types: Object.keys(data), getData: (type: string) => data[type] ?? '', dropEffect: 'none' }
}

function drag(element: Element, type: 'dragover' | 'drop' | 'dragleave', transfer: object) {
	const event = new Event(type, { bubbles: true, cancelable: true })
	Object.defineProperty(event, 'dataTransfer', { value: transfer })
	element.dispatchEvent(event)
	return event.defaultPrevented
}

describe('what a dragged row says of itself', () => {
	it('is the kinds in it, read before the keys, and the things of the kinds a field takes, in order', () => {
		const dragged = draggedFrom(['regions', 'region:3'], ['points', 'point:2'], ['regions', 'region:5'])
		expect(draggedOutlineHas(dragged.types, ['regions'])).toBe(true)
		expect(draggedOutlineHas(dragged.types, ['paths'])).toBe(false)
		expect(droppedOutline(dragged, ['regions'])).toEqual([{ region: 3 }, { region: 5 }])
		expect(droppedOutline(dragged, ['points', 'paths'])).toEqual([{ point: 2 }])
		expect(droppedOutline(dragged, ['objects'])).toEqual([])
		expect(droppedOutline({ types: ['Files'], getData: () => '' }, ['regions'])).toEqual([])
		expect(droppedOutline({ types: [OUTLINE_DRAG], getData: () => 'not json' }, ['regions'])).toEqual([])
	})
})

describe('a row that takes things of the map', () => {
	it('takes a thing of a kind it accepts, outlined while it is over it, and nothing of another', () => {
		const got: unknown[] = []
		const target = document.body.appendChild(document.createElement('div'))
		render(target, () => <div data-row {...outlineDrop(['regions'], (thing, all) => got.push([thing, all.length]))} />, {})
		const row = target.querySelector('[data-row]')!
		expect(row.getAttribute('data-outline-drop')).toBe('regions')
		const region = draggedFrom(['regions', 'region:3'])
		expect(drag(row, 'dragover', region)).toBe(true)
		expect(region.dropEffect).toBe('copy')
		expect(row.hasAttribute('data-dropping')).toBe(true)
		drag(row, 'dragleave', region)
		expect(row.hasAttribute('data-dropping')).toBe(false)
		expect(drag(row, 'drop', region)).toBe(true)
		expect(got).toEqual([[{ region: 3 }, 1]])
		const point = draggedFrom(['points', 'point:2'])
		expect(drag(row, 'dragover', point)).toBe(false)
		expect(drag(row, 'drop', point)).toBe(false)
		expect(got).toHaveLength(1)
	})
})

/** The game's fields of a region, drawn over a map with a region, a point, a path and two towers */
function open() {
	const doc = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
	const region = doc.markers.addRegion({ kind: 'circle', x: 30, z: 10, radius: 2 }, 'ring')!
	const point = doc.markers.addPoint({ x: 3, z: 3 }, 0, 'gate')!
	const path = doc.markers.addPath(
		[
			{ x: 1, z: 1 },
			{ x: 5, z: 1 }
		],
		'road'
	)!
	const tower = doc.objects.place('tower', 1, { x: 10, z: 10 })!
	const fields: MapFieldDef[] = [
		defineMapField({ id: 'leadsTo', name: 'Leads to', kind: 'region', for: 'region' }),
		defineMapField({ id: 'exit', name: 'Exit', kind: 'point', for: 'region' }),
		defineMapField({ id: 'road', name: 'Road', kind: 'path', for: 'region' }),
		defineMapField({ id: 'guard', name: 'Guard', kind: 'unit', for: 'region' })
	]
	const set: [string, unknown][] = []
	const client = {
		registry,
		doc: { names: { fields: () => fields }, objects: doc.objects },
		project: { has: () => false },
		get map() {
			return doc.map
		},
		said: <T,>(result: T) => result,
		setField: (id: string, to: unknown) => (set.push([id, to]), { ok: true })
	} as unknown as PanelClient
	const host = document.createElement('div')
	document.body.append(host)
	render(
		host,
		() => <GameFields client={client} objects={[]} camps={[]} regions={[{ ...doc.map.regions.find((each) => each.id === region.id)! }]} />,
		{}
	)
	const rowOf = (name: string) => [...host.querySelectorAll('[data-outline-drop]')].find((each) => each.textContent?.includes(name))!
	return { rowOf, set, region, point, path, tower }
}

describe('the game’s fields of the map’s things', () => {
	it('keep the id of a region, a point or a path dropped from the Hierarchy on the field of its kind', () => {
		const { rowOf, set, region, point, path } = open()
		expect(drag(rowOf('Leads to'), 'drop', draggedFrom(['regions', `region:${region.id}`]))).toBe(true)
		expect(drag(rowOf('Exit'), 'drop', draggedFrom(['points', `point:${point.id}`]))).toBe(true)
		expect(drag(rowOf('Road'), 'drop', draggedFrom(['paths', `path:${path.id}`]))).toBe(true)
		expect(set).toEqual([
			['leadsTo', region.id],
			['exit', point.id],
			['road', path.id]
		])
	})

	it('refuse a thing of another kind: a point on a region field', () => {
		const { rowOf, set, point } = open()
		expect(drag(rowOf('Leads to'), 'dragover', draggedFrom(['points', `point:${point.id}`]))).toBe(false)
		expect(drag(rowOf('Leads to'), 'drop', draggedFrom(['points', `point:${point.id}`]))).toBe(false)
		expect(set).toEqual([])
	})

	it('keep the type of an object dropped on a unit field', () => {
		const { rowOf, set, tower } = open()
		expect(drag(rowOf('Guard'), 'drop', draggedFrom(['objects', `object:${tower.id}`]))).toBe(true)
		expect(set).toEqual([['guard', 'tower']])
	})
})
