import { errorFields } from '@v12-engine/engine'
import type { ClipEnd, Cut, CutStep, RunningClip } from '../cinematic'
import { ease as curves } from '../viewTimers'
import { type CinematicDef, cinematicLength, isKey, type Key, type LaneData, type LaneItem, type Marker, type RefDef } from './def'
import type { LaneDef, LaneRun } from './lanes'

/**
 * Seconds a clip whose length no lane can tell (a model's clip: the screen does not know it ahead) is taken to be
 * going for after its start, for a seek into it: one seeked into sooner plays from so far in, one later is over
 */
const UNKNOWN_CLIP_SPAN = 3

/** How many times a marker may be gone back to before a loop is stopped */
const MARKER_VISITS = 20

/** A lane of a def being played: its items, the lane's def that plays them, and the lane as the file has it */
interface PlayedLane {
	items: LaneItem[]
	lane: LaneDef
	data: LaneData
}

/**
 * What a cut plays of cinematics as data (`cut.defs`): the defs playing on the cut's clock (`play`), their markers,
 * sections, cues and loops, and playing them again from a time when the clock is seeked. The cut's `play`, `section`,
 * `seekTo`, `cue` and the rest are this, under the names the docs give them
 *
 * @beta
 */
export class CutDefs {
	/** The defs playing, each with how to play it again from a time: what a seek calls */
	private readonly replays = new Set<(from: number) => void>()
	/** The markers of the defs played, by name: the time of the cut each is at */
	private readonly marks = new Map<string, number>()
	/** The times of the section markers of the defs played, on the cut's clock */
	private readonly sections = new Set<number>()
	/** Where each def playing ends, on the cut's clock: what `end` seeks to */
	private readonly ends = new Set<number>()
	/** How many times each marker was gone back to (`seekTo`): a loop is stopped */
	private readonly visits = new Map<string, number>()
	/** Cues heard that nothing waited for yet, by name: a wait that comes after takes one (`untilCue`) */
	private readonly cues = new Map<string, number>()
	/** What waits for a cue, by name */
	private readonly cueWaits = new Map<string, Set<() => void>>()
	/** Params found missing, said once each */
	private readonly missing = new Set<string>()
	/** Whether the loops of the defs playing are ended (`endLoop`): they play on to their ends */
	unlooped = false

	constructor(
		private readonly cut: Cut,
		/** The cut's names and refs, which a def played adds to */
		private readonly known: { names: Record<string, number>; refs: Map<string, RefDef> }
	) {}

	/** Plays every def playing again from the cut's time: what a seek of the clock does */
	replay(time: number): void {
		for (const replay of [...this.replays]) replay(time)
	}

	/** The time of the cut a marker of a def played is at, or nothing for a name no def played has */
	at(marker: string): number | undefined {
		return this.marks.get(marker)
	}

	/** Jumps to a marker of a def played (see `Cut.seek`). Whether there is one by that name */
	seekTo(marker: string): boolean {
		const { cut } = this
		const time = this.marks.get(marker)
		if (time === undefined) {
			cut.log.warn('cinematic', `no cinematic playing has a marker "${marker}"`, { marker })
			return false
		}
		// a branch that comes back to a marker over and over ("ask again") is a loop that never ends: said, and stopped
		const visits = (this.visits.get(marker) ?? 0) + 1
		this.visits.set(marker, visits)
		if (visits > MARKER_VISITS) {
			if (visits === MARKER_VISITS + 1)
				cut.log.warn('cinematic', `the marker "${marker}" was gone back to ${MARKER_VISITS} times: no more`, { marker })
			return false
		}
		cut.seek(time)
		return true
	}

	/**
	 * Plays a section of the defs playing (D3): from its marker (`kind: 'section'`) to the next section's, or the end;
	 * settles when the clock gets there. The defs play on after it unless the script does otherwise
	 */
	section(name: string): Promise<void> {
		const { cut } = this
		const at = this.marks.get(name)
		if (at === undefined || !this.seekTo(name)) return cut.step((done) => (done(), () => {}))
		const after = [...this.sections].filter((time) => time > at + 1e-9)
		const end = after.length ? Math.min(...after) : this.ends.size ? Math.max(...this.ends) : at
		return cut.until(() => cut.clock.time >= end - 1e-6)
	}

