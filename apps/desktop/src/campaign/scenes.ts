import { defineCampaign } from '@v12-engine/client/app'
import { campaignGame } from './game'
import campaignFile from './campaign.json'
import { campaignMap, homecoming, homecomingCarry, type RoadData, siege, siegeCarriedIn, warlord, warlordCarry } from './index'

/**
 * The campaign of three missions, Aldric carried from one to the next: `defineCampaign` gives the menu (where the
 * player is, the missions won with their times, the saves), the briefing before a mission and the debrief after one
 * (where it says them) and the scene that plays any mission; a mission won is kept at once, its end offers the next
 * and a retry. What is data is its file, `campaign.json` (the editor's Campaign panel): its chapters, and each mission's
 * name, map, words, briefing and debrief. What is code is here, by mission id: each mission's `start` gives its rules
 * once (`fresh`); a game loaded from a save has them already. What else goes on is the campaign's own data
 * (`RoadData`): each mission's `carry` gives its part as it is won, the next reads it as it starts (`progress.data`)
 */
export const theLongRoad = defineCampaign<RoadData>({
	file: campaignFile,
	// the game (`./game.ts`): its rules, and its look (and the client that draws it) fetched as the campaign's menu
	// opens, not part of the start screen's code
	game: campaignGame,
	// a mission's map by the name the file gives it: `homestead` is `src/maps/homestead.vgmap.json`
	maps: campaignMap,
	missions: [
		{
			id: 'homecoming',
			// its debrief's words are the file's; its rating, by how quick it was, is code
			debrief: { rating: ({ seconds }) => (seconds < 600 ? 3 : seconds < 1200 ? 2 : 1) },
			onStart: (world, { fresh }) => homecoming(world, fresh),
			// the footmen who live through it, and whether the caravan was found
			carry: (world) => homecomingCarry(world)
		},
		{
			id: 'siege',
			onStart: (world, { fresh, map, progress }) => {
				siege(world, fresh)
				// the footmen of Homecoming man the fort; a game loaded from a save has them already
				if (fresh) siegeCarriedIn(world, map, progress.data)
			}
		},
		{
			id: 'warlord',
			// harder or easier with the campaign's difficulty, chosen in its menu
			onStart: (world, { fresh, difficulty }) => warlord(world, fresh, difficulty),
			// the answer at the gate: the last mission, so the campaign keeps it for whatever comes after
			carry: (world) => warlordCarry(world)
		}
	]
})
