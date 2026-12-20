/**
 * The lite twin of the editor's `bushes.test.ts`, its bushes' part: lite's `FoliageView` (`lite/foliage`) over a 16 by
 * 16 ground on the test renderer is shaken by the units in it the player sees, rustles and throws leaves as one steps
 * in (`CellLayerContext.play`, `effect`), shakes for nobody its look says not to nor at all with `shake: false`, and
 * told shakes rustle. The rest of the old file (`BushShake` itself, a game's bushes as data, a map's own bushes) is the
 * client's and the editor's on no renderer
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { CellWalker } from '#client/client/cellLayerViews'
import type { FoliageLook } from '#client/client/foliageLook'
import { type CellLayerContext, type CellLayerFrame, FoliageView } from '#client/lite/foliage/index'

const walker = (id: number, x: number, z: number, moving = true, own = false): CellWalker => ({ id, x, z, moving, own })

/** The bushes' part over a 16 by 16 ground, the middle 8 by 8 in the layer, with what it played */
async function layerOf(look: FoliageLook) {
	const renderer = createTestRenderer({ map: { width: 16, depth: 16 } })
	Object.assign(renderer.camera, { position: [8, 20, -10], target: [8, 0, 8] })
	const terrain = new Terrain(16, 16, new Float32Array(17 * 17))
	const cells = new Uint8Array(256)
	for (let z = 4; z < 12; z++) for (let x = 4; x < 12; x++) cells[z * 16 + x] = 1
	const played: string[] = []
	const effects: unknown[] = []
	const context: CellLayerContext = {
		layer: 'bush',
		renderer,
		terrain,
		cells: () => cells,
		play: (sound) => void played.push(sound),
		effect: (effect) => void effects.push(effect),
		sees: () => true,
		log: () => undefined
	} as CellLayerContext
	const part = new FoliageView(context, look)
	part.lay()
	await part.ready
	const frame = (walkers: CellWalker[]): CellLayerFrame => ({ dt: 1 / 60, focus: { x: 8, z: 8 }, wind: { blowing: false, strength: 0, x: 0, z: 0 }, walkers: () => walkers })
	return { part, frame, played, effects, dispose: () => part.dispose() }
}

describe('the bushes’ part (bushes.test.ts)', () => {
	it('is shaken by the units in it the player sees, rustles and throws leaves as one steps in', async () => {
		const { part, frame, played, effects, dispose } = await layerOf({ leaves: 'leaves', sound: 'rustle' })
		// one seen first outside, then walking in (one found standing in it is parted quietly)
		part.frame(frame([walker(1, 1, 2), walker(2, 1, 1)]))
		expect(played).toEqual([])
		part.frame(frame([walker(1, 6, 6), walker(2, 1, 1)]))
		// the one in it, not the one outside
		expect(part.shake.active).toBe(1)
		expect(played).toEqual(['rustle'])
		expect(effects).toEqual(['leaves'])
		// the 64 cells, three a cell
		expect(part.stats.instances).toBe(64 * 3)
		dispose()
	})

	it('shakes for nobody it says not to, nor at all with `shake: false`; told shakes rustle', async () => {
		const none = await layerOf({ shake: { who: 'none' }, sound: 'leafy' })
		none.part.frame(none.frame([walker(1, 6, 6)]))
		expect(none.part.shake.active).toBe(0)
		none.part.disturb(7, 7, 1)
		expect(none.part.shake.active).toBe(1)
		expect(none.played).toContain('leafy')
		none.dispose()
		const off = await layerOf({ shake: false })
		off.part.disturb(7, 7, 1)
		off.part.frame(off.frame([walker(1, 6, 6)]))
		expect(off.part.shake.active).toBe(0)
		off.dispose()
	})
})
