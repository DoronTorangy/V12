/**
 * What the computer player builds, trains and finds out: the opening it picked, then what the enemy is seen to do. A list of wants for the
 * engine's build plan, set anew every think (`ai.plans.build`), which works out the steps, the spots, the builders and the purse
 */
import { type EntityState, exactMath, type Vec2 } from '@v12-engine/engine'
import { type Brain, defineModule, type AiModule, type AiModuleDef, Defence, Economy, HALL_REACH, moduleKey, type Want } from '@v12-engine/engine/ai'
import { FEEDS } from '../buildings/feeds'
import { HALLS, type Kind, PLOTS } from '../buildings/table'
import type { Race } from '../roster'
import { isRisen, type Opening, type RacePlan } from './plan'

type Built = Exclude<Kind, 'hall'>

export interface Steward extends AiModule {
	/** The opening it plays: the one it picked, or the one that answers what the enemy was seen to do */
	readonly opening: Opening
}
export const STEWARD = moduleKey<Steward>('folk.steward')

/** How important each want is to the purse: what goes first may spend what is held for what comes after */
const FIRST = { hall: 100, supply: 95, altar: 82, troops: 80, tower: 60, tier: 56, expand: 55, plot: 40, more: 10 } as const
/** Soldiers come after all of that once there is an army, before more than the first few buildings while there is none, and before nearly all with an enemy at the gate */
const SOLDIERS = { spare: 20, few: 52, guard: 57, need: 85 } as const
/** Supply in the field without which nobody takes a second vein or a tier: a hero and three with it */
const GUARD = 11
/** Supply in use at which a first-tier army is large enough until the hall has its second tier: more of it would only put the tier off */
const BEFORE_TIER = 64
/** Supply kept free for each hero it can still call: an army that fills it all could never have them */
const HERO = 6
/** Supply kept ahead: this much, and this much more for every place that trains */
const AHEAD = { least: 3, each: 2.2 } as const

/** Up to this supply an opening may still give way to another: after it, what it would change is built */
const SETTLED = 30
/** How much stronger than its own an army of theirs has to be, this early, to be an attack on its way */
const EARLY = 1.3

/**
 * The opening that answers what is seen of theirs, nothing while there is nothing to answer. Soldiers on their way, or a second hall before
 * they have the soldiers to hold it: the one that has its own soldiers first. Towers and nobody coming: the one that takes a vein first
 */
export function answerTo(ai: Brain, openings: readonly Opening[], raided: boolean): Opening | undefined {
	const { enemy } = ai.knowledge
	const least = (of: (one: Opening) => number) => openings.reduce((best, one) => (of(one) < of(best) ? one : best))
	const theirs = Math.max(0, ...enemy.armySeen(60).map(({ strength }) => strength))
	const bases = enemy.bases().filter((base) => !base.gone)
	const attacked = raided || theirs > ai.view.strength.sum(ai.view.mine.fighters()) * EARLY
	if (attacked || bases.filter((base) => base.hall).length > 1) return least((one) => one.strikeWith)
	const towers = bases.flatMap((base) => base.structures).filter((one) => one.gone === undefined && ai.registry.unit(one.type).attacks?.length)
	return towers.length ? least((one) => one.expandAt) : undefined
}

/** The tier of the best hall it has standing */
export const tierOf = (ai: Brain, race: Race): number => {
	const { tech } = ai.view.me
	return tech.includes(HALLS[race][2].id) ? 3 : tech.includes(HALLS[race][1].id) ? 2 : 1
}

