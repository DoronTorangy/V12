/**
 * The frame's phases timed (PF7): each phase's milliseconds over the last second, a part inside its phase, the hitch
 * log with the phase that took most, nothing kept while nobody looks. On a clock of the test's, so what it says is
 * exact and no machine's load is in it
 */
import { describe, expect, it } from 'vitest'
import { ClientFrame } from '#client/client/game/frame'
import { HITCH_LOG, HITCH_MS, PhaseTimes } from '#client/client/debug/PhaseTimes'

/** A clock the test moves */
function clock() {
	let now = 1000
	return { now: () => now, pass: (ms: number) => (now += ms) }
}

/** One frame whose phases take as many milliseconds as said, in order, from a start the frame stamps */
function play(times: PhaseTimes, time: ReturnType<typeof clock>, took: Record<string, number>, rest = 0) {
	times.frame()
	let t = times.stamp()
	for (const [name, ms] of Object.entries(took)) {
		time.pass(ms)
		t = times.lap(name, t)
	}
	time.pass(rest)
}

describe('PhaseTimes', () => {
	it('keeps nothing while nobody looks', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		expect(times.stamp()).toBe(0)
		expect(times.lap('world', 0)).toBe(0)
		play(times, time, { world: 5 })
		expect(times.sample()).toEqual({ phases: [], hitches: [] })
	})

	it('averages each phase over the frames of the last second, a part after its phase', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		times.enabled = true
		for (let i = 0; i < 10; i++) {
			times.frame()
			let t = times.stamp()
			time.pass(2)
			t = times.lap('apply', t)
			time.pass(4)
			const inner = times.lap('fog', t, 'world')
			time.pass(1)
			times.lap('world', t)
			expect(inner).toBeGreaterThan(0)
			time.pass(1)
		}
		play(times, time, {})
		const { phases } = times.sample()
		expect(phases).toEqual([
			{ name: 'apply', ms: 2 },
			{ name: 'world', ms: 5 },
			{ name: 'fog', of: 'world', ms: 4 }
		])
		// a second on, the frames are gone (the one that ended after the gap is the last of them)
		time.pass(1500)
		play(times, time, { apply: 6 })
		time.pass(1100)
		for (let i = 0; i < 4; i++) play(times, time, { apply: 6 })
		expect(times.sample().phases.find((phase) => phase.name === 'apply')?.ms).toBe(6)
	})

	it('logs a frame over the threshold with the phase that took most, and the part of it', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		times.enabled = true
		for (let i = 0; i < 3; i++) play(times, time, { apply: 2, world: 10 }, 2)
		times.frame()
		let t = times.stamp()
		time.pass(3)
		t = times.lap('apply', t)
		time.pass(30)
		times.lap('fog', t, 'world')
		time.pass(0)
		t = times.lap('world', t)
		time.pass(2)
		play(times, time, { apply: 1 })
		const { hitches } = times.sample()
		expect(hitches).toHaveLength(1)
		expect(hitches[0]).toMatchObject({ phase: 'world', phaseMs: 30, part: 'fog', partMs: 30 })
		expect(hitches[0].frameMs).toBeGreaterThan(HITCH_MS)
	})

	it('says "between frames" when the phases are under half of a slow frame, and keeps the latest 20', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		times.enabled = true
		for (let i = 0; i < HITCH_LOG + 5; i++) play(times, time, { world: 2 }, 60)
		play(times, time, { world: 1 })
		const { hitches } = times.sample()
		expect(hitches).toHaveLength(HITCH_LOG)
		expect(hitches.every((hitch) => hitch.phase === 'between frames' && hitch.part === undefined)).toBe(true)
		// a tab that was hidden for seconds is not a hitch
		time.pass(5000)
		play(times, time, { world: 1 })
		expect(times.sample().hitches.every((hitch) => hitch.frameMs < 1000)).toBe(true)
	})

	it('is cleared when measuring starts over', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		times.enabled = true
		play(times, time, { world: 50 })
		play(times, time, { world: 50 })
		times.clear()
		expect(times.sample().hitches).toEqual([])
		expect(times.sample().phases.every((phase) => phase.ms === 0)).toBe(true)
	})
})

describe('ClientFrame with times', () => {
	it('laps each phase by its name, and the phase that ends the frame as well', () => {
		const time = clock()
		const times = new PhaseTimes(time.now)
		const frame = new ClientFrame(
			[
				{ name: 'one', run: () => void time.pass(3) },
				{ name: 'two', run: () => (time.pass(7), false) },
				{ name: 'three', run: () => void time.pass(100) }
			],
			times
		)
		// not measuring: the phases run, nothing is timed
		expect(frame.run()).toBe(false)
		expect(times.sample().phases).toEqual([])
		times.enabled = true
		frame.run()
		frame.run()
		const phases = times.sample().phases
		expect(phases).toEqual([
			{ name: 'one', ms: 3 },
			{ name: 'two', ms: 7 }
		])
	})
})
