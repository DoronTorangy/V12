/**
 * The lite twin of the rest of `foliage.bench.ts` (beside `liteFoliage.bench.ts`, the meadow's laying and frames): what
 * grass costs the CPU on the renderer of our own, on the test renderer. The meadow's cells in the six styles of one
 * shape of `mixed` (GR5) laid whole and again after a change of 100 cells, with the batches they are drawn by (the
 * meadow's beside them); and `auto`, grass grown from the ground's tiles with no cell painted, laid whole, whole in
 * pieces within a frame's budget, again after 100 tiles were painted dirt and back (told as the ground's change is:
 * `LiteCellLayers.layArea`), and a still frame, warm. Each in milliseconds (and bytes a frame), the middle of several
 * rounds, recorded (`record`) under names of their own (`lite foliage ...`: the baseline's are the client's). Run with
 * `npm run bench -- liteFoliageRest`. And the screen told of 20,000 cells growing back (GR12: the state layer laid with
 * the seconds they grow over), a frame with them growing against one with none.
 *
 * The rules' side of grass (the fire tick with 2,000 cells burning, the regrow timers, the teams' memory of the cells
 * out of their sight, a style that slows painted in play) is the engine's alone, no view of either renderer's:
 * `foliageRules.bench.ts`, the same on both paths.
 */
import v8 from 'node:v8'
import vm from 'node:vm'
import { expect, it } from 'vitest'
import type { CellLayerFrame } from '@v12-engine/client'
import { FOLIAGE_STATE, Terrain } from '@v12-engine/engine'
import { setDebugChecks } from '@v12-engine/engine/debug'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { FoliageView } from '@v12-engine/client/lite-views'
import { FrameBudget } from '../../client/src/client/frameBudget'
import { foliage, LiteCellLayers } from '../../client/src/lite/layers/LiteCellLayers'
import { FOLIAGE_SCENES, foliageCells, foliageSceneLooks } from '../src/foliageScenes'
import { record } from './record'

const SIZE = FOLIAGE_SCENES.meadow.size
const ROUNDS = 5

v8.setFlagsFromString('--expose-gc')
const collect = vm.runInNewContext('gc') as () => void
const held = () => {
	const memory = process.memoryUsage()
	return memory.heapUsed + memory.arrayBuffers
}
const middle = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)]!
const ms = (values: number[]) => `${middle(values).toFixed(3)} ms [${Math.min(...values).toFixed(3)}, ${Math.max(...values).toFixed(3)}]`

const heightsOf = () => {
	const heights = new Float32Array((SIZE + 1) * (SIZE + 1))
	for (let z = 0; z <= SIZE; z++) for (let x = 0; x <= SIZE; x++) heights[z * (SIZE + 1) + x] = 1 + ((x * 7 + z * 13) % 17) / 34
	return heights
}

/** A scene's grass on the test renderer, as the lite layers make it, laid once its textures are made */
async function layers(terrain: Terrain, look: Parameters<typeof foliage>[0], more: { budget?: FrameBudget; tileset?: () => readonly string[] } = {}) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	Object.assign(renderer.camera, { position: [128, 30, 100], target: [128, 0, 128] })
	const views = new LiteCellLayers(renderer, terrain, { bush: foliage(look) }, more as never)
	const part = views.of('bush')[0] as FoliageView
	await part.ready
	return { renderer, views, part, dispose: () => (views.dispose(), renderer.dispose()) }
}

const grassBatches = (renderer: TestRenderer) => renderer.live((batch) => batch.count > 0 && !!batch.options.box).length

const told: CellLayerFrame = {
	dt: 1 / 60,
	focus: { x: 128, z: 128 },
	wind: { blowing: true, strength: 0.5, x: 0.8, z: 0.6 },
	walkers: () => []
} as never

