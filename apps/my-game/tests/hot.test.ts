/** Hot reload of the missions (T43): a mission's code changed loads the page again into it; the same code does not */
import { describe, expect, it } from 'vitest'
import { missionChanged, missionsAre, playing } from '../src/game/hot'
import { MISSIONS, missionParts } from '../src/game/missions'

describe('hot reload of the missions', () => {
	it('loads the page again into the mission played when its code changed, and not for the same code again', () => {
		const said: (string | undefined)[] = []
		const hot = { invalidate: (message?: string) => void said.push(message) }
		const start = (world: unknown) => world
		missionsAre({ 'b1-01-firstship': start }, { timers: [] })
		missionsAre({ 'b1-01-firstship': start }, { timers: [] })
		expect(missionChanged(hot)).toBe(false)
		playing('b1-01-firstship')
		missionsAre({ 'b1-01-firstship': (world: unknown) => [world] }, { timers: [] })
		expect(missionChanged(hot)).toBe(true)
		expect(said[0]).toContain('b1-01-firstship is played again')
		expect(missionChanged(hot)).toBe(false)
	})

	it('knows Book II’s missions and their parts: a Book II mission changed loads the page again into it', () => {
		const said: (string | undefined)[] = []
		const hot = { invalidate: (message?: string) => void said.push(message) }
		for (const map of ['b2-01-fences', 'b2-05-spire', 'b2-07-harvest', 'b2-09-watch']) expect(MISSIONS[map], map).toBeDefined()
		for (const id of ['warden.b2.harvest.wave', 'warden.b2.watch.chase', 'warden.b2.after.lay'])
			expect(
				missionParts.timers.some((each) => each.id === id),
				id
			).toBe(true)
		// the real missions' code as the page has it; then the same again: nothing to reload
		missionsAre(MISSIONS, missionParts)
		missionChanged(hot)
		said.length = 0
		missionsAre(MISSIONS, missionParts)
		expect(missionChanged(hot)).toBe(false)
		playing('b2-07-harvest')
		missionsAre({ ...MISSIONS, 'b2-07-harvest': (world: unknown) => [world] }, missionParts)
		expect(missionChanged(hot)).toBe(true)
		expect(said[0]).toContain('b2-07-harvest is played again')
	})
})
