import type { Registry } from '#engine/registry'
import type { AiConditionTest } from './rules'
import type { ThinkBudgetOptions } from './budget'
import type { AiOptions } from './options'
import type { Brain } from './brain'
import { type AiSettings, resolveSettings } from './settings'

/*
 * Profiles (AI plan, D1): how a computer player plays, as one piece of plain data. A profile (`AiProfile`) is the
 * settings of its areas (`AiSettings`, keyed by area: see settings.ts) and how well it plays, and is made of layers,
 * lowest first:
 *
 *   the brain's  →  the game's defaults  →  the race's  →  the difficulty (by name)  →  the personality (by name)  →  the map  →  the seat
 *
 * - **A race's** (`GameAi.races`, by the race the seat plays) is how the game's computers play that race: its build
 *   order, its heroes, its composition, a flag the race's roster asks for. Under the difficulty and the personality,
 *   so that a hard rusher of either race is still hard and still rushes; the map's (`MapAi.races`) goes over the map's
 *   settings for a player whose race the map leaves to the lobby.
 * - **A difficulty** (`easy`, `normal`, `hard`, `insane`, or a game's own: `Rules.ai.difficulties`) is how
 *   well it plays: how often it thinks, how many commands a think may send (`commandsPerThink`, a person's hands), how
 *   often it slips (`mistakes`: a think's fights left alone, a wave sent early; drawn with its own numbers, so the same
 *   game slips alike), whether it sees through the fog (`vision: 'all'`, insane only: the one way a computer sees what
 *   its seat does not, an observer's session), and the handicaps it is given (`handicap`: more of what its workers
 *   bring in, more health, more damage, quicker making, asked of the game through its hooks as the computer is seated).
 * - **A personality** (`balanced`, `rusher`, `turtle`, `expander`, `harasser`, or a game's own: `Rules.ai.personalities`) is how
 *   it likes to play: how much each goal weighs (`weights`), when it attacks and expands, how many towers it puts up.
 * - **The map's and the seat's** are what the map (`MapAi`), the lobby or the mission give (`AiOptions.settings`).
 *
 * `ai.profile` is the profile resolved; `ai.settings` its settings as the areas read them, worked out once a think.
 * Every field is data a lobby, a map or an editor can hold; a flag may be a function of the brain instead (code: given
 * again by the game, not kept in a save).
 */

/**
 * A flag's value: as data, or worked out by the brain as it is asked (code, not kept in a save)
 *
 * @beta
 */
export type AiFlag<T> = T | ((ai: Brain) => T)

/**
 * The classic RTS behaviour flags, where the meaning holds, and the kit's own beside them: each a yes or no, a number where
 * one says how much, or a function of the brain
 *
 * @beta
 */
export interface AiFlags {
	/** Helps its allies, people and computers, where asked (the team's `help` goal) */
	defendUsers?: AiFlag<boolean>
	/** Hits heroes first among those alike (the micro's targets) */
	targetHeroes?: AiFlag<boolean>
	/** Mends damaged buildings when no enemy reaches them (the build plan's `repair`) */
	repairStructures?: AiFlag<boolean>
	/** A hero leaves a fight under this share of its health: `true` at the share under it, `false` never (`micro.heroesFlee`) */
	heroesFlee?: AiFlag<boolean | number>
	/** A unit leaves a fight under this share of its health: `true` at the share under it, `false` never (`micro.unitsFlee`) */
	unitsFlee?: AiFlag<boolean | number>
	/** A squad falls back from a fight away from home under these odds: `true` at the odds under it, `false` never (`squads.retreatAt`) */
	groupsFlee?: AiFlag<boolean | number>
	/** Attacks before its time when the enemy's army as last seen is weak against its own: at these odds (`true`: 0.75) */
	noMercy?: AiFlag<boolean | number>
	/** A unit that fled stays out until healed */
	ignoreInjured?: AiFlag<boolean>
	/** The hurt go home to heal between fights */
	removeInjuries?: AiFlag<boolean>
	/** Picks up what lies about */
	takeItems?: AiFlag<boolean>
	/** Its heroes buy from shops in reach */
	buyItems?: AiFlag<boolean>
	/** Builds its hall again where it can, once its home falls, rather than where it first stood: yes when left out */
	allowHomeChanges?: AiFlag<boolean>
	/** Siege units shoot buildings and stay behind their squad */
	smartArtillery?: AiFlag<boolean>
	/** Each wave takes a way of its own to the target, by the brain's numbers: straight, or round one side or the other */
	randomPaths?: AiFlag<boolean>
	/** Builds again what it lost */
	rebuild?: AiFlag<boolean>
	/** Ranged units step back from melee they outrun */
	kite?: AiFlag<boolean>
	/** Workers a raid is on walk to a safe base */
	workersFlee?: AiFlag<boolean>
	/** Says its lines to its side (the team's `say`) */
	say?: AiFlag<boolean>
	/** Sends a unit to look at the enemy (the scouting's goal) */
	scout?: AiFlag<boolean>
}

