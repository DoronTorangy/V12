/**
 * The game's campaign in the editor (campaign plan EQ8): its `campaign.json` found among the game's files and read,
 * made where there is none, its chapters and missions changed as steps of the history and written tidy, a mission's
 * map opened in a tab of its own, a file that does not read said
 */
import { describe, expect, it, vi } from 'vitest'
import { readCampaignFile } from '@v12-engine/client'
import { EditorChanges } from '#editor/editor/changes'
import type { OwnStep } from '#editor/editor/history'
import { type CampaignHost, EditorCampaign } from '#editor/editor/parts/campaign'

/** The campaign part over a game's files held in memory, a history, the project's maps and the map open */
function campaignOver(files: Record<string, string> = {}) {
	const done: OwnStep[] = []
	const said: string[] = []
	const host = {
		changes: new EditorChanges(),
		game: 'road',
		file: 'homestead' as string | undefined,
		files: {
			read: async (path: string) => files[path],
			write: async (path: string, text: string) => void (files[path] = text),
			remove: async (path: string) => void delete files[path],
			list: async () => Object.keys(files).sort()
		},
		history: { step: (step: OwnStep) => (step.do(), done.push(step)) },
		project: { has: () => true, listMaps: async () => [{ name: 'pass' }, { name: 'homestead' }, { name: 'fort' }] },
		say: (words: string) => void said.push(words),
		tabs: { pin: vi.fn() },
		mapFiles: { openFile: vi.fn(async (name: string) => ((host.file = name), true)) }
	}
	return { campaign: new EditorCampaign(host as unknown as CampaignHost), files, done, said, host }
}

/** What the file holds now, read */
const kept = (files: Record<string, string>, path = 'campaign.json') => readCampaignFile(JSON.parse(files[path]!))

const ROAD = JSON.stringify({
	id: 'road',
	name: 'The Long Road',
	chapters: [{ id: 'home', name: 'Home', missions: ['homecoming'] }],
	missions: [
		{ id: 'homecoming', name: 'Homecoming', map: 'homestead' },
		{ id: 'siege', name: 'The Siege', map: 'fort' }
	]
})

