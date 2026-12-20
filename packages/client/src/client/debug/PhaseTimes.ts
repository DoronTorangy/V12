/** A frame over this many milliseconds is a hitch: a frame at 30 a second is 33 ms, and slower is felt */
export const HITCH_MS = 33

/** How many hitches the log keeps: the latest */
export const HITCH_LOG = 20

/**
 * How long one phase of the frame takes, averaged over the last second
 *
 * @beta
 */
export interface PhaseSample {
	/** The phase's name: one of `CLIENT_PHASES`, the editor's own, or a part of one (`of`) */
	name: string
	/** Set for a part of a phase (`fog` of `world`): its time is inside the phase's, not beside it */
	of?: string
	/** Milliseconds a frame, over the frames of the last second */
	ms: number
}

/**
 * A frame that took over `HITCH_MS`, and the phase that took most of it
 *
 * @beta
 */
export interface Hitch {
	/** Seconds ago, when it was read */
	ago: number
	/** From the start of the frame to the start of the next, in milliseconds */
	frameMs: number
	/** The phase of the frame with the longest time, or `between frames` where the phases add up to under half of it (the browser, or the card) */
	phase: string
	/** The time of the frame's longest phase, in milliseconds */
	phaseMs: number
	/** The part of that phase with the longest time, where it has parts */
	part?: string
	/** The time of that phase's longest part, in milliseconds; none where it has no parts */
	partMs?: number
}

/** One frame's times, per phase, as `PhaseTimes` keeps them */
interface FrameTimes {
	/** When the frame ended (the next began) */
	at: number
	ms: Float64Array
}

/** A hitch as kept: when it was, instead of how long ago */
type Kept = Omit<Hitch, 'ago'> & { at: number }

/**
 * How long each phase of the frame takes, with a pair of clock reads around it (`stamp`, `lap`), and the frames that
 * hitched: the 📊 window's and the editor's Metrics. Off, a read is the test of a flag and nothing is kept; on, a lap
 * is a clock read and an array write, and a frame makes nothing anew once its phases have been seen
 *
 * @beta
 */
export class PhaseTimes {
	/** Whether the phases are timed: on while someone looks (`PerfStats.enabled`) */
	enabled = false
	private readonly names: string[] = []
	private readonly parents: (string | undefined)[] = []
	private readonly index = new Map<string, number>()
	private current = new Float64Array(32)
	/** The frames of the last second, the oldest first */
	private readonly window: FrameTimes[] = []
	private readonly spare: FrameTimes[] = []
	private readonly log: Kept[] = []
	/** When the frame under way began: undefined before the first */
	private began: number | undefined

	constructor(private readonly now: () => number = () => performance.now()) {}

	/** The clock, for a lap to be taken from: 0 while nobody looks */
	stamp(): number {
		return this.enabled ? this.now() : 0
	}

	/**
	 * Adds the time since `since` to the phase `name` (a part of the phase `of`, if it is), and gives back the clock, to
	 * chain the next lap from: `t = times.lap('fog', t, 'world')`. Nothing while nobody looks
	 */
	lap(name: string, since: number, of?: string): number {
		if (!this.enabled) return 0
		const now = this.now()
		let at = this.index.get(name)
		if (at === undefined) {
			at = this.names.length
			this.index.set(name, at)
			this.names.push(name)
			this.parents.push(of)
			if (at >= this.current.length) {
				const grown = new Float64Array(this.current.length * 2)
				grown.set(this.current)
				this.current = grown
			}
		}
		this.current[at] += now - since
		return now
	}

	/** A frame begins: the one before it is done, with the time it took from its start to this one's */
	frame(): void {
		if (!this.enabled) return
		const at = this.now()
		if (this.began !== undefined) this.finish(at, at - this.began)
		this.began = at
		this.current.fill(0)
	}

	private finish(at: number, interval: number): void {
		const done = this.spare.pop() ?? { at: 0, ms: new Float64Array(this.current.length) }
		if (done.ms.length < this.current.length) done.ms = new Float64Array(this.current.length)
		done.ms.set(this.current)
		done.at = at
		this.window.push(done)
		while (this.window.length && at - this.window[0].at > 1000) this.spare.push(this.window.shift()!)
		// a frame of seconds is a tab that was hidden, or a game paused for a dialog: not a hitch of the frame
		if (interval > HITCH_MS && interval < 1000) this.hitched(at, interval)
	}

	private hitched(at: number, interval: number): void {
		const { names, parents, current } = this
		let phase = -1
		let sum = 0
		for (let i = 0; i < names.length; i++) {
			if (parents[i] !== undefined) continue
			sum += current[i]
			if (phase < 0 || current[i] > current[phase]) phase = i
		}
		let hitch: Kept
		if (phase < 0 || sum < interval / 2) hitch = { at, frameMs: interval, phase: 'between frames', phaseMs: Math.max(0, interval - sum) }
		else {
			hitch = { at, frameMs: interval, phase: names[phase], phaseMs: current[phase] }
			let part = -1
			for (let i = 0; i < names.length; i++) if (parents[i] === names[phase] && (part < 0 || current[i] > current[part])) part = i
			if (part >= 0) {
				hitch.part = names[part]
				hitch.partMs = current[part]
			}
		}
		this.log.push(hitch)
		if (this.log.length > HITCH_LOG) this.log.shift()
	}

	/** Each phase's time a frame over the last second, a phase followed by its parts, and the hitches, the latest last */
	sample(): { phases: PhaseSample[]; hitches: Hitch[] } {
		const frames = this.window.length
		const average = (i: number) => {
			let total = 0
			for (const each of this.window) total += i < each.ms.length ? each.ms[i] : 0
			return frames ? total / frames : 0
		}
		const phases: PhaseSample[] = []
		const { names, parents } = this
		for (let i = 0; i < names.length; i++) {
			if (parents[i] !== undefined) continue
			phases.push({ name: names[i], ms: average(i) })
			for (let j = 0; j < names.length; j++) if (parents[j] === names[i]) phases.push({ name: names[j], of: names[i], ms: average(j) })
		}
		const now = this.now()
		const hitches = this.log.map(({ at, ...hitch }) => ({ ago: (now - at) / 1000, ...hitch }))
		return { phases, hitches }
	}

	/** Forgets the frames and the log: measuring starts over */
	clear(): void {
		for (const each of this.window.splice(0)) this.spare.push(each)
		this.log.length = 0
		this.began = undefined
		this.current.fill(0)
	}
}
