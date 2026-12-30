import { availableToPlayer } from '#engine/shared'
import { Economy } from '../economy'
import { Micro } from '../micro'
import { queueOf } from '#engine/systems/productionQueue'
import { type Brain } from '#engine/ai/brain'
import { type AiModuleDef, defineModule } from '#engine/ai/module'
import { an } from '../geometry'

/*
 * The melee player's heroes (AI plan, D3; the part of its turn that was `runHeroes`): a fallen hero revived at an idle
 * altar, and the next hero trained while it wants more (one until the game is under way, then as many as its profile
 * says), which one the micro says (`ai.micro.nextHero`: the plan's order, a chance of none). What a hero costs is
 * held in the purse while it is short (`priority`), so that the soldiers wait for it and the hall and the barracks do
 * not. Nothing while the game's build order is followed, nor while the economy waits for what the money is gathered
 * at. What each hero learns is the micro's
 */

/**
 * How the melee brain makes its heroes (`heroes()` of the melee brain): how many once the game is under way (the
 * profile's `heroes`), from when, and how important their price is to the purse
 *
 * @beta
 */
export interface MeleeHeroesOptions {
	/**
	 * Heroes it has once the game is under way (`secondFrom`): one before. 2 when left out. A function of the brain for a
	 * game whose rule for the next hero is its own (one to a tier of the hall)
	 */
	most?: number | ((ai: Brain) => number)
	/** Seconds into the game from which it wants every hero it may have: one before. 240 when left out */
	secondFrom?: number
	/**
	 * How important a hero's price is to the purse while it is short (`Purse.reserve`): the hall, supply, the barracks,
	 * the altar, the answer to their army and another hall go before it (their wants are more important); a workshop,
	 * the next tier, a second barracks and the soldiers wait for it. 35 when left out
	 */
	priority?: number
}

/** The reservation's name in the purse */
const HERO = 'melee.hero'

/**
 * The melee brain's heroes module: a fallen hero revived, the next trained while it wants more, their price held in the
 * purse meanwhile. After the economy, before the building, as the old turn had it; `steps.heroes` and
 * `steps.buildOrder` honoured
 *
 * @beta
 */
export const heroes = (options: MeleeHeroesOptions = {}): AiModuleDef =>
	defineModule({ id: 'melee.heroes', make: (ai: Brain) => ({
		id: 'melee.heroes',
		phase: 'plan',
		after: ['economy'],
		before: ['melee.build', 'melee.production'],
		think: () => {
			// what the game says to make first holds back what the computer would make of itself, heroes too
			if (ai.plans.following || ai.area(Economy).waiting) return
			run(ai, { ...options, ...ai.settings.heroes })
		}
	}) })

/** The turn: revives, or trains the next */
function run(ai: Brain, options: MeleeHeroesOptions): void {
	const { registry, view } = ai
	const { me } = view
	const priority = options.priority ?? 35
	const altars = view.typesOf('altar').flatMap((type) => view.mine.ofType(type.id).finished().items)
	const idle = altars.find((altar) => !queueOf(altar).length)
	if (!idle) return
	// what a hero costs is held in the purse while it is short: nothing that can wait is bought meanwhile
	const fallen = me.heroes.find((hero) => !hero.alive && hero.reviving === undefined)
	if (fallen) {
		const price = fallen.reviveCost ?? {}
		if (ai.purse.spend(price)) {
			ai.send({ type: 'revive', building: idle.id, hero: fallen.id })
			ai.decide(`revives its ${fallen.type}`, { kind: 'hero' })
		} else ai.purse.reserve(HERO, price, priority)
		return
	}
	// the second hero can wait until there is an army
	const most = typeof options.most === 'function' ? options.most(ai) : (options.most ?? 2)
	const wanted = ai.time > (options.secondFrom ?? 240) ? most : Math.min(1, most)
	if (me.heroes.length >= wanted) return
	const candidates = (view.def(idle).trains ?? [])
		.map((id) => registry.unit(id))
		// (one the game keeps refusing, by a rule of its own, is not saved up for)
		.filter((def) => def.hero && !ai.plans.production.refused(def.id) && availableToPlayer(def, { race: me.race, availability: me.availability }, def.id))
	const next = ai.area(Micro).nextHero(
		candidates,
		me.heroes.map((hero) => hero.type)
	)
	if (!next) return
	if (ai.plans.production.train(idle, next)) ai.decide(`trains ${an(next.id)}: hero ${me.heroes.length + 1} of ${wanted}`, { kind: 'hero' })
	else if (next.cost) ai.purse.reserve(HERO, next.cost, priority)
}
