/**
 * The campaign: five missions in order, each its rules (`game/missions/<id>.ts`), its map (`maps/<id>.vgmap.json`) and its cinematics
 * (`cinematics/<id>.ts`). Its heroes carry over by themselves, into the missions that are theirs;
 * those of another people begin where the last ones ended (`lib/grown.ts`). Before a mission nobody reads a page: its loading screen says one line, and the
 * cinematic says the rest
 */
import { defineCampaign, type MissionDef } from '@v12-engine/client/app'
import { game } from './game'
import { carryOn, type MissionId, startMission } from './game/missions'
import type { Carried } from './game/missions/carried'
import { maps } from './maps'
import { missionLoading } from './menu/loading'
import { campaignMenu } from './menu/scenes'

interface Page {
	name: string
	/** What the menu and the loading screen say: one line */
	line: string
}

const PAGES: Record<MissionId, Page> = {
	causeway: {
		name: 'The Endless War',
		line: 'Year 412 of the war. Four thousand Windhollow riders are one day from Lantern Harbor, the capital of Brinehold. King Orsen has eight hundred men between them and his city.'
	},
	wood: {
		name: 'The Uncharted Wood',
		line: 'The same winter. The furnaces of the Cold Mountain have fuel for nine more days. In the east stands a wood that is on no map. Every scout sent there was lost, and Coldforge has always blamed Windhollow.'
	},
	stones: {
		name: 'The Dead Get Up',
		line: 'Early spring. The last good grass in Harrowfell lies round five old stones. Windhollow’s herds are starving. Brinehold wants the grass so that Windhollow can’t have it. Coldforge wants it for the road. The people from the wood want Ashka.'
	},
	gallowmere: {
		name: 'The Black Accord',
		line: 'Two weeks after the dead stood up. They hold the plains now. In the Cold Mountain the last furnace, the great one, has gone out. It has never been out before.'
	},
	drowned: { name: 'The Drowned Road', line: 'The sea has stopped keeping to its side.' },
	harbor: { name: 'Lantern Harbor', line: 'One lamp left on the coast. Everyone can see it.' },
	windsteads: { name: 'What the Wind Owes', line: 'Land belongs to whoever is standing on it.' },
	mothwood: { name: 'The House of Moths', line: 'Somebody told her which stone to break.' },
	coldmountain: { name: 'The Cold Mountain', line: 'A mountain full of children, and a stolen heart to warm them.' }
}

/** For now any mission can be started. False: each opens once the one before it is won */
const ALL_OPEN = true

/** Every mission of it, in order */
export const missionIds = Object.keys(PAGES) as MissionId[]

const mission = (id: MissionId): MissionDef<Carried> => ({
	id,
	name: PAGES[id].name,
	description: PAGES[id].line,
	heroes: 'placed',
	...(ALL_OPEN && { unlock: () => true }),
	map: async () => structuredClone(await maps[id]()),
	onStart: (world, context) => startMission(id, world, context),
	carry: (world, context) => carryOn(id, world, context),
	loading: missionLoading(id, PAGES[id].name, PAGES[id].line)
})

export const campaign = defineCampaign<Carried>({
	id: 'oathbone',
	name: 'Oathbone',
	game,
	menu: { title: 'Oathbone', mount: campaignMenu },
	missions: missionIds.map(mission)
})
