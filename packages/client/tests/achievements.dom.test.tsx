/**
 * Achievements and the player's profile (campaign plan SH3): conditions in the score's language and the game's, each
 * earned once and kept with when, what was played counted once a game, kept in this browser beside the campaigns,
 * and the Profile screen that shows it
 */
import { describe, expect, it } from 'vitest'
import { render } from 'solid-js/web'
import {
	achieved,
	AchievementTracker,
	browserProfile,
	defineAchievements,
	type AchievementFacts,
	type PlayerProfile,
	type ProfileStore
} from '#client/client/achievements'
import { KeptStorage } from '#client/client/storage'
import { ProfileScreen } from '#client/app/profileScene.tsx'

/** A store in memory, as the browser's is */
function memoryProfiles(): ProfileStore & { kept: Map<string, string> } {
	const kept = new Map<string, string>()
	return {
		kept,
		load: (game) => (kept.has(game) ? JSON.parse(kept.get(game)!) : { game, earned: {}, played: 0, won: 0, seconds: 0 }),
		save: (profile) => void kept.set(profile.game, JSON.stringify(profile))
	}
}

/** What is so, as a player's screen has it */
const facts = (
	stats: Record<string, number>,
	objectives: Record<string, 'open' | 'done' | 'failed'> = {},
	outcome?: 'victory' | 'defeat'
): AchievementFacts => ({
	game: 'road',
	stat: (id) => stats[id] ?? 0,
	objective: (id) => objectives[id],
	seconds: 600,
	...(outcome && { outcome })
})

const achievements = defineAchievements([
	{ id: 'butcher', name: 'Butcher', description: 'Kill 50 units in a game', when: { stat: 'unitsKilled', atLeast: 50 } },
	{ id: 'ford', name: 'Held the ford', when: { objective: 'ford' } },
	{ id: 'flawless', name: 'Flawless', description: 'Win losing nothing', when: { all: [{ won: true }, { stat: 'unitsLost', atMost: 0 }] } },
	{ id: 'quick', name: 'Quick', when: (seen) => seen.outcome === 'victory' && seen.seconds < 300 }
])

describe('achievements', () => {
	it('are conditions of the player’s stats, their objectives and the end, any or all of them, or none', () => {
		expect(achieved({ stat: 'unitsKilled', atLeast: 50 }, facts({ unitsKilled: 50 }))).toBe(true)
		expect(achieved({ stat: 'unitsKilled', atLeast: 50 }, facts({ unitsKilled: 49 }))).toBe(false)
		expect(achieved({ objective: 'ford' }, facts({}, { ford: 'done' }))).toBe(true)
		expect(achieved({ objective: 'ford', status: 'failed' }, facts({}, { ford: 'done' }))).toBe(false)
		expect(achieved({ any: [{ won: true }, { lost: true }] }, facts({}, {}, 'defeat'))).toBe(true)
		expect(achieved({ not: { won: true } }, facts({}))).toBe(true)
		expect(() =>
			defineAchievements([
				{ id: 'a', name: 'A', when: { won: true } },
				{ id: 'a', name: 'B', when: { won: true } }
			])
		).toThrow('there twice')
	})

	it('are earned once, kept with when, told; what was played counted once a game', () => {
		const store = memoryProfiles()
		const tracker = new AchievementTracker('road', achievements, store)
		const told: string[] = []
		tracker.onEarned((earned) => told.push(earned.id))
		expect(tracker.check(facts({ unitsKilled: 12 }, { ford: 'open' }))).toEqual([])
		expect(tracker.check(facts({ unitsKilled: 12 }, { ford: 'done' })).map((def) => def.id)).toEqual(['ford'])
		// earned already: not again
		expect(tracker.check(facts({ unitsKilled: 60 }, { ford: 'done' })).map((def) => def.id)).toEqual(['butcher'])
		const end = { ...facts({ unitsKilled: 60, unitsLost: 0 }, { ford: 'done' }), outcome: 'victory' as const }
		expect(tracker.gameOver(end).map((def) => def.id)).toEqual(['flawless'])
		tracker.gameOver(end)
		const profile: PlayerProfile = tracker.profile()
		expect(profile).toMatchObject({ played: 1, won: 1, seconds: 600 })
		expect(Object.keys(profile.earned).sort()).toEqual(['butcher', 'flawless', 'ford'])
		expect(typeof profile.earned.ford.at).toBe('number')
		expect(told).toEqual(['ford', 'butcher', 'flawless'])
		// a game after: counted on, what was earned kept
		const next = new AchievementTracker('road', achievements, store)
		next.gameOver({ ...facts({}), outcome: 'defeat', seconds: 120 })
		expect(next.profile()).toMatchObject({ played: 2, won: 1, seconds: 720 })
	})

	it('are kept in this browser, a game a key, beside the campaigns', () => {
		const storage = new KeptStorage('achievements-test')
		const profiles = browserProfile(storage)
		expect(profiles.load('road')).toEqual({ game: 'road', earned: {}, played: 0, won: 0, seconds: 0 })
		profiles.save({ game: 'road', earned: { ford: { at: 5 } }, played: 3, won: 1, seconds: 90 })
		expect(browserProfile(storage).load('road')).toEqual({ game: 'road', earned: { ford: { at: 5 } }, played: 3, won: 1, seconds: 90 })
		expect(profiles.load('other').played).toBe(0)
		// what is not a profile is read as an empty one
		storage.keep('profile:broken', '{"played":"lots","earned":{"x":{}}}')
		expect(profiles.load('broken')).toEqual({ game: 'broken', earned: {}, played: 0, won: 0, seconds: 0 })
	})

	it('are shown on the Profile screen: what was played, those earned and those to earn', () => {
		const element = document.createElement('div')
		document.body.append(element)
		const dispose = render(
			() => (
				<ProfileScreen
					title='The Long Road'
					profile={{ game: 'road', earned: { ford: { at: Date.UTC(2026, 9, 28) } }, played: 4, won: 3, seconds: 5400 }}
					achievements={achievements}
					back={{ label: 'Back', run: () => {} }}
				/>
			),
			element
		)
		expect(element.querySelector('[data-profile-played]')?.textContent).toBe('4games3won1 h 30 minplayed')
		expect(
			[...element.querySelectorAll('[data-achievement]')].map((row) => [row.getAttribute('data-achievement'), row.hasAttribute('data-earned')])
		).toEqual([
			['butcher', false],
			['ford', true],
			['flawless', false],
			['quick', false]
		])
		expect(element.textContent).toContain('Achievements 1 / 4')
		dispose()
	})
})
