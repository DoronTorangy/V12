/**
 * The computer player of the five races: a brain for each (`folk.brinehold`…), made of the engine's kit with two parts of its own, the
 * `steward` (what is built, trained and found out) and the `general` (where the army is), and the race's plan between them as data. It
 * sees what a player would see and pays what a player would pay, on every difficulty but the last (`merciless`: a quarter more income).
 *
 *     createGame({ ...folkRules }) // seats a computer of each race with its own brain, by `Rules.ai.races`
 *     world.computers.seat(2, { difficulty: 'merciless' })
 */
import {
	type AiProfile,
	type AiSettings,
	type Brain,
	defineBrain,
	type DefinedBrain,
	economy,
	type GameAi,
	goals,
	meleeHeroes,
	meleeProduction,
	meleeSurrender,
	micro,
	rules,
	scouting,
	squads,
	team,
	waves,
	words
} from '@v12-engine/engine/ai'
import { FIGHTERS, type Folk, type Race, RACES } from '../roster'
import { coldforge } from './coldforge'
import { dreadmarrow } from './dreadmarrow'
import { dodge } from './dodge'
import { general, TEMPER, type Temper } from './general'
import { graves } from './graves'
import { menders } from './menders'
import { mothveil } from './mothveil'
import { type RacePlan, seenIn } from './plan'
import { brinehold } from './brinehold'
import { search } from './search'
import { steward, tierOf } from './steward'
import { windhollow } from './windhollow'

export { GENERAL, type Temper } from './general'
export { type Opening, type RacePlan, seenIn } from './plan'
export { STEWARD } from './steward'

declare module '@v12-engine/engine/ai' {
	interface AiSettings {
		/** How bold the computer of the folk is (`Temper`) */
		folk?: Partial<Temper>
	}
}

export const PLANS: Record<Race, RacePlan> = { brinehold, coldforge, windhollow, mothveil, dreadmarrow }
export const brainIdOf = (race: Race) => `folk.${race}`

const temperOf = (ai: Brain): Temper => ({ ...TEMPER, ...ai.settings.folk })

/** Gold it cannot spend for want of lumber: whole buildings wait for it */
const shortOfLumber = (ai: Brain) => ai.view.me.resources.lumber < 200 && ai.view.me.resources.gold > 600

/** How many fell trees at a base: more as there is more to build (and more yet for want of it, as the engine sees to), fewer while it lies about */
function jacks(ai: Brain, base: number): number {
	const { supplyUsed, resources } = ai.view.me
	if (resources.lumber > 500) return base ? 0 : 1
	if (shortOfLumber(ai)) return base ? 1 : 8
	// (every one at the trees by then is a soldier less)
	if (supplyUsed > 80) return base ? 0 : 3
	if (base) return supplyUsed > 40 ? 2 : 0
	return supplyUsed < 22 ? 3 : 4
}

/** How many dig for gold at a base: with gold lying about, the fallen are not replaced, and soldiers take their place */
const diggers = (ai: Brain, base: number) => (ai.view.me.resources.gold > 1000 ? 4 : base > 1 || shortOfLumber(ai) ? 5 : 7)

/** What a hero learns up to its great one: the first, the other, and so on */
function turnAbout(type: Folk, first: string): string[] {
	const other = FIGHTERS[type].abilities!.slice(0, 2).find((id) => id !== first)!
	return [first, other, first, other, first]
}

function brainOf(race: Race): DefinedBrain {
	const plan = PLANS[race]
	const settings: AiSettings = {
		// (how many each vein keeps busy is reckoned by the engine: more than that would stand in line)
		economy: { workersPer: (ai, _base, i) => ({ gold: diggers(ai, i), lumber: jacks(ai, i) }), builders: 1, expansions: 0, workersPriority: 90 },
		plans: {
			build: { within: 26 },
			production: {
				composition: (ai) => plan.mix(seenIn(ai), ai) as Record<string, number>,
				research: (ai) =>
					plan.studies.find((id, i) => (ai.view.me.upgrades[id] ?? 0) <= plan.studies.slice(0, i).filter((each) => each === id).length),
				researchSpare: 60,
				queue: 1,
				supplyAhead: false
			}
		},
		micro: {
			unitsFlee: plan.leavesAt,
			heroesFlee: 0.35,
			focusReach: 3,
			ignoreInjured: true,
			heroes: plan.heroes.map(({ type, first }) => ({ type, skills: turnAbout(type, first) }))
		},
		scouting: { lookEvery: 100, from: 35 }
	}
	return defineBrain({
		id: brainIdOf(race),
		settings,
		modules: [
			rules([]),
			words(),
			team(),
			economy(),
			// one hero to a tier of the hall
			meleeHeroes({ most: (ai) => tierOf(ai, race), secondFrom: 0, priority: 58 }),
			steward(race, plan),
			meleeProduction(),
			general(race, plan, temperOf),
			search(),
			meleeSurrender(),
			goals(),
			scouting(),
			waves(),
			squads(),
			micro(),
			dodge(),
			...(race === 'coldforge' ? [menders()] : []),
			...(race === 'dreadmarrow' ? [graves()] : [])
		]
	})
}

export const brains: DefinedBrain[] = (Object.keys(RACES) as Race[]).map(brainOf)

/**
 * How hard it plays. Easy looks up now and then, waits long and never raids; normal plays the race's plan at a person's pace; hard does
 * all of it, twice a second; merciless looks four times a second and is given a quarter more of what its workers bring in
 */
export const difficulties: Record<'easy' | 'normal' | 'hard' | 'merciless', AiProfile> = {
	easy: {
		every: 2,
		commandsPerThink: 10,
		mistakes: 0.25,
		economy: { workersPer: { gold: 5, lumber: 3 } },
		heroes: { most: 1 },
		folk: { patience: 1.5, strikeAt: 0.5, leaveUnder: 0.15, pressAt: 0.7, raids: false, hunts: false, arms: false }
	},
	normal: {
		every: 1,
		commandsPerThink: 30,
		mistakes: 0.08,
		folk: { patience: 1.15, leaveUnder: 0.22, raids: false }
	},
	hard: { every: 0.5 },
	merciless: { every: 0.25, handicap: { income: 1.25 } }
}

/** What a game's rules say of its computers (`Rules.ai`): each race by its own brain, at any of the difficulties */
export const folkAi: GameAi = {
	difficulties,
	races: Object.fromEntries((Object.keys(RACES) as Race[]).map((race) => [race, { brain: brainIdOf(race) }]))
}
