/** Coldforge: nothing mends them, so they do not wait. Early and often, never two small fights where one long one would do */
import type { RacePlan } from './plan'

export const coldforge: RacePlan = {
	openings: [
		{ id: 'hot from the kiln', weight: 3, troops: 2, expandAt: 34, secondTierAt: 38, thirdTierAt: 60, strikeWith: 20 },
		{ id: 'the slow fire', weight: 2, troops: 1, expandAt: 22, secondTierAt: 32, thirdTierAt: 58, strikeWith: 32 },
		{ id: 'slag from above', weight: 2, troops: 1, expandAt: 30, secondTierAt: 20, thirdTierAt: 56, strikeWith: 28 }
	],
	mix: (seen) => ({
		shardrunner: 2 + 2 * seen.magic,
		slagbarrel: 2 + 3 * seen.flying,
		embermaw: 1.4,
		emberwright: 0.9,
		kilnhurler: 0.6,
		slagdrifter: seen.shooting + seen.flying > 0.5 ? 0.2 : 1,
		kilnback: 1.5,
		glazewarden: 0.8,
		pyrecantor: 0.8
	}),
	studies: ['whitefire', 'emberblood', 'hardglaze', 'longheat', 'whitefire', 'hardglaze'],
	heroes: [
		{ type: 'cinderhart', first: 'heartfire' },
		{ type: 'glazemother', first: 'secondskin' },
		{ type: 'fusewick', first: 'kegtoss' }
	],
	raiders: 2,
	leavesAt: 0.2
}
