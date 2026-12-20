import { type Rules, hotRules, objectiveVictory, directorPack, heroesPack } from '@v12-engine/engine'
import { RES } from '../ids'
import { maps } from '../maps'
import { difficulties } from './difficulty'
import { feverBuffs } from './missions/b1/fever'
import { giftAbilities, giftEffects, giftItems } from './missions/b1/gift'
import { herdAbilities, herdEffects, herdEvents, herdItems } from './missions/b1/herd'
import { missionChanged } from './hot'
import { missionParts } from './missions'
import { score, stars } from './rating'
import { tracksLayer, withAlarm } from './systems/alarm'
import { withAllied } from './systems/allied'
import { armingAbilities, armingEffects, withArming } from './systems/arming'
import { fireAbilities, fireEffects, withFire } from './systems/fire'
import { lineAbilities, lineBuffs, lineEffects, withLine } from './systems/line'
import { withAgents } from './systems/agents'
import { leadAbilities, leadEffects, withLeads } from './systems/leads'
import { withBreach } from './systems/breach'
import { bogLayer, chaseAbilities, chaseEffects, withChase } from './systems/chase'
import { bookTwoBrains } from './ai/b2'
import { withAbduct } from './systems/abduct'
import { withMoot } from './systems/duel'
import { withIron } from './systems/iron'
import { navalBuffs, shallowsLayer, withNaval } from './systems/naval'
import { namingAbilities, namingEffects, withNaming } from './systems/naming'
import { phaseReport, withPhases } from './systems/phases'
import { returnReport, withReturn } from './systems/return'
import { withTithe } from './systems/tithe'
import { triageAbilities, triageEffects, triageReport, withTriage } from './systems/triage'
import { watchAbilities, watchEffects, withWatch } from './systems/watch'
import { downedBuffs, withDowned } from './systems/downed'
import { withHearth } from './systems/hearth'
import { howOfDeath, killedAs } from './systems/hows'
import { withOrders } from './systems/orders'
import { herdBuffs, withHerd } from './systems/herd'
import { withLedger } from './systems/ledger'
import { boatAbilities, boatEffects, withBoats } from './systems/boats'
import { withDykes } from './systems/dykes'
import { withTerraform } from './systems/terraform'
import { floodedLayer, reedsLayer, tideBuffs, withTide } from './systems/tide'
import { tiles } from './tiles'
import { aldarenBuildings, aldarenUnits, reachBuildings, reachUnits, resourceNodes } from './units/aldaren'
import { cassandrelBuildings, cassandrelUnits, tradeBuildings, tradeUnits } from './units/cassandrel'
import { corvaneUnits } from './units/corvane'
import { creeps, hallItems } from './units/creeps'
import { critters } from './units/critters'
import { withCritters } from './systems/critters'
import { hearthWhereItGoes, itemAbilities, itemEffects, items, itemTags } from './units/items'
import { mootUnits, pickOnlyDykes, varrekAbilities, varrekBuffs, varrekBuildings, varrekUnits } from './units/varrek'
import { abilities, buffs, effects, heroes, ledgerNamed, ledgerWrites, noHarmHook, tideAsked, treated } from './units/heroes'
import { trialAbilities, trialBuffs, trialPack, trialUnits } from './units/trial'

/**
 * The rules of The Warden of the Lowmarch: a game module on the engine's public API and nothing else, so the page,
 * the tests, the editor and the `v12` command play the same game. Its missions are won and lost by their objectives
 * (`objectiveVictory`); each mission's rules are in `missions/`, and each map says which mission it is (`startMission`)
 *
 * What it brings, and where:
 * - its peoples' units, buildings, heroes and abilities (`units/`), and the ground's tiles (`../look` draws them)
 * - its systems, each a pack of the engine's kind (`systems/`): the Hearth, the Ledger, the tide, the dykes…
 * - the missions of Book I (`missions/b1/`): objectives, sequences, listeners, timers and brains, each listed so that a
 *   save finds it by its id
 */
