/**
 * The campaign: `defineCampaign` gives its menu (where the player is, the missions won, the saves), the briefing
 * before a mission and the debrief after one, and the scene that plays any mission. What is data is its file,
 * `src/campaign.json` (the editor's Campaign panel): the chapters of Books I and II, and each mission's name, map, words,
 * briefing and debrief, as `campaign.md` Part 4 writes them (Book II's briefings written in its voice: `book-two.md` §11). What is code is here, by mission id: each mission's
 * `start` gives its rules once (`fresh`); `carry` gives its part of the campaign's data (`WardenData`) as it is won
 */
import { defineCampaign } from '@v12-engine/client/app'
import campaignFile from './campaign.json'
import type { WardenData } from './game/carry'
import { game } from './game'
import { mapNamed } from './maps'
import { MISSION_RULES } from './missionCode'
import { missionLoading } from './look/screens/LoadingScreen'
import { Briefing, Debrief } from './look/screens/Briefing'
import { CampaignMenu } from './look/screens/CampaignMenu'

/** Each mission's code by its id (`missionCode.ts`), with its loading screen: its picture framed, the scroll of its words over it (`look/screens`) */
export const MISSION_CODE = MISSION_RULES.map((mission) => ({ ...mission, loading: missionLoading(mission.id) }))

export const warden = defineCampaign<WardenData>({
	file: campaignFile,
	// the game (`src/game.ts`): its rules, and its look (and the client that draws it) fetched as its menu opens, not
	// part of the start screen's code
	game,
	// a mission's map by the name the file gives it: `b1-02-saltground` is `src/maps/b1-02-saltground.vgmap.json`
	maps: mapNamed,
	missions: MISSION_CODE,
	// the menu in the shape of the classic campaign screen (`look/screens/CampaignMenu.tsx`), over the living scene (`main.ts`)
	menu: { component: CampaignMenu },
	// the briefing and the debrief on the look's parchment, with its seals (`look/screens/Briefing.tsx`)
	screens: { briefing: { component: Briefing }, debrief: { component: Debrief } }
})

// the rules' and the missions' new versions (npm run dev) are taken where they are made (`game/rules.ts`, `game/hot.ts`):
// the campaign keeps what it was made with until the page loads again, which a mission's changed code asks for
if (import.meta.hot)
	import.meta.hot.accept(
		[
			'./game/missions',
			'./game/missions/b1/firstship',
			'./game/missions/b1/saltground',
			'./game/missions/b1/herd',
			'./game/missions/b1/fever',
			'./game/missions/b1/fire',
			'./game/missions/b1/gift',
			'./game/missions/b1/flood',
			'./game/missions/b1/compact',
			'./game/missions/b2/fences',
			'./game/missions/b2/well',
			'./game/missions/b2/thirdship',
			'./game/missions/b2/dykecut',
			'./game/missions/b2/spire',
			'./game/missions/b2/moot',
			'./game/missions/b2/harvest',
			'./game/missions/b2/after',
			'./game/missions/b2/watch',
			'./game/carry',
			'./game/rating',
			'./game/rules',
			'./game/hot'
		],
		() => {}
	)