it('foliage on lite: mixed, the meadow in six styles of one shape', async () => {
	setDebugChecks(false)
	const whole: number[] = []
	const change: number[] = []
	let tufts = 0
	let batches = { meadow: 0, mixed: 0 }
	for (let round = 0; round < ROUNDS; round++) {
		const plainCells = foliageCells(SIZE, FOLIAGE_SCENES.meadow.layers[0]!)
		const plain = await layers(
			new Terrain(SIZE, SIZE, heightsOf(), undefined, { cells: { bush: plainCells } }),
			foliageSceneLooks(FOLIAGE_SCENES.meadow).bush
		)
		const cells = foliageCells(SIZE, FOLIAGE_SCENES.mixed.layers[0]!)
		const terrain = new Terrain(SIZE, SIZE, heightsOf(), undefined, { cells: { bush: cells } })
		const mixed = await layers(terrain, foliageSceneLooks(FOLIAGE_SCENES.mixed).bush)
		batches = { meadow: grassBatches(plain.renderer), mixed: grassBatches(mixed.renderer) }
		tufts = mixed.part.drawn
		plain.dispose()
		collect()
		let start = performance.now()
		mixed.views.lay('bush')
		whole.push(performance.now() - start)
		const changed: number[] = []
		for (let z = 120; z < 130; z++) for (let x = 120; x < 130; x++) changed.push(z * SIZE + x)
		for (const c of changed) cells[c] = cells[c] ? 0 : 1 + (c % 6)
		start = performance.now()
		mixed.views.lay('bush', changed)
		change.push(performance.now() - start)
		mixed.dispose()
	}
	expect(tufts).toBeGreaterThan(0)
	// six styles of one shape: no more batches than the meadow's one style (a chunk a shape), the tufts' own among them
	expect(batches.mixed).toBeLessThanOrEqual(batches.meadow * 2)
	record('lite foliage lay, mixed whole', middle(whole), 'ms')
	record('lite foliage lay, mixed after 100 cells', middle(change), 'ms')
	console.log(
		`LITE FOLIAGE (mixed: the meadow in six styles of one shape, ${tufts} tufts, median [lowest, highest] of ${ROUNDS} rounds)\n` +
			`  lay whole            ${ms(whole)}\n` +
			`  lay after 100 cells  ${ms(change)}\n` +
			`  batches              ${batches.mixed} (the meadow's ${batches.meadow})`
	)
}, 600_000)

it('foliage on lite: auto, grass grown from the ground’s tiles', async () => {
	setDebugChecks(false)
	const AUTO = FOLIAGE_SCENES.auto
	const tileset = ['grass', 'darkGrass', 'dirt', 'road']
	const field = (budget?: FrameBudget) => {
		const tiles = foliageCells(SIZE, AUTO.tiles!).map((each) => (each ? 1 : 3))
		const terrain = new Terrain(SIZE, SIZE, heightsOf(), undefined, { tiles })
		return layers(terrain, foliageSceneLooks(AUTO).bush, { budget, tileset: () => tileset }).then((made) => ({ ...made, terrain }))
	}
	const whole: number[] = []
	const repaint: number[] = []
	const repaintBack: number[] = []
	const frame: number[] = []
	const frameBytes: number[] = []
	const sliceLongest: number[] = []
	const sliceTotal: number[] = []
	let tufts = 0
	let chunksLaid = 0
	for (let round = 0; round < ROUNDS; round++) {
		const { terrain, views, part, dispose } = await field()
		tufts = part.drawn
		collect()
		let start = performance.now()
		views.lay('bush')
		whole.push(performance.now() - start)
		const area = { x: 120, z: 120, width: 10, depth: 10 }
		const was: number[] = []
		for (let z = area.z; z < area.z + 10; z++) for (let x = area.x; x < area.x + 10; x++) was.push(terrain.tiles[z * SIZE + x]!)
		for (let z = area.z; z < area.z + 10; z++) for (let x = area.x; x < area.x + 10; x++) terrain.tiles[z * SIZE + x] = 3
		const laid = part.chunks!.laidCount
		start = performance.now()
		views.layArea(area)
		repaint.push(performance.now() - start)
		chunksLaid = part.chunks!.laidCount - laid
		let i = 0
		for (let z = area.z; z < area.z + 10; z++) for (let x = area.x; x < area.x + 10; x++) terrain.tiles[z * SIZE + x] = was[i++]!
		start = performance.now()
		views.layArea(area)
		repaintBack.push(performance.now() - start)
		for (let f = 0; f < 2000; f++) part.frame(told)
		collect()
		let time = 0
		let bytes = 0
		let counted = 0
		for (let f = 0; f < 600; f++) {
			const before = held()
			const at = performance.now()
			part.frame(told)
			time += performance.now() - at
			const grew = held() - before
			const empty = held()
			const nothing = held() - empty
			if (grew >= 0 && nothing >= 0) {
				bytes += grew - nothing
				counted++
			}
		}
		frame.push(time / 600)
		frameBytes.push(bytes / Math.max(counted, 1))
		dispose()
		const budget = new FrameBudget()
		const sliced = await field(budget)
		for (let f = 0; f < 600 && sliced.part.pending; f++) {
			budget.frame()
			sliced.part.frame(told)
		}
		sliced.views.lay('bush')
		let longest = 0
		let total = 0
		for (let frames = 0; sliced.part.pending && frames < 10_000; frames++) {
			budget.frame()
			const at = performance.now()
			sliced.part.frame(told)
			const took = performance.now() - at
			longest = Math.max(longest, took)
			total += took
		}
		sliceLongest.push(longest)
		sliceTotal.push(total)
		sliced.dispose()
	}
	expect(tufts).toBeGreaterThan(0)
	expect(chunksLaid).toBeGreaterThan(0)
	record('lite foliage lay, auto whole', middle(whole), 'ms')
	record('lite foliage lay, auto after 100 tiles painted', middle(repaint), 'ms')
	record('lite foliage frame, auto still', middle(frame), 'ms')
	record('lite foliage frame, auto still, allocated', middle(frameBytes) / 1024, 'KB')
	console.log(
		`LITE FOLIAGE (auto ${SIZE}x${SIZE}: grass grown from ${(AUTO.tiles!.coverage * 100).toFixed(0)}% grass tiles, no cell painted, ${tufts} tufts, median [lowest, highest] of ${ROUNDS} rounds)\n` +
			`  lay whole                    ${ms(whole)}\n` +
			`  lay whole in pieces          longest frame ${ms(sliceLongest)}, pieces together ${ms(sliceTotal)}\n` +
			`  100 tiles painted dirt       ${ms(repaint)} (${chunksLaid} chunks laid), and back ${ms(repaintBack)}\n` +
			`  frame, still                 ${ms(frame)}, ${(middle(frameBytes) / 1024).toFixed(2)} KB a frame (warm)`
	)
}, 600_000)

