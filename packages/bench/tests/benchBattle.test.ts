/**
 * The battle of the page benchmark (effects plan H1, `bench.html?scenario=battle`): it has to go on at a steady rate
 * for as long as it is measured, or the numbers of one second are not those of the next
 */
import { constructionFinished, entityDied } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorldFromMap } from '@v12-engine/engine'
import { melee } from 'example/src/games/melee/index'
import { battleStart, benchMap } from '../src/scenario'

describe('the benchmark battle', () => {
	it('goes on at a steady rate: units, outposts and farms die, farms go up, nobody wins', async () => {
		const world = await createWorldFromMap({ map: benchMap(), rules: melee, seed: 7 })
		battleStart(world, 60)
		const counts = { units: [0, 0], structures: [0, 0], built: [0, 0] }
		let half = 0
		world.events.on(entityDied, ({ entity }) => void counts[entity.isStructure ? 'structures' : 'units'][half]++)
		world.events.on(constructionFinished, () => void counts.built[half]++)
		// into it, then two halves of a minute each
		for (let i = 0; i < world.tickRate * 30; i++) world.step()
		for (const each of [0, 1]) {
			half = each
			for (let i = 0; i < world.tickRate * 60; i++) world.step()
		}
		// a few a second, about as many in each half
		for (const half of [0, 1]) {
			expect(counts.units[half]).toBeGreaterThan(60)
			expect(counts.structures[half]).toBeGreaterThan(5)
			expect(counts.built[half]).toBeGreaterThan(3)
		}
		expect(Math.abs(counts.units[0] - counts.units[1]) / counts.units[0]).toBeLessThan(0.5)
		expect(world.winner ?? null).toBeNull()
		process.stdout.write(`\nBATTLE ${JSON.stringify(counts)}\n`)
	}, 120_000)
})
