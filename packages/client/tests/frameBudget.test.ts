import { describe, expect, it } from 'vitest'
import { FRAME_BUDGET, FrameBudget } from '../src/client/frameBudget'

/** A budget on a test clock: `tick(ms)` moves it on */
function budgetOf(look?: ConstructorParameters<typeof FrameBudget>[0]) {
	let time = 0
	const budget = new FrameBudget(look, () => time)
	return {
		budget,
		tick: (ms: number) => void (time += ms),
		/** Pieces of `ms` each of a work while it may: how many it did */
		work: (name: Parameters<FrameBudget['may']>[0], ms: number, most = 100) => {
			let done = 0
			while (done < most && budget.may(name)) {
				time += ms
				budget.spend(name, ms)
				done++
			}
			return done
		}
	}
}

describe('FrameBudget', () => {
	it('is 6 ms a frame all together, each work under its own most, as the client has them when a game says nothing', () => {
		const { budget, work } = budgetOf()
		expect(budget.total).toBe(6)
		expect(budget.most).toEqual({ dressing: 4, debris: 4, switches: 2, merging: 4, foliage: 4 })
		budget.frame()
		// merging alone: its 4, in pieces of 1
		expect(work('merging', 1)).toBe(4)
		// switches after it: what is left of the total, 2
		expect(work('switches', 0.5)).toBe(4)
		// nothing left of the 6 for the debris
		expect(work('debris', 1)).toBe(0)
		// the next frame, all of it again
		budget.frame()
		expect(work('debris', 1)).toBe(4)
	})

	it('keeps room for a work before another in the order while it waits, as much as it took the last frame it worked', () => {
		const { budget, work } = budgetOf()
		let debrisWaits = true
		budget.waiting('debris', () => debrisWaits)
		budget.frame()
		// the debris takes 3 ms of a frame
		expect(work('debris', 1, 3)).toBe(3)
		budget.frame()
		// the merging comes first in the frame, after the debris in the order: 3 of the 6 are kept for the debris, which waits
		expect(work('merging', 1)).toBe(3)
		expect(work('debris', 1, 3)).toBe(3)
		budget.frame()
		// nothing waits to break: the merging has its own 4
		debrisWaits = false
		expect(work('merging', 1)).toBe(4)
	})

	it('serves the works in the order a game says', () => {
		const { budget, work } = budgetOf({ order: ['merging'] })
		expect(budget.order).toEqual(['merging', 'dressing', 'debris', 'switches', 'foliage'])
		budget.waiting('merging', () => true)
		budget.frame()
		work('merging', 1, 4)
		budget.frame()
		// the debris now keeps 4 for the merging, which comes after it in the frame: 2 of the 6 left
		expect(work('debris', 1)).toBe(2)
		expect(work('merging', 1)).toBe(4)
	})

	it('lets a work given no room a whole frame do one piece in the next, whatever the budget says', () => {
		const { budget, work } = budgetOf({ total: 0 })
		budget.frame()
		expect(work('switches', 5)).toBe(0)
		budget.frame()
		expect(work('switches', 5)).toBe(1)
		// one only: it did something this frame
		expect(work('switches', 5)).toBe(0)
		// a frame with a piece done is not one given none: the next waits again
		budget.frame()
		expect(work('switches', 5)).toBe(0)
		budget.frame()
		expect(work('switches', 5)).toBe(1)
	})

	it('times a run of pieces by the room there was as it began, and counts what it took', () => {
		const { budget, tick } = budgetOf()
		budget.frame()
		const run = budget.run('merging')
		let steps = 0
		while (!run.over()) {
			tick(1.5)
			steps++
		}
		run.end()
		// 4 ms of merging: three steps of 1.5 (the third goes past, as a step is not cut)
		expect(steps).toBe(3)
		// 4.5 of the 6 spent: 1.5 for the switches
		expect(budget.room('switches')).toBe(1.5)
		// a run given no room has one look first after a frame given none
		budget.total = 0
		budget.frame()
		const none = budget.run('merging')
		expect(none.over()).toBe(true)
		none.end()
		budget.frame()
		const one = budget.run('merging')
		expect(one.over()).toBe(false)
		tick(2)
		expect(one.over()).toBe(true)
	})

	it('spends without limit while free, and takes a total alone or a look over the client’s', () => {
		const { budget, work } = budgetOf(10)
		expect(budget.total).toBe(10)
		expect(budget.most).toEqual(FRAME_BUDGET.most)
		budget.free = true
		budget.frame()
		expect(work('switches', 3, 20)).toBe(20)
		budget.set({ most: { merging: 1 } })
		expect(budget.total).toBe(6)
		expect(budget.most.merging).toBe(1)
		expect(budget.most.switches).toBe(2)
	})

	it('samples what each work took a frame over the last second, and the frames it waited in', () => {
		const { budget, work, tick } = budgetOf()
		for (let frame = 0; frame < 10; frame++) {
			budget.frame()
			work('merging', 2)
			work('switches', 1)
			tick(10)
		}
		budget.frame()
		const sample = budget.sample()
		expect(sample.total).toBe(6)
		// 4 of merging and 2 of switches a frame: the 6
		expect(sample.ms).toBeCloseTo(6)
		expect(sample.longest).toBeCloseTo(6)
		const merging = sample.works.find((each) => each.name === 'merging')!
		expect(merging.ms).toBeCloseTo(4)
		expect(merging.waited).toBe(10)
		expect(sample.works.map((each) => each.name)).toEqual(['dressing', 'debris', 'switches', 'merging', 'foliage'])
		// a second later, none of those frames
		tick(2000)
		expect(budget.sample().ms).toBe(0)
	})
})
