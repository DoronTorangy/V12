/*
 * The budget of a think (AI plan, F2): how much of a think may be done in one tick, so that twelve computers thinking
 * in the same second do not all think in the same tick. A think is a list of modules run in order over one picture of
 * the game (`brain.ts`); the budget says how many of them a tick may run (`modulesPerTick`) and how many units a tick's
 * modules may look at (`unitsPerTick`, as the modules say: `ai.budget.spent(n)`), and the think goes on at the next
 * tick from where it stopped, over the same picture. A think with no budget is done in one tick, as it always was.
 *
 * **Why work and never milliseconds.** A budget in milliseconds would make the game differ by machine: a slow one would
 * stop a think a module earlier, and an order would land a tick later than on a fast one; the same seed and the same
 * commands would no longer give the same game, and a replay would come apart (`determinism-plan`). Work (a module, a
 * unit looked at) is the same on every machine, so a sliced think is sliced the same way everywhere. Milliseconds are
 * measured all the same, for the report and the Stats panel, and a module over `warnAfterMs` is said in the log; it is
 * never cut short.
 *
 * **A sliced think is stale by design.** A module that runs on a later tick of a think acts on a picture a few ticks
 * old; that is why every task and goal of the kit reads its targets in the view again before sending (C1), and why a
 * brain's default is no slicing. A game sets a budget where its numbers ask for one (`AiOptions.budget`, or the
 * profile's), which the bench says is at eight or twelve computers.
 */

/**
 * How much of a think one tick may do (`AiOptions.budget`, `AiProfile.budget`, `ComputerSeatOptions.budget`), counted in
 * work and never in milliseconds: the same on every machine, so that a game with a sliced think is the same game
 * everywhere. Nothing is limited where a field is left out
 *
 * @beta
 */
export interface ThinkBudgetOptions {
	/**
	 * Modules of a brain a think may run in one tick: a think with more goes on at the next tick, over the same picture of
	 * the game. All of them in one tick when left out
	 */
	modulesPerTick?: number
	/**
	 * Units a tick's modules may look at, as the modules say (`ai.budget.spent(n)`): a module that walks the squads or the
	 * bases stops once the tick has looked at this many, and goes on at the next tick from where it was (`later`). No
	 * limit when left out. A module that says nothing of what it looks at is never stopped by it
	 */
	unitsPerTick?: number
	/**
	 * Milliseconds a module may take before the log says so (once a module, a warning): what to measure first. A module
	 * is never cut short for it. 4 when left out; `false` for never
	 */
	warnAfterMs?: number | false
}

/** Milliseconds a module takes before the log says so, where nothing was said */
const WARN_AFTER_MS = 4

/**
 * The budget of the think under way, as a module reads it (`ai.budget`): what this tick may still do, and the way to say
 * what was looked at (`spent`) and to go on at the next tick (`later`). A module that walks units looks at them a few at
 * a time:
 *
 *     for (; this.cursor < squads.length; this.cursor++) {
 *       look(squads[this.cursor])
 *       if (!ai.budget.spent(squads[this.cursor].size) && this.cursor + 1 < squads.length) return ai.budget.later()
 *     }
 *
 * @beta
 */
export class ThinkBudget {
	/** Modules a tick may run: `Infinity` where unlimited */
	readonly modulesPerTick: number
	/** Units a tick's modules may look at, as they say: `Infinity` where unlimited */
	readonly unitsPerTick: number
	/** Milliseconds a module may take before the log says so: none for never */
	readonly warnAfterMs: number | undefined
	/** Units looked at this tick, as the modules said (`spent`) */
	units = 0
	/** Whether the module running asked to go on at the next tick (`later`) */
	deferred = false

	constructor(options?: number | ThinkBudgetOptions) {
		// a number is the first form the budget had: modules a tick
		const given: ThinkBudgetOptions = typeof options === 'number' ? { modulesPerTick: options } : (options ?? {})
		this.modulesPerTick = given.modulesPerTick !== undefined && given.modulesPerTick > 0 ? Math.floor(given.modulesPerTick) : Infinity
		this.unitsPerTick = given.unitsPerTick !== undefined && given.unitsPerTick > 0 ? given.unitsPerTick : Infinity
		this.warnAfterMs = given.warnAfterMs === false ? undefined : (given.warnAfterMs ?? WARN_AFTER_MS)
	}

	/** Whether the budget may slice a think over ticks at all: one that limits nothing never does, and nothing is kept for it */
	get slices(): boolean {
		return this.modulesPerTick !== Infinity || this.unitsPerTick !== Infinity
	}

	/** Whether this tick may look at more: a module that walks units stops where it may not, and says `later` */
	get room(): boolean {
		return this.units < this.unitsPerTick
	}

	/**
	 * Says the module looked at so many units (one when left out). Gives whether this tick may look at more: where it may
	 * not, a module with more to do remembers where it was and says `later`
	 */
	spent(units = 1): boolean {
		this.units += units
		return this.room
	}

	/**
	 * The module running stops here for this tick and is run again at the next, going on from where it remembers it was,
	 * over the same picture. Honoured where the module looked at something this tick (`spent`): one that looked at
	 * nothing and asks to go on would never end, so it is taken to be done, and the log says so
	 */
	later(): void {
		this.deferred = true
	}

	/** The budget as the report shows it: the limits, where there are any */
	report(): ThinkBudgetOptions | undefined {
		if (!this.slices) return undefined
		return {
			...(this.modulesPerTick !== Infinity && { modulesPerTick: this.modulesPerTick }),
			...(this.unitsPerTick !== Infinity && { unitsPerTick: this.unitsPerTick })
		}
	}

	/** @internal A new tick of the think: nothing looked at yet, or as much as a pass run again had before it (`units`) */
	begin(units = 0): void {
		this.units = units
		this.deferred = false
	}
}
