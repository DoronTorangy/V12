/**
 * CPU profiles of the simulation (the bench fight at 300 and 1000 a side, the dev sandbox), each a
 * `.cpuprofile` in the folder `PROF_OUT` names, for `scripts/profile.mjs`. Only when `PROF_OUT` is set:
 *
 *     PROF_OUT=/tmp/prof npm run bench -w example -- profile
 */
import { describe, it } from 'vitest'
import { Session } from 'node:inspector/promises'
import { writeFileSync } from 'node:fs'
import { createWorldFromMap, LocalSession } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { melee } from 'example/src/games/melee'
import { benchMap, benchStart, RED } from '../src/scenario'
import { fight } from './fight'

const OUT = process.env.PROF_OUT ?? ''
async function profiled(name: string, run: () => void) {
	const session = new Session()
	session.connect()
	await session.post('Profiler.enable')
	await session.post('Profiler.setSamplingInterval', { interval: 100 })
	await session.post('Profiler.start')
	const start = performance.now()
	run()
	const took = performance.now() - start
	const { profile } = await session.post('Profiler.stop')
	writeFileSync(`${OUT}/${name}.cpuprofile`, JSON.stringify(profile))
	session.disconnect()
	return took
}

const profiling = describe.skipIf(!OUT)
profiling('profiles', () => {
	for (const each of [300, 1000]) {
		it(`bench fight ${each}`, async () => {
			setDebugChecks(false)
			const world = await createWorldFromMap({ map: benchMap(), rules: melee, seed: 7 })
			benchStart(world, each)
			const session = new LocalSession(world, RED)
			for (let i = 0; i < 400; i++) session.update(1 / world.tickRate)
			const TICKS = 1500
			let snapshots = 0
			const took = await profiled(`fight${each}`, () => {
				for (let i = 0; i < TICKS; i++) snapshots += session.update(1 / world.tickRate).length
			})
			process.stdout.write(
				`PROFILE fight ${each}: ${(took / TICKS).toFixed(3)} ms a tick with its snapshot (${snapshots} snapshots), tickRate ${world.tickRate}, entities ${world.entities.size}\n`
			)
			// the step alone
			const start = performance.now()
			for (let i = 0; i < 500; i++) world.step()
			process.stdout.write(`PROFILE fight ${each}: ${((performance.now() - start) / 500).toFixed(3)} ms a step alone\n`)
		}, 600000)
	}

	it('sandbox', async () => {
		setDebugChecks(false)
		const world = await fight()
		for (let i = 0; i < 300; i++) world.step()
		const units = [...world.entities.values()].filter((entity) => entity.alive && entity.isUnit).length
		const took = await profiled('sandbox', () => {
			for (let i = 0; i < 6000; i++) world.step()
		})
		process.stdout.write(`PROFILE sandbox: ${(took / 6000).toFixed(4)} ms a tick, ${units} units, ${world.entities.size} entities\n`)
	}, 600000)
})