// the screen's side of grass growing back (GR12), as `foliage.bench.ts` has it on Babylon: told of 20,000 cells growing
// (over 1 to 60 seconds, one group a second, as the rules tell them: the state layer laid with `over`, `layState`),
// and a frame of the meadow with them growing against one with nothing growing. What a frame does of them is the
// ruin's clock handed to the shader and, as each is done on the screen, its texel marked grown
it('foliage on lite: the screen told of 20,000 cells growing back', async () => {
	setDebugChecks(false)
	const FRAMES = 600
	const tell: number[] = []
	const still: number[] = []
	const growing: number[] = []
	let told20k = 0
	const frames = (part: FoliageView) => {
		let time = 0
		for (let f = 0; f < FRAMES; f++) {
			const at = performance.now()
			part.frame(told)
			time += performance.now() - at
		}
		return time / FRAMES
	}
	for (let round = 0; round < ROUNDS; round++) {
		const cells = foliageCells(SIZE, FOLIAGE_SCENES.meadow.layers[0]!)
		const terrain = new Terrain(SIZE, SIZE, heightsOf(), undefined, { cells: { bush: cells } })
		const { views, part, dispose } = await layers(terrain, foliageSceneLooks(FOLIAGE_SCENES.meadow).bush)
		for (let f = 0; f < 600; f++) part.frame(told)
		still.push(frames(part))
		const state = new Uint8Array(SIZE * SIZE)
		terrain.cells['bush.state'] = state
		const grown: number[] = []
		for (let c = 0; c < cells.length && grown.length < 20_000; c++) if (cells[c]) grown.push(c)
		const per = Math.ceil(grown.length / 60)
		const start = performance.now()
		for (let g = 0; g < 60; g++) {
			const group = grown.slice(g * per, (g + 1) * per)
			for (const cell of group) state[cell] = FOLIAGE_STATE.growing
			views.lay('bush.state', group, 1 + g)
		}
		tell.push(performance.now() - start)
		// every one of them told to the screen, growing there (the ruin's own count: none done before its time)
		told20k = (part as unknown as { ruin: { growing: number } }).ruin.growing
		growing.push(frames(part))
		dispose()
	}
	expect(told20k).toBe(20_000)
	record('lite foliage screen, told of 20000 growing', middle(tell), 'ms')
	record('lite foliage screen frame, 20000 growing', middle(growing) - middle(still), 'ms')
	console.log(
		`LITE FOLIAGE REGROW, THE SCREEN (meadow ${SIZE}x${SIZE}, median of ${ROUNDS} rounds)\n` +
			`  told of 20,000 growing, in 60 groups   ${middle(tell).toFixed(3)} ms\n` +
			`  frame, nothing growing                  ${middle(still).toFixed(4)} ms\n` +
			`  frame, 20,000 growing (10 s of them)    ${middle(growing).toFixed(4)} ms`
	)
}, 600_000)