export const rules: Rules = {
	// the maps of this game say they are its own by this id: change it, and change theirs (`"game"`) with it
	id: 'warden',
	name: 'The Warden of the Lowmarch',
	units: [
		...aldarenUnits,
		...aldarenBuildings,
		...reachUnits,
		...reachBuildings,
		...resourceNodes,
		...heroes,
		...varrekUnits,
		...varrekBuildings,
		...corvaneUnits,
		...cassandrelUnits,
		...cassandrelBuildings,
		...mootUnits,
		...tradeUnits,
		...tradeBuildings,
		...creeps,
		...critters,
		...trialUnits
	],
	abilities: [
		...abilities,
		...itemAbilities,
		...boatAbilities,
		...varrekAbilities,
		...herdAbilities,
		...armingAbilities,
		...fireAbilities,
		...giftAbilities,
		...lineAbilities,
		...watchAbilities,
		...leadAbilities,
		...triageAbilities,
		...namingAbilities,
		...chaseAbilities,
		...trialAbilities
	],
	buffs: [...buffs, ...varrekBuffs, ...herdBuffs, ...downedBuffs, ...feverBuffs, ...lineBuffs, ...navalBuffs, ...tideBuffs, ...trialBuffs],
	effects: [
		...effects,
		...itemEffects,
		...boatEffects,
		...herdEffects,
		...armingEffects,
		...fireEffects,
		...giftEffects,
		...lineEffects,
		...watchEffects,
		...leadEffects,
		...triageEffects,
		...namingEffects,
		...chaseEffects
	],
	items: [...items, ...herdItems, ...hallItems, ...giftItems],
	// what its items' tags are called (`units/items.ts`)
	tags: itemTags,
	// heroes who earn levels and learn a skill a level (`heroesPack`); the game's own systems, each a pack
	packs: [
		// no buying a fallen hero back for gold (`HeroSettings.buybackCost`): a story's heroes come back as its missions say
		heroesPack({ buybackCost: () => undefined }),
		withLedger(),
		withHearth(),
		withDykes(),
		withTide(),
		withTerraform(),
		withBoats(),
		withHerd(),
		withArming(),
		...withOrders(),
		withFire(),
		withDowned(),
		...withAlarm(),
		withAllied(),
		// Book II: the Compact's line, and the tithe carried to the ford
		withLine(),
		withTithe(),
		withWatch(),
		withReturn(),
		withAgents(),
		withLeads(),
		withNaval(),
		withBreach(),
		withIron(),
		withMoot(),
		withPhases(),
		withAbduct(),
		withTriage(),
		withNaming(),
		withChase(),
		// gulls, crows and hares wandering where the maps put them
		withCritters(),
		// what a cinematic does to the game as it plays on the player's screen: a unit killed, put down, taken away
		directorPack(),
		// the trial hero's own (its souls): no mission's
		trialPack
	],
	// what the rules keep of each cell beside its tile: the tide
	cellLayers: [floodedLayer, reedsLayer, tracksLayer, shallowsLayer, bogLayer],
	hooks: [noHarmHook, hearthWhereItGoes, howOfDeath, pickOnlyDykes, ...missionParts.hooks],
	events: [tideAsked, treated, ledgerNamed, ...herdEvents],
	// a day of half an hour, night from eight to five (the Watch's, `systems/watch.ts`); a map keeps its own hour still
	// unless it says the day runs (`MapDay`), so a map of Book I's is noon all through, as it always was
	day: { length: 1800, start: 12, dawn: 5, dusk: 20 },
	// what the HUD's own parts show: the Return's next ship and its split (`look/hud/ReturnPanel.tsx`)
	report: (world) => ({ ...returnReport(world), ...phaseReport(world), ...triageReport(world) }),
	// Grain from the drained fields, Timber from the reeds, Stone from the drowned city's rubble; the Hearth's light, not
	// Grain, is the measure of a settlement, so supply is the houses' and tents'
	resources: [
		{ id: RES.grain, name: 'Grain', start: 0 },
		{ id: RES.timber, name: 'Timber', start: 200 },
		{ id: RES.stone, name: 'Stone', start: 100 }
	],
	// what the ground is painted with: the Reclaimed's states, the meadow, the hills, the roads (`tiles.ts`)
	tiles,
	// the maps it ships: a save of a game on one keeps only what changed of its ground
	maps: Object.values(maps),
	// the missions' own, each listed so that a save finds it
	listeners: [ledgerWrites, ...missionParts.listeners],
	sequences: missionParts.sequences,
	timers: missionParts.timers,
	brains: [...missionParts.brains, ...bookTwoBrains],
	components: [stars, killedAs, ...missionParts.components],
	ai: { difficulties },
	// the engine's score, and each mission's stars beside it for the debrief (`rating.ts`)
	settings: { score },
	victory: objectiveVictory,
	// a save made before a patch is loaded after it (`saves.migrate` takes the step)
	saves: { version: 1 }
}

// saved while it runs (npm run dev): the game and the editor open take the new version, with no new page; a mission's
// own code changed, the page loads again into that mission (`hot.ts`)
if (import.meta.hot)
	import.meta.hot.accept((module) => {
		if (!missionChanged(import.meta.hot)) hotRules(import.meta.hot, rules, module?.rules)
	})
