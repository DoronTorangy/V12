import type { Brain } from '#engine/ai/brain'
import { type AiModule, defineModule } from '#engine/ai/module'
import { defineBrain, type DefinedBrain } from '#engine/ai/define'
import { defence } from '#engine/ai/defence'
import { economy } from '#engine/ai/economy'
import { goals } from '#engine/ai/goals'
import { micro } from '#engine/ai/micro'
import { rules, words } from '#engine/ai/rules'
import { scouting } from '#engine/ai/scouting'
import { squads } from '#engine/ai/squads'
import { team } from '#engine/ai/team'
import { waves } from '#engine/ai/waves'
import { build } from './build'
import { army } from './goals'
import { heroes } from './heroes'
import { production } from './production'
import { surrender } from './surrender'

/*
 * The melee brain (AI plan, D3): the engine's own computer player for a game like a melee, assembled from the kit
 * and nothing else (a test holds this folder to the public API). What a game played as melee lists first in
 * `Rules.brains`, so that `world.computers.seat` with no brain seats it. One module a file, in
 * the order a think runs them:
 *
 * - `rules` (the brain's own, `meleeBrain.with({ rules })`) and `words` (attack, defend, retreat, hold, pause: B2)
 * - `defence` (C4) and `team` (C5): the raids counted and the team's board read, before the goals are picked
 * - `economy` (C4): the workers, base by base
 * - `melee.heroes`, `melee.build`, `melee.production` (D3, over B3): the heroes, the ladder of wants, what is trained
 * - `melee.army` (D3, over B1): the army's goals (attack, creep, raid, harass, expand) put on the picker
 * - `melee.surrender` (RV92): it gives up once it cannot come back (no hall, no worker, no army that could win)
 * - `goals` (B1): the picker, which runs every goal with what it claims: the army's, the defence's `defend`, the
 *   team's `help`, the scouting's `scout`, and a game's own (`meleeBrain.with({ goals })`, `AiOptions.goals`)
 * - `scouting` (C3): nothing in its think, its goal is on the picker
 * - `waves` (D2): the waves given as data, where there are any
 * - `squads` (C1): every squad's task seen to, orders sent once and watched, regroups, retreats, reinforcements
 * - `micro` (C2): the fights of the squads: whom to hit, kiting, fleeing, spells, items, the heroes' skills
 *
 * A variant is `meleeBrain.with({ goals, rules, modules, without, ...anything of BrainDef })`; a part is left out by
 * its module's id (`without: ['melee.heroes']`); a part done another way is a module of one's own beside the rest.
 * How it plays is the seat's options and its profile (`AiOptions`, D1)
 */

/**
 * The engine's melee computer player as a brain: what `world.computers.seat` seats where no brain is named and the game
 * lists it first. It thinks as its profile says (the difficulty's `every`), unless the
 * seat's options say how often. The file's comment lists its modules
 *
 * @public
 */
export const meleeBrain: DefinedBrain = defineBrain({
	id: 'core.melee',
	modules: [
		// the brain's own rules (`with({ rules })`) first: what a rule takes is not given orders by the rest
		defineModule({ id: 'rules', make: (ai: Brain) => (rules(ai.def.rules ?? []) as (ai: Brain) => AiModule)(ai) }),
		words(),
		defence(),
		team(),
		// one hall past its first, where the difficulty and the personality say nothing
		economy({ expansions: 1 }),
		heroes(),
		build(),
		production(),
		army(),
		surrender(),
		goals(),
		scouting(),
		waves(),
		squads(),
		micro()
	]
})

export { build as meleeBuild, MELEE_LADDER, type MeleeBuildOptions, type MeleeWant } from './build'
export { army as meleeArmy, MeleeArmy, type MeleeArmyMemory, type MeleeArmyModule, type MeleeArmyOptions, meleeArmyOf, MELEE_ARMY } from './goals'
export { heroes as meleeHeroes, type MeleeHeroesOptions } from './heroes'
export { production as meleeProduction } from './production'
export { surrender as meleeSurrender, type MeleeSurrenderOptions } from './surrender'
