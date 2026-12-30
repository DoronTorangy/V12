/**
 * Somebody who plays the five races as people do who have played for a week: workers all the time, a hero, a second hall at three
 * minutes or so, the hall's second tier, three places that train the units of it, and then all of them at the enemy in one go, again and
 * again. Looks up every other second and leaves the fighting to the units. For `games.ts` to measure the computer players by
 */
import type { EntityState } from '@v12-engine/engine'
import {
	type Brain,
	defineBrain,
	type DefinedBrain,
	defineModule,
	Economy,
	economy,
	goals,
	HALL_REACH,
	meleeHeroes,
	meleeProduction,
	scouting,
	squads,
	words
} from '@v12-engine/engine/ai'
import { FEEDS } from '../src/buildings/feeds'
import { gate, tierOf } from '../src/ai/steward'
import { HALLS, type Kind, PLOTS } from '../src/buildings/table'
import { FIGHTERS, type Folk, type Race, RACES } from '../src/roster'

export const personOf = (race: Race) => `person.${race}`

/** Supply of soldiers it goes out with, and what is left of them when it turns back */
const GOES = 44
const TURNS = 16

const plays = (race: Race) =>
	defineModule({
		id: 'person',
		make(ai: Brain) {
			const [plots, halls] = [PLOTS[race], HALLS[race]]
			const want = (kind: Exclude<Kind, 'hall'>, count: number, priority: number) =>
				ai.plans.build.want({ id: `person.${kind}`, type: plots[kind].id, count, priority, keep: true })
			const supplyOf = (units: Iterable<EntityState>) => [...units].reduce((sum, one) => sum + Number(ai.view.def(one).supply ?? 0), 0)
			let out = false

			function builds(): void {
				const { me, mine } = ai.view
				const used = me.supplyUsed
				want(
					'supply',
					mine.ofType(plots.supply.id).finished().length + (me.supplyUsed + 6 > me.supplyCap && me.supplyCap < 100 ? Math.ceil(6 / FEEDS.store) : 0),
					95
				)
				want('altar', used >= 7 ? 1 : 0, 82)
				want('troops', used >= 9 ? (used > 40 ? 3 : used > 26 ? 2 : 1) : 0, 80)
				want('upgrades', used > 34 ? 1 : 0, 40)
				want('magic', tierOf(ai, race) > 1 ? 1 : 0, 42)
				want('second', tierOf(ai, race) > 1 ? 1 : 0, 44)
				ai.plans.build.want({ id: 'person.second', type: halls[1].id, count: used > 34 ? 1 : 0, priority: 50, keep: true })
				ai.plans.build.want({
					id: 'person.halls',
					type: halls[0].id,
					count: used > 28 ? 2 : 1,
					priority: 55,
					keep: true,
					within: HALL_REACH - 1,
					near: () => ai.area(Economy).freeMine(),
					when: () => !!ai.area(Economy).freeMine()
				})
				ai.plans.build.think()
			}

			function fights(): void {
				const [all, home] = [ai.view.mine.fighters(), gate(ai)]
				if (!all.length || !home) return
				const army = ai.squads.named('army') ?? ai.squads.make('army', all, { retreatAt: false })
				const known = new Set([...army.units()].map(({ id }) => id))
				army.add(
					all.where((one) => !known.has(one.id)),
					'trained'
				)
				const there = ai.knowledge.enemy.bases().find((base) => !base.gone)?.at ?? ai.options.enemyBases?.[0]
				const strong = supplyOf(all)
				if (!out && strong >= GOES) out = true
				else if (out && strong < TURNS) {
					out = false
					army.retreat(home, 'too few left')
				}
				if (out && there && army.idle) army.attack(there)
				if (!out && army.idle) army.defend(home, 18)
			}

			return {
				id: 'person',
				phase: 'plan' as const,
				after: ['economy', 'melee.heroes'],
				before: ['melee.production'],
				think() {
					builds()
					fights()
				}
			}
		}
	})

export const people: DefinedBrain[] = (Object.keys(RACES) as Race[]).map((race) =>
	defineBrain({
		id: personOf(race),
		settings: {
			economy: { workersPer: { gold: 7, lumber: 4 }, builders: 1, expansions: 0, workersPriority: 90 },
			plans: {
				production: {
					// (whom the first two tiers train, the second twice as many)
					composition: Object.fromEntries(
						Object.values(PLOTS[race]).flatMap((plot) =>
							Object.entries((plot as { trains?: Record<string, number> }).trains ?? {})
								.filter(([, tier]) => tier < 3)
								.map(([id, tier]) => [id, FIGHTERS[id as Folk].role === 'siege' ? 0.3 : tier])
						)
					),
					queue: 2,
					supplyAhead: false
				}
			}
		},
		modules: [words(), economy(), meleeHeroes({ most: 1, priority: 58 }), plays(race), meleeProduction(), goals(), scouting(), squads()]
	})
)
/** How often it looks up, and how much it does then */
export const PERSON = { every: 2, commandsPerThink: 12 }
