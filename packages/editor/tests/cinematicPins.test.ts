/**
 * Items pinned to a marker or to another item (`pin`): moved with it by as much, in turn, unless moved with it; a
 * marker renamed takes its pins along; a copy of an item with an id gives the id up
 */
import { describe, expect, it } from 'vitest'
import { readCinematic } from '@v12-engine/client'
import { duplicateSelection, moveSelection, NO_SELECTION, setMarker } from '#editor/editor/cinematic'
import { followPins, setItemId } from '#editor/editor/cinematicPins'

function battle() {
	return readCinematic({
		id: 'td.battle',
		lanes: [
			{ id: 'fx', kind: 'fx', items: [{ at: 2, for: 1, fx: 'explosion', where: { x: 1, z: 1 }, id: 'boom' }] },
			{
				id: 'audio',
				kind: 'audio',
				items: [
					{ at: 2.1, sound: 'blast', pin: 'item:boom', id: 'blast' },
					{ at: 6, sound: 'cheer', pin: 'marker:win' }
				]
			},
			{ id: 'screen', kind: 'screen', items: [{ at: 2.2, for: 0.3, shake: 1, pin: 'item:blast' }] }
		],
		markers: [{ at: 5, name: 'win' }]
	})
}

const fx = { items: [{ lane: 'fx', index: 0 }], markers: [] }

describe('pins', () => {
	it('move what is pinned to an item moved, and what is pinned to that', () => {
		const def = battle()
		const moved = followPins(def, moveSelection(def, fx, 1))
		expect(moved.def.lanes[0].items[0].at).toBe(3)
		expect(moved.def.lanes[1].items.map((item) => item.at)).toEqual([3.1, 6])
		expect(moved.def.lanes[2].items[0].at).toBeCloseTo(3.2)
		expect(moved.selection).toEqual(fx)
	})
	it('leave what was moved with its anchor as the edit put it', () => {
		const def = battle()
		const both = { items: [...fx.items, { lane: 'audio', index: 0 }], markers: [] }
		const moved = followPins(def, moveSelection(def, both, 1))
		expect(moved.def.lanes[1].items[0].at).toBeCloseTo(3.1)
	})
	it('move what is pinned to a marker moved, and follow its rename', () => {
		const def = battle()
		expect(followPins(def, setMarker(def, 0, { at: 7 })).def.lanes[1].items[1].at).toBe(8)
		const renamed = followPins(def, setMarker(def, 0, { name: 'victory' })).def.lanes[1].items[1]
		expect((renamed as unknown as { pin: string }).pin).toBe('marker:victory')
	})
	it('take the id off a copy, the one it was copied from keeping it', () => {
		const def = battle()
		const copied = followPins(def, duplicateSelection(def, fx))
		const ids = copied.def.lanes[0].items.map((item) => (item as unknown as { id?: string }).id)
		expect(ids.filter((id) => id === 'boom')).toHaveLength(1)
		expect(ids).toHaveLength(2)
	})
	it('change nothing without pins', () => {
		const def = battle()
		const edit = { def, selection: NO_SELECTION }
		expect(followPins(def, edit)).toBe(edit)
	})
	it('rename an item for code, its pins following; a name taken refused', () => {
		const def = battle()
		const renamed = setItemId(def, { lane: 'fx', index: 0 }, 'kaboom')
		expect((renamed.lanes[0].items[0] as unknown as { id: string }).id).toBe('kaboom')
		expect((renamed.lanes[1].items[0] as unknown as { pin: string }).pin).toBe('item:kaboom')
		expect(setItemId(def, { lane: 'fx', index: 0 }, 'blast')).toBe(def)
	})
})
