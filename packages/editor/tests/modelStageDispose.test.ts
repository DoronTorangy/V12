/**
 * A stage disposed mid-compile (master plan FK3): what is torn down waits for the compiles under way, and not for ever
 * on one that never answers (`settledWithin`)
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settledWithin } from '#editor/editor/ModelStage'

describe('settling within a while', () => {
	beforeEach(() => vi.useFakeTimers())
	afterEach(() => vi.useRealTimers())

	it('settles at once with nothing to wait for, and once everything has settled, failures too', async () => {
		let done = false
		void settledWithin([], 1000).then(() => (done = true))
		await Promise.resolve()
		expect(done).toBe(true)
		let resolve!: () => void
		let reject!: (error: unknown) => void
		const a = new Promise<void>((r) => (resolve = r))
		const b = new Promise<void>((_, r) => (reject = r))
		let settled = false
		void settledWithin([a, b], 1000).then(() => (settled = true))
		await vi.advanceTimersByTimeAsync(10)
		expect(settled).toBe(false)
		resolve()
		await vi.advanceTimersByTimeAsync(0)
		expect(settled).toBe(false)
		reject(new Error('no'))
		await vi.advanceTimersByTimeAsync(0)
		expect(settled).toBe(true)
	})

	it('gives up waiting after the time given on a promise that never answers', async () => {
		const never = new Promise<void>(() => undefined)
		let settled = false
		void settledWithin([never], 500).then(() => (settled = true))
		await vi.advanceTimersByTimeAsync(499)
		expect(settled).toBe(false)
		await vi.advanceTimersByTimeAsync(1)
		expect(settled).toBe(true)
	})
})
