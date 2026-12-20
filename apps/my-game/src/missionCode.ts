/**
 * The campaign's code by mission id (`campaign.ts`): each mission's `start` gives its rules once (`fresh`); `carry` gives
 * its part of the campaign's data (`WardenData`) as it is won. Nothing of the page in it (no screens, no look): the
 * simulation's worker (`sim.worker.ts`) plays the missions with it, as the page's campaign does
 */
import type { World } from '@v12-engine/engine'
import { carriedIn, carryLedger, type MissionCarry, type WardenData } from './game/carry'
import { firstshipCarry } from './game/missions/b1/firstship'
import { compactCarry } from './game/missions/b1/compact'
import { feverCarry } from './game/missions/b1/fever'
import { fireCarry } from './game/missions/b1/fire'
import { floodCarry } from './game/missions/b1/flood'
import { giftCarry } from './game/missions/b1/gift'
import { herdCarry } from './game/missions/b1/herd'
import { saltgroundCarry } from './game/missions/b1/saltground'
import { fencesCarry } from './game/missions/b2/fences'
import { wellCarry } from './game/missions/b2/well'
import { thirdshipCarry } from './game/missions/b2/thirdship'
import { dykecutCarry } from './game/missions/b2/dykecut'
import { spireCarry } from './game/missions/b2/spire'
import { mootCarry } from './game/missions/b2/moot'
import { harvestCarry } from './game/missions/b2/harvest'
import { afterCarry } from './game/missions/b2/after'
import { watchCarry } from './game/missions/b2/watch'
import { MISSIONS } from './game/missions'
import { UNIT } from './ids'
import { playing } from './game/hot'
import { starsOf } from './game/rating'

/**
 * A mission of the file by the map it is played on: its rules, on the campaign's difficulty, the Ledger as the last
 * mission left it (a game loaded from a save has it already), and what it carries on as it is won: the Ledger, and its own
 */
const played = (map: keyof typeof MISSIONS, carry: MissionCarry = () => ({}), gone: readonly string[] = []) => ({
	onStart: (world: World, { fresh, difficulty, progress }: { fresh: boolean; difficulty?: string; progress: { data: Partial<WardenData> } }) => {
		if (fresh) {
			carriedIn(world, progress.data)
			// the cast the story has lost by now (`book-two.md` D17): carried in with the rest, and not there
			for (const each of [...world.entities.values()]) if (each.alive && gone.includes(each.def.id)) world.kill(each, undefined, false, 'removed')
		}
		playing(map)
		MISSIONS[map](world, fresh, difficulty, progress.data)
	},
	carry: (world: World) => ({ ...carryLedger(world), ...carry(world) }),
	// every mission open from the menu for now, won or not: the owner choosing any (one played out of order starts
	// with what the campaign carried so far, or the design's defaults)
	unlock: () => true,
	// the debrief's stars, as the mission worked them out by the design's rules (`game/rating.ts`)
	debrief: { rating: starsOf }
})

/** Each mission's code by its id: what `defineCampaign` and the simulation's worker (`serveCampaign`) are given */
export const MISSION_RULES = [
	{ id: 'b1-firstship', ...played('b1-01-firstship', firstshipCarry) },
	{ id: 'b1-saltground', ...played('b1-02-saltground', saltgroundCarry) },
	{ id: 'b1-herd', ...played('b1-03-kraal', herdCarry) },
	{ id: 'b1-fever', ...played('b1-04-spirehalls', feverCarry) },
	{ id: 'b1-fire', ...played('b1-05-firstfire', fireCarry) },
	{ id: 'b1-gift', ...played('b1-06-queensgift', giftCarry) },
	{ id: 'b1-flood', ...played('b1-07-caulflood', floodCarry) },
	{ id: 'b1-compact', ...played('b1-08-compact', compactCarry) },
	{ id: 'b2-fences', ...played('b2-01-fences', fencesCarry) },
	{ id: 'b2-well', ...played('b2-02-well', wellCarry) },
	{ id: 'b2-thirdship', ...played('b2-03-thirdship', thirdshipCarry) },
	// Halvan dies the winter after the Third Ship; Tomas at the Granary's door in Harvest (D17)
	{ id: 'b2-dykecut', ...played('b2-04-dykecut', dykecutCarry, [UNIT.halvan]) },
	{ id: 'b2-spire', ...played('b2-05-spire', spireCarry, [UNIT.halvan]) },
	{ id: 'b2-moot', ...played('b2-06-moot', mootCarry, [UNIT.halvan]) },
	{ id: 'b2-harvest', ...played('b2-07-harvest', harvestCarry, [UNIT.halvan]) },
	{ id: 'b2-after', ...played('b2-08-after', afterCarry, [UNIT.halvan, UNIT.tomas]) },
	// the book's last: its title card, then the menu (`next`: none)
	{ id: 'b2-watch', ...played('b2-09-watch', watchCarry, [UNIT.halvan, UNIT.tomas]), next: () => undefined }
]
