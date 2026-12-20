/** The editor's view follows its canvas's size once it holds, not every frame of a panel's slide (`SizeFollow`) */
import { describe, expect, it } from 'vitest'
import { SizeFollow } from '../src/editor/parts/sizeFollow'

describe('the view following its size', () => {
	it('waits out a panel sliding: one resize at the end, not one a frame (Chrome showed the view black for the slide)', () => {
		const follow = new SizeFollow(400)
		// a slide as measured in the editor at 120 frames a second: a new width each frame for a quarter of a second
		const widths = [
			1072, 1054, 1018, 996, 963, 952, 938, 920, 905, 892, 879, 867, 856, 847, 839, 832, 825, 819, 815, 809, 806, 803, 800, 798, 797, 796, 795, 794
		]
		let resized = 0
		let t = 0
		for (const width of widths) {
			if (follow.settled(width, 828, t)) resized++
			t += 8.3
		}
		expect(resized).toBe(0)
		// the next frame at the same size: followed
		expect(follow.settled(794, 828, t)).toBe(true)
	})

	it('follows a size that changes once at the next frame', () => {
		const follow = new SizeFollow(400)
		expect(follow.settled(1000, 800, 0)).toBe(false)
		expect(follow.settled(1000, 800, 16)).toBe(true)
		// a change after: waited for again
		expect(follow.settled(900, 800, 1000)).toBe(false)
		expect(follow.settled(900, 800, 1016)).toBe(true)
	})

	it('follows a size that goes on changing (a window dragged) every so often', () => {
		const follow = new SizeFollow(400)
		const at: number[] = []
		for (let t = 0, width = 800; t < 1000; t += 16, width += 3) if (follow.settled(width, 600, t)) at.push(t)
		expect(at.length).toBeGreaterThanOrEqual(2)
		for (const [i, t] of at.entries()) expect(t - (at[i - 1] ?? 0)).toBeGreaterThanOrEqual(400)
	})
})