	/** Ends the defs playing as if they had reached their end: a branch that goes to the end */
	end(): void {
		if (this.ends.size) this.cut.seek(Math.max(...this.ends))
	}

	/**
	 * Waits until the time reaches a marker of a def playing (its hook `marker:<name>`): at once for one already
	 * passed. A def played after the wait began counts: its marker is heard when it is reached
	 */
	untilMarker(name: string): Promise<void> {
		const { cut } = this
		const time = this.marks.get(name)
		if (time !== undefined && cut.clock.time >= time) return cut.step((done) => (done(), () => {}))
		return cut.step((done) => cut.on(`marker:${name}`, () => done()))
	}

	/**
	 * Cues the cinematic: what waits for the cue goes on (`untilCue`), and its hooks run (`cue:<name>`). A cue nothing
	 * waits for is kept for the next wait of its name
	 */
	cue(name: string, params?: Record<string, unknown>): void {
		const waits = this.cueWaits.get(name)
		if (waits?.size) for (const done of [...waits]) done()
		else this.cues.set(name, (this.cues.get(name) ?? 0) + 1)
		this.cut.emit(`cue:${name}`, { name, ...(params && { params }) })
	}

	/** Waits for a cue, or `seconds` at most: one heard before that nothing waited for ends it at once */
	untilCue(name: string, seconds = Infinity): Promise<void> {
		const { cut } = this
		const kept = this.cues.get(name) ?? 0
		if (kept > 0) {
			this.cues.set(name, kept - 1)
			return cut.step((done) => (done(), () => {}))
		}
		return cut.step((done) => {
			let waits = this.cueWaits.get(name)
			if (!waits) this.cueWaits.set(name, (waits = new Set()))
			waits.add(done)
			const timer = seconds === Infinity ? undefined : cut.timers.after(seconds, done)
			return () => {
				waits.delete(done)
				if (timer !== undefined) cut.timers.cancel(timer)
			}
		})
	}

	/**
	 * Plays a cinematic as data (`CinematicDef`, or one of the game's by its id) on the cut's time, and settles when it
	 * is over (see `Cut.play`)
	 */
	play(cinematic: CinematicDef | string, options: { units?: Record<string, number>; at?: number } = {}): CutStep {
		const { cut } = this
		const def = typeof cinematic === 'string' ? cut.stage.cinematic(cinematic) : cinematic
		if (!def) {
			cut.log.warn('cinematic', `the game has no cinematic called "${cinematic}" as data (GameView.cinematics.defs)`, { cinematic })
			return cut.step((done) => (done(), () => {}))
		}
		this.take(def, options.units)
		const run = new DefRun(cut, this, def, Math.max(options.at ?? 0, 0))
		return cut.step((done) => run.begin(done))
	}

	/** What a def played brings: the units the script names, its refs, its params' defaults, its markers */
	private take(def: CinematicDef, units: Record<string, number> | undefined): void {
		const { cut } = this
		Object.assign(this.known.names, units)
		// what it talks of by name, found when asked; what it expects to be handed, its defaults filled in
		for (const [name, ref] of Object.entries(def.refs ?? {})) this.known.refs.set(name, ref)
		for (const [name, param] of Object.entries(def.params ?? {})) {
			if (cut.params[name] === undefined && param.default !== undefined) cut.params[name] = param.default
			if (cut.params[name] === undefined && param.required && !this.missing.has(name)) {
				this.missing.add(name)
				cut.log.warn('cinematic', `the cinematic ${def.id} was not handed its param "${name}": what needs it is left out`, {
					cinematic: def.id,
					param: name
				})
			}
		}
	}

