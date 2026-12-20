/**
 * The lite twin of `foliage.bench.ts`' laying and frames (GRASS-PLAN GR2, GR3, GR11): what grass costs the CPU on the
 * renderer of our own (`lite/foliage`'s `FoliageView`, on the test renderer: no card). The meadow of
 * `src/foliageScenes.ts` (256 x 256, 60% tall grass at 8 tufts a cell) laid whole, laid again after a change of 100
 * of its cells, laid whole again a piece a frame within a frame's budget (the longest frame of it, how many frames),
 * and a frame of it with 200 walkers in it laying it down, warm. Each in milliseconds and bytes allocated (the heap
 * and the array buffers before and after), the middle of several rounds, recorded (`record`) under names of their own
 * (`lite foliage ...`: the baseline's are the client's). The rules' tick of the fire is the engine's, the same on both
 * paths (`foliageRules.bench.ts`). Run with `npm run bench -- liteFoliage`.
 */
import v8 from 'node:v8'
import vm from 'node:vm'
import { expect, it } from 'vitest'
import type { CellLayerFrame, CellWalker } from '@v12-engine/client'
import { Terrain } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { createTestRenderer } from '@v12-engine/render/testing'
import { FoliageView } from '@v12-engine/client/lite-views'
import { FrameBudget } from '../../client/src/client/frameBudget'
import { FOLIAGE_SCENES, foliageCells, foliageSceneLooks } from '../src/foliageScenes'
import { record } from './record'

const scene = FOLIAGE_SCENES.meadow
const SIZE = scene.size
const ROUNDS = 5

v8.setFlagsFromString('--expose-gc')
const collect = vm.runInNewContext('gc') as () => void

/** What the heap and the array buffers hold now, in bytes */
const held = () => {
	const memory = process.memoryUsage()
	return memory.heapUsed + memory.arrayBuffers
}

const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!

/** The meadow's ground and grass on the test renderer, as the lite layers make it (`foliage.bench.ts`' `meadow`) */
async function meadow(budget?: FrameBudget, of = scene) {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
	const cells = foliageCells(SIZE, of.layers[0]!)
	const terrain = new Terrain(SIZE, SIZE, heights, undefined, { cells: { bush: cells } })
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [128, 30, 100], target: [128, 0, 128] })
	const context: ConstructorParameters<typeof FoliageView>[0] = {
		layer: 'bush',
		renderer,
		terrain,
		cells: () => terrain.cells.bush,
		log: () => undefined,
		...(budget && { budget })
	} as never
	const part = new FoliageView(context, foliageSceneLooks(of).bush)
	part.lay()
	await part.ready
	return { terrain, cells, part, dispose: () => (part.dispose(), renderer.dispose()) }
}

it('foliage on lite: laying the meadow whole, again after 100 cells changed, in pieces, and a frame with 200 walkers', async () => {
	setDebugChecks(false)
	const whole: number[] = []
	const wholeBytes: number[] = []
	const change: number[] = []
	const changeBytes: number[] = []
	const frame: number[] = []
	const frameBytes: number[] = []
	const sliceLongest: number[] = []
	const sliceFrames: number[] = []
	let tufts = 0
	for (let round = 0; round < ROUNDS; round++) {
		const { terrain, cells, part, dispose } = await meadow(undefined, FOLIAGE_SCENES.walkers)
		tufts = part.drawn

		collect()
		let before = held()
		let start = performance.now()
		part.lay()
		whole.push(performance.now() - start)
		wholeBytes.push(held() - before)

		const changed: number[] = []
		for (let z = 120; z < 130; z++) for (let x = 120; x < 130; x++) changed.push(z * terrain.width + x)
		for (const c of changed) cells[c] = cells[c] ? 0 : 1
		collect()
		before = held()
		start = performance.now()
		part.lay(changed)
		change.push(performance.now() - start)
		changeBytes.push(held() - before)

		const walkers: CellWalker[] = []
		for (let i = 0; i < 200; i++) walkers.push({ id: i + 1, x: 110 + (i % 20) * 1.8, z: 110 + Math.floor(i / 20) * 3.6, moving: true, own: true })
		const told: CellLayerFrame = {
			dt: 1 / 60,
			time: 0,
			focus: { x: 128, z: 128 },
			wind: { blowing: true, strength: 0.5, x: 0.8, z: 0.6 },
			walkers: () => walkers
		} as never
		let time = 0
		let bytes = 0
		let counted = 0
		const FRAMES = 600
		for (let f = 0; f < 2000; f++) part.frame(told)
		collect()
		for (let f = 0; f < FRAMES; f++) {
			for (const walker of walkers) walker.z = 110 + ((walker.z - 110 + 0.06) % 40)
			const was = held()
			const at = performance.now()
			part.frame(told)
			time += performance.now() - at
			const grew = held() - was
			const empty = held()
			const nothing = held() - empty
			if (grew >= 0 && nothing >= 0) {
				bytes += grew - nothing
				counted++
			}
		}
		frame.push(time / FRAMES)
		frameBytes.push(bytes / Math.max(counted, 1))
		dispose()

		// laid whole again a piece a frame, within a frame's budget as the client has it
		const budget = new FrameBudget()
		const sliced = await meadow(budget)
		for (let f = 0; f < 600 && sliced.part.pending; f++) {
			budget.frame()
			sliced.part.frame(told)
		}
		sliced.part.lay()
		let longest = 0
		let frames = 0
		while (sliced.part.pending && frames < 10_000) {
			budget.frame()
			const at = performance.now()
			sliced.part.frame(told)
			longest = Math.max(longest, performance.now() - at)
			frames++
		}
		sliceLongest.push(longest)
		sliceFrames.push(frames)
		sliced.dispose()
	}
	expect(tufts).toBeGreaterThan(0)
	record('lite foliage lay, meadow whole', middle(whole), 'ms')
	record('lite foliage lay, meadow after 100 cells', middle(change), 'ms')
	record('lite foliage frame, meadow 200 walkers', middle(frame), 'ms')
	record('lite foliage lay, meadow whole, allocated', middle(wholeBytes) / 1024, 'KB')
	record('lite foliage frame, meadow 200 walkers, allocated', middle(frameBytes) / 1024, 'KB')
	record('lite foliage lay, meadow whole in pieces, longest frame', middle(sliceLongest), 'ms')
	const kb = (bytes: number) => `${(bytes / 1024).toFixed(1)} KB`
	const ms = (values: number[]) => `${middle(values).toFixed(3)} ms [${Math.min(...values).toFixed(3)}, ${Math.max(...values).toFixed(3)}]`
	console.log(
		`LITE FOLIAGE (meadow ${SIZE}x${SIZE}, ${tufts} tufts, median [lowest, highest] of ${ROUNDS} rounds)\n` +
			`  lay whole            ${ms(whole)}, ${kb(middle(wholeBytes))} allocated\n` +
			`  lay after 100 cells  ${ms(change)}, ${kb(middle(changeBytes))} allocated\n` +
			`  in pieces            longest frame ${ms(sliceLongest)}, ${middle(sliceFrames)} frames\n` +
			`  frame, 200 walkers   ${ms(frame)}, ${kb(middle(frameBytes))} allocated`
	)
}, 600_000)
