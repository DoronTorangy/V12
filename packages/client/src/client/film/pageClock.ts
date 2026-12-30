/**
 * The page's clock, in the hands of whoever films it (`record.ts`): from `install` on, time goes on only by `step`, and
 * by exactly what it is told, however long the frame took to draw.
 *
 * It stands over the page's own functions and not beside them, for one reason: a frame of a game is moved by many
 * hands (the renderer's loop, the client's phases, the units' leases, the typewriter of a line, a game's own code, a
 * library's), and each reads time where it needs it: `performance.now`, `Date.now`, `requestAnimationFrame`,
 * `document.timeline`, a timeout, a CSS animation. A clock handed around would be one more thing each of them has to
 * remember, and the one that forgot would be seen only in the film. So for as long as the film is made they all answer
 * from here, in one place, and are the page's own again after (`uninstall`).
 *
 * What is not game time stays the page's: a timeout of 0 (a yield, not a wait), `requestIdleCallback`, the network, `new Date()`.
 * Work given so many milliseconds a frame (`performance.now() - began < budget`) is all done in its frame, as no time
 * passes inside one: a film has none of it still to come.
 */

/** The page as the clock needs it: the window, or a test's stand-in */
export type ClockedPage = Pick<
	typeof globalThis,
	| 'performance'
	| 'Date'
	| 'setTimeout'
	| 'clearTimeout'
	| 'setInterval'
	| 'clearInterval'
	| 'requestAnimationFrame'
	| 'cancelAnimationFrame'
	| 'reportError'
> & { document?: Document }

interface Timer {
	/** When it is due, in milliseconds passed */
	at: number
	every?: number
	run: () => void
}

/** The ids given out: far over a browser's own, which count from 1, so that each is told from the other */
const FIRST_ID = 2 ** 40
/** Turns of the promise queue between two callbacks: a browser empties it whole there, which a page's code cannot ask for */
const TURNS = 8

export class PageClock {
	private readonly real: Pick<
		ClockedPage,
		'setTimeout' | 'clearTimeout' | 'setInterval' | 'clearInterval' | 'requestAnimationFrame' | 'cancelAnimationFrame'
	> & { now: () => number; date: () => number }
	private installed = false
	/** Reads the page's own timeline, whatever stands over it */
	private timeline?: () => unknown
	/** Milliseconds passed since it was installed */
	private passed = 0
	/** What each of the page's clocks said as it was installed */
	private began = { now: 0, date: 0, shown: 0 }
	private nextId = FIRST_ID
	private readonly timers = new Map<number, Timer>()
	private frames = new Map<number, FrameRequestCallback>()
	/** The callbacks of the frame running now: one of them may call off another */
	private running = new Map<number, FrameRequestCallback>()
	/** What was still waiting as the page's clock was given back: its id here, and the page's own since */
	private readonly handed = new Map<number, unknown>()
	/** The page's animations held here, and when each would have begun */
	private readonly animations = new Map<Animation, number>()

	constructor(private readonly page: ClockedPage = globalThis) {
		const { performance, Date } = page
		this.real = {
			now: performance.now.bind(performance),
			date: Date.now.bind(Date),
			setTimeout: page.setTimeout.bind(page) as typeof setTimeout,
			clearTimeout: page.clearTimeout.bind(page),
			setInterval: page.setInterval.bind(page) as typeof setInterval,
			clearInterval: page.clearInterval.bind(page),
			requestAnimationFrame: page.requestAnimationFrame.bind(page),
			cancelAnimationFrame: page.cancelAnimationFrame.bind(page)
		}
	}

	/** Milliseconds of the page's real time, whatever the page is told */
	realNow(): number {
		return this.real.now()
	}

	/** The page's own next frame, or a tenth of a second where it draws none (a tab out of sight) */
	realFrame(): Promise<void> {
		return new Promise((done) => {
			const timer = this.real.setTimeout(done, 100)
			this.real.requestAnimationFrame(() => {
				this.real.clearTimeout(timer)
				done()
			})
		})
	}

	/** So many milliseconds of real time */
	realWait(ms: number): Promise<void> {
		return new Promise((done) => void this.real.setTimeout(done, ms))
	}