	/** A def begun at `began` on the cut's clock, ending at `ending`: its markers and sections, and its replay */
	placed(def: CinematicDef, began: number, ending: number, replay: (from: number) => void): void {
		this.ends.add(ending)
		for (const marker of def.markers) {
			this.marks.set(marker.name, began + marker.at)
			if (marker.kind === 'section') this.sections.add(began + marker.at)
		}
		this.replays.add(replay)
	}

	/** A def let go of: a seek no longer plays it */
	letGo(replay: (from: number) => void): void {
		this.replays.delete(replay)
	}

	/** A def over: a seek no longer plays it, and `end` no longer goes to its end */
	over(ending: number, replay: (from: number) => void): void {
		this.ends.delete(ending)
		this.replays.delete(replay)
	}
}

/**
 * One def playing on a cut (`CutDefs.play`): its lanes scheduled from a time (the first play, and every seek), the
 * clips started and ended, the sampled lanes set every frame, markers heard as the time reaches them, and the loop
 */
class DefRun {
	private readonly length: number
	private readonly loopFrom: number
	private readonly loopTo: number
	private readonly loops: boolean
	/** Where it ends on the cut's clock */
	private readonly ending: number
	/** Its `at` 0 on the cut's clock */
	private readonly began: number
	private readonly lanes: PlayedLane[]
	private readonly sampled: PlayedLane[]
	private readonly markers: readonly Marker[]
	/** Let go of or over: a seek no longer plays it (it may be heard of in the same seek it was let go in) */
	private gone = false
	/** What ends each clip going now, told why */
	private stops: ((why: ClipEnd) => void)[] = []
	private tween: number | undefined
	/** The clips whose `ending` stands the clock still now: the def is not over until they are let go */
	private holding = new Set<Promise<void>>()
	/** Which play of the lanes this is: a seek begins another, and what the last one left waiting is let be */
	private round = 0
	private done: () => void = () => {}
	private readonly replay = (time: number) => {
		if (!this.gone) this.schedule(Math.max(time - this.began, 0))
	}

	constructor(
		private readonly cut: Cut,
		private readonly defs: CutDefs,
		def: CinematicDef,
		/** Seconds into it it begins at (a def included part way, D3) */
		private readonly into: number
	) {
		const registry = cut.lanes
		this.length = cinematicLength(def, registry.list())
		// looped (D3): the stretch it goes round, while the loop is not ended
		this.loopFrom = def.loop ? Math.min(def.loop.from ?? 0, this.length) : 0
		this.loopTo = def.loop ? Math.min(def.loop.to ?? this.length, this.length) : this.length
		this.loops = !!def.loop && this.loopTo > this.loopFrom
		// the def begins at the clock's time now: its `at` 0 is this moment of the cut, so one played mid-script starts
		// where the script is, and a seek of the clock is a seek of the def by the same amount
		this.began = cut.clock.time - into
		this.ending = this.began + this.length
		this.lanes = def.lanes
			.filter((lane) => !lane.muted)
			.map((lane) => ({ items: lane.items, lane: registry.get(lane.kind), data: lane }))
			.filter((entry): entry is PlayedLane => !!entry.lane)
		this.sampled = this.lanes.filter(({ lane }) => lane.sample)
		this.markers = def.markers
		defs.placed(def, this.began, this.ending, this.replay)
	}

	/** The step's start: plays from where it begins, and gives back what lets go of it */
	begin(done: () => void): () => void {
		this.done = done
		this.schedule(this.into)
		return () => {
			this.gone = true
			this.defs.letGo(this.replay)
			this.clear('stopped')
			// skipped part way: what outlives the cinematic as its end leaves it (a fade met half way is not kept)
			if (this.cut.skipped) for (const { lane, items } of this.lanes) lane.skipped?.(this.cut, items, this.length)
		}
	}

	private clear(why: ClipEnd): void {
		if (this.tween !== undefined) this.cut.timers.cancel(this.tween)
		this.tween = undefined
		for (const stop of this.stops) stop(why)
		this.stops = []
		this.holding = new Set()
		this.round++
	}

