/**
 * The lite twin of `foliageSource.test.ts`: grass and bushes named apart from the code that draws them. On the
 * renderer of our own the grass is `lite/foliage`'s `FoliageView`, in the page with the lite layers (nothing fetched
 * later, no stand-in): a factory of lite's `foliage` (`lite/layers`) is known as the client's are (`foliageSourceFor`:
 * its look read by `foliageLookOf`), and the client's own `foliage(look)`,
 * made with nothing of the drawing code loaded (`loadFoliage` never called here), is laid as grass by `LiteCellLayers`
 * at once: a part of grass (`isFoliagePart`), drawn, on the test renderer.
 */
import { Terrain } from '@v12-engine/engine'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { foliage as clientFoliage, foliageLookOf, isFoliagePart } from '#client/client/foliageSource'
import { FoliageView } from '#client/lite/foliage/index'
import { foliage, groundPaint, LiteCellLayers } from '#client/lite/layers/index'

const SIZE = 32

function layers(looks: ConstructorParameters<typeof LiteCellLayers>[2]) {
	const renderer = createTestRenderer({ map: { width: SIZE, depth: SIZE } })
	const terrain = new Terrain(SIZE, SIZE, new Float32Array((SIZE + 1) * (SIZE + 1)), undefined, { cells: { bush: new Uint8Array(SIZE * SIZE).fill(1) } })
	const logged: string[] = []
	const views = new LiteCellLayers(renderer, terrain, looks, { log: (message) => void logged.push(message) })
	return { views, renderer, logged }
}

describe('grass named apart from the code that draws it (foliageSource.test.ts)', () => {
	it('keeps the look of a factory, and tells what draws grass from the looks and the map', () => {
		const look = { height: 2 }
		const factory = foliage(look)
		expect(foliageLookOf(factory as never)).toBe(look)
		// a paint is no grass
		expect(foliageLookOf(groundPaint({ color: [0.2, 0.3, 0.1] }) as never)).toBeUndefined()
		// the client's factory, as before
		expect(foliageLookOf(clientFoliage(look))).toBe(look)
	})

	it('lays grass of a factory made before any code was fetched, at once, as the real part: no stand-in on lite', async () => {
		// (the client's `foliage`, made with `loadFoliage` never called)
		const early = clientFoliage({ density: 2 })
		const { views, renderer, logged } = layers({ bush: early as never })
		const [part] = views.of('bush')
		expect(part).toBeInstanceOf(FoliageView)
		expect(isFoliagePart(part as never)).toBe(true)
		await (part as FoliageView).ready
		expect((part as FoliageView).chunks!.laidCount).toBeGreaterThan(0)
		// and lite's own factory alike
		const later = layers({ bush: foliage({ density: 2 }) })
		const [own] = later.views.of('bush')
		expect(isFoliagePart(own as never)).toBe(true)
		await (own as FoliageView).ready
		expect((own as FoliageView).chunks!.laidCount).toBeGreaterThan(0)
		expect(logged).toEqual([])
		views.dispose()
		later.views.dispose()
		// nothing kept once the layers go
		expect(renderer.recorded.batches.every((batch) => batch.disposed)).toBe(true)
		expect(later.renderer.recorded.batches.every((batch) => batch.disposed)).toBe(true)
	})
})
