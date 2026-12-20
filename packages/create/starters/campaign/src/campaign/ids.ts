import { defineIds, type IdOf, type PlayerId } from '@v12-engine/engine'

/*
 * The ids of the campaign, named once (`defineIds`): the compiler checks them wherever they are written, in the rules
 * and in the view (`GameView<CampaignUnit, CampaignResource, CampaignMessage>`), where plain text would be found wrong
 * only when the game runs
 */

/** Its unit types: the player's, the Red Hand's, the creeps', and what the maps are dressed with */
export const UNIT = defineIds(
	'peasant',
	'footman',
	'archer',
	'knight',
	'hall',
	'farm',
	'barracks',
	'tower',
	'wall',
	'trader',
	'raider',
	'warlock',
	'brute',
	'warlord',
	'gnoll',
	'prisoner',
	'tree',
	'goldmine'
)
export type CampaignUnit = IdOf<typeof UNIT>

/** What its players have amounts of */
export const RESOURCE = defineIds('gold')
export type CampaignResource = IdOf<typeof RESOURCE>

/** The keys of what it says: the rules say the key, the view has the words (`GameView.hud.messages`) */
export const MSG = defineIds(
	'objectiveRaze',
	'objectiveHall',
	'objectiveCaravan',
	'objectiveHold',
	'objectiveTowers',
	'objectiveWarlord',
	'objectiveHero',
	'objectivePrisoners',
	'caravanFound',
	'waveComing',
	'waveBeaten',
	'gateShut',
	'gateOpen',
	'checkpointWave',
	'heroFell',
	'hallFell',
	'homeStart',
	'homeCamp',
	'homeFord',
	'homeDone',
	'siegeStart',
	'siegeGate',
	'siegeHalfway',
	'siegeLast',
	'passStart',
	'passShop',
	'passPrisoners',
	'passDuel',
	'passCharge'
)
export type CampaignMessage = IdOf<typeof MSG>

/** Who is who: the player at the screen, and the Red Hand */
export const PLAYER: PlayerId = 1
export const ENEMY: PlayerId = 2

/** Who speaks: their names and looks are the view's (`GameView.cinematics.speakers`) */
export const ALDRIC = 'campaign.aldric'
export const BRANN = 'campaign.brann'
export const VARGA = 'campaign.varga'