/**
 * How a computer player plays, as plain data: the settings of its areas (`AiSettings`) and how well it plays, every field
 * optional, layered (see the file's comment). What a difficulty, a personality and a game's defaults give
 *
 * @beta
 */
export interface AiProfile extends AiSettings {
	/**
	 * The brain it plays with, by id (one the game lists in `Rules.brains`): what a race's profile says
	 * (`GameAi.races`, campaign plan AR3), for a seat that names none and a map that says none. The game's first brain
	 * where nothing says
	 */
	brain?: string
	/** The difficulty by name: `easy`, `normal`, `hard`, `insane`, or a game's own (`Rules.ai.difficulties`). `normal` when left out */
	difficulty?: string
	/** The personality by name: `balanced`, `rusher`, `turtle`, `expander`, `harasser`, or a game's own. `balanced` when left out */
	personality?: string
	/** Seconds between thinks: its reactions */
	every?: number
	/** Commands a think may send at the most, like a person's hands: no limit when left out */
	commandsPerThink?: number
	/** How often it slips, 0 to 1: a think's fights left alone, a wave sent early. Drawn with the brain's own numbers */
	mistakes?: number
	/** `fair`: it sees what its seat does. `all`: it sees through the fog (an observer's session), for insane only */
	vision?: 'fair' | 'all'
	/**
	 * How much of a think one tick may do (`ThinkBudgetOptions`): modules a tick, units looked at a tick, the milliseconds
	 * a module is warned over (4). Nothing sliced when left out: a game sets it where its numbers ask, at many computers
	 */
	budget?: ThinkBudgetOptions
	/**
	 * What it is given beyond the rules, each a factor (1 is none), through the game's hooks while it is seated:
	 * `income`, what its workers bring in (1.5: half again; `beforeDeposit`); `health`, the most health of everything
	 * it has (`stats`); `damage`, the damage it deals (`beforeDamage`, before armour); `buildTime`, how long what it
	 * trains, builds and researches takes (0.8: a fifth sooner; `beforeProduce`). The classic handicap is `health`
	 */
	handicap?: AiHandicap
}

/**
 * What a computer is given beyond the rules (`AiProfile.handicap`): each a factor, 1 (or left out) for none
 *
 * @beta
 */
export interface AiHandicap {
	/** What its workers bring in, through the game's `beforeDeposit` hook */
	income?: number
	/** The most health of everything it has, through a `stats` hook: the classic handicap */
	health?: number
	/** The damage it deals, before armour, through a `beforeDamage` hook */
	damage?: number
	/** How long what it trains, builds and researches takes, through a `beforeProduce` hook: under 1 is sooner */
	buildTime?: number
}

/**
 * A difficulty's or a personality's profile, the engine's or a game's
 *
 * @beta
 */
export type AiProfileTable = Record<string, AiProfile>

/**
 * The engine's defaults of how well it plays: the bottom layer. The areas' numbers are each area's own where no layer
 * says them (`Economy`'s 8 workers)
 *
 * @beta
 */
export const DEFAULT_PROFILE: Readonly<AiProfile> = {
	difficulty: 'normal',
	personality: 'balanced',
	every: 1,
	mistakes: 0,
	vision: 'fair'
}

