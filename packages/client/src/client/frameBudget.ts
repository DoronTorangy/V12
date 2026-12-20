/**
 * The work a frame does in pieces, as much as its time allows, the rest waiting for the next frames (`FrameBudget`):
 *
 * - `dressing`: units among the copies of a crowd given a skeleton of their own, as something asks for one
 *   (`UnitBodies.whenRoom`: a point of the model, a tint of their own; about five milliseconds each)
 * - `debris`: what breaks apart cut into its pieces (`Debris.shatter`)
 * - `switches`: things drawn at a new level of detail (`WorldDetail`: a unit's new level is a copy of its model, made then)
 * - `merging`: the scenery merged by chunks (`DoodadView`; drawn as copies until then)
 * - `foliage`: grass and bushes laid by chunks of the map, the nearest the camera first (`FoliageLayer`; a chunk is
 *   drawn as it was laid before until then)
 *
 * @beta
 */
export const BUDGET_WORKS = ['dressing', 'debris', 'switches', 'merging', 'foliage'] as const

/**
 * One of the works a frame does as its time allows (`BUDGET_WORKS`)
 *
 * @beta
 */
export type BudgetWork = (typeof BUDGET_WORKS)[number]

/**
 * How much of a frame the work done in pieces may take (`FrameBudget`), as a game says it (`GameView.world.frameBudget`)
 * or the editor's settings: all of it together, each work at most, and which goes first when there is not room for all
 *
 * @beta
 */
export interface FrameBudgetLook {
	/** Milliseconds a frame all of it together: past them, what is left waits for the next frames. 6 when left out */
	total?: number
	/**
	 * Milliseconds a frame each work at most, inside the total: dressing 4, debris 4, switches 2, merging 4, foliage 4
	 * where left out (what each had alone before they shared one budget)
	 */
	most?: Partial<Record<BudgetWork, number>>
	/**
	 * Which work has the room first when there is not enough for all, the first first: room is kept for those before
	 * it that wait, though they come later in the frame. Dressing, debris, switches, merging, foliage where left out (a
	 * unit that is waited for first, the scenery, drawn as copies meanwhile, then the grass, drawn as it was, last). The
	 * works it leaves out go after, in that order
	 */
	order?: readonly BudgetWork[]
}

/**
 * The frame's budget when a game says nothing (`FrameBudgetLook`)
 *
 * @beta
 */
export const FRAME_BUDGET: Readonly<{ total: number; most: Readonly<Record<BudgetWork, number>>; order: readonly BudgetWork[] }> = {
	total: 6,
	most: { dressing: 4, debris: 4, switches: 2, merging: 4, foliage: 4 },
	order: BUDGET_WORKS
}

/**
 * What the work done in pieces took of the frames of the last second (`FrameBudget.sample`), for the 📊 window and the
 * editor's Metrics
 *
 * @beta
 */
export interface BudgetSample {
	/** Milliseconds a frame all of it may take (`FrameBudget.total`) */
	total: number
	/** Milliseconds a frame all of it took, over the frames of the last second */
	ms: number
	/** The most one frame of the last second took of it, in milliseconds */
	longest: number
	/** Each work, in the order it has the room in: what it took a frame, its most, and in how many frames it waited for want of room */
	works: { name: BudgetWork; ms: number; most: number; waited: number }[]
}

/**
 * A run of pieces of a work, timed from its start (`FrameBudget.run`)
 *
 * @beta
 */
export interface BudgetRun {
	/** Whether the run has had its time: then the rest waits for another frame */
	over(): boolean
	/** The run is done: what it took is counted */
	end(): void
}

/** Frames kept for the sample: more than a second's at any rate a screen shows */
const KEPT = 512
const WORKS = BUDGET_WORKS.length
const indexOf = (work: BudgetWork): number => BUDGET_WORKS.indexOf(work)

