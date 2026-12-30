/** Mothveil: out of nowhere, and back into it. It never stands in a line it could have walked round, and answers mages with more needles, not more lace */
import type { RacePlan } from './plan'

export const mothveil: RacePlan = {
	openings: [
		{ id: 'needles in the dark', weight: 3, troops: 2, expandAt: 32, secondTierAt: 36, thirdTierAt: 60, strikeWith: 20 },
		{ id: 'the long weave', weight: 3, troops: 1, expandAt: 20, secondTierAt: 32, thirdTierAt: 56, strikeWith: 32 },
		{ id: 'lamps and wings', weight: 2, troops: 1, expandAt: 28, secondTierAt: 20, thirdTierAt: 54, strikeWith: 28 }
	],
	mix: (seen) => ({
		gloomstitch: 2,
		duskneedle: 2 + 3 * seen.flying,
		veildancer: 1.4,
		lampkeeper: 0.9,
		lullwing: 0.7 + (seen.large > 0.2 ? 0.6 : 0),
		sporelobber: 0.6,
		thornmantle: 1.4 + seen.shooting,
		hushweaver: 0.6 + seen.magic,
		gloomstag: 1.4
	}),
	studies: ['wormwood', 'softstep', 'moonsilk', 'tightweave', 'wormwood', 'tightweave'],
	heroes: [
		{ type: 'silkreaver', first: 'webline' },
		{ type: 'palewing', first: 'moonfall' },
		{ type: 'duskregent', first: 'enthrall' }
	],
	raiders: 3,
	leavesAt: 0.3
}
