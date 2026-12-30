/** Windhollow: always somewhere else. It hits workers, is gone, and has more grass than anyone by the time the armies meet; never in twos and threes */
import type { RacePlan } from './plan'

export const windhollow: RacePlan = {
	openings: [
		{ id: 'the wide grass', weight: 3, troops: 1, expandAt: 20, secondTierAt: 32, thirdTierAt: 58, strikeWith: 30 },
		{ id: 'the first charge', weight: 3, troops: 2, expandAt: 32, secondTierAt: 38, thirdTierAt: 62, strikeWith: 20 },
		{ id: 'drums and rocs', weight: 2, troops: 1, expandAt: 28, secondTierAt: 20, thirdTierAt: 48, strikeWith: 30 }
	],
	mix: (seen) => ({
		gustcleaver: 2,
		kitelancer: 1.6 + 1.5 * seen.shooting,
		hawkflint: 1.8 + 3 * seen.flying,
		drumcaller: 0.8,
		cragtalon: 1.4,
		boltwain: 0.5 + 0.8 * seen.large,
		thunderram: 1.2,
		stormroc: 1.2,
		galesinger: 0.7
	}),
	studies: ['keenbronze', 'longstride', 'boiledhide', 'closeherd', 'keenbronze', 'boiledhide'],
	heroes: [
		{ type: 'stormshepherd', first: 'forklight' },
		{ type: 'herdfather', first: 'antlertoss' },
		{ type: 'skyquiver', first: 'fanquill' }
	],
	raiders: 4,
	leavesAt: 0.3
}