	/** Takes the page's clock, and stands still. At once, so that it may be called from inside a frame */
	install(): void {
		if (this.installed) return
		this.installed = true
		const { page, real, began } = this
		const { timeline } = page.document ?? {}
		began.now = real.now()
		began.date = real.date()
		began.shown = typeof timeline?.currentTime === 'number' ? timeline.currentTime : began.now
		if (timeline) {
			// (how the page itself reads it: its own property where a film before left one, else the browser's)
			const holds = Object.getOwnPropertyDescriptor(timeline, 'currentTime') ? timeline : (Object.getPrototypeOf(timeline) as object)
			const read = Object.getOwnPropertyDescriptor(holds, 'currentTime')?.get
			this.timeline = read && (() => read.call(timeline))
		}
		this.passed = 0
		page.performance.now = () => began.now + this.passed
		page.Date.now = () => Math.floor(began.date + this.passed)
		// (an own property over the prototype's: taken away again, the timeline is as it was)
		if (timeline) Object.defineProperty(timeline, 'currentTime', { configurable: true, get: () => began.shown + this.passed })
		page.requestAnimationFrame = (callback) => {
			this.frames.set(++this.nextId, callback)
			return this.nextId
		}
		const timer =
			(own: typeof setTimeout, repeats: boolean) =>
			(run: TimerHandler, ms?: number, ...args: unknown[]): number => {
				if (typeof run !== 'function' || !(ms! > 0)) return own(run as () => void, ms, ...args) as unknown as number
				this.timers.set(++this.nextId, { at: this.passed + ms!, run: () => run(...args), ...(repeats && { every: Math.max(ms!, 1) }) })
				return this.nextId
			}
		page.setTimeout = timer(real.setTimeout, false) as unknown as typeof setTimeout
		page.setInterval = timer(real.setInterval as unknown as typeof setTimeout, true) as unknown as typeof setInterval
		const clear = (own: (id: never) => void) => (id: unknown) => {
			if (this.timers.delete(id as number) || this.frames.delete(id as number) || this.running.delete(id as number)) return
			own((this.handed.get(id as number) ?? id) as never)
			this.handed.delete(id as number)
		}
		page.clearTimeout = clear(real.clearTimeout) as typeof clearTimeout
		page.clearInterval = clear(real.clearInterval) as typeof clearInterval
		page.cancelAnimationFrame = clear(real.cancelAnimationFrame) as typeof cancelAnimationFrame
		this.animate()
	}

	/**
	 * Time goes on to `ms` after it was installed: the timeouts due on the way run, each at its own time, then the frame's
	 * callbacks. Settles in the task it was called in, so a canvas drawn by one of them can still be read
	 */
	async step(ms: number): Promise<void> {
		for (;;) {
			let due: [number, Timer] | undefined
			for (const entry of this.timers) if (entry[1].at <= ms && (!due || entry[1].at < due[1].at)) due = entry
			if (!due) break
			const [id, timer] = due
			this.passed = Math.max(this.passed, timer.at)
			if (timer.every) timer.at += timer.every
			else this.timers.delete(id)
			this.run(timer.run)
			await turns()
		}
		this.passed = ms
		this.animate()
		this.running = this.frames
		this.frames = new Map()
		for (const callback of this.running.values()) {
			this.run(() => callback(this.began.shown + this.passed))
			await turns()
		}
		this.running = new Map()
		// those begun in this frame stand at their start
		this.animate()
	}

	private run(callback: () => void): void {
		try {
			callback()
		} catch (error) {
			// as the page has it: said, and the others run all the same
			this.page.reportError(error)
		}
	}

	/** The page's CSS animations and transitions, which go by the browser's own clock: held, and put where this one is */
	private animate(): void {
		for (const animation of this.page.document?.getAnimations?.() ?? []) {
			let began = this.animations.get(animation)
			if (began === undefined) {
				if (animation.playState !== 'running') continue
				const rate = animation.playbackRate || 1
				began = this.passed - Number(animation.currentTime ?? 0) / rate
				this.animations.set(animation, began)
				animation.pause()
			}
			const time = (this.passed - began) * (animation.playbackRate || 1)
			const end = Number(animation.effect?.getComputedTiming().endTime ?? Infinity)
			if (time < end) animation.currentTime = time
			else {
				this.animations.delete(animation)
				animation.finish()
			}
		}
	}

	/**
	 * The page's clock is the page's again: what still waits here waits there for what is left of it. Time never goes back:
	 * after a film made faster than it plays, the page stays ahead of its own clock by the difference
	 */
	uninstall(): void {
		if (!this.installed) return
		this.installed = false
		const { page, real, handed, began } = this
		const ahead = Math.max(began.now + this.passed - real.now(), 0)
		const { timeline } = page.document ?? {}
		// (a clear of an id given out here still has to find what became of it: those three stay, and pass on the rest)
		page.performance.now = ahead ? () => real.now() + ahead : real.now
		page.Date.now = real.date
		if (timeline) delete (timeline as { currentTime?: unknown }).currentTime
		page.requestAnimationFrame = real.requestAnimationFrame
		if (ahead) {
			const { timeline: own } = this
			if (timeline && own) Object.defineProperty(timeline, 'currentTime', { configurable: true, get: () => Number(own()) + ahead })
			page.requestAnimationFrame = (callback) => real.requestAnimationFrame((now) => callback(now + ahead))
		}
		page.setTimeout = real.setTimeout
		page.setInterval = real.setInterval
		for (const [id, { at, every, run }] of this.timers)
			handed.set(id, every ? real.setInterval(run, every) : real.setTimeout(() => (handed.delete(id), run()), Math.max(at - this.passed, 0)))
		for (const [id, callback] of this.frames)
			handed.set(
				id,
				page.requestAnimationFrame((now) => (handed.delete(id), callback(now)))
			)
		this.timers.clear()
		this.frames.clear()
		for (const animation of this.animations.keys()) animation.play()
		this.animations.clear()
	}
}

/** The promises settled by now and what waits on them, a few deep */
async function turns(): Promise<void> {
	for (let i = 0; i < TURNS; i++) await undefined
}
