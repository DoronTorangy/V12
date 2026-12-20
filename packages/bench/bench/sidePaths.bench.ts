/**
 * What each side learns by sight (`sideKnowledgeSystem`, P21): the system's own update on the fight, called straight
 * (not as the scheduler runs it, every few ticks), and the tick whole. Run with `npm run bench`.
 */
import { it } from 'vitest'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { fight } from './fight'

it('what a side learns by sight', async () => {
	setDebugChecks(false)
	const own: number[] = []
	const ticks: number[] = []
	for (let round = 0; round < 5; round++) {
		const world = await fight()
		for (let i = 0; i < 600; i++) world.step()
		// a big map's worth of buildings: forty a side, where a sight cell or two is not enough to settle it
		let n = 0
		for (const owner of [1, 2])
			for (let i = 0; i < 40; i++)
				world.spawn('farm', owner, { x: 10 + (i % 8) * 11, z: 10 + (owner === 1 ? 0 : 50) + Math.floor(i / 8) * 11 + n++ * 0 })
		const system = world.systems.find((each) => each.name === 'sideKnowledge')!
		const startOwn = performance.now()
		for (let i = 0; i < 300; i++) system.update!(world, 0.033)
		own.push((performance.now() - startOwn) / 300)
		const start = performance.now()
		for (let i = 0; i < 900; i++) world.step()
		ticks.push((performance.now() - start) / 900)
		world.dispose()
	}
	const middle = (values: number[]) => [...values].sort((a, b) => a - b)[2]
	process.stdout.write(`SIDEPATHS: the update ${(middle(own) * 1000).toFixed(1)} µs, a tick ${middle(ticks).toFixed(4)} ms\n`)
}, 600_000)