/** The numbers the strongest difficulties share */
const STRONG: AiProfile = {
	every: 0.5,
	economy: { workers: 10, expansions: 2 },
	army: { firstAttack: 105, attackEvery: 34, waveSize: 8 },
	defence: { radius: 22 },
	scouting: { lookEvery: 60 }
}

/**
 * The engine's difficulties: how well it plays. `normal` is the areas' own numbers. `insane` sees through the fog and
 * gets half again of what its workers bring in, as the classic insane computer does
 *
 * @beta
 */
export const DIFFICULTIES: Readonly<AiProfileTable> = {
	easy: {
		every: 2,
		commandsPerThink: 12,
		mistakes: 0.25,
		economy: { workers: 6, expansions: 0 },
		army: { firstAttack: 240, attackEvery: 70, waveSize: 4 },
		defence: { radius: 10 },
		scouting: { lookEvery: 150 },
		heroes: { most: 1 }
	},
	normal: {},
	hard: STRONG,
	insane: { ...STRONG, vision: 'all', handicap: { income: 1.5 } }
}

/**
 * The engine's personalities: how it likes to play. Over the difficulty, so a rusher rushes on any of them
 *
 * @beta
 */
export const PERSONALITIES: Readonly<AiProfileTable> = {
	balanced: {},
	rusher: {
		army: { firstAttack: 90, attackEvery: 30, waveSize: 4 },
		economy: { expansions: 0 },
		defence: { towers: 0 },
		weights: { creep: 0.5, harass: 1.2, expand: 0.5 },
		flags: { noMercy: true }
	},
	turtle: {
		army: { firstAttack: 300 },
		defence: { towers: 2, odds: 0.8 },
		economy: { expansions: 0 },
		weights: { attack: 0.8, creep: 0.6, raid: 0.5, harass: 0.2, expand: 1.2 },
		flags: { workersFlee: true }
	},
	expander: {
		economy: { expansions: 3, expandWhen: { all: [{ time: { after: 150 } }, { units: { role: 'barracks' } }] } },
		weights: { attack: 0.9, expand: 1.5 }
	},
	harasser: {
		army: { attackEvery: 30, waveSize: 4 },
		weights: { creep: 1.2, raid: 1.5, harass: 1.5 },
		flags: { kite: true, heroesFlee: 0.5, noMercy: true }
	}
}

/**
 * What a game says of its computer players' profiles (`Rules.ai`): difficulties and personalities of its own, and
 * defaults over the engine's
 *
 * @beta
 */
export interface GameAi {
	/** Difficulties of its own, by name, beside (or over) the engine's */
	difficulties?: AiProfileTable
	/** Personalities of its own, by name */
	personalities?: AiProfileTable
	/** Conditions of its own, by id, for the data form (`{ is: 'mygame.bridgeDown', args }`), a map's file among them */
	conditions?: Record<string, AiConditionTest>
	/** Defaults over the engine's, under the difficulty */
	defaults?: AiProfile
	/**
	 * How its computers play each of its races (`Rules.races`), by race id: a layer over `defaults` and under the
	 * difficulty, for a seat of that race (its build order, heroes, composition, flags; how often it thinks). Its
	 * `difficulty` and `personality` are the seat's where the lobby and the map say none
	 */
	races?: AiProfileTable
	/** Whether a lobby offers its seats a difficulty and a personality (`seatSettingsOf`): yes when left out */
	lobby?: boolean
}

/**
 * The difficulties a game's computers may play at, by name: the engine's, the game's over them
 *
 * @beta
 */
export function difficultiesOf(registry?: Pick<Registry, 'module'>): AiProfileTable {
	return { ...DIFFICULTIES, ...registry?.module?.ai?.difficulties }
}

/**
 * The personalities a game's computers may have, by name: the engine's, the game's over them
 *
 * @beta
 */
export function personalitiesOf(registry?: Pick<Registry, 'module'>): AiProfileTable {
	return { ...PERSONALITIES, ...registry?.module?.ai?.personalities }
}

