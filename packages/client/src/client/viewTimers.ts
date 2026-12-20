/**
 * Timers of the screen: fade a panel out in three seconds, flash a button twice, move the camera along a curve. They
 * go by the frames the client draws, and are cleared when the game is disposed, so nothing set by a game that is over
 * goes off in the next one. For what the screen shows only: what changes the game is the rules' (`world.timers`),
 * which every player's machine counts the same and a save keeps
 */

/**
 * Curves for a tween: how far along it is, 0..1, for how far along the time is, 0..1
 *
 * @beta
 */
export const ease = {
	linear: (t: number) => t,
	inQuad: (t: number) => t * t,
	outQuad: (t: number) => 1 - (1 - t) * (1 - t),
	inOutQuad: (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2),
	inOutCubic: (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2),
	/** Goes a little past the end and comes back */
	outBack: (t: number) => 1 + 2.70158 * (t - 1) ** 3 + 1.70158 * (t - 1) ** 2,
	// the rest of the set a game maker knows from easings.net, Unity's DOTween and Godot's Tween: in starts slowly,
	// out ends slowly, inOut both; sine the gentlest, then quad, cubic, quart, expo; circ a quarter circle; back
	// overshoots; elastic springs past and back; bounce bounces at the end
	inCubic: (t: number) => t * t * t,
	outCubic: (t: number) => 1 - (1 - t) ** 3,
	inQuart: (t: number) => t ** 4,
	outQuart: (t: number) => 1 - (1 - t) ** 4,
	inOutQuart: (t: number) => (t < 0.5 ? 8 * t ** 4 : 1 - (-2 * t + 2) ** 4 / 2),
	inSine: (t: number) => 1 - Math.cos((t * Math.PI) / 2),
	outSine: (t: number) => Math.sin((t * Math.PI) / 2),
	inOutSine: (t: number) => -(Math.cos(Math.PI * t) - 1) / 2,
	inExpo: (t: number) => (t <= 0 ? 0 : 2 ** (10 * t - 10)),
	outExpo: (t: number) => (t >= 1 ? 1 : 1 - 2 ** (-10 * t)),
	inOutExpo: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : t < 0.5 ? 2 ** (20 * t - 10) / 2 : (2 - 2 ** (-20 * t + 10)) / 2),
	inCirc: (t: number) => 1 - Math.sqrt(1 - Math.min(1, t) ** 2),
	outCirc: (t: number) => Math.sqrt(1 - (Math.max(0, t) - 1) ** 2),
	inOutCirc: (t: number) => (t < 0.5 ? (1 - Math.sqrt(1 - (2 * t) ** 2)) / 2 : (Math.sqrt(1 - (-2 * t + 2) ** 2) + 1) / 2),
	/** Goes back a little first, then on */
	inBack: (t: number) => 2.70158 * t ** 3 - 1.70158 * t * t,
	inOutBack: (t: number) =>
		t < 0.5 ? ((2 * t) ** 2 * ((2.5949095 + 1) * 2 * t - 2.5949095)) / 2 : ((2 * t - 2) ** 2 * ((2.5949095 + 1) * (t * 2 - 2) + 2.5949095) + 2) / 2,
	/** Springs past the end and back, settling */
	outElastic: (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : 2 ** (-10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
	/** Bounces at the end, as a ball dropped */
	outBounce: (t: number) => {
		const n = 7.5625
		const d = 2.75
		if (t < 1 / d) return n * t * t
		if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75
		if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375
		return n * (t -= 2.625 / d) * t + 0.984375
	}
}

/**
 * An easing curve: takes the progress of a tween from 0 to 1 and gives back the eased progress
 *
 * @beta
 */
export type Ease = (t: number) => number

interface Timer {
	id: number
	/** Seconds until it goes off, or until a tween is over */
	left: number
	/** Seconds between two times, for one that repeats. The length of a tween */
	every?: number
	/** How many more times it goes off after the next, for one that repeats so many times */
	times?: number
	run: (t: number) => void
	tween?: { ease: Ease; onEnd?: () => void }
}

/**
 * Timers and tweens of a view, stepped by seconds as the frame runs: `after` and `every` call back, a tween drives a value over time with an `Ease`
 *
 * @beta
 */
export class ViewTimers {
	private readonly timers: Timer[] = []
	private next = 1

	/** Runs `run` once, `seconds` from now. Returns its id, for `cancel` */
	after(seconds: number, run: () => void): number {
		return this.add({ left: seconds, run: () => run() })
	}

	/** Runs `run` every `seconds`: `times` times, or until cancelled */
	every(seconds: number, run: () => void, times?: number): number {
		if (times !== undefined && times < 1) return 0
		return this.add({ left: seconds, every: seconds, times: times === undefined ? undefined : times - 1, run: () => run() })
	}

	/**
	 * Calls `step` every frame for `seconds`, with how far along it is, 0..1, through `ease`; with 1 at the end, then
	 * `onEnd`. For whatever moves or fades on the screen
	 */
	tween(seconds: number, step: (t: number) => void, options: { ease?: Ease; onEnd?: () => void } = {}): number {
		return this.add({
			left: Math.max(seconds, 0),
			every: Math.max(seconds, 1e-6),
			run: step,
			tween: { ease: options.ease ?? ease.inOutQuad, onEnd: options.onEnd }
		})
	}

	/** Stops a timer or a tween. Whether it was still going */
	cancel(id: number): boolean {
		const index = this.timers.findIndex((timer) => timer.id === id)
		if (index < 0) return false
		this.timers.splice(index, 1)
		return true
	}

	/** How many are going */
	get size(): number {
		return this.timers.length
	}

	/** Moves time on by `dt` seconds: what is due goes off. The client calls it every frame */
	update(dt: number): void {
		// a copy: what goes off may set or cancel others
		for (const timer of [...this.timers]) {
			if (!this.timers.includes(timer)) continue
			timer.left -= dt
			if (timer.tween) {
				const done = timer.left <= 0
				timer.run(timer.tween.ease(done ? 1 : 1 - timer.left / timer.every!))
				if (!done) continue
				this.cancel(timer.id)
				timer.tween.onEnd?.()
				continue
			}
			if (timer.left > 0) continue
			if (timer.every === undefined || timer.times === 0) this.cancel(timer.id)
			else {
				timer.left += timer.every
				if (timer.times !== undefined) timer.times--
			}
			timer.run(1)
		}
	}

	/** Stops everything: the game is over */
	clear(): void {
		this.timers.length = 0
	}

	private add(timer: Omit<Timer, 'id'>): number {
		const id = this.next++
		this.timers.push({ id, ...timer })
		return id
	}
}
