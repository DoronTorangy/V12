/**
 * The baseline check (`scripts/baseline.mjs`, RV75): a run slower than the baseline past its tolerance fails, one
 * within it passes, one faster is said to be out of date, and a number the baseline has but the run lacks fails
 */
import { describe, expect, it } from 'vitest'
import { baselineOf, compare, compareFrames, framesOf, readRecorded, RUN, TOLERANCE } from '../scripts/baseline.mjs'

const baseline = {
	tolerance: { ms: 0.3, KB: 0.05 },
	medians: { tick: { value: 1, unit: 'ms' }, 'net 4x500, per seat a second': { value: 100, unit: 'KB' } }
}

describe('the bench baseline', () => {
	it('reads what the benches recorded, a line each, the last of a name kept', () => {
		const text = '{"name":"tick","value":2,"unit":"ms"}\n\n{"name":"tick","value":1.1,"unit":"ms"}\n'
		expect(readRecorded(text)).toEqual({ tick: { value: 1.1, unit: 'ms' } })
	})

	it('passes within the tolerance, fails past it', () => {
		expect(compare(baseline, { tick: { value: 1.29, unit: 'ms' }, 'net 4x500, per seat a second': { value: 104, unit: 'KB' } }).failed).toBe(false)
		const slower = compare(baseline, { tick: { value: 1.31, unit: 'ms' }, 'net 4x500, per seat a second': { value: 100, unit: 'KB' } })
		expect(slower.failed).toBe(true)
		expect(slower.lines[0]).toMatch(/^✗ tick: .*slower than the baseline/)
		// sizes hold to a tighter tolerance than times
		expect(compare(baseline, { tick: { value: 1, unit: 'ms' }, 'net 4x500, per seat a second': { value: 106, unit: 'KB' } }).failed).toBe(true)
	})

	it('says a faster run makes the baseline out of date, without failing', () => {
		const faster = compare(baseline, { tick: { value: 0.5, unit: 'ms' }, 'net 4x500, per seat a second': { value: 100, unit: 'KB' } })
		expect(faster.failed).toBe(false)
		expect(faster.lines[0]).toMatch(/^↓ tick: .*out of date/)
	})

	it('fails where a number of the baseline was not measured, and a row of its own tolerance wins', () => {
		expect(compare(baseline, { tick: { value: 1, unit: 'ms' } })).toMatchObject({ failed: true })
		const own = { medians: { tick: { value: 1, unit: 'ms', tolerance: 1 } } }
		expect(compare(own, { tick: { value: 1.9, unit: 'ms' } }).failed).toBe(false)
	})

	it('writes a baseline that a run of the same numbers passes', () => {
		const measured = { tick: { value: 1.234567, unit: 'ms' } }
		const written = baselineOf(measured, { commit: 'abc', date: '2026-10-22', machine: 'here' })
		expect(written.medians.tick).toEqual({ value: 1.2346, unit: 'ms' })
		expect(written.tolerance).toEqual(TOLERANCE)
		expect(compare(written, measured).failed).toBe(false)
	})

	it('runs only the benches the baseline holds', () => {
		const tests = new RegExp(RUN.tests)
		expect(tests.test('a tick of the simulation')).toBe(true)
		expect(tests.test('a tick of the simulation, 1000 actors')).toBe(true)
		expect(tests.test('a tick of the simulation, in bushes')).toBe(false)
		expect(tests.test('client frame')).toBe(true)
		expect(tests.test('snapshot networking, by seats and units (A2)')).toBe(true)
	})

	describe('the frames of the real card (PF8)', () => {
		const run = (frame, load = 5, draws = 600) => ({
			usual: { frame, cpu: frame, gpu: frame, draws },
			out: { frame, cpu: frame, gpu: frame, draws },
			load
		})
		const set = (frames, load, draws) => ({ moot: frames.map((frame) => run(frame, load, draws)) })
		const base = framesOf(set([8, 9, 10, 11, 12, 9, 10], 6))

		it("keeps each metric's median, lowest and highest, and the load of the runs", () => {
			const entry = base.cases['moot usual zoom']
			expect(entry.metrics.frame).toEqual({ median: 10, min: 8, max: 12 })
			expect(entry.load).toEqual({ median: 6, min: 6, max: 6 })
			expect(entry.runs).toBe(7)
			expect(Object.keys(base.cases)).toEqual(['moot usual zoom', 'moot zoomed out'])
		})

		it('does not call a change what the spread explains, and calls one past it', () => {
			// spread (12 - 8) / 10 = 40%, half of it 20%: 11.9 is within, 12.1 is not
			expect(compareFrames(base, framesOf(set([11.9, 11.9, 11.9, 11.9, 11.9], 6))).failed).toBe(false)
			const slower = compareFrames(base, framesOf(set([12.1, 12.1, 12.1, 12.1, 12.1], 6)))
			expect(slower.failed).toBe(true)
			expect(slower.lines[0]).toMatch(/^✗ moot usual zoom, frame: .*slower than the baseline/)
		})

		it('does not blame the code where the machine was busier, nor judge on fewer than 5 runs', () => {
			const busy = compareFrames(base, framesOf(set([14, 14, 14, 14, 14], 12)))
			expect(busy.failed).toBe(false)
			expect(busy.lines[0]).toMatch(/^\? .*busier/)
			const few = compareFrames(base, framesOf(set([20, 20, 20], 6)))
			expect(few.failed).toBe(false)
			expect(few.lines[0]).toMatch(/not judged/)
		})

		it('holds draws to 2%, whatever the load', () => {
			expect(compareFrames(base, framesOf(set([10, 10, 10, 10, 10], 6, 611))).failed).toBe(false)
			expect(compareFrames(base, framesOf(set([10, 10, 10, 10, 10], 20, 613))).failed).toBe(true)
		})

		it('fails where the baseline has no frames or a case was not measured', () => {
			expect(compareFrames(undefined, base).failed).toBe(true)
			expect(compareFrames(base, { cases: {} }).failed).toBe(true)
		})
	})
})

// a grass run (GRASS-PLAN GR2, `frames/scenarios/grass.mjs`) is judged by its own metrics, counts exactly
describe('a grass run judged against its baseline', () => {
	const metrics = { frame: { unit: 'ms', slack: 0.1 }, foliageTris: { unit: 'Mtris', slack: 0.02, exact: true } }
	const entry = (frame, tris, load = 4) => ({
		runs: 3,
		metrics: { frame: { median: frame, min: frame * 0.8, max: frame * 1.2 }, foliageTris: { median: tris, min: tris, max: tris } },
		load: { median: load, min: load, max: load }
	})
	it('passes within the spread, fails a count past its slack whatever the load', () => {
		const base = { cases: { 'meadow still': entry(3, 1.57) } }
		expect(compareFrames(base, { cases: { 'meadow still': entry(3.2, 1.57) } }, { metrics, minRuns: 3 }).failed).toBe(false)
		const more = compareFrames(base, { cases: { 'meadow still': entry(3, 1.7, 20) } }, { metrics, minRuns: 3 })
		expect(more.failed).toBe(true)
		expect(more.lines.find((line) => line.includes('foliageTris'))).toMatch(/^✗/)
		// a time slower on a busier machine is said, not failed
		const busier = compareFrames(base, { cases: { 'meadow still': entry(6, 1.57, 20) } }, { metrics, minRuns: 3 })
		expect(busier.failed).toBe(false)
	})
})
