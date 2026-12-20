/**
 * The lite twin of `cellLayerParts.dom.test.ts` (with `liteKit.dom.test.ts`'s "the layers of cells on the renderer",
 * which holds the parts told what the client's are told): the layers of cells on the renderer (`LiteCellLayers`) are
 * the game's to draw. A layer's parts are made, told of what changed and of every frame, and disposed; who walks about
 * is worked out once a frame and only when a part asks; a layer's look set again in code disposes its parts and makes
 * the new; let go of, it is empty. The ready-made parts are parts like any a game writes: grass over the cells
 * (`foliage`: as many tufts as its density, none at a detail of nothing) and paint laid into the ground
 * (`groundPaint`, into the ground's paints, taken out with the layer).
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import type { CellLayerContext, CellLayerView } from '#client/lite/foliage/index'
import type { GroundPaint } from '#client/lite/ground/index'
import { foliage, groundPaint, type LiteLayerFactory, LiteCellLayers } from '#client/lite/layers/index'
import { flatTerrain } from './helpers'

const STILL = { x: 1, z: 0, strength: 0, blowing: false }

function stage() {
	const terrain = flatTerrain(16)
	terrain.cells.blight = new Uint8Array(16 * 16)
	return { terrain, renderer: createTestRenderer() }
}

/** A part that notes down what it is told */
function noting(log: string[], asks = false): LiteLayerFactory {
	return (context: CellLayerContext): CellLayerView => {
		log.push(`made ${context.layer}`)
		return {
			lay: (changed) => void log.push(changed ? `lay ${changed.join(',')}` : 'lay all'),
			frame: (frame) => {
				if (asks) log.push(`walkers ${frame.walkers().length}`)
			},
			setDetail: (amount) => void log.push(`detail ${amount}`),
			dispose: () => void log.push('disposed')
		} as CellLayerView
	}
}

describe('the parts of a layer of cells on the renderer (cellLayerParts.dom.test.ts)', () => {
	it('are made, told what changed and of every frame, and disposed; who walks about is worked out once and only when asked', () => {
		const { terrain, renderer } = stage()
		const log: string[] = []
		const views = new LiteCellLayers(renderer, terrain, { blight: [noting(log), noting(log, true)] })
		expect(log).toEqual(['made blight', 'made blight', 'detail 1', 'lay all', 'detail 1', 'lay all'])
		log.length = 0
		views.lay('blight', [3, 4])
		let worked = 0
		views.frame(
			0.016,
			{ x: 0, z: 0 },
			() => {
				worked++
				return [{ id: 1, x: 1, z: 1, moving: true, own: true }]
			},
			STILL
		)
		views.setDetail(0.5)
		expect(log).toEqual(['lay 3,4', 'lay 3,4', 'walkers 1', 'detail 0.5', 'detail 0.5'])
		// the ground changed in a patch, as under a stroke of a brush: only its cells, not the whole layer again
		log.length = 0
		views.layArea({ x: 1, z: 2, width: 2, depth: 1 })
		expect(log).toEqual([`lay ${2 * terrain.width + 1},${2 * terrain.width + 2}`, `lay ${2 * terrain.width + 1},${2 * terrain.width + 2}`])
		log.length = 0
		views.layArea('all')
		expect(log).toEqual(['lay all', 'lay all'])
		expect(worked).toBe(1)
		// a layer no part asks after: nobody is worked out
		const quiet = new LiteCellLayers(renderer, terrain, { blight: noting([]) })
		quiet.frame(
			0.016,
			{ x: 0, z: 0 },
			() => {
				throw new Error('asked for nothing')
			},
			STILL
		)
		// changed in code, and taken away
		log.length = 0
		views.set('blight', noting(log))
		expect(log).toEqual(['disposed', 'disposed', 'made blight', 'detail 0.5', 'lay all'])
		views.dispose()
		expect(log.at(-1)).toBe('disposed')
		expect(views.empty).toBe(true)
	})

	it('of the renderer are parts like any other: grass over the cells, paint laid into the ground', async () => {
		const { terrain, renderer } = stage()
		terrain.cells.bush = new Uint8Array(16 * 16)
		terrain.cells.bush[17] = 1
		terrain.cells.blight[40] = 1
		const laid: GroundPaint[] = []
		const views = new LiteCellLayers(
			renderer,
			terrain,
			{ bush: foliage({ density: 2 }), blight: groundPaint({ color: [0.4, 0.2, 0.4], fade: 0 }) },
			{ ground: { resolution: 4, add: (paint) => (laid.push(paint), { change: () => undefined, remove: () => void laid.pop() }) as never } }
		)
		// (its textures made on the card first)
		for (let i = 0; i < 10 && (views.of('bush')[0] as unknown as { pending: number }).pending; i++)
			await new Promise((resolve) => setTimeout(resolve, 0))
		expect(views.of('bush')[0].drawn).toBe(2)
		views.setDetail(0)
		expect(views.of('bush')[0].drawn).toBe(0)
		// the paint goes into the ground
		expect(laid).toHaveLength(1)
		expect(laid[0]).toMatchObject({ color: [0.4, 0.2, 0.4], opacity: 1 })
		views.dispose()
		expect(laid).toHaveLength(0)
	})

	it('paints the ground the first time where its cells show alone, the mask the same as worked out all over (a fire’s first cell is not a pass over the map)', () => {
		const masks: Uint8Array[] = []
		const paintWith = (cells: Uint8Array, first: boolean) => {
			const terrain = flatTerrain(64)
			terrain.cells.blight = first ? cells : new Uint8Array(64 * 64)
			const views = new LiteCellLayers(createTestRenderer(), terrain, { blight: groundPaint({ fade: 0, soft: 2 }) }, {
				ground: { resolution: 4, add: (paint) => (masks.push(paint.mask.pixels), { change: () => undefined, wrote: () => undefined, remove: () => undefined }) as never }
			})
			// worked out all over: laid with nothing showing, then all of it again with the cells
			if (!first) {
				terrain.cells.blight = cells
				views.layArea('all')
			}
			return views
		}
		const cells = new Uint8Array(64 * 64)
		for (const at of [64 * 10 + 10, 64 * 10 + 11, 64 * 40 + 50]) cells[at] = 1
		paintWith(cells, true)
		paintWith(cells.slice(), false)
		expect(masks).toHaveLength(2)
		expect(masks[0].some((value) => value > 0)).toBe(true)
		expect(masks[0]).toEqual(masks[1])
	})
})
