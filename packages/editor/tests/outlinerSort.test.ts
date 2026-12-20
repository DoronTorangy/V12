/**
 * The Hierarchy's orders (campaign plan EQ17): as the map has them, by name with numbers in their order, by type then
 * name, by owner in the map's order of players (neutral and the creeps after) then name
 */
import { describe, expect, it } from 'vitest'
import { type Outlined, sortOutlined } from '#editor/editor/outlinerModel'
import type { QueriedThing } from '#editor/editor/selectionQuery'

const thing = (id: number, label: string, type: [string, string] | [], owner?: number): [Outlined, QueriedThing] => [
	{ key: `object:${id}`, label, target: { object: id } },
	{ kinds: ['objects'], types: type, tags: [], label, owner: owner === undefined ? undefined : { id: owner, name: `P${owner}` } }
]

const things = [
	thing(1, 'Footman 10', ['footman', 'Footman'], 2),
	thing(2, 'Archer', ['archer', 'Archer'], 1),
	thing(3, 'Footman 2', ['footman', 'Footman'], 1),
	thing(4, 'Gold mine', ['mine', 'Gold mine'], 90),
	thing(5, 'A tree', [])
]
const items = things.map(([item]) => item)
const read = new Map(things.map(([item, queried]) => [item.key, queried]))
const sorted = (sort: Parameters<typeof sortOutlined>[1]) =>
	sortOutlined(items, sort, (item) => read.get(item.key), [2, 1]).map((item) => (item.target as { object: number }).object)

describe('the Hierarchy’s orders', () => {
	it('are as the map has them, or by name with numbers in their order', () => {
		expect(sorted('map')).toEqual([1, 2, 3, 4, 5])
		expect(sorted('name')).toEqual([5, 2, 3, 1, 4])
	})

	it('are by type then name, what has no type last', () => {
		expect(sorted('type')).toEqual([2, 3, 1, 4, 5])
	})

	it('are by owner in the map’s order of players, then who is not one, then nobody’s; by name among one’s', () => {
		// players 2 then 1, as the map lists them; 90 (neutral) after; the tree, nobody's, last
		expect(sorted('owner')).toEqual([1, 2, 3, 4, 5])
	})

	it('leave the list given as it was', () => {
		const before = items.map((item) => item.key)
		sorted('name')
		expect(items.map((item) => item.key)).toEqual(before)
	})
})
