import { describe, expect, it } from 'vitest'
import { createGame, type GameMap, type Rules } from '@v12-engine/engine'
import { CAMPAIGN_FILE, type CampaignFile, campaignFileText, readCampaignFile } from '@v12-engine/client'
import { campaignFromFile, defineCampaign } from '@v12-engine/client/app'

/** A campaign's file as the editor writes one: two chapters, three missions */
const road: CampaignFile = {
	id: 'road',
	name: 'The Long Road',
	menu: { title: 'The Long Road', subtitle: 'In three missions' },
	chapters: [
		{ id: 'home', name: 'I. The Way Home', missions: ['homecoming'] },
		{ id: 'fort', name: 'II. The Fort', picture: 'fort.jpg', missions: ['siege', 'warlord'] }
	],
	missions: [
		{
			id: 'homecoming',
			name: 'Homecoming',
			map: 'homestead',
			picture: 'homestead.png',
			briefing: { text: 'Burn the camp.', objectives: ['Burn the camp', 'Aldric must live'] },
			loading: { text: 'The valley burns', picture: 'valley.jpg' },
			debrief: { text: 'The camp burns.' },
			difficulty: 'easy'
		},
		{ id: 'siege', name: 'The Siege', map: 'fort', briefing: { cinematic: 'intro' } },
		{ id: 'warlord', name: 'The Warlord', map: 'pass', description: 'Up the pass' }
	]
}

const game = { id: 'road', name: 'The Long Road', units: [] } as unknown as Rules
/** The maps by name, as a game's `campaignMap` gives them: a copy each time */
const maps = (name: string) => ({ name }) as unknown as GameMap

describe('campaign.json', () => {
	it('is read as it was written, and written the same again', () => {
		const text = campaignFileText(road)
		expect(readCampaignFile(JSON.parse(text))).toEqual(road)
		expect(campaignFileText(readCampaignFile(JSON.parse(text)))).toBe(text)
		expect(CAMPAIGN_FILE).toBe('campaign.json')
		// a short list of words on one line
		expect(text).toContain('"missions": ["siege", "warlord"]')
	})

	it('writes what is empty or left out as nothing', () => {
		const text = campaignFileText({
			id: 'c',
			name: 'C',
			chapters: [],
			missions: [{ id: 'one', name: 'One', map: 'm', description: '', briefing: { text: '' }, loading: {}, debrief: { text: '' } }]
		})
		expect(JSON.parse(text)).toEqual({ id: 'c', name: 'C', missions: [{ id: 'one', name: 'One', map: 'm' }] })
	})

	it('refuses what is not a campaign, saying where', () => {
		expect(() => readCampaignFile({ name: 'x', missions: [] })).toThrow('campaign.id')
		expect(() => readCampaignFile({ id: 'x', name: 'x', missions: [{ id: 'a', name: 'A' }] })).toThrow('campaign.missions[0].map')
		expect(() =>
			readCampaignFile({
				id: 'x',
				name: 'x',
				missions: [
					{ id: 'a', name: 'A', map: 'm' },
					{ id: 'a', name: 'B', map: 'm' }
				]
			})
		).toThrow('two missions "a"')
		expect(() => readCampaignFile({ ...road, chapters: [{ id: 'c', name: 'C', missions: ['nowhere'] }] })).toThrow('"nowhere"')
		// what is not of a campaign is dropped
		expect(readCampaignFile({ ...road, extra: 1 })).not.toHaveProperty('extra')
	})
})

describe('a campaign of a file, with its code beside it', () => {
	it('has the file over the code: its missions in the file’s order, each with its code’s start, carry and rating', async () => {
		const start = () => {}
		const carry = () => ({ caravan: true })
		const rating = () => 3 as const
		const def = campaignFromFile({
			file: road,
			name: 'The code’s name',
			game: createGame(game).view({ units: { looks: {} } }),
			maps,
			menu: { title: 'The code’s title', background: 'black' },
			missions: [
				{ id: 'warlord', onStart: start },
				{ id: 'homecoming', name: 'The code’s name', onStart: start, carry, debrief: { text: 'The code’s words', rating } }
			]
		})
		expect(def.id).toBe('road')
		expect(def.name).toBe('The Long Road')
		expect(def.menu).toEqual({ title: 'The Long Road', subtitle: 'In three missions', background: 'black' })
		expect(def.chapters).toEqual(road.chapters)
		expect(def.missions.map((mission) => mission.id)).toEqual(['homecoming', 'siege', 'warlord'])
		const [homecoming, siege, warlord] = def.missions
		expect(homecoming.name).toBe('Homecoming')
		expect(homecoming.onStart).toBe(start)
		expect(homecoming.carry).toBe(carry)
		// the file's words, the code's rating
		expect(homecoming.debrief).toEqual({ text: 'The camp burns.', rating })
		expect(homecoming.loading).toEqual({ text: 'The valley burns', picture: 'valley.jpg' })
		expect(homecoming.difficulty).toBe('easy')
		expect((await homecoming.map()).name).toBe('homestead')
		expect(siege.briefing).toEqual({ cinematic: 'intro' })
		expect(siege.onStart).toBeUndefined()
		expect(warlord.onStart).toBe(start)
		expect(warlord.description).toBe('Up the pass')
	})

	it('puts a mission only the code has after the file’s, and refuses one with no name or map', () => {
		const extra = { id: 'epilogue', name: 'Epilogue', map: () => maps('end') }
		const def = campaignFromFile({ file: road, game: createGame(game).view({ units: { looks: {} } }), maps, missions: [extra] })
		expect(def.missions.at(-1)).toBe(extra)
		expect(() =>
			campaignFromFile({ file: road, game: createGame(game).view({ units: { looks: {} } }), maps, missions: [{ id: 'epilogue' }] })
		).toThrow('epilogue')
	})

	it('is what defineCampaign plays, given the file: its scenes by the file’s id', () => {
		const scenes = defineCampaign({ file: JSON.parse(campaignFileText(road)), game: createGame(game).view({ units: { looks: {} } }), maps })
		expect(scenes.menu.id).toBe('road')
		expect(scenes.mission.id).toBe('road-mission')
		expect(scenes.briefing.id).toBe('road-briefing')
		// a mission's loading screen: its words over its picture
		const loading = scenes.mission.loading
		const look = typeof loading === 'function' ? loading({ mission: 'homecoming' } as Parameters<typeof loading>[0]) : loading
		expect(look?.text).toBe('The valley burns')
		expect(look?.background).toContain('images/valley.jpg')
		// a map fetched as the mission opens says nothing on its loading screen: the mission's own words do
		const fetched = defineCampaign({
			...{ id: 'far', name: 'Far', game: createGame(game).view({ units: { looks: {} } }) },
			missions: [
				{ id: 'said', name: 'Said', map: async () => maps('end'), loading: { text: 'On the way' } },
				{ id: 'unsaid', name: 'Unsaid', map: async () => maps('end') }
			]
		}).mission.loading as (args: { mission: string }) => { text?: string } | undefined
		expect(fetched({ mission: 'said' })?.text).toBe('On the way')
		expect(fetched({ mission: 'unsaid' })).toBeUndefined()
		// a file that does not read is said as the campaign is defined
		expect(() => defineCampaign({ file: { id: 'x' }, game: createGame(game).view({ units: { looks: {} } }), maps })).toThrow('campaign.name')
	})
})
