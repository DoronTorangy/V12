/**
 * The page's clock while a film is made (`film/pageClock.ts`) and what its frames wait for (`film/loads.ts`)
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { Loads } from '#client/client/film/loads'
import { type ClockedPage, PageClock } from '#client/client/film/pageClock'

/** A page with a clock of its own, that goes on only as the test says */
function page() {
	let now = 1000
	const frames: FrameRequestCallback[] = []
	const timeline = Object.create({
		get currentTime() {
			return now - 4
		}
	}) as { currentTime: number }
	const made = {
		performance: { now: () => now },
		Date: { now: () => 5_000_000 + now },
		setTimeout: vi.fn((_run: () => void, _ms?: number) => 7),
		clearTimeout: vi.fn(),
		setInterval: vi.fn(() => 8),
		clearInterval: vi.fn(),
		requestAnimationFrame: vi.fn((run: FrameRequestCallback) => frames.push(run)),
		cancelAnimationFrame: vi.fn(),
		reportError: vi.fn(),
		document: { timeline, getAnimations: () => [] }
	}
	return { made, page: made as unknown as ClockedPage & typeof made, timeline, pass: (ms: number) => (now += ms) }
}

describe('PageClock', () => {
	it('stands still however long the page takes, and goes on by what it is told', async () => {
		const { page: own, timeline, pass } = page()
		const clock = new PageClock(own)
		clock.install()
		pass(300)
		expect([own.performance.now(), own.Date.now(), timeline.currentTime]).toEqual([1000, 5_001_000, 996])
		for (let i = 1; i <= 60; i++) await clock.step((i * 1000) / 60)
		expect(own.performance.now()).toBe(2000)
		expect(timeline.currentTime).toBe(1996)
		expect(clock.realNow()).toBe(1300)
	})

	it('runs each frame once, handed the time of the page, those it asks for in the next', async () => {
		const { page: own } = page()
		const clock = new PageClock(own)
		clock.install()
		const seen: number[] = []
		const loop = (at: number) => {
			seen.push(at)
			own.requestAnimationFrame(loop)
		}
		own.requestAnimationFrame(loop)
		await clock.step(20)
		await clock.step(40)
		expect(seen).toEqual([1016, 1036])
	})

	it('runs what is due before the frame, in its order and each at its own time', async () => {
		const { page: own } = page()
		const clock = new PageClock(own)
		clock.install()
		const said: string[] = []
		const say = (what: string) => () => said.push(`${what} ${own.performance.now() - 1000}`)
		own.setTimeout(say('late'), 30)
		own.setTimeout(say('soon'), 5)
		const every = own.setInterval(say('every'), 12)
		own.setTimeout(() => own.setTimeout(say('after'), 4), 2)
		own.requestAnimationFrame(say('frame'))
		await clock.step(16)
		expect(said).toEqual(['soon 5', 'after 6', 'every 12', 'frame 16'])
		await clock.step(32)
		own.clearInterval(every)
		await clock.step(100)
		expect(said.slice(4)).toEqual(['every 24', 'late 30'])
	})

	it('lets promises settle between two callbacks, and says an error without stopping the frame', async () => {
		const { page: own } = page()
		const clock = new PageClock(own)
		clock.install()
		const said: string[] = []
		own.requestAnimationFrame(() => void Promise.resolve().then(() => said.push('settled')))
		own.requestAnimationFrame(() => {
			throw new Error('no')
		})
		own.requestAnimationFrame(() => said.push('next'))
		await clock.step(16)
		expect(said).toEqual(['settled', 'next'])
		expect(own.reportError).toHaveBeenCalledOnce()
	})

	it('has a frame call off another of the same one', async () => {
		const { page: own } = page()
		const clock = new PageClock(own)
		clock.install()
		const run = vi.fn()
		let other = 0
		own.requestAnimationFrame(() => own.cancelAnimationFrame(other))
		other = own.requestAnimationFrame(run)
		await clock.step(16)
		expect(run).not.toHaveBeenCalled()
	})

	it('leaves a timeout of nothing to the page', () => {
		const { page: own, made } = page()
		const { setTimeout } = made
		new PageClock(own).install()
		const yielded = () => {}
		own.setTimeout(yielded, 0)
		expect(setTimeout).toHaveBeenCalledWith(yielded, 0)
	})

	it('gives the page its own back, never earlier than it said, with what still waits', async () => {
		const { page: own, made, timeline, pass } = page()
		const real = { ...made }
		const clock = new PageClock(own)
		clock.install()
		await clock.step(500)
		const later = own.setTimeout(() => {}, 90)
		own.setTimeout(() => {}, 50)
		own.requestAnimationFrame(() => {})
		pass(20)
		clock.uninstall()
		// ahead of the page's own by what the film was made faster, and going on with it
		expect(own.performance.now()).toBe(1500)
		pass(100)
		expect([own.performance.now(), timeline.currentTime]).toEqual([1600, 1596])
		expect(real.setTimeout.mock.calls.map(([, ms]) => ms)).toEqual([90, 50])
		// one waiting since before is still called off by the id it was given then
		own.clearTimeout(later)
		expect(real.clearTimeout).toHaveBeenCalledWith(7)
		expect(real.requestAnimationFrame).toHaveBeenCalledOnce()
	})

	it('leaves nothing of itself where the film took longer than it lasts', async () => {
		const { page: own, made, timeline, pass } = page()
		const { requestAnimationFrame, setTimeout } = made
		const clock = new PageClock(own)
		clock.install()
		await clock.step(500)
		pass(2000)
		clock.uninstall()
		expect([own.performance.now(), timeline.currentTime]).toEqual([3000, 2996])
		expect(Object.getOwnPropertyNames(timeline)).toEqual([])
		// the page's own again, or at most bound to it
		own.requestAnimationFrame(() => {})
		own.setTimeout(() => {}, 90)
		expect(requestAnimationFrame).toHaveBeenCalledOnce()
		expect(setTimeout).toHaveBeenCalledOnce()
	})
})

describe('Loads', () => {
	afterEach(() => vi.useRealTimers())

	it('is settled once nothing loads, nor what a load led to', async () => {
		const loads = new Loads(() => performance.now())
		const said: string[] = []
		loads.wait(
			new Promise<void>((done) => setTimeout(done, 5)).then(() => {
				said.push('read')
				loads.wait(new Promise<void>((done) => setTimeout(done, 5)).then(() => void said.push('decoded')))
			})
		)
		loads.wait(Promise.reject(new Error('not there')))
		expect(await loads.settled()).toBe(0)
		expect(said).toEqual(['read', 'decoded'])
	})

	it('gives up on what does not end', async () => {
		let now = 0
		const loads = new Loads(() => (now += 1000))
		loads.wait(new Promise(() => {}))
		expect(await loads.settled()).toBe(1)
		expect(loads.count).toBe(0)
	})

	it('counts what the page fetches while it watches, and puts the page’s own back', async () => {
		let done!: () => void
		const fetch = () => new Promise<void>((resolve) => (done = resolve))
		const page = { fetch } as unknown as typeof globalThis
		const loads = new Loads(() => 0)
		loads.watch(page)
		void page.fetch('a')
		expect(loads.count).toBe(1)
		done()
		await loads.settled()
		expect(loads.count).toBe(0)
		loads.unwatch()
		expect(page.fetch).toBe(fetch)
	})
})
