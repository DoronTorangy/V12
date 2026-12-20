import { errorFields } from '@v12-engine/engine'
import { clientLog } from './log'
import { type KeptStorage, pageStorage } from './storage'

/*
 * A player's achievements and their profile (campaign plan SH3): what a game says can be earned
 * (`defineAchievements`), each a condition in the score's language (the player's stats, `docs/score.md`) and the
 * game's (an objective done or failed, the game won or lost); checked on the player's screen as an objective changes
 * and as the game ends; kept in this browser beside the campaigns' progress (`browserProfile`), with what the player
 * has played: games, wins, time. Nothing of it reaches the simulation.
 */

/**
 * When an achievement is earned, as data: a stat of the player's (`stat`, at least or at most so much), the game won
 * or lost, an objective of theirs done or failed, any or all of others, or not another; or a function of what is so
 * (`AchievementFacts`)
 *
 * @beta
 */
export type AchievementCondition =
	| { stat: string; atLeast?: number; atMost?: number }
	| { won: true }
	| { lost: true }
	| { objective: string; status?: 'done' | 'failed' }
	| { all: AchievementCondition[] }
	| { any: AchievementCondition[] }
	| { not: AchievementCondition }
	| ((facts: AchievementFacts) => boolean)

/**
 * What a condition is asked of: the player's numbers and objectives as their screen has them now
 *
 * @beta
 */
export interface AchievementFacts {
	/** The game, by id */
	game: string
	/** A stat of the player's, as the score tells it (`docs/score.md`): 0 where it says none */
	stat(id: string): number
	/** An objective of the player's, by id: `open`, `done`, `failed`, or nothing where they have none of it */
	objective(id: string): 'open' | 'done' | 'failed' | undefined
	/** How the game ended for the player, once it did */
	outcome?: 'victory' | 'defeat'
	/** Seconds of the game */
	seconds: number
}

/**
 * Something a player can earn in a game (`defineAchievements`)
 *
 * @beta
 */
export interface AchievementDef {
	/** The achievement's id, by which a profile records that it was earned */
	id: string
	/** The achievement's name shown in the profile and when it is earned */
	name: string
	/** What the player must do to earn it, shown under the name; none when left out */
	description?: string
	/** Its picture, by an icon's name or a URL */
	icon?: string
	/** The condition that earns it, checked as objectives change and when the game ends */
	when: AchievementCondition
}

/**
 * The achievements of a game, checked: ids letters, digits, dots and dashes, once each. What `GameView.achievements`
 * takes
 *
 * @beta
 */
export function defineAchievements(defs: readonly AchievementDef[]): readonly AchievementDef[] {
	const seen = new Set<string>()
	for (const def of defs) {
		if (!/^[a-z0-9][a-z0-9_.-]*$/i.test(def.id)) throw new Error(`The achievement "${def.id}": its id is letters, digits, dots and dashes`)
		if (seen.has(def.id)) throw new Error(`The achievement "${def.id}" is there twice`)
		seen.add(def.id)
	}
	return Object.freeze([...defs])
}

/**
 * Whether a condition holds of what is so
 *
 * @beta
 */
export function achieved(condition: AchievementCondition, facts: AchievementFacts): boolean {
	if (typeof condition === 'function') return condition(facts)
	if ('all' in condition) return condition.all.every((each) => achieved(each, facts))
	if ('any' in condition) return condition.any.some((each) => achieved(each, facts))
	if ('not' in condition) return !achieved(condition.not, facts)
	if ('won' in condition) return facts.outcome === 'victory'
	if ('lost' in condition) return facts.outcome === 'defeat'
	if ('objective' in condition) return facts.objective(condition.objective) === (condition.status ?? 'done')
	const value = facts.stat(condition.stat)
	return (condition.atLeast === undefined || value >= condition.atLeast) && (condition.atMost === undefined || value <= condition.atMost)
}

/**
 * What a player has of a game, kept between games: the achievements earned (when, milliseconds since 1970) and what
 * they played, games, wins and seconds of them
 *
 * @beta
 */