	/** Over: nothing of it is left on the screen or in the timers, and a seek no longer plays it */
	private finish(): void {
		this.gone = true
		this.defs.over(this.ending, this.replay)
		this.clear('over')
		this.done()
	}

	/** A loop goes round at its end, not the def's, until it is ended */
	private goesRound(from: number): boolean {
		return this.loops && !this.defs.unlooped && from < this.loopTo
	}

	/**
	 * Plays the lanes from `from` seconds into the def: the sampled ones set there, a running one's clips that span
	 * `from` started part way in and the rest started as the time reaches them. What a seek does, and the first play
	 */
	private schedule(from: number): void {
		this.clear('seek')
		const goesRound = this.goesRound(from)
		const left = Math.max((goesRound ? this.loopTo : this.length) - from, 0)
		for (const { lane, items } of this.lanes) lane.start?.(this.cut, items)
		const cursors = this.catchUp(from)
		// the markers to come: those before `from` were passed by the seek, and are not heard
		let mark = 0
		while (mark < this.markers.length && this.markers[mark].at < from) mark++
		const runDue = (now: number) => {
			this.runDue(cursors, now)
			while (mark < this.markers.length && this.markers[mark].at <= now) {
				const marker = this.markers[mark++]
				this.cut.emit(`marker:${marker.name}`, { name: marker.name, marker })
			}
		}
		this.sampleAll(from)
		runDue(from)
		// at or past the end: what is due has had its moment, and it is over
		if (left <= 0) return this.finish()
		// one tween for every lane: it knows how far along the time is, frame by frame
		this.tween = this.cut.timers.tween(
			left,
			(t) => {
				const now = from + t * left
				this.sampleAll(now)
				// going round: what is at the loop's end is the def's after it, not reached until the loop is ended
				runDue(goesRound ? Math.min(now, this.loopTo - 1e-6) : now)
			},
			{ ease: curves.linear, onEnd: () => this.reachedEnd(goesRound) }
		)
	}

	/**
	 * The end of the lanes' time: heard after every clip that ends at the same moment (their timers may come after this
	 * one in the frame). Round again, on to the loop's end, or over, once the clips that hold the clock are let go
	 */
	private reachedEnd(goesRound: boolean): void {
		const { cut } = this
		this.tween = cut.timers.after(0, () => {
			this.tween = undefined
			const next = () => {
				// round again: the clock back to the loop's start, every def with it
				if (goesRound && !this.defs.unlooped) cut.seek(this.began + this.loopFrom)
				else if (goesRound) this.schedule(this.loopTo)
				else this.finish()
			}
			if (!this.holding.size) return next()
			const was = this.round
			void Promise.all([...this.holding]).then(() => {
				if (this.round === was) next()
			})
		})
	}

	/**
	 * Where each lane is at `from`: its next item to reach (a clip to start, a key its hooks hear of), with the clips
	 * already going at `from` started so far in. Items are in time order (`readCinematic`)
	 */
	private catchUp(from: number): { lane: LaneDef; items: readonly LaneItem[]; data: LaneData; next: number }[] {
		return this.lanes.map(({ lane, items, data }) => {
			let next = 0
			for (; next < items.length && items[next].at < from; next++) {
				const item = items[next]
				if (isKey(item) || !lane.run || !this.cut.plays(item, data)) continue
				// one already going at `from`: started so far in. One whose length no one knows (a model's clip) is
				// taken to be going for a while after its start, and over after that
				const into = from - item.at
				const span = item.for ?? lane.length?.(item, this.cut) ?? UNKNOWN_CLIP_SPAN
				if (into < span) this.start(lane, data, item, into)
			}
			return { lane, items, data, next }
		})
	}

	private sampleAll(now: number): void {
		for (const { lane, items } of this.sampled) lane.sample!(this.cut, items, now)
	}