export const steward = (race: Race, plan: RacePlan): AiModuleDef =>
	defineModule({
		id: STEWARD.id,
		make(ai): Steward {
			const [first, second, third] = HALLS[race].map(({ id }) => id)
			const plots = PLOTS[race]
			let turn = ai.rng.next() * plan.openings.reduce((sum, { weight }) => sum + weight, 0)
			const memory = { opening: (plan.openings.find(({ weight }) => (turn -= weight) < 0) ?? plan.openings[0]).id }
			const playing = () => plan.openings.find(({ id }) => id === memory.opening)!

			/** How many of a kind to have, and when: a want of the build plan, there again if it is lost */
			const want = (kind: Built, count: number, priority: number, more: Partial<Want> = {}) =>
				ai.plans.build.want({ id: `folk.${kind}${more.by ? `.${more.by}` : ''}`, type: plots[kind].id, count, priority, keep: true, ...more })
			const halls = () => ai.view.mine.buildings().withRole('hall')

			const supply = () => {
				const { me, mine } = ai.view
				const trainers = mine
					.buildings()
					.finished()
					.filter((one) => !!ai.view.def(one).trains?.length).length
				const short = me.supplyUsed + AHEAD.least + AHEAD.each * trainers - me.supplyCap
				const fed = me.supplyCap >= ai.registry.settings.supply.max || short <= 0
				want('supply', mine.ofType(plots.supply.id).finished().length + (fed ? 0 : Math.ceil(short / FEEDS.store)), FIRST.supply)
			}

			return {
				id: STEWARD.id,
				version: 1,
				phase: 'plan',
				after: ['economy', 'melee.heroes'],
				before: ['melee.production'],
				get opening() {
					return playing()
				},
				think() {
					const { view, plans, knowledge } = ai
					const { supplyUsed, resources } = view.me
					const raided = !!raidOn(ai)
					const tier = tierOf(ai, race)
					const bases = halls().length
					const answer = supplyUsed < SETTLED && tier === 1 && bases < 2 ? answerTo(ai, plan.openings, raided) : undefined
					if (answer && answer.id !== memory.opening) {
						ai.decide(`goes over from ${memory.opening} to ${answer.id}`, { kind: 'build' })
						memory.opening = answer.id
					}
					const opening = playing()
					supply()
					plans.build.want({ id: 'folk.hall', type: first, count: 1, priority: FIRST.hall, keep: true })
					want('altar', supplyUsed >= 6 ? 1 : 0, FIRST.altar)
					// more places to train as there are more veins to pay for them, and when gold lies about
					const rich = supplyUsed < 24 ? 0 : Math.min(Math.floor(resources.gold / 450), 2)
					const places = supplyUsed < 16 ? 1 : supplyUsed < 26 ? opening.troops : Math.max(opening.troops, Math.min(bases, 3))
					want('troops', supplyUsed >= 7 ? places : 0, FIRST.troops)
					want('troops', places + rich, FIRST.more, { by: 'gold' })

					// the next vein: sooner when they take one, later while they are at the gate
					const theirs = knowledge.enemy.bases().filter((base) => base.hall && !base.gone).length
					const at = opening.expandAt - (theirs > 1 ? 6 : 0) + (raided ? 10 : 0)
					const spent = ai.time > 540 ? 1 : 0
					const wanted = supplyUsed < at ? 1 : supplyUsed < 62 || tier < 2 ? 2 : 3 + spent
					plans.build.want({
						id: 'folk.expand',
						type: first,
						count: wanted,
						priority: FIRST.expand,
						keep: true,
						within: HALL_REACH - 1,
						near: () => ai.area(Economy).freeMine(),
						when: () => !raided && !!ai.area(Economy).freeMine()
					})

					plans.build.want({ id: 'folk.tier2', type: second, count: supplyUsed >= opening.secondTierAt ? 1 : 0, priority: FIRST.tier, keep: true })
					plans.build.want({
						id: 'folk.tier3',
						type: third,
						count: tier >= 2 && supplyUsed >= opening.thirdTierAt ? 1 : 0,
						priority: FIRST.tier,
						keep: true
					})
					want('upgrades', supplyUsed >= 26 ? 1 : 0, FIRST.plot)
					// (one grave that burns is enough, and not before there is an army to feed it)
					const own = race === 'dreadmarrow' ? (supplyUsed >= 44 ? 1 : 0) : supplyUsed >= 32 ? Math.min(bases, 2) : 0
					want('own', own, FIRST.plot - 5, { near: race === 'brinehold' ? gate(ai) : undefined })
					want('magic', tier >= 2 ? 1 : 0, FIRST.plot + 2)
					want('second', tier >= 2 ? (supplyUsed > 60 ? 2 : 1) : 0, FIRST.plot + 4)
					want('engines', tier >= (plots.engines.tier ?? 1) ? (tier > 2 && supplyUsed > 66 ? 2 : 1) : 0, FIRST.plot + 1)
					towers()
					plans.build.think()
					// (the dead who fight for it are gone in a minute: they are nobody it need not train)
					const army = view.mine.fighters().items.reduce((sum, one) => sum + (isRisen(one) ? 0 : Number(view.def(one).supply ?? 0)), 0)
					const missing = plan.heroes.length - view.mine.fighters().heroes().length
					const most = tier < 2 && !raided ? BEFORE_TIER : ai.registry.settings.supply.max - missing * HERO
					plans.production.configure({
						train: supplyUsed < most,
						priority: raided ? SOLDIERS.need : army < GUARD ? SOLDIERS.guard : army < opening.strikeWith ? SOLDIERS.few : SOLDIERS.spare
					})
				},
				save: () => ({ ...memory }),
				restore: (data) => void Object.assign(memory, data)
			}

			/** A tower where they come: at home once some of its own fell there or the opening says so, and one at each vein past it */
			function towers(): void {
				const { view } = ai
				const all = view.mine.ofType(plots.tower.id)
				halls().forEach((hall, i) => {
					const fallen = ai.knowledge.own.lostNear(hall, 24, 300).length
					const count = view.me.supplyUsed < 20 ? 0 : (i || playing().tower ? 1 : 0) + (fallen > 2 ? 1 : 0)
					const here = all.near(hall, 22).length
					want('tower', here < count ? all.length + 1 : 0, FIRST.tower - i, {
						by: `${hall.id}`,
						near: towards(ai, hall, 6),
						within: 12,
						placement: 'nearHome'
					})
				})
			}
		}
	})

/** What one's health is when it is whole: a snapshot says so only where it is not what its kind has */
export const fullHealth = (ai: Brain, one: EntityState) => one.maxHealth ?? ai.view.strength.statsOf(one).health

/** The raid on its own that is worth answering, the strongest: one who came to look, or to build, is not */
export const raidOn = (ai: Brain) =>
	ai
		.area(Defence)
		.raids()
		.find((raid) => (raid.intruders.length > 1 || raid.strength > 100) && raid.intruders.fighters().length > 0)

/** So far from one of its own towards where the enemy comes from: where walls and wells do most */
function towards(ai: Brain, from: Vec2, by: number): Vec2 {
	const { width, depth } = ai.session.terrain
	const theirs = ai.knowledge.enemy.bases().find((base) => base.hall && !base.gone)?.at ??
		ai.options.enemyBases?.[0] ?? { x: width / 2, z: depth / 2 }
	const away = exactMath.hypot(theirs.x - from.x, theirs.z - from.z) || 1
	return { x: from.x + ((theirs.x - from.x) / away) * by, z: from.z + ((theirs.z - from.z) / away) * by }
}

/** The side of its home the enemy comes from */
export function gate(ai: Brain): Vec2 | undefined {
	const home = ai.view.home()
	return home && towards(ai, home, 11)
}
