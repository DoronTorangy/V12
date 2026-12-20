import type { GameMap, Rules, World } from '@v12-engine/engine'
import type { WardenData } from '../carry'
import { mapKeyOf } from '../../maps'
import { missionsAre, playing } from '../hot'
import { COMPACT_NAMES, compact, compactBrains, compactComponents, compactListeners, compactSequences, compactTimers } from './b1/compact'
import { FEVER_NAMES, fever, feverComponents, feverListeners, feverSequences, feverTimers } from './b1/fever'
import { FIRE_NAMES, fire, fireComponents, fireHooks, fireBrains, fireListeners, fireSequences, fireTimers } from './b1/fire'
import {
	FIRSTSHIP_NAMES,
	firstship,
	firstshipComponents,
	firstshipHooks,
	firstshipListeners,
	firstshipSequences,
	firstshipTimers
} from './b1/firstship'
import { FLOOD_NAMES, flood, floodBrains, floodComponents, floodListeners, floodSequences, floodTimers } from './b1/flood'
import { GIFT_NAMES, gift, giftBrains, giftComponents, giftListeners, giftSequences, giftTimers } from './b1/gift'
import { HERD_NAMES, herd, herdBrains, herdComponents, herdHooks, herdListeners, herdSequences, herdTimers } from './b1/herd'
import { FENCES_NAMES, fences, fencesBrains, fencesComponents, fencesListeners, fencesSequences, fencesTimers } from './b2/fences'
import { WELL_NAMES, well, wellComponents, wellListeners, wellSequences, wellTimers } from './b2/well'
import { THIRDSHIP_NAMES, thirdship, thirdshipComponents, thirdshipListeners, thirdshipSequences, thirdshipTimers } from './b2/thirdship'
import { DYKECUT_NAMES, dykecut, dykecutBrains, dykecutComponents, dykecutListeners, dykecutSequences, dykecutTimers } from './b2/dykecut'
import { SPIRE_NAMES, spire, spireComponents, spireHooks, spireListeners, spireSequences, spireTimers } from './b2/spire'
import { MOOT_NAMES, moot, mootComponents, mootListeners, mootSequences, mootTimers } from './b2/moot'
import {
	HARVEST_NAMES,
	harvest,
	harvestBrains,
	harvestComponents,
	harvestHooks,
	harvestListeners,
	harvestSequences,
	harvestTimers
} from './b2/harvest'
import { AFTER_NAMES, after, afterComponents, afterHooks, afterListeners, afterSequences, afterTimers } from './b2/after'
import { WATCH_NAMES, watch, watchComponents, watchListeners, watchSequences, watchTimers } from './b2/watch'
import { SALTGROUND_NAMES, saltground, saltgroundComponents, saltgroundListeners, saltgroundSequences, saltgroundTimers } from './b1/saltground'

/**
 * The missions of the game, gathered: what each lists of its own (listeners, sequences, timers, brains, components) put
 * together for the rules (`missionParts`), and each one's start by the map it is played on (`startMission`)
 */

/**
 * A mission's rules: what it adds to a world made from its map, once (`fresh`), on the campaign's difficulty, with what
 * the campaign carried in from the missions before (none in free play)
 */
export type MissionStart = (world: World, fresh: boolean, difficulty?: string, data?: Partial<WardenData>) => void

/** Each map's mission, by the map's file: what `startMission` gives a world made from it */
export const MISSIONS: Record<string, MissionStart> = {
	'b1-01-firstship': firstship,
	'b1-02-saltground': saltground,
	'b1-03-kraal': herd,
	'b1-04-spirehalls': fever,
	'b1-05-firstfire': fire,
	'b1-06-queensgift': gift,
	'b1-07-caulflood': flood,
	'b1-08-compact': compact,
	'b2-01-fences': fences,
	'b2-02-well': well,
	'b2-03-thirdship': thirdship,
	'b2-04-dykecut': dykecut,
	'b2-05-spire': spire,
	'b2-06-moot': moot,
	'b2-07-harvest': harvest,
	'b2-08-after': after,
	'b2-09-watch': watch
}

/**
 * The names each mission reads on its map (`campaign.md` Part 4, each mission's _Engine notes_): the map script puts
 * them there, `maps.test.ts` checks that every one is, and the mission's names file makes a missing one a type error
 */