	/** The keys and clips the time has reached: a key's hooks heard, a clip started */
	private runDue(cursors: { lane: LaneDef; items: readonly LaneItem[]; data: LaneData; next: number }[], now: number): void {
		const { cut } = this
		for (const cursor of cursors) {
			const { lane, items, data } = cursor
			while (cursor.next < items.length && items[cursor.next].at <= now) {
				const item = items[cursor.next++]
				if (isKey(item)) {
					// a key reached as the time goes (never by a seek past it): the camera's is a shot
					lane.reached?.(cut, item)
					cut.emit(`lane:${lane.kind}:key`, { lane: lane.kind, laneId: data.id, item })
					const id = (item as { id?: unknown }).id
					if (typeof id === 'string' && id) cut.emit(`item:${id}:key`, { lane: lane.kind, laneId: data.id, item })
				} else if (lane.run && cut.plays(item, data)) {
					this.start(lane, data, item, 0)
					cut.emit(`lane:${lane.kind}:clip`, { lane: lane.kind, laneId: data.id, item })
				}
			}
		}
	}

	/**
	 * Starts a clip `into` seconds in, kept among the cut's running clips (`cut.running`) with what its lane gives code
	 * to reach of it. What the lane gives back ends it: at a seek, a skip or the end, and where the clip lasts a known
	 * time (`for`, or the lane's own measure), when that time is up; one that lasts as long as what it plays (`whole`,
	 * or no `for`) as that ends by itself (`LaneRun.ended`)
	 */
	private start(lane: LaneDef, data: LaneData, item: Exclude<LaneItem, Key>, into: number): void {
		const { cut } = this
		const { timers } = cut
		const given = lane.run!(cut, item, into)
		const run: LaneRun | undefined = !given ? undefined : typeof given === 'function' ? { stop: given } : given
		const clip: RunningClip = {
			lane: lane.kind,
			laneId: data.id,
			item,
			...(typeof item.id === 'string' && item.id && { id: item.id }),
			began: cut.clock.time - into,
			into,
			...(run?.handle !== undefined && { handle: run.handle })
		}
		cut.clipStarted(clip)
		// nothing to end: over as it began (a sound heard once, with nothing of it to stop)
		if (!run) return void cut.clipEnded(clip, 'done')
		let over = false
		/** Ended, once, and said why */
		const end = (why: ClipEnd) => {
			if (over) return
			over = true
			run.stop()
			cut.clipEnded(clip, why)
		}
		const forget = (stop: (why: ClipEnd) => void) => (this.stops = this.stops.filter((kept) => kept !== stop))
		// what it plays ended by itself: the clip with it, where it lasts as long as that
		const byItself = item.whole || item.for === undefined
		const span = item.whole ? undefined : (item.for ?? lane.length?.(item, this.cut))
		if (span === undefined || !Number.isFinite(span)) {
			const stop = (why: ClipEnd) => end(why)
			this.stops.push(stop)
			if (byItself)
				void run.ended?.then(() => {
					if (over) return
					forget(stop)
					end('ended')
				})
			return
		}
		/** What lets the clock go on, while the clip's `ending` holds it */
		let release: (() => void) | undefined
		// ended when its time is up; a stop called early (a seek) takes that timer, and a hold, with it
		const early = (why: ClipEnd) => {
			timers.cancel(id)
			release?.()
			release = undefined
			end(why)
		}
		const id = timers.after(Math.max(span - into, 0), () => {
			const ending = lane.ending?.(cut, item)
			if (!ending) {
				forget(early)
				end('done')
				return
			}
			// the clock stands still on it until it is let go (a line moved on), and it is ended then
			release = cut.clock.hold()
			const kept = this.holding
			const held: Promise<void> = ending
				.catch((error: unknown) => cut.log.error('cinematic', `the end of a clip of the ${lane.kind} lane failed`, { error: errorFields(error) }))
				.then(() => {
					kept.delete(held)
					if (!release) return
					release()
					release = undefined
					forget(early)
					end('done')
				})
			this.holding.add(held)
		})
		this.stops.push(early)
	}
}
