/**
 * The lite twin of `fog.bench.ts`: the world's fog on a big map (PG3) on the renderer of our own. Units walking about,
 * their sight changing the fog every tick; what the lite view does a frame to ease it and hand it to the screen
 * (`FogField`: the CPU half of the client's `FogRenderer`, written into the renderer's `fogOfWar` a square at a time).
 * No card: the upload is counted in bytes (what the field writes), the rest measured in ms. Run with
 * `npm run bench -- liteFog`.
 */
import { expect, it } from 'vitest'
import type { FogState } from '@v12-engine/engine'
import { FogField } from '@v12-engine/client/lite-views'

const SIZE = 512
const UNITS = 20
const SIGHT = 10
const FRAMES = 600
/** The simulation's ticks a second, against the frames */
const TICK_EVERY = 3

function measure(): { ms: number; bytes: number; first: number } {
	const fog: FogState = {
		width: SIZE,
		depth: SIZE,
		version: 0,
		revealed: false,
		visible: new Uint8Array(SIZE * SIZE),
		explored: new Uint8Array(SIZE * SIZE)
	}
	const units = Array.from({ length: UNITS }, (_, i) => ({ x: 40 + ((i * 97) % 400), z: 40 + ((i * 53) % 400), dx: i % 2 ? 1 : -1 }))
	const see = () => {
		fog.visible.fill(0)
		for (const unit of units) {
			for (let z = unit.z - SIGHT; z <= unit.z + SIGHT; z++) {
				for (let x = unit.x - SIGHT; x <= unit.x + SIGHT; x++) {
					if ((x - unit.x) ** 2 + (z - unit.z) ** 2 > SIGHT * SIGHT) continue
					fog.visible[z * SIZE + x] = 1
					fog.explored[z * SIZE + x] = 1
				}
			}
		}
		fog.version++
	}
	see()
	let bytes = 0
	// the renderer's `fogOfWar` as far as the field writes it: what it is handed, counted
	const field = new FogField(() => fog, {
		write: (data, region) => void (bytes += region ? (region.width ?? SIZE) * (region.height ?? SIZE) : data.byteLength)
	})
	const firstAt = performance.now()
	field.update(1 / 60)
	const first = performance.now() - firstAt
	bytes = 0
	let spent = 0
	for (let frame = 0; frame < FRAMES; frame++) {
		if (frame % TICK_EVERY === 0) {
			for (const unit of units) unit.x += unit.dx * 0.5 > 0 ? (frame % 6 === 0 ? 1 : 0) : frame % 6 === 0 ? -1 : 0
			see()
		}
		const start = performance.now()
		field.update(1 / 60)
		spent += performance.now() - start
	}
	field.dispose()
	return { ms: spent / FRAMES, bytes: bytes / FRAMES, first }
}

it(`the fog on a ${SIZE} × ${SIZE} map, on lite`, () => {
	measure()
	const { ms, bytes, first } = measure()
	console.log(
		`LITE fog of ${SIZE} × ${SIZE}, ${UNITS} units walking: ${ms.toFixed(3)} ms a frame, ${(bytes / 1024).toFixed(1)} KB uploaded a frame; the first ${first.toFixed(1)} ms`
	)
	// a square at a time: far less than the whole map a frame
	expect(bytes).toBeLessThan(SIZE * SIZE)
}, 120_000)
