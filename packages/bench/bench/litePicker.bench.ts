/**
 * The lite twin of `picker.bench.ts`, in part: what it costs a thing to have its level of detail picked on the renderer
 * of our own, on 20,000 things at all distances with a shadow bias (so that each also has its shadow's level worked
 * out). Lite has no `WorldDetail` (a gap of `sceneDetail.test.ts`): the scenery's view and the units' pick a copy's
 * level as they place it (`SceneryView`, `UnitsView`: `pickLevel` by its distance from the eye, held until
 * `DETAIL_HOLD` nearer, and `shadowLevel` by the bias), which is what is measured here, every thing each round as after
 * a jump of the camera. `BIAS=0` for none. Run with `npm run bench -- litePicker`.
 */
import { expect, it } from 'vitest'
import type { MapDetailLevel } from '@v12-engine/engine'
import { pickLevel, shadowLevel } from '@v12-engine/client/lite-views'

const THINGS = 20_000
const ROUNDS = 40

it('the levels of detail picked, on lite', () => {
	const levels: MapDetailLevel[] = [{}, { from: 40 }, { from: 120 }, { draw: 'none', from: 300 }]
	const bias = Number(process.env.BIAS ?? 1)
	const things = Array.from({ length: THINGS }, (_, i) => ({ x: 5 + ((i * 37) % 400), y: 2, z: (i * 11) % 60, level: 0, shadow: 0 }))
	const times: number[] = []
	const counts = [0, 0, 0, 0]
	for (let round = 0; round < ROUNDS; round++) {
		const eye = { x: round % 2 === 0 ? 0 : 150, y: 20, z: 0 }
		const start = performance.now()
		for (const thing of things) {
			const distance = Math.hypot(thing.x - eye.x, thing.y - eye.y, thing.z - eye.z)
			thing.level = pickLevel(levels, thing.level, distance)
			thing.shadow = shadowLevel(levels, thing.level, bias)
		}
		times.push(performance.now() - start)
		if (round === ROUNDS - 1) for (const thing of things) counts[thing.level]++
	}
	times.sort((a, b) => a - b)
	const median = times[Math.floor(times.length / 2)]
	process.stdout.write(
		`LITE PICKER: ${((median * 1000) / THINGS).toFixed(3)} µs a thing, ${median.toFixed(2)} ms for all; by level ${counts.join(', ')}\n`
	)
	// every level of the look is picked by some
	expect(counts.filter(Boolean).length).toBe(4)
}, 120_000)