/** What a profile says of how well it plays, beside its settings: layered field by field (the handicap and the budget merged) */
const HOW_WELL = ['brain', 'difficulty', 'personality', 'every', 'commandsPerThink', 'mistakes', 'vision', 'budget', 'handicap'] as const

/**
 * A profile resolved (`resolveProfile`): what it plays by, and its settings' layers as given, lowest first, for the brain
 * to work out each think (a flag may be a function of it)
 *
 * @beta
 */
export interface ResolvedProfile {
	/** The profile, its settings layered (a flag's function left out) */
	profile: AiProfile
	/** Its settings' layers, lowest first: the brain's, the game's, the race's, the difficulty's, the personality's, the seat's (the map's under it) */
	layers: readonly AiSettings[]
	/** A difficulty or a personality the game does not have, passed over */
	unknown: string[]
}

/** A profile's settings: what is not of how well it plays */
function settingsOf(profile: AiProfile | undefined): AiSettings | undefined {
	if (!profile) return undefined
	const settings: Record<string, unknown> = { ...profile }
	for (const key of HOW_WELL) delete settings[key]
	return settings as AiSettings
}

/**
 * The profile a seat plays by (`Brain.profile`): the brain's settings (`BrainDef.settings`), the game's defaults, the
 * race's (`GameAi.races`, for the `race` the seat plays), the difficulty, the personality, the seat's own
 * (`AiOptions.settings`, the map's under it), each over the one before; how well it plays from the engine's defaults,
 * the game's, the race's, the difficulty, the personality and the seat's `every` and `budget`. A name the game does not
 * have is passed over, and `unknown` names it
 *
 * @beta
 */
export function resolveProfile(options: AiOptions, registry?: Pick<Registry, 'module'>, brain?: AiSettings, race?: string): ResolvedProfile {
	const defaults = registry?.module?.ai?.defaults
	const raced = race !== undefined ? registry?.module?.ai?.races?.[race] : undefined
	const difficulty = options.difficulty ?? raced?.difficulty ?? defaults?.difficulty ?? 'normal'
	const personality = options.personality ?? raced?.personality ?? defaults?.personality ?? 'balanced'
	const difficulties = difficultiesOf(registry)
	const personalities = personalitiesOf(registry)
	const unknown: string[] = []
	if (!difficulties[difficulty]) unknown.push(`difficulty "${difficulty}"`)
	if (!personalities[personality]) unknown.push(`personality "${personality}"`)
	const seat: AiProfile = {
		...(options.every !== undefined && { every: options.every }),
		...(options.budget !== undefined && { budget: typeof options.budget === 'number' ? { modulesPerTick: options.budget } : options.budget })
	}
	const profile: Record<string, unknown> = {}
	for (const each of [DEFAULT_PROFILE, defaults, raced, difficulties[difficulty], personalities[personality], seat])
		for (const key of HOW_WELL) {
			const value = each?.[key]
			if (value === undefined) continue
			profile[key] = key === 'budget' || key === 'handicap' ? { ...(profile[key] as object | undefined), ...(value as object) } : value
		}
	profile.difficulty = difficulty
	profile.personality = personality
	const layers = [
		brain,
		settingsOf(defaults),
		settingsOf(raced),
		settingsOf(difficulties[difficulty]),
		settingsOf(personalities[personality]),
		options.settings
	].filter((layer): layer is AiSettings => !!layer)
	return { profile: { ...resolveSettings(layers), ...(profile as AiProfile) }, layers, unknown }
}

/**
 * A flag's value as asked now: a function of the brain worked out, data as it is. For a flag no area has a name for
 * (No Mercy, Random Paths, Allow Home Changes): the rest are the areas' (`ai.settings`)
 *
 * @beta
 */
export function flagOf<K extends keyof AiFlags>(ai: Brain, name: K): Exclude<AiFlags[K], (ai: Brain) => unknown> | undefined {
	const value = ai.settings.flags?.[name]
	return (typeof value === 'function' ? (value as (ai: Brain) => unknown)(ai) : value) as Exclude<AiFlags[K], (ai: Brain) => unknown> | undefined
}
