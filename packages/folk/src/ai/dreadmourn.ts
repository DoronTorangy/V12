/**
 * Dreadmarrow: it does not stop. Every fight feeds the next, so it wants one early and never leaves one: what falls gets up behind the enemy's
 * line. Bonewrights before anything large, rams for the gates, and a great one with every wave
 */
import type { RacePlan } from './plan'

export const dreadmarrow: RacePlan = {
	openings: [
		{ id: 'the first grave', weight: 3, troops: 1, expandAt: 28, secondTierAt: 34, thirdTierAt: 60, strikeWith: 22 },
		{ id: 'the open hand', weight: 3, troops: 1, expandAt: 21, secondTierAt: 30, thirdTierAt: 56, strikeWith: 30 },
		{ id: 'the choir', weight: 2, troops: 1, expandAt: 28, secondTierAt: 20, thirdTierAt: 48, strikeWith: 30 }
	],
	mix: (seen) => ({
		fleshhook: 2.4,
		spitejaw: 1.6 + 2 * seen.flying + 0.8 * seen.large,
		liarmouth: 0.6 + 0.8 * seen.shooting,
		bonewright: 1.1,
		goreram: 0.6,
		skinwing: 0.9 + 1.2 * seen.siege + 0.6 * seen.shooting,
		dreadhulk: 1.2,
		painchoir: 0.8,
		promisebound: 1.4 + seen.magic
	}),
	studies: ['blackhooks', 'earlygrave', 'charredhide', 'slowrot', 'blackhooks', 'charredhide'],
	heroes: [
		{ type: 'aldrec', first: 'drownedlung' },
		{ type: 'motherrend', first: 'withchild' },
		{ type: 'skarneth', first: 'fairbargain' }
	],
	raiders: 3,
	leavesAt: 0.25
}
