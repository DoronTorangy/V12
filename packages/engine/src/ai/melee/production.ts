import { type Brain } from '#engine/ai/brain'
import { Economy } from '../economy'
import { type AiModuleDef, defineModule } from '#engine/ai/module'

/*
 * What the melee player trains and researches (AI plan, D3; the part of its turn that was `runProduction`): the
 * brain's production plan (B3), thought in its place among the melee modules: towards the composition (even shares of
 * what it can train, what answers the rivals' armies seen pulling them about: riflemen against flyers), the units
 * wanted outright (a wave's group, the game's build order), supply kept ahead, and research of what its army uses
 * most with money to spare. Nothing while the economy waits for what the money is gathered at. The kit's own
 * `production()` module is the same think without the melee player's gate and `steps`
 */

/**
 * The melee brain's production module: the production plan thought, after the building and before the picker, as the
 * old turn had it; `steps.production` honoured
 *
 * @beta
 */
export const production = (): AiModuleDef =>
	defineModule({ id: 'melee.production', make: (ai: Brain) => ({
		id: 'melee.production',
		phase: 'plan',
		after: ['economy', 'melee.heroes', 'melee.build'],
		think: () => {
			if (ai.area(Economy).waiting) return
			ai.plans.production.think()
		}
	}) })