export interface PlayerProfile {
	/** The id of the game the profile is of */
	game: string
	/** The achievements earned, by id, each with the time earned in milliseconds since 1970 */
	earned: Record<string, { at: number }>
	/** How many games the player has played */
	played: number
	/** How many of those games they won */
	won: number
	/** Seconds of game time played in all */
	seconds: number
}

/**
 * Where a player's profiles are kept, a game each
 *
 * @beta
 */
export interface ProfileStore {
	/** Returns the stored profile of a game, an empty one where none is kept */
	load(game: string): PlayerProfile
	/** Stores a profile, replacing the one kept for its game */
	save(profile: PlayerProfile): void
}

const emptyProfile = (game: string): PlayerProfile => ({ game, earned: {}, played: 0, won: 0, seconds: 0 })

/** A profile as it was kept, read as one: what is not as a profile is is left out */
function readProfile(game: string, data: unknown): PlayerProfile {
	const kept = typeof data === 'object' && data !== null ? (data as Partial<PlayerProfile>) : {}
	const count = (value: unknown) => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : 0)
	const earned: PlayerProfile['earned'] = {}
	for (const [id, when] of Object.entries(kept.earned ?? {})) if (typeof when?.at === 'number') earned[id] = { at: when.at }
	return { game, earned, played: count(kept.played), won: count(kept.won), seconds: count(kept.seconds) }
}

/**
 * Profiles kept in this browser (`localStorage`), a game a key, beside the campaigns' progress (`browserCampaigns`),
 * under the app's name (`storage`, its runtime's; the page's when left out). An empty one where nothing is kept
 *
 * @beta
 */
export const browserProfile = (storage: KeptStorage = pageStorage): ProfileStore => ({
	load(game) {
		try {
			const text = storage.read(`profile:${game}`)
			return text ? readProfile(game, JSON.parse(text)) : emptyProfile(game)
		} catch (error) {
			clientLog.warn('client', `the profile of ${game} could not be read`, { game, error: errorFields(error) })
			return emptyProfile(game)
		}
	},
	save(profile) {
		try {
			storage.keep(`profile:${profile.game}`, JSON.stringify(profile))
		} catch (error) {
			clientLog.warn('client', 'the profile could not be kept', { error: errorFields(error) })
		}
	}
})

/**
 * A game's achievements followed for a player: each check (an objective changed, the game over) earns those whose
 * condition holds and that were not earned before, kept in the profile at once, and tells whoever listens of each
 *
 * @beta
 */
export class AchievementTracker {
	private readonly listeners = new Set<(earned: AchievementDef) => void>()
	private over = false

	constructor(
		/** The id of the game whose achievements are followed */
		readonly game: string,
		/** The game's achievements that can be earned */
		readonly achievements: readonly AchievementDef[],
		private readonly store: ProfileStore = browserProfile()
	) {}

	/** The profile as it is kept now */
	profile(): PlayerProfile {
		return this.store.load(this.game)
	}

	/** Earns what holds of what is so now: those newly earned */
	check(facts: AchievementFacts): AchievementDef[] {
		const profile = this.store.load(this.game)
		const earned = this.achievements.filter((def) => !profile.earned[def.id] && achieved(def.when, facts))
		if (!earned.length) return []
		const at = Date.now()
		for (const def of earned) profile.earned[def.id] = { at }
		this.store.save(profile)
		for (const def of earned) for (const listener of this.listeners) listener(def)
		return earned
	}

	/** The game is over for the player: counted among what they played (once a game), then checked */
	gameOver(facts: AchievementFacts & { outcome: 'victory' | 'defeat' }): AchievementDef[] {
		if (!this.over) {
			this.over = true
			const profile = this.store.load(this.game)
			profile.played++
			if (facts.outcome === 'victory') profile.won++
			profile.seconds += Math.max(0, Math.round(facts.seconds))
			this.store.save(profile)
		}
		return this.check(facts)
	}

	/** Calls back with each achievement earned, until what this gives back is called */
	onEarned(listener: (earned: AchievementDef) => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}
}
