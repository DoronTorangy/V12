/**
 * The lite twin of `groundPaint.bench.ts`: paint laid into the ground on a big map (PG11) on the renderer of our own,
 * blight spreading from a few places a cell at a time, each fading in; what the lite paint's mask (`groundPaint` of
 * `lite/foliage`) costs a frame to work out and hand to the ground. No card: the upload is counted in bytes (the
 * rectangles the ground is told were written, a byte a pixel; the whole mask once as it is laid in), the rest
 * measured in ms. Run with `npm run bench -- liteGroundPaint`.
 */
import { expect, it } from 'vitest'
import type { Terrain } from '@v12-engine/engine'
import { groundPaint } from '@v12-engine/client/lite-views'

/** What a lite layer's part is handed (`lite/foliage/context.ts`) */
type CellLayerContext = Parameters<ReturnType<typeof groundPaint>>[0]

const SIZE = 512
const SPOTS = 4
const FRAMES = 600
/** Frames between two spreads of the blight */
const SPREAD_EVERY = 6

interface Rectangle {
	x: number
	y: number
	width: number
	height: number
}

function measure(): { ms: number; bytes: number; first: number } {
	let bytes = 0
	const cells = new Uint8Array(SIZE * SIZE)
	// the ground's paints as far as a paint is laid into them: the mask handed whole as it comes, the squares written after
	const ground = {
		resolution: 4,
		add: (paint: { mask: { pixels: Uint8Array } }) => {
			bytes += paint.mask.pixels.byteLength
			return {
				change() {},
				wrote: (rectangle?: Rectangle) => void (bytes += rectangle ? rectangle.width * rectangle.height : paint.mask.pixels.byteLength),
				remove() {}
			}
		}
	}
	const context = {
		layer: 'blight',
		terrain: { width: SIZE, depth: SIZE } as Terrain,
		cells: () => cells,
		asset: (path: string) => path,
		log: () => undefined,
		ground
	} as unknown as CellLayerContext
	const firstStart = performance.now()
	const part = groundPaint({ color: [0.3, 0.2, 0.4] })(context)
	part.lay?.()
	const first = performance.now() - firstStart
	const spots = Array.from({ length: SPOTS }, (_, i) => ({ x: 60 + i * 110, z: 80 + ((i * 131) % 350), r: 2 }))
	bytes = 0
	let spent = 0
	for (let frame = 0; frame < FRAMES; frame++) {
		const start = performance.now()
		if (frame % SPREAD_EVERY === 0) {
			const changed: number[] = []
			for (const spot of spots) {
				spot.r += 0.25
				for (let z = Math.floor(spot.z - spot.r); z <= spot.z + spot.r; z++) {
					for (let x = Math.floor(spot.x - spot.r); x <= spot.x + spot.r; x++) {
						const c = z * SIZE + x
						if (cells[c] || (x - spot.x) ** 2 + (z - spot.z) ** 2 > spot.r * spot.r) continue
						cells[c] = 1
						changed.push(c)
					}
				}
			}
			part.lay?.(changed)
		}
		part.frame?.({ dt: 1 / 60 } as never)
		spent += performance.now() - start
	}
	part.dispose()
	return { ms: spent / FRAMES, bytes: bytes / FRAMES, first }
}

it(`ground paint on a ${SIZE} × ${SIZE} map, on lite`, () => {
	measure()
	const { ms, bytes, first } = measure()
	console.log(
		`LITE ground paint on ${SIZE} × ${SIZE}, ${SPOTS} spreading: ${ms.toFixed(3)} ms a frame, ${(bytes / 1024).toFixed(1)} KB uploaded a frame; laid first in ${first.toFixed(1)} ms`
	)
	// by squares: far less than the whole mask (a byte a pixel at 2 a cell on this map) a frame
	expect(bytes).toBeGreaterThan(0)
	expect(bytes).toBeLessThan(SIZE * SIZE * 4)
}, 300_000)