/**
 * One budget a frame for the work done in pieces (`BUDGET_WORKS`: the units' skeletons asked for, debris, the
 * switches of level, the scenery's merging, the grass laid), in the place of one each that could add up to 14 ms in
 * one frame: a total they draw from (`total`, 6 ms), what each may take at most (`most`), and which has the room first when there is
 * not enough for all (`order`): room is kept for a work before another in the order while it has something waiting,
 * as much as it took the last frame it worked, though it runs later in the frame. Each work takes the nearest first
 * of what it waits with. A work that was given no room a whole frame does one piece in the next, whatever the budget
 * says: nothing waits for ever. Begun once a frame by whoever runs the frame (`frame`); `client.frameBudget` in a game,
 * `GameView.world.frameBudget` declared, the editor's settings in the editor
 *
 * @beta
 */
export class FrameBudget {
	/** Milliseconds a frame all the works together, at most. Infinity for no limit */
	total = FRAME_BUDGET.total
	/** Milliseconds a frame each work, at most, inside the total */
	readonly most: Record<BudgetWork, number> = { ...FRAME_BUDGET.most }
	/** Which work has the room first, the first first */
	order: BudgetWork[] = [...FRAME_BUDGET.order]
	/** Spends without limit while set: the frames behind the loading screen (`GameClient.prepare`), where no one waits on a frame */
	free = false
	private readonly spent = new Float64Array(WORKS)
	private readonly pieces = new Uint32Array(WORKS)
	private spentAll = 0
	/** What each work took the last frame it took anything: what room is kept for it */
	private readonly expect = new Float64Array(WORKS)
	/** Works given no room this frame, and those that were a whole frame, with nothing done: one piece goes ahead */
	private readonly refused = new Uint8Array(WORKS)
	private readonly starved = new Uint8Array(WORKS)
	/** What says whether each work has something waiting, by who waits with it */
	private readonly waits: (() => boolean)[][] = BUDGET_WORKS.map(() => [])
	/** The frames of the sample: when each ended, what each work took in it and whether it waited */
	private readonly at = new Float64Array(KEPT)
	private readonly took = new Float64Array(KEPT * WORKS)
	private readonly waited = new Uint8Array(KEPT * WORKS)
	private kept = 0
	private next = 0
	private begun = false
	private readonly runs: (BudgetRun & { start(): BudgetRun })[]

	constructor(
		look?: FrameBudgetLook | number,
		private readonly now: () => number = () => performance.now()
	) {
		this.set(look)
		this.runs = BUDGET_WORKS.map((work) => this.makeRun(work))
	}

	/** Takes a game's say (a number is the total), over the client's (`FRAME_BUDGET`) */
	set(look: FrameBudgetLook | number | undefined): void {
		const said = typeof look === 'number' ? { total: look } : (look ?? {})
		this.total = said.total ?? FRAME_BUDGET.total
		Object.assign(this.most, FRAME_BUDGET.most, said.most)
		const order = (said.order ?? []).filter((work, at, all) => BUDGET_WORKS.includes(work) && all.indexOf(work) === at)
		this.order = [...order, ...FRAME_BUDGET.order.filter((work) => !order.includes(work))]
	}

	/** Tells the budget how to know a work has something waiting, for room to be kept for it; gives back what stops it */
	waiting(work: BudgetWork, test: () => boolean): () => void {
		const list = this.waits[indexOf(work)]
		list.push(test)
		return () => {
			const at = list.indexOf(test)
			if (at >= 0) list.splice(at, 1)
		}
	}

	private waitingAt(i: number): boolean {
		for (const test of this.waits[i]) if (test()) return true
		return false
	}

	/** A frame begins: the one before it is kept for the sample, and every work's time is its own again */
	frame(): void {
		const { spent, pieces, refused, starved, expect } = this
		const slot = this.next
		// (the first begins: none ended before it)
		const ended = this.begun
		this.begun = true
		this.at[slot] = this.now()
		for (let i = 0; i < WORKS; i++) {
			this.took[slot * WORKS + i] = spent[i]
			this.waited[slot * WORKS + i] = refused[i]
			if (spent[i] > 0) expect[i] = spent[i]
			starved[i] = refused[i] && !pieces[i] ? 1 : 0
			spent[i] = 0
			pieces[i] = 0
			refused[i] = 0
		}
		this.spentAll = 0
		if (!ended) return
		this.next = (slot + 1) % KEPT
		this.kept = Math.min(this.kept + 1, KEPT)
	}

