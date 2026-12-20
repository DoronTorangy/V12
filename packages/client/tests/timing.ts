/**
 * Clocks for the tests that hold a cost to a budget of time. A machine busy with other work (the other tests, other
 * builds) takes the processor away in the middle of a measure, or runs the test on a slower core: a budget against one
 * reading of the clock then fails for no fault of the code's. So a cost is the least of several measures (`least`),
 * and its budget is stretched by how much slower the machine does plain work just then (`slowed`)
 */

/** The least of `runs` timings of `run`, in milliseconds: what it costs when the machine lets it run */
export function least(run: () => unknown, runs = 10): number {
	let best = Infinity
	for (let i = 0; i < runs; i++) {
		const at = performance.now()
		run()
		best = Math.min(best, performance.now() - at)
	}
	return best
}

const numbers = Float64Array.from({ length: 200_000 }, (_, i) => (i * 7919) % 1013)
let kept = 0

/** Plain work, the same every time: square roots over 200,000 numbers */
function plain(): void {
	let sum = 0
	for (let i = 0; i < numbers.length; i++) sum += Math.sqrt(numbers[i] * numbers[i] + i)
	kept = sum
}

/** What `plain` takes on the machine the budgets were measured on (an M4 Pro), at rest: milliseconds */
const PLAIN_AT_REST = 0.14

/**
 * How many times slower than at rest the machine does plain work now: 1 on a quiet machine (and on a faster one), up
 * to `most` on a busy one. What a budget measured at rest is multiplied by; the `most` keeps code that became slow
 * failing however busy the machine is
 */
export function slowed(most = 4): number {
	for (let i = 0; i < 3; i++) plain()
	const now = least(plain, 20)
	if (!Number.isFinite(kept)) throw new Error('plain work came to nothing')
	return Math.min(most, Math.max(1, now / PLAIN_AT_REST))
}
