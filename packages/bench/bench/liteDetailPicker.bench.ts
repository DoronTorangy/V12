/**
 * The rest of the lite twin of `picker.bench.ts` (the rest: `litePicker.bench.ts`, the scenery's and the units' own
 * picking of a copy's level): the picker of levels of detail on lite, `client.detail`, the client's own `WorldDetail` by
 * the renderer's camera (`liteDetailCamera`), what it costs a thing to be looked at, on 20,000 things at all distances
 * with a shadow bias. The camera is moved each round, as a jump, which has every thing looked at. `BIAS=0` for none.
 * Run with `npm run bench -- liteDetailPicker`.
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { expect, it } from 'vitest'
import { WorldDetail } from '../../client/src/client/WorldDetail'
import { liteDetailCamera } from '../../client/src/lite/client/detailCamera'

const THINGS = 20_000
const ROUNDS = 40

it('the picker of levels of detail, on lite', () => {
	const renderer = createTestRenderer()
	renderer.camera.fov = 0.8
	const detail = new WorldDetail(liteDetailCamera(renderer))
	detail.screen = () => 1000
	detail.look = { levels: [{}, { from: 40 }, { from: 120 }, { draw: 'none', from: 300 }], shadowBias: Number(process.env.BIAS ?? 1) }
	const levels = new Map<number, number>()
	for (let i = 0; i < THINGS; i++) {
		detail.track({
			kind: 'tree',
			model: 'tree.glb',
			x: 5 + ((i * 37) % 400),
			y: 0,
			z: (i * 11) % 60,
			height: 4,
			can: () => true,
			switched: (level) => void levels.set(i, level)
		})
	}
	const times: number[] = []
	for (let round = 0; round < ROUNDS; round++) {
		renderer.camera.position = [round % 2 === 0 ? 0 : 150, 20, 0]
		const start = performance.now()
		detail.frame()
		times.push(performance.now() - start)
	}
	times.sort((a, b) => a - b)
	const median = times[Math.floor(times.length / 2)]
	process.stdout.write(`LITE DETAIL PICKER: ${((median * 1000) / THINGS).toFixed(3)} µs a thing, ${median.toFixed(2)} ms for all\n`)
	// the things were looked at: some switched from the level they were tracked at
	expect(levels.size).toBeGreaterThan(0)
	detail.dispose()
}, 120_000)
