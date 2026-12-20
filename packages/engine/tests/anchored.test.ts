/**
 * Anchored agents asleep in the crowd (performance-plan P4): an agent that stands its ground is left out of every
 * step of Detour's crowd (not steered, not moved, not pushed, not put back) but stays in the grid, so the others
 * still go around it; it is read from its anchor, with nothing asked of the crowd. Woken, teleported, saved and put
 * back, and moved to a bigger crowd, it is as it was
 */
import { describe, expect, it } from 'vitest'
import type { AgentSave, AgentState } from '#engine/navigation/navigation'
import { flatTerrain } from '@v12-engine/engine/testing'
import { RecastNavigation } from '#engine/navigation/recast'

const DT = 1 / 30
const params = { radius: 0.5, speed: 4 }
const state = (): AgentState => ({ x: 0, z: 0, vx: 0, vz: 0, cx: 0, cz: 0, nx: 0, nz: 0 })
const read = (nav: RecastNavigation, id: number) => {
	const out = state()
	expect(nav.readAgent(id, out)).toBe(true)
	return out
}
const run = (nav: RecastNavigation, seconds: number) => {
	for (let i = 0; i < seconds / DT; i++) nav.update(DT)
}
/** Sends an agent through a point another stands on, and says how far from its line it had to go */
const walkThrough = (nav: RecastNavigation, id: number, from: { x: number; z: number }, to: { x: number; z: number }) => {
	nav.addAgent(id, from, params)
	expect(nav.setDestination(id, to)).toBe(true)
	let strayed = 0
	for (let i = 0; i < 6 / DT; i++) {
		nav.update(DT)
		strayed = Math.max(strayed, Math.abs(read(nav, id).z - to.z))
	}
	return strayed
}

describe('an anchored agent', () => {
	it('is not moved by one that walks into it, which goes around and gets where it was sent', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.addAgent(1, { x: 20, z: 20 }, params)
		nav.setAnchored(1, true)
		const strayed = walkThrough(nav, 2, { x: 10, z: 20 }, { x: 30, z: 20 })
		expect(read(nav, 1)).toEqual({ x: 20, z: 20, vx: 0, vz: 0, cx: 20, cz: 20, nx: 20, nz: 20 })
		// read from the crowd too, not only from the anchor
		expect(nav.saveAgent(1)).toMatchObject({ x: 20, z: 20, anchored: true, anchor: { x: 20, z: 20 } })
		expect(strayed).toBeGreaterThan(0.5)
		const other = read(nav, 2)
		expect(Math.hypot(other.x - 30, other.z - 20)).toBeLessThan(1)
		nav.dispose()
	})

	it('stops dead: what it read as its velocity is nothing', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.addAgent(1, { x: 10, z: 20 }, params)
		nav.setDestination(1, { x: 30, z: 20 })
		run(nav, 1)
		expect(read(nav, 1).vx).toBeGreaterThan(1)
		nav.setAnchored(1, true)
		const at = read(nav, 1)
		expect(at.vx).toBe(0)
		expect(at.x).toBeGreaterThan(12)
		run(nav, 1)
		expect(read(nav, 1)).toEqual(at)
		nav.dispose()
	})

	it('let go after the ground under it was cut again, walks around what was put there', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.addAgent(1, { x: 20, z: 20 }, params)
		nav.setAnchored(1, true)
		// in the same tile of the navmesh as the agent: the tile is made again, and the agent's place in it is stale
		expect(nav.addObstacle(1, { x: 24, z: 20, hw: 1, hd: 1 })).toBe(true)
		nav.setAnchored(1, false)
		expect(nav.setDestination(1, { x: 30, z: 20 })).toBe(true)
		let strayed = 0
		for (let i = 0; i < 6 / DT; i++) {
			nav.update(DT)
			strayed = Math.max(strayed, Math.abs(read(nav, 1).z - 20))
		}
		const at = read(nav, 1)
		expect(Math.hypot(at.x - 30, at.z - 20)).toBeLessThan(1)
		expect(strayed).toBeGreaterThan(1)
		nav.dispose()
	})

	it('teleported, sleeps where it was put', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.addAgent(1, { x: 20, z: 20 }, params)
		nav.setAnchored(1, true)
		nav.teleport(1, { x: 40, z: 40 })
		expect(read(nav, 1)).toMatchObject({ x: 40, z: 40 })
		walkThrough(nav, 2, { x: 32, z: 40 }, { x: 48, z: 40 })
		expect(read(nav, 1)).toMatchObject({ x: 40, z: 40, vx: 0, vz: 0 })
		expect(nav.saveAgent(1)).toMatchObject({ x: 40, z: 40, anchored: true })
		nav.dispose()
	})

	it('saved and put back, holds its ground where the save says, even a save from before it slept', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64))
		nav.addAgent(1, { x: 20, z: 20 }, params)
		nav.setAnchored(1, true)
		const save = nav.saveAgent(1)!
		expect(save).toMatchObject({ anchored: true, anchor: { x: 20, z: 20 }, vx: 0, vz: 0, target: null })
		const again = await RecastNavigation.create(flatTerrain(64))
		again.restoreAgent(1, save)
		walkThrough(again, 2, { x: 10, z: 20 }, { x: 30, z: 20 })
		expect(read(again, 1)).toEqual({ x: 20, z: 20, vx: 0, vz: 0, cx: 20, cz: 20, nx: 20, nz: 20 })
		// a save of an agent that had been pushed a hair off its anchor, as the crowd of old could: it is at the anchor
		const pushed: AgentSave = { ...save, x: 20.0005, z: 19.9995, vx: 0.3, vz: 0 }
		again.restoreAgent(1, pushed)
		expect(read(again, 1)).toEqual({ x: 20, z: 20, vx: 0, vz: 0, cx: 20, cz: 20, nx: 20, nz: 20 })
		expect(again.saveAgent(1)).toMatchObject({ x: 20, z: 20, vx: 0 })
		nav.dispose()
		again.dispose()
	})

	it('goes on holding its ground when the crowd is made bigger', async () => {
		const nav = await RecastNavigation.create(flatTerrain(64), { maxAgents: 2 })
		nav.addAgent(1, { x: 20, z: 20 }, params)
		nav.setAnchored(1, true)
		nav.addAgent(2, { x: 20, z: 30 }, params)
		// the third is past the room there was: every agent is moved to a bigger crowd
		nav.addAgent(3, { x: 20, z: 40 }, params)
		expect(nav.capacity).toBe(4)
		walkThrough(nav, 4, { x: 10, z: 20 }, { x: 30, z: 20 })
		expect(read(nav, 1)).toEqual({ x: 20, z: 20, vx: 0, vz: 0, cx: 20, cz: 20, nx: 20, nz: 20 })
		nav.dispose()
	})
})