	/**
	 * Milliseconds a work may take now: what is left of its most and of the total, less the room kept for the works
	 * before it in the order that have something waiting (what each took the last frame it worked, less what it took
	 * of it already this frame). Infinity while `free`
	 */
	room(work: BudgetWork): number {
		if (this.free) return Infinity
		const i = indexOf(work)
		let left = this.total - this.spentAll
		for (const ahead of this.order) {
			if (ahead === work) break
			const j = indexOf(ahead)
			if (this.waitingAt(j)) left -= Math.max(0, Math.min(this.expect[j], this.most[ahead]) - this.spent[j])
		}
		return Math.min(this.most[work] - this.spent[i], left)
	}

	/**
	 * Whether a work may do one piece more now: there is room, or it has done nothing yet this frame after a whole frame
	 * given none. Asked and refused, it waited this frame (the sample counts it)
	 */
	may(work: BudgetWork): boolean {
		if (this.room(work) > 0) return true
		const i = indexOf(work)
		if (!this.pieces[i] && this.starved[i]) return true
		this.refused[i] = 1
		return false
	}

	/** What a piece of a work took, in milliseconds: counted against its room and the total */
	spend(work: BudgetWork, ms: number): void {
		this.count(indexOf(work), ms, true)
	}

	private count(i: number, ms: number, piece: boolean): void {
		this.spent[i] += ms
		this.spentAll += ms
		if (piece) this.pieces[i]++
	}

	/**
	 * Times a run of pieces of a work from now, for work that looks at the clock as it goes (a merge a step at a time):
	 * `over()` once the run has had the room there was as it began (a run of a work given none a whole frame has one
	 * look first), `end()` counts what it took. One run of a work at a time
	 */
	run(work: BudgetWork): BudgetRun {
		return this.runs[indexOf(work)].start()
	}

	private makeRun(work: BudgetWork): BudgetRun & { start(): BudgetRun } {
		const budget = this
		const i = indexOf(work)
		let start = 0
		let room = 0
		let first = false
		/** Whether a piece was let go on: a run refused at once did nothing, and is no piece */
		let stepped = false
		const run = {
			start() {
				start = budget.now()
				room = budget.room(work)
				first = room <= 0 && !budget.pieces[i] && budget.starved[i] === 1
				stepped = false
				return run
			},
			over() {
				if (first) {
					first = false
					stepped = true
					return false
				}
				if (budget.now() - start < room) {
					stepped = true
					return false
				}
				budget.refused[i] = 1
				return true
			},
			end() {
				// (what it did whatever the budget said, a chunk a doodad left, is counted too, though it is no piece)
				budget.count(i, budget.now() - start, stepped)
			}
		}
		return run
	}

	/** What the works took of the frames of the last second, for the 📊 window */
	sample(): BudgetSample {
		const since = this.now() - 1000
		const ms = new Float64Array(WORKS)
		const waited = new Uint32Array(WORKS)
		let frames = 0
		let all = 0
		let longest = 0
		for (let k = 0; k < this.kept; k++) {
			const slot = (this.next - 1 - k + KEPT) % KEPT
			if (this.at[slot] < since) break
			frames++
			let frame = 0
			for (let i = 0; i < WORKS; i++) {
				const took = this.took[slot * WORKS + i]
				ms[i] += took
				frame += took
				waited[i] += this.waited[slot * WORKS + i]
			}
			all += frame
			longest = Math.max(longest, frame)
		}
		return {
			total: this.total,
			ms: frames ? all / frames : 0,
			longest,
			works: this.order.map((name) => {
				const i = indexOf(name)
				return { name, ms: frames ? ms[i] / frames : 0, most: this.most[name], waited: waited[i] }
			})
		}
	}
}
