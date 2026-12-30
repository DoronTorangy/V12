/**
 * Part of the lite twin of `mist.test.ts` (with `liteShaderText`'s mist in every world kind's WGSL): the mist with a
 * place on the renderer (`lite/world/environment.ts` into `renderer.world.mist`, written by `render/src/mist.ts`). On
 * with a ground mist and with areas, each told as it is (a box's middle and half size, a region's circle by name, its
 * own colour or the ground mist's, its heights, soft as it says, its wisps where it drifts), the wisps drifting on
 * with time; an area over a region that is not there left out; off with no mist; so many areas at most; the sky
 * taking none of it.
 *
 * At low quality the areas are left out, the ground's mist kept (`LiteEnvironment.setDetail`, the client's
 * `SceneMist.setDetail`), back above it.
 */
import type { MapRegion } from '@v12-engine/engine'
import { mistInView } from '@v12-engine/render'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { skySource } from '#client/lite/sky/SkyView'
import { LiteDaylight } from '#client/lite/world/daylight'
import { LiteEnvironment } from '#client/lite/world/environment'

/** Areas of mist drawn at most: the renderer's (`render/src/mist.ts` MIST_AREAS) */
const MIST_AREAS = 8

const swamp: MapRegion = { id: 1, name: 'swamp', shape: { kind: 'circle', x: 20, z: 30, radius: 6 } }
const grey: [number, number, number] = [0.6, 0.6, 0.7]

function stage(regions: MapRegion[] = [swamp]) {
	const renderer = createTestRenderer()
	const environment = new LiteEnvironment(renderer, new LiteDaylight(null), undefined, {
		size: () => ({ width: 64, depth: 64 }),
		regions: () => regions
	})
	return { renderer, environment }
}

describe('mist with a place on the renderer (mist.test.ts)', () => {
	it('is on with a ground mist, with areas, each as it is, its wisps drifting on with time', () => {
		const { renderer, environment } = stage()
		environment.apply({
			fog: { start: 20, end: 80, color: grey },
			mist: {
				ground: { base: 1, top: 4, density: 0.5 },
				areas: [
					{ id: 1, shape: { kind: 'rect', x: 10, z: 12, width: 8, depth: 4 }, density: 0.3, color: [1, 0, 0], drift: { x: 1, z: 0 } },
					{ id: 2, shape: { region: 'swamp' }, density: 0.6, base: 0.5, softness: 2 }
				]
			}
		})
		const mist = renderer.world.mist!
		expect(mist.ground).toMatchObject({ base: 1, top: 4, density: 0.5, colour: grey })
		expect(mist.areas).toHaveLength(2)
		const [box, region] = mist.areas!
		expect(box).toMatchObject({ x: 10, z: 12, halfWidth: 4, halfDepth: 2, colour: [1, 0, 0], base: 0, top: 3, wisps: true })
		expect(region).toMatchObject({ x: 20, z: 30, radius: 6, colour: grey, base: 0.5, top: 3.5, softness: 2, wisps: false })
		environment.frame({ x: 0, z: 0 }, 0, 0.5)
		expect(box.offset).toEqual([0.5, 0])
		expect(region.offset).toEqual([0, 0])
	})

	it('leaves out an area over a region that is not there, and is off with no mist', () => {
		const { renderer, environment } = stage()
		environment.apply({
			mist: {
				areas: [
					{ id: 1, shape: { region: 'nowhere' }, density: 0.5 },
					{ id: 2, shape: { region: 'swamp' }, density: 0.5 }
				]
			}
		})
		expect(renderer.world.mist?.areas).toHaveLength(1)
		expect(renderer.world.mist?.ground).toBeUndefined()
		environment.apply({})
		expect(renderer.world.mist).toBeUndefined()
	})

	it('draws so many areas at most', () => {
		const { renderer, environment } = stage([])
		const areas = Array.from({ length: MIST_AREAS + 3 }, (_, i) => ({
			id: i + 1,
			shape: { kind: 'circle' as const, x: i, z: 0, radius: 1 },
			density: 0.2
		}))
		environment.apply({ mist: { areas } })
		expect(renderer.world.mist?.areas).toHaveLength(MIST_AREAS)
	})

	it('is not laid over the sky', () => {
		// (the frame's library defines them; the sky's fragment calls neither)
		for (const clouds of [true, false]) {
			const fragment = skySource(clouds).slice(skySource(clouds).indexOf('@fragment'))
			expect(fragment).not.toMatch(/worldOver\(|worldMist\(/)
		}
	})

	it('leaves the areas out at low effects, the ground’s mist kept, and draws them again above it', () => {
		const { renderer, environment } = stage()
		environment.apply({ mist: { ground: { base: 1, top: 4, density: 0.5 }, areas: [{ id: 1, shape: { region: 'swamp' }, density: 0.6 }] } })
		expect(renderer.world.mist?.areas).toHaveLength(1)
		environment.setDetail(0.35)
		expect(renderer.world.mist?.areas).toEqual([])
		expect(renderer.world.mist?.ground).toMatchObject({ density: 0.5 })
		environment.setDetail(0.65)
		expect(renderer.world.mist?.areas).toHaveLength(1)
		// (areas alone: none at all at low)
		environment.apply({ mist: { areas: [{ id: 1, shape: { region: 'swamp' }, density: 0.6 }] } })
		environment.setDetail(0.35)
		expect(renderer.world.mist).toBeUndefined()
	})
})

describe('the areas of mist told to the card', () => {
	// a view looking along x from the middle: 45 degrees to either side, and nothing over or under it left out
	const side = Math.SQRT1_2
	const planes = new Float32Array([side, 0, side, 0, side, 0, -side, 0, 0, 1, 0, 1000, 0, -1, 0, 1000])
	const area = (x: number, z: number) => ({ x, z, radius: 5, density: 0.5, colour: grey, softness: 2 })

	it('are those a view can see: before it or in part, not behind it or far to its side', () => {
		expect(mistInView(area(40, 0), planes)).toBe(true)
		expect(mistInView(area(40, 44), planes)).toBe(true)
		expect(mistInView(area(-40, 0), planes)).toBe(false)
		expect(mistInView(area(10, 60), planes)).toBe(false)
	})
})
