/**
 * An area of a brain (`AiArea`): a part of what it keeps and does that its modules share, its economy, its scouting, a
 * game's own diplomacy, kept in its memory under its id and reported under it. The brain keeps a list of them and asks
 * each the same things (`ai.area(Economy)`), so that one of a game's own is a peer of the kit's and adding one touches
 * nothing of the brain
 */
import type { Brain } from './brain'
import type { AiReport } from './report'

/**
 * What a brain asks of each of its areas
 *
 * @beta
 */
export interface AiArea {
	/** Unique in a brain: what its memory and its report are kept under */
	readonly id: string
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean
	/** What it remembers, for a save: plain data */
	save(): unknown
	/** Takes back what `save` gave: false for a shape it does not read, and it starts afresh */
	restore(memory: unknown): boolean
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh?: string
	/** What it says in its brain's report (`AiReport`): its own part of it, written in */
	reportTo?(report: AiReport): void
}

/**
 * What finds an area of a brain, and makes it the first time it is asked for (`ai.area(key)`): a class of the kit's
 * with a static `id` and `make`, or what `defineArea` gives
 *
 * @beta
 */
export interface AreaKey<T extends AiArea> {
	readonly id: string
	make(ai: Brain): T
}

/**
 * An area of a game's own, for its brains (`ai.area(diplomacy)`): made for each brain the first time a module asks for it,
 * remembered in a save under its id (`BrainMemory.areas`) as the kit's are
 *
 * @beta
 */
export function defineArea<T extends AiArea>(def: { id: string; make: (ai: Brain) => T }): AreaKey<T> {
	return { id: def.id, make: def.make }
}

/**
 * What a brain's areas remember, by id (`BrainMemory.areas`): each area of the kit adds its own here, as a game's own may
 * (`declare module '@v12-engine/engine/ai' { interface AreaMemories { 'mygame.diplomacy'?: DiplomacyMemory } }`)
 *
 * @beta
 */
export interface AreaMemories {
	[id: string]: unknown
}
