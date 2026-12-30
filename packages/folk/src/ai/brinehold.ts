/** Brinehold: slow and thick. It takes a second vein early behind its shells, and comes once, with walls in front, tide behind and conches for the gates */
import type { RacePlan } from './plan'

export const brinehold: RacePlan = {
	openings: [
		{ id: 'the second pool', weight: 3, troops: 1, expandAt: 22, secondTierAt: 30, thirdTierAt: 58, strikeWith: 34 },
		{ id: 'the shield wall', weight: 2, troops: 2, expandAt: 32, secondTierAt: 36, thirdTierAt: 60, strikeWith: 22 },
		{ id: 'pearls first', weight: 2, troops: 1, expandAt: 30, secondTierAt: 20, thirdTierAt: 56, strikeWith: 30, tower: true }
	],
	mix: (seen) => ({
		shoalguard: seen.magic > 0.4 ? 1 : 2,
		barbcaster: 2 + 3 * seen.flying,
		reefpiker: 1.5 + 4 * seen.large,
		pearlseer: 1.2,
		conchbreaker: 0.6,
		brinewing: 0.8 + (seen.siege > 0.15 ? 1 : 0),
		clawtide: 1.6,
		deepcaller: 0.8,
		harborshell: 0.8
	}),
	studies: ['whettedbarbs', 'thickshell', 'springtide', 'deepshell', 'whettedbarbs', 'thickshell'],
	heroes: [
		{ type: 'tidesworn', first: 'breaker' },
		{ type: 'krakenbride', first: 'grasp' },
		{ type: 'whalebane', first: 'runthrough' }
	],
	raiders: 0,
	leavesAt: 0.2
}
