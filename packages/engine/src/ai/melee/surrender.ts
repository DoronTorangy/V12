import { type Brain } from '#engine/ai/brain'
import { type AiModuleDef, defineModule } from '#engine/ai/module'
import { type AiCondition, evaluate } from '#engine/ai/rules'

/*
 * The melee player gives up (RV92): once it cannot come back, it sends the engine's `surrender` command, as a person
 * would, rather than keep a game going with a farm and a tower nobody finds. Cannot come back is, by default: no hall
 * and no worker of its own (nothing to gather with nor to train a worker at), and what fighters it has outmatched by
 * their army as last seen (odds under 0.2), for half a minute on end. A game's own condition goes in its place
 * (`settings.army.surrender.when`, as data or a function), and `surrender: false` keeps it playing to the last (a
 * mission's computer, whose defeat is the story's to say)
 */

/**
 * When the melee player gives up (`MeleeArmyOptions.surrender`): the condition, and how long it holds first
 *
 * @beta
 */
export interface MeleeSurrenderOptions {
	/**
	 * When it cannot come back, as a condition (data or a function of the brain). By default: no hall and no worker of
	 * its own, and its fighters (none at all, or) outmatched by their army as last seen in the last two minutes, odds
	 * under 0.2
	 */
	when?: AiCondition
	/** Seconds the condition holds on end before it gives up: 30 when left out */
	after?: number
}

/** What the module remembers, as a save keeps it: since when it is beaten, and whether it gave up */
interface SurrenderMemory {
	since?: number
	done?: boolean
}

const AFTER = 30
/** The odds of its fighters against their army as last seen under which they cannot win the game back */
const HOPELESS_ODDS = 0.2
/** How long ago their army was seen, for those odds */
const ARMY_SEEN = 120

/** The default: nothing to rebuild with, and nothing to fight with */
function beaten(ai: Brain): boolean {
	const { mine } = ai.view
	if (mine.withRole('hall').length || mine.workers().length) return false
	const fighters = mine.fighters()
	if (!fighters.length) return true
	const theirs: Record<string, number> = {}
	for (const army of ai.knowledge.enemy.armySeen(ARMY_SEEN))
		for (const [type, count] of Object.entries(army.types)) theirs[type] = (theirs[type] ?? 0) + count
	if (!Object.keys(theirs).length) return false
	return ai.view.strength.odds(fighters, theirs) < HOPELESS_ODDS
}

/**
 * The melee brain's surrender module (`melee.surrender`): gives up once it cannot come back (see
 * `MeleeSurrenderOptions`), the engine's `surrender` command sent once. Its options under the settings' (`army.surrender`)
 *
 * @beta
 */
export const surrender = (options: MeleeSurrenderOptions = {}): AiModuleDef =>
	defineModule({ id: 'melee.surrender', make: (ai: Brain) => {
		let memory: SurrenderMemory = {}
		return {
			id: 'melee.surrender',
			phase: 'decide',
			think: () => {
				const given = ai.settings.army?.surrender
				if (given === false || memory.done || ai.view.me.defeated) return
				const { when, after = AFTER } = { ...options, ...given }
				if (!(when === undefined ? beaten(ai) : evaluate(when, ai))) {
					memory.since = undefined
					return
				}
				memory.since ??= ai.tick
				if (ai.tick - memory.since < after * ai.session.tickRate) return
				memory.done = true
				ai.decide(`gives up: it cannot come back (${Math.round((ai.tick - memory.since) / ai.session.tickRate)} s)`, { kind: 'army' })
				ai.send({ type: 'surrender' })
			},
			save: () => (memory.since === undefined && !memory.done ? undefined : { ...memory }),
			restore: (data) => {
				memory = { ...(data as SurrenderMemory) }
			},
			inspect: () => ({ since: memory.since, done: !!memory.done })
		}
	} })
