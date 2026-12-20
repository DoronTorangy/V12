/**
 * The clock a cinematic runs on. Nothing in a cinematic reads the wall's time: every tween, wait, line and lane of a
 * cut counts the seconds of this clock, which the screen moves (`advance`, every frame, by the frame's seconds times
 * the clock's rate). So a pause menu holds a cinematic by holding its clock; slow motion of a cinematic is a rate
 * below 1; the editor scrubs by seeking it; a loop is the clock going back to a time. The game's own time is another
 * matter (`hold`, `session.can.pace`): a paused cinematic with `hold` keeps the game held, and one without lets it go on
 *
 * Deterministic in the sense of the screen: the same calls give the same times, so a preview in the editor and a play
 * in the game agree
 */

/**
 * A stretch of a cinematic played over and over
 *
 * @beta
 */
export interface CutLoop {
	/** The time the loop goes back to, in seconds of the cut's clock */
	from: number
	/** The time at which it goes back, in seconds of the cut's clock */
	to: number
}

/**
 * The clock a cinematic runs on: see the top of this file
 *
 * @beta
 */
export class CutClock {
	/** Seconds since the cinematic began, on this clock */
	time = 0
	/** How fast it goes against the screen: 1 is as fast; 0.5 slow motion; 0 holds (as `paused` does) */
	rate = 1
	/** Held: `advance` moves nothing until `resume` */
	paused = false
	/** Goes back to `from` as it reaches `to`: the editor playing a stretch over and over */
	loop: CutLoop | null = null
	/** What stands it still for now, besides a pause: a line that waits to be moved on (`hold`) */
	private holds = 0
	private readonly seekListeners = new Set<(time: number, from: number) => void>()
	private readonly rateListeners = new Set<(rate: number) => void>()
	private readonly pauseListeners = new Set<(paused: boolean) => void>()

	/**
	 * Moves the clock on by `dt` seconds of the screen, at its rate; nothing while paused. Gives back the seconds of
	 * its own it moved, for the timers that count them. Reaching the end of a loop is a seek to its start
	 */
	advance(dt: number): number {
		if (this.paused || this.holds > 0 || this.rate <= 0 || dt <= 0) return 0
		const step = dt * this.rate
		this.time += step
		const loop = this.loop
		if (loop && this.time >= loop.to && loop.to > loop.from) this.seek(loop.from + ((this.time - loop.from) % (loop.to - loop.from)))
		return step
	}

	/** Jumps to a time: the lanes are played again from there (what listens, `onSeek`, sees to that) */
	seek(time: number): void {
		const from = this.time
		this.time = Math.max(time, 0)
		for (const listener of [...this.seekListeners]) listener(this.time, from)
	}

	/** Sets how fast it goes (see `rate`), and tells what listens */
	setRate(rate: number): void {
		const next = Math.max(rate, 0)
		if (next === this.rate) return
		this.rate = next
		for (const listener of [...this.rateListeners]) listener(next)
	}

	/**
	 * Stands the clock still until what it gives back is called: a line of dialog that waits to be moved on, so the
	 * picture stands on it. Not a pause (no `pause` hook, the transport's state as it is); holds add up, and the
	 * clock goes on once every one is let go
	 */
	hold(): () => void {
		this.holds++
		let letGo = false
		return () => {
			if (letGo) return
			letGo = true
			this.holds--
		}
	}

	/** Something stands it still (`hold`) */
	get held(): boolean {
		return this.holds > 0
	}

	/** Stops the clock and tells those listening that it is paused; nothing when it already is */
	pause(): void {
		if (this.paused) return
		this.paused = true
		for (const listener of [...this.pauseListeners]) listener(true)
	}

	/** Starts the clock again and tells those listening; nothing when it is not paused */
	resume(): void {
		if (!this.paused) return
		this.paused = false
		for (const listener of [...this.pauseListeners]) listener(false)
	}

	/** Hears every seek, with the time jumped to and the time jumped from. Gives back what stops hearing */
	onSeek(listener: (time: number, from: number) => void): () => void {
		this.seekListeners.add(listener)
		return () => this.seekListeners.delete(listener)
	}

	/** Hears every change of rate */
	onRate(listener: (rate: number) => void): () => void {
		this.rateListeners.add(listener)
		return () => this.rateListeners.delete(listener)
	}

	/** Hears every pause and resume */
	onPause(listener: (paused: boolean) => void): () => void {
		this.pauseListeners.add(listener)
		return () => this.pauseListeners.delete(listener)
	}
}
