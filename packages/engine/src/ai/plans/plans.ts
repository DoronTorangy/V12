import type { Brain } from '#engine/ai/brain'
import type { AiArea } from '#engine/ai/area'
import { BuildPlan, type BuildPlanMemory, type BuildPlanOptions, type BuildPlanReport, type Want } from './build'
import { ProductionPlan, type ProductionPlanMemory, type ProductionPlanOptions, type ProductionPlanReport } from './production'
import type { PurseReport } from './purse'

/*
 * The plans of a brain (AI plan, B3), under one name (`ai.plans`): the build plan (what to build, and how to get
 * there) and the production plan (what to train and research), and the game's build order over both (`order`: what
 * to have first, each item waiting for the one before, the computer's own wants held back meanwhile). They are the
 * brain's, as its goals are, so that every module adds to the same ones; the modules `build()` and `production()`
 * run each in its place among a brain's modules, and the melee player runs them in its own. What they remember is
 * kept together in the brain's memory (`BrainMemory.plans`)
 */

/**
 * One item of a build order: a type to have (one of it), or a type and how many. Counts of a type add up along the order
 *
 * @beta
 */
export type BuildOrderItem = string | { type: string; count?: number }

/**
 * How a brain plans (`BrainDef.plans`): the build plan's options, the production plan's, the build order
 *
 * @beta
 */
export interface PlansOptions {
	/** Options of the build plan */
	build?: BuildPlanOptions
	/** Options of the production plan */
	production?: ProductionPlanOptions
	/**
	 * What to have first, in order (`BuildOrderItem`): each item waits for the one before, and nothing else the
	 * computer would make of itself is made meanwhile (`following`); what it works out for itself once done. The
	 * seat's `AiOptions.buildOrder`
	 */
	order?: BuildOrderItem[]
}

/**
 * What the plans remember between thinks, for a save
 *
 * @beta
 */
export interface PlansMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** The build plan's memory */
	build?: BuildPlanMemory
	/** The production plan's memory */
	production?: ProductionPlanMemory
}

/**
 * The plans as the report shows them: the purse, and each plan's part
 *
 * @beta
 */
export interface PlansReport {
	/** The purse: what is free, promised and held */
	purse: PurseReport
	/** The build plan's wants and which one saves up */
	build: BuildPlanReport
	/** The production plan's composition and what it trained */
	production: ProductionPlanReport
	/** The build order's next item, while it is being followed */
	order?: { type: string; count: number; item: number }
}

/**
 * A brain's plans (`ai.plans`): `build` for what is to be built, `production` for what is to be trained and
 * researched, the game's build `order` over both. `want` is the one door: a want of a building goes to the build
 * plan; one of a unit goes to the build plan for its buildings, and the production plan trains it
 *
 * @beta
 */
export class Plans implements AiArea {
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'plans'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers what the computer player planned in a shape this brain does not read: it plans afresh'

	/** What to build, and the steps to it */
	readonly build: BuildPlan
	/** What to train and research */
	readonly production: ProductionPlan
	private readonly order: BuildOrderItem[]
	private followedAt = -1
	private next: PlansReport['order'] | undefined

	constructor(
		/** The brain they plan for */
		readonly ai: Brain,
		options: PlansOptions = {}
	) {
		this.build = new BuildPlan(ai, options.build)
		this.production = new ProductionPlan(ai, options.production)
		this.order = options.order ?? []
	}

	/** Adds a want: what the brain works towards from now (`BuildPlan.want`). Gives back its id */
	want(def: Want): string {
		return this.build.want(def)
	}

	/**
	 * Works on the game's build order, once a think: the first item not had (what stands, is on its way or is queued
	 * counted; counts of a type adding up along the order) is a want before all others (`order`, priority 1000), and
	 * `following` is true. Called by the build plan as it thinks; a module may call it sooner
	 */
	follow(): PlansReport['order'] | undefined {
		const { ai, build } = this
		if (this.followedAt === ai.tick) return this.next
		this.followedAt = ai.tick
		let next: PlansReport['order'] | undefined
		const wanted = new Map<string, number>()
		for (let i = 0; i < this.order.length && !next; i++) {
			const item = this.order[i]
			const { type, count = 1 } = typeof item === 'string' ? { type: item } : item
			const need = (wanted.get(type) ?? 0) + count
			wanted.set(type, need)
			if (build.have(type) + build.onItsWay(type) < need) next = { type, count: need, item: i }
		}
		this.next = next
		if (next) build.want({ id: 'order', type: next.type, count: next.count, priority: 1000, by: 'the build order' })
		else build.drop('order')
		return next
	}

	/** Whether the game's build order is still being followed: what the computer would make of itself waits */
	get following(): boolean {
		return this.follow() !== undefined
	}

	/** Takes a want out, by id */
	drop(id: string): boolean {
		return this.build.drop(id)
	}

	/** The purse and each plan's part, for the report */
	report(): PlansReport {
		return {
			purse: this.ai.purse.inspect(),
			build: this.build.report(),
			production: this.production.report(),
			...(this.next && { order: { ...this.next } })
		}
	}

	/** What the plans remember, for a save */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return true
	}

	/** Gives a copy of the plans' memory, for a save of the brain */
	save(): PlansMemory {
		const production = this.production.save()
		return { v: 1, build: this.build.save(), ...(production && { production }) }
	}

	/** Takes back what `save` gave: whether it was read */
	restore(memory: unknown): boolean {
		const given = memory as PlansMemory | undefined
		if (!given || typeof given !== 'object' || given.v !== 1) return false
		if (given.build !== undefined) this.build.restore(given.build)
		this.production.restore(given.production)
		return true
	}
}

declare module '#engine/ai/area' {
	interface AreaMemories {
		plans?: PlansMemory
	}
}
