/** The look of the game, tested with no page: every tile has its look, every environment the design names is there */
import { describe, expect, it } from 'vitest'
import { tiles } from '../src/game/tiles'
import { TILE } from '../src/ids'
import { environments } from '../src/look/environments'
import { tileLooks } from '../src/look/ground'
import { view } from '../src/look/view'

describe('the look', () => {
	it('gives every tile of the rules a look: a colour, and a pattern to make its picture of', () => {
		expect(tiles.map((tile) => tile.id)).toEqual(Object.values(TILE))
		for (const tile of tiles) {
			const look = view.ground?.tiles?.[tile.id]
			expect(look, tile.id).toBeDefined()
			expect(look!.color.every((each) => each >= 0 && each <= 1)).toBe(true)
			expect(look!.pattern ?? look!.texture).toBeTruthy()
		}
		expect(Object.keys(tileLooks).sort()).toEqual(Object.values(TILE).sort())
	})

	it('has the Lowmarch’s skies the maps are made with', () => {
		for (const name of ['reach-dawn', 'reach-noon', 'reach-storm', 'hills-evening', 'tor-night']) expect(environments[name]?.sky, name).toBeDefined()
		expect(view.world?.weather?.sleet).toBeDefined()
	})
})

describe('the looks of the units', () => {
	it('give every unit, building and resource of the rules a look of parts', async () => {
		const { rules } = await import('../src/rules')
		for (const def of rules.units) {
			const look = view.units?.looks?.[def.id]
			expect(look, def.id).toBeDefined()
			expect(look!.shapes.length + (look!.model ? 1 : 0), def.id).toBeGreaterThan(0)
		}
	})
})

describe('the loading screens', () => {
	it('give every mission of the campaign its own: its chapter, its name, its briefing, its picture drawn', async () => {
		const { existsSync } = await import('node:fs')
		const { default: campaignFile } = await import('../src/campaign.json')
		const { missionWords } = await import('../src/look/screens/LoadingScreen')
		for (const mission of campaignFile.missions) {
			const said = missionWords(mission.id)
			expect(said.title, mission.id).toBe(mission.name)
			expect(said.chapter, mission.id).toMatch(/^Book I+ — .* · Chapter \w+$/)
			expect(said.words?.length, mission.id).toBeGreaterThan(40)
			expect(existsSync(new URL(`../public/${said.picture}`, import.meta.url)), said.picture).toBe(true)
		}
	})

	it('are the campaign’s for every mission it plays', async () => {
		const { MISSION_CODE } = await import('../src/campaign')
		const { default: campaignFile } = await import('../src/campaign.json')
		expect(MISSION_CODE.map((mission) => mission.id)).toEqual(campaignFile.missions.map((mission) => mission.id))
		for (const mission of MISSION_CODE) expect(mission.loading.component, mission.id).toBeTypeOf('function')
	})
})
