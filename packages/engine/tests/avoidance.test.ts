import { describe, expect, it } from 'vitest'
import { AVOIDANCE_LEVELS, type AvoidanceLevel, createWorld, DEFAULT_AVOIDANCE } from '@v12-engine/engine'
import { fixtureGame, flatTerrain } from '@v12-engine/engine/testing'

const PLAYER = 1

/** Two groups crossing head on: the ticks until both are across, and the closest any two came */
const MOST = 900

async function crossing(avoidance: AvoidanceLevel, shift: number) {
	const world = await createWorld({
		terrain: flatTerrain(96),
		rules: fixtureGame(),
		seed: 3,
		navigation: { avoidance },
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
		]
	})
	const left = [] as number[]
	const right = [] as number[]
	for (let i = 0; i < 30; i++) {
		left.push(world.spawn('soldier', PLAYER, { x: 20, z: 30 + shift + (i % 10) * 1.6 + (i > 19 ? 0.7 : 0) }).id)
		right.push(world.spawn('soldier', PLAYER, { x: 70, z: 30.8 + shift + (i % 10) * 1.6 + (i > 19 ? 0.7 : 0) }).id)
	}
	world.issue({ type: 'order', player: PLAYER, entities: left, order: { type: 'move', point: { x: 70, z: 38 } } })
	world.issue({ type: 'order', player: PLAYER, entities: right, order: { type: 'move', point: { x: 20, z: 38 } } })
	let ticks = 0
	let closest = Infinity
	const done = () => left.filter((id) => world.get(id)!.pos.x > 64).length + right.filter((id) => world.get(id)!.pos.x < 26).length
	for (; ticks < MOST && done() < 54; ticks++) {
		world.step()
		const all = [...left, ...right].map((id) => world.get(id)!.pos)
		for (let a = 0; a < all.length; a++)
			for (let b = a + 1; b < all.length; b++) closest = Math.min(closest, Math.hypot(all[a].x - all[b].x, all[a].z - all[b].z))
	}
	const across = done()
	world.dispose()
	return { ticks, closest: Math.round(closest * 100) / 100, across }
}

/** A crowd sent to one point from a line of starts: the ticks until every one is near it, and the closest any two came */
async function gathering(avoidance: AvoidanceLevel, units: number) {
	const world = await createWorld({
		terrain: flatTerrain(96),
		rules: fixtureGame(),
		seed: 3,
		navigation: { avoidance },
		players: [
			{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
		]
	})
	const ids = [] as number[]
	for (let i = 0; i < units; i++) ids.push(world.spawn('soldier', PLAYER, { x: 14 + (i % 6) * 1.5, z: 20 + Math.floor(i / 6) * 1.5 }).id)
	world.issue({ type: 'order', player: PLAYER, entities: ids, order: { type: 'move', point: { x: 70, z: 50 } } })
	let ticks = 0
	let closest = Infinity
	const near = () => ids.filter((id) => Math.hypot(world.get(id)!.pos.x - 70, world.get(id)!.pos.z - 50) < 6).length
	for (; ticks < MOST && near() < units; ticks++) {
		world.step()
		const all = ids.map((id) => world.get(id)!.pos)
		for (let a = 0; a < all.length; a++)
			for (let b = a + 1; b < all.length; b++) closest = Math.min(closest, Math.hypot(all[a].x - all[b].x, all[a].z - all[b].z))
	}
	const arrived = near()
	world.dispose()
	return { ticks, closest: Math.round(closest * 100) / 100, across: arrived }
}

describe('how carefully a crowd steers', () => {
	it('has levels, medium being the default', () => {
		expect(AVOIDANCE_LEVELS.medium).toEqual({})
		expect(AVOIDANCE_LEVELS.low.adaptiveDivs).toBeLessThan(DEFAULT_AVOIDANCE.adaptiveDivs)
		expect(AVOIDANCE_LEVELS.high.adaptiveDepth).toBeGreaterThan(DEFAULT_AVOIDANCE.adaptiveDepth)
	})

	it('gets two groups across each other at every level', async () => {
		const made: Record<string, { ticks: number; closest: number; across: number }[]> = {}
		for (const level of ['low', 'medium', 'high'] as const) {
			made[level] = []
			for (const shift of [0, 0.4, 0.9, 1.3, 2]) made[level].push(await crossing(level, shift))
		}
		for (const [level, runs] of Object.entries(made)) {
			const total = (key: 'ticks' | 'closest' | 'across') => runs.reduce((sum, run) => sum + run[key], 0) / runs.length
			if (process.env.BENCH)
				process.stdout.write(
					`AVOID ${level}: ticks ${total('ticks').toFixed(0)}, closest ${total('closest').toFixed(2)}, across ${total('across').toFixed(1)}\n`
				)
			expect(total('across')).toBeGreaterThanOrEqual(52)
		}
	}, 120_000)

	it('gathers a crowd at a point at every level', async () => {
		for (const level of ['low', 'medium', 'high'] as const) {
			const run = await gathering(level, 80)
			if (process.env.BENCH) process.stdout.write(`GATHER ${level}: ticks ${run.ticks}, closest ${run.closest}, near ${run.across}/80\n`)
			expect(run.across).toBeGreaterThanOrEqual(40)
		}
	}, 120_000)
})
