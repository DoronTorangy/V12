/**
 * A module of a brain (`AiModule`): one part of a think, made for each brain (`defineModule`). Apart from the brain
 * (`brain.ts`), which is made of them, so that a module and an area of the kit import this and the brain's type only,
 * and the brain imports no module back
 */
import type { Brain } from './brain'
import type { AiReport } from './report'

/**
 * One named part of a computer player's think (`defineBrain`'s `modules`). Modules run in their order each think, over
 * the same picture of the game, each reading it through the brain it is handed (`ai.snapshot`, later `ai.view`) and
 * acting through `ai.send`. A module is made for each brain (`AiModuleDef`: a function of the brain), so that what it
 * keeps in itself is one seat's. What it remembers between thinks goes through `save` and `restore`, as plain data
 *
 * @beta
 */
export interface AiModule {
	/** Unique in a brain: what its memory is kept under, what the timing and the debug tools name it by */
	id: string
	/**
	 * The version of what it remembers (`save`): 1 when left out. Raised when the shape of it changes; a load that finds
	 * memory of another version gives it to `migrate`, or starts the module afresh where there is none
	 */
	version?: number
	/** Runs once in so many thinks, for work that does not need doing every think. Every think when left out */
	everyThinks?: number
	/** With `everyThinks`, the think in each round it runs at: modules with the same `every` and other offsets spread the work */
	offset?: number
	/**
	 * When in a think it runs (`AiPhase`): the brain runs its modules phase by phase, as listed within each. Left out,
	 * in the phase of the module listed before it (the first phase for the first)
	 */
	phase?: AiPhase
	/**
	 * Ids of modules of the brain this one runs ahead of, for what one phase needs within itself. Ids of modules the
	 * brain does not have are passed over
	 */
	before?: string[]
	/** Ids of modules of the brain this one runs after, within its phase */
	after?: string[]
	/**
	 * Ids this module's memory was kept under before it was called what it is: a save made then gives it back under
	 * the old id, and it is read as this module's (through `migrate` where the version differs too)
	 */
	wasCalled?: string[]
	/** Its part of the think */
	think(ai: Brain): void
	/** What it remembers between thinks, as plain data for a save. Nothing (`undefined`) for a module that remembers nothing */
	save?(): unknown
	/** Takes back what `save` gave, in a game loaded from a save */
	restore?(data: unknown): void
	/**
	 * Brings what an earlier version of the module saved (`from`: its version) up to what this one takes. Nothing
	 * (`undefined`) says it cannot be brought up, and the module starts afresh; so does a module without `migrate`
	 */
	migrate?(data: unknown, from: number): unknown
	/**
	 * What it is thinking, as plain data, for the debug tools: what the report has no part for, kept under the module's
	 * id in its `sections` (`Brain.report`)
	 */
	inspect?(): unknown
	/**
	 * Writes its part of the report (`Brain.report`), where the report has a part for it: a kit's module fills the part
	 * it names (its squads, its plans). Plain data only
	 */
	report?(report: AiReport): void
	/** Lets go of what it holds outside the brain when the computer is unseated */
	dispose?(): void
}

/**
 * The phases of a think, in the order they run (`AiModule.phase`): `hear` what it was told and its rules, `sense`
 * what threatens it and its team, `plan` its economy, buildings and training, `decide` what its own goals are, `act`
 * the picker, the squads and the waves, `fight` the micro
 *
 * @beta
 */
export const AI_PHASES = ['hear', 'sense', 'plan', 'decide', 'act', 'fight'] as const

/**
 * A phase of a think (`AI_PHASES`)
 *
 * @beta
 */
export type AiPhase = (typeof AI_PHASES)[number]

/**
 * What finds a module of a brain with its shape (`ai.module(key)`): its id, typed. The kit's are `MELEE_ARMY` and
 * `LANES`; a game makes its own with `moduleKey`
 *
 * @beta
 */
export interface ModuleKey<M extends AiModule> {
	/** The id the module is found by: a module of that id is the one this key finds */
	readonly id: string
	/** The shape the module has: never set, for the type alone */
	readonly shape?: M
}

/**
 * A key to a module of a game's own (`ai.module(key)` gives it with its shape)
 *
 * @beta
 */
export function moduleKey<M extends AiModule>(id: string): ModuleKey<M> {
	return { id }
}

/**
 * A module of a brain: made for each brain by a function of it, so that two brains never share one; or one as it is,
 * for a module that keeps nothing. A function made with `defineModule` carries the module's id before it is made,
 * which is how `BrainDef.without` names it
 *
 * @beta
 */
export type AiModuleDef = AiModule | (((ai: Brain) => AiModule) & { id?: string })

/**
 * A module made for each brain by a function of it, with its id known before it is made: what a brain's `without`
 * leaves out by name (`meleeBrain.with({ without: ['scouting'] })`). The kit's modules are all defined so
 *
 * @public
 */
export function defineModule(def: { id: string; make: (ai: Brain) => AiModule }): AiModuleDef {
	return Object.assign(def.make, { id: def.id })
}