export const MISSION_NAMES: Record<string, readonly string[]> = {
	'b1-01-firstship': FIRSTSHIP_NAMES,
	'b1-02-saltground': SALTGROUND_NAMES,
	'b1-03-kraal': HERD_NAMES,
	'b1-04-spirehalls': FEVER_NAMES,
	'b1-05-firstfire': FIRE_NAMES,
	'b1-06-queensgift': GIFT_NAMES,
	'b1-07-caulflood': FLOOD_NAMES,
	'b1-08-compact': COMPACT_NAMES,
	'b2-01-fences': FENCES_NAMES,
	'b2-02-well': WELL_NAMES,
	'b2-03-thirdship': THIRDSHIP_NAMES,
	'b2-04-dykecut': DYKECUT_NAMES,
	'b2-05-spire': SPIRE_NAMES,
	'b2-06-moot': MOOT_NAMES,
	'b2-07-harvest': HARVEST_NAMES,
	'b2-08-after': AFTER_NAMES,
	'b2-09-watch': WATCH_NAMES
}

/** What each mission lists of its own: listeners, sequences, timers, components, hooks */
type MissionParts = {
	listeners?: Rules['listeners']
	sequences?: Rules['sequences']
	timers?: Rules['timers']
	components?: Rules['components']
	hooks?: Rules['hooks']
	brains?: Rules['brains']
}

const PARTS: MissionParts[] = [
	{ listeners: firstshipListeners, sequences: firstshipSequences, timers: firstshipTimers, components: firstshipComponents, hooks: firstshipHooks },
	{ listeners: saltgroundListeners, sequences: saltgroundSequences, timers: saltgroundTimers, components: saltgroundComponents },
	{ listeners: herdListeners, sequences: herdSequences, timers: herdTimers, components: herdComponents, hooks: herdHooks, brains: herdBrains },
	{ listeners: feverListeners, sequences: feverSequences, timers: feverTimers, components: feverComponents },
	{ listeners: fireListeners, sequences: fireSequences, timers: fireTimers, components: fireComponents, hooks: fireHooks, brains: fireBrains },
	{ listeners: giftListeners, sequences: giftSequences, timers: giftTimers, components: giftComponents, brains: giftBrains },
	{ listeners: floodListeners, sequences: floodSequences, timers: floodTimers, components: floodComponents, brains: floodBrains },
	{ listeners: compactListeners, sequences: compactSequences, timers: compactTimers, components: compactComponents, brains: compactBrains },
	{ listeners: fencesListeners, sequences: fencesSequences, timers: fencesTimers, components: fencesComponents, brains: fencesBrains },
	{ listeners: dykecutListeners, sequences: dykecutSequences, timers: dykecutTimers, components: dykecutComponents, brains: dykecutBrains },
	{ listeners: thirdshipListeners, sequences: thirdshipSequences, timers: thirdshipTimers, components: thirdshipComponents },
	{ listeners: wellListeners, sequences: wellSequences, timers: wellTimers, components: wellComponents },
	{ listeners: spireListeners, sequences: spireSequences, timers: spireTimers, components: spireComponents, hooks: spireHooks },
	{ listeners: mootListeners, sequences: mootSequences, timers: mootTimers, components: mootComponents },
	{
		listeners: harvestListeners,
		sequences: harvestSequences,
		timers: harvestTimers,
		components: harvestComponents,
		brains: harvestBrains,
		hooks: harvestHooks
	},
	{ listeners: afterListeners, sequences: afterSequences, timers: afterTimers, components: afterComponents, hooks: afterHooks },
	{ listeners: watchListeners, sequences: watchSequences, timers: watchTimers, components: watchComponents }
]

/** What the missions list of their own, for the rules: each a list, so that a save finds every piece by its id */
export const missionParts: Required<Pick<Rules, 'listeners' | 'sequences' | 'timers' | 'brains' | 'components' | 'hooks'>> = {
	listeners: PARTS.flatMap((parts) => parts.listeners ?? []),
	sequences: PARTS.flatMap((parts) => parts.sequences ?? []),
	timers: PARTS.flatMap((parts) => parts.timers ?? []),
	brains: PARTS.flatMap((parts) => parts.brains ?? []),
	components: PARTS.flatMap((parts) => parts.components ?? []),
	hooks: PARTS.flatMap((parts) => parts.hooks ?? [])
}

// the missions' code as this version has it: a change to it, saved while one runs, loads the page again into it (`hot.ts`)
if (import.meta.hot) missionsAre(MISSIONS, missionParts)

/**
 * Gives a world the mission of the map it was made from: the campaign's scene does it with `fresh` as it knows it;
 * the editor's Play here, the `v12` command and the tests do it through `start` with a fresh world. A map of none (one
 * made in the editor for trying things) gets no mission: the game plays on, won by nobody
 */
export function startMission(world: World, map: Pick<GameMap, 'name'> | undefined, fresh = true, difficulty?: string): void {
	const key = map && mapKeyOf(map)
	const mission = key && MISSIONS[key]
	if (!mission) return
	playing(key)
	mission(world, fresh, difficulty)
}
