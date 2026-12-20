/** A list filled anew each frame (`FrameList`): its slots stay as it is cleared, and `count` is how many are in use */
import { describe, expect, it } from 'vitest'
import { FrameList } from '#client/client/frameList'

describe('a frame list', () => {
	it('fills from 0, and says how many of its slots are in use', () => {
		const list = new FrameList<string>()
		expect(list.count).toBe(0)
		list.add('a')
		list.add('b')
		expect(list.count).toBe(2)
		expect(list.items.slice(0, list.count)).toEqual(['a', 'b'])
	})

	it('clears by count and keeps its slots, so that filling again makes nothing', () => {
		const list = new FrameList<{ n: number }>()
		list.add({ n: 1 })
		list.add({ n: 2 })
		const array = list.items
		list.clear()
		expect(list.count).toBe(0)
		// the array is the same one, with its length: what is past `count` is old, and is not read
		expect(list.items).toBe(array)
		expect(list.items).toHaveLength(2)
		list.add({ n: 3 })
		expect(list.count).toBe(1)
		expect(list.items[0]).toEqual({ n: 3 })
		// the old second is still there past the count
		expect(list.items[1]).toEqual({ n: 2 })
	})
})