describe('the game’s campaign in the editor', () => {
	it('finds campaign.json in a folder of the game’s, and reads it', async () => {
		const { campaign } = campaignOver({ 'maps/fort.vgmap.json': '{}', 'campaign/campaign.json': ROAD, 'campaign/data.json': '{}' })
		expect(campaign.file()).toBeUndefined()
		const file = await campaign.load()
		expect(campaign.path()).toBe('campaign/campaign.json')
		expect(file?.missions.map((mission) => mission.id)).toEqual(['homecoming', 'siege'])
		expect(campaign.mission('siege')?.map).toBe('fort')
		expect(campaign.chapterOf('homecoming')?.id).toBe('home')
		expect(campaign.chapterOf('siege')).toBeUndefined()
		expect(await campaign.maps()).toEqual(['fort', 'homestead', 'pass'])
	})

	it('makes one where there is none, at the top of the game’s folder, and adds a mission on the map open', async () => {
		const { campaign, files, done } = campaignOver()
		expect(await campaign.load()).toBeUndefined()
		expect(campaign.path()).toBe('campaign.json')
		const id = await campaign.addMission({ name: 'Homecoming' })
		expect(id).toBe('mission-1')
		expect(kept(files)).toEqual({ id: 'road', name: 'The campaign', missions: [{ id: 'mission-1', name: 'Homecoming', map: 'homestead' }] })
		expect(done.map((step) => step.name)).toEqual(['Make the campaign', 'Add the mission Homecoming'])
		// undone to none: the file taken away
		done[1]!.undo()
		done[0]!.undo()
		expect(campaign.file()).toBeUndefined()
		expect(files['campaign.json']).toBeUndefined()
	})

	it('sets a mission’s fields as steps, a new id in its chapter too, and writes what is empty as nothing', async () => {
		const { campaign, files, done } = campaignOver({ 'campaign.json': ROAD })
		await campaign.setMission('homecoming', { briefing: { text: 'Burn the camp', objectives: ['Burn it'] }, picture: 'home.png' })
		await campaign.setMission('homecoming', { id: 'home-again', loading: { text: '' }, debrief: { text: 'Won' }, difficulty: 'easy' })
		expect(kept(files).missions[0]).toEqual({
			id: 'home-again',
			name: 'Homecoming',
			map: 'homestead',
			picture: 'home.png',
			briefing: { text: 'Burn the camp', objectives: ['Burn it'] },
			debrief: { text: 'Won' },
			difficulty: 'easy'
		})
		expect(kept(files).chapters?.[0]?.missions).toEqual(['home-again'])
		// nothing new: no step
		const steps = done.length
		await campaign.setMission('home-again', { difficulty: 'easy' })
		expect(done).toHaveLength(steps)
		await expect(campaign.setMission('home-again', { id: 'siege' })).rejects.toThrow('siege already')
		await expect(campaign.setMission('home-again', { id: 'no good' })).rejects.toThrow('no id')
		// a field taken out
		await campaign.setMission('home-again', { picture: undefined })
		expect(kept(files).missions[0]).not.toHaveProperty('picture')
	})

	it('adds, names, fills and takes away chapters, and moves missions, the chapters in the order they are played', async () => {
		const { campaign, files } = campaignOver({ 'campaign.json': ROAD })
		const fort = await campaign.addChapter({ name: 'The Fort' })
		expect(fort).toBe('chapter-2')
		await campaign.putInChapter('siege', fort)
		await campaign.putInChapter('homecoming', fort)
		expect(kept(files).chapters).toEqual([
			{ id: 'home', name: 'Home', missions: [] },
			{ id: 'chapter-2', name: 'The Fort', missions: ['homecoming', 'siege'] }
		])
		await campaign.moveMission(1, 0)
		expect(kept(files).missions.map((mission) => mission.id)).toEqual(['siege', 'homecoming'])
		expect(kept(files).chapters?.[1]?.missions).toEqual(['siege', 'homecoming'])
		await campaign.setChapter(fort, { picture: 'fort.jpg' })
		await campaign.removeMission('siege')
		await campaign.removeChapter('home')
		expect(kept(files).chapters).toEqual([{ id: 'chapter-2', name: 'The Fort', picture: 'fort.jpg', missions: ['homecoming'] }])
		await campaign.set({ name: 'The Road', menu: { subtitle: 'Two missions' } })
		expect(kept(files)).toMatchObject({ id: 'road', name: 'The Road', menu: { subtitle: 'Two missions' } })
	})

	it('opens a mission’s map in a tab of its own, the map open kept in its tab', async () => {
		const { campaign, host, said } = campaignOver({ 'campaign.json': ROAD })
		await campaign.load()
		// the one open already
		expect(await campaign.openMap('homecoming')).toBe(true)
		expect(host.mapFiles.openFile).not.toHaveBeenCalled()
		expect(await campaign.openMap('siege')).toBe(true)
		expect(host.mapFiles.openFile).toHaveBeenCalledWith('fort')
		expect(host.tabs.pin).toHaveBeenCalledTimes(2)
		expect(host.file).toBe('fort')
		expect(await campaign.openMap('nowhere')).toBe(false)
		expect(said.at(-1)).toContain('nowhere')
	})

	it('says what is wrong with a file that does not read, and keeps what it had', async () => {
		const { campaign } = campaignOver({ 'campaign.json': ROAD })
		await campaign.load()
		await campaign.load('{ "id": "road", "name": "x", "missions": [{ "id": "a", "name": "A" }] }')
		expect(campaign.error()).toContain('campaign.missions[0].map')
		expect(campaign.file()?.name).toBe('The Long Road')
		await campaign.load(ROAD)
		expect(campaign.error()).toBeUndefined()
	})
})
