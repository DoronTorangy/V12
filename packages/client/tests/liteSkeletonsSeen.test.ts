/**
 * The rest of the lite twin of `skeletonsInView.test.ts` (the rest: `liteUnitsSkeleton`'s ball near a view,
 * `liteUnitsLooks`' cap): what of the view a unit up close is seen by on lite (`lite/units/bodies.ts` `UnitBodies`, the
 * client's `UnitCrowds` rule). It keeps its skeleton a while after it leaves the view (`SEEN_LINGER`), then is a copy;
 * one given its skeleton near the view plays its clips there only a moment (`plays`), to blend in unseen; and the
 * margin round the view reaches further ahead as the camera moves, so a unit is found near it sooner as the camera
 * pans toward it. Up close is within its type's `near` of the camera, a quarter further once within; a type baked at
 * any distance is never up close.
 *
 * Obsolete on lite: the old rule kept behind a switch (`UnitCrowds.byView` false: every unit within its `near` given a
 * skeleton, seen or not), which nothing but its test sets: the lite bodies have the view's rule alone.
 */
import type { Renderer } from '@v12-engine/render'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type ModelBody, SEEN_LINGER, UnitBodies, VIEW_MARGIN } from '#client/lite/units/bodies'

afterEach(() => vi.useRealTimers())

/** The bodies over a view that holds 0 to 10 along x and z (its four sides as planes), the camera where it is told */
function world() {
	// x >= 0, x <= 10, z >= 0, z <= 10
	const viewPlanes = new Float32Array([1, 0, 0, 0, -1, 0, 0, 10, 0, 0, 1, 0, 0, 0, -1, 10])
	const renderer = { viewPlanes, camera: { position: [5, 20, -10] } } as unknown as Renderer
	const bodies = new UnitBodies(renderer, {} as never, undefined)
	const inner = bodies as unknown as {
		seen(body: ModelBody, x: number, y: number, z: number, half: number, radius: number): boolean
	}
	/** Whether a unit standing there is seen this frame (in view, near it, or lately), as `choose` asks */
	const seen = (body: ModelBody, x: number, z: number) => inner.seen(body, x, 0, z, 0.9, 0.5)
	const body = () => ({ inSight: false, inView: false, dressedAt: 0 }) as unknown as ModelBody
	return { bodies, renderer, seen, body }
}

describe('a unit up close by its distance, on lite (skeletonsInView.test.ts)', () => {
	it('is within its near of the camera, a quarter further once within; a type baked at any distance never', () => {
		// a view nothing stands in (every unit here is out of it, so none is given a skeleton): what is up close alone
		const viewPlanes = new Float32Array([0, 0, 1, -1000, 0, 0, -1, 2000, 1, 0, 0, 0, -1, 0, 0, 10])
		const renderer = { viewPlanes, camera: { position: [0, 0, 0] } } as unknown as Renderer
		const bodies = new UnitBodies(renderer, {} as never, undefined)
		bodies.watch(1 / 60)
		const unit = {
			kind: 'crowd',
			model: { baked: {}, still: false },
			close: false,
			inSight: false,
			inView: false,
			dressedAt: 0
		} as unknown as ModelBody
		const at = (z: number, baked?: true) => {
			bodies.choose(unit, { height: 1.8, baked } as never, 0, 0, z, 1, 0.5, undefined)
			return unit.close
		}
		expect(at(28)).toBe(false)
		expect(at(24)).toBe(true)
		expect(at(30)).toBe(true)
		expect(at(32)).toBe(false)
		expect(at(10, true)).toBe(false)
		expect(unit.kind).toBe('crowd')
	})
})

describe('a unit up close as the view sees it, on lite (skeletonsInView.test.ts)', () => {
	it('keeps its skeleton a while after it leaves the view, then is a copy', () => {
		vi.useFakeTimers({ toFake: ['performance'] })
		const { bodies, seen, body } = world()
		const unit = body()
		bodies.watch(1 / 60)
		expect(seen(unit, 5, 5)).toBe(true)
		expect(unit.inSight).toBe(true)
		vi.advanceTimersByTime(SEEN_LINGER / 2)
		bodies.watch(1 / 60)
		// gone out of the view: still seen, for a while
		expect(seen(unit, 5, -30)).toBe(true)
		expect(unit.inSight).toBe(false)
		vi.advanceTimersByTime(SEEN_LINGER)
		bodies.watch(1 / 60)
		expect(seen(unit, 5, -30)).toBe(false)
	})

	it('plays its clips near the view only a moment after it is given its skeleton, to blend in unseen', () => {
		vi.useFakeTimers({ toFake: ['performance'] })
		const { bodies, seen, body } = world()
		bodies.watch(1 / 60)
		// within the margin of the view, not in it
		const unit = body()
		unit.dressedAt = performance.now()
		expect(seen(unit, -(VIEW_MARGIN - 0.2), 5)).toBe(true)
		expect([unit.inSight, unit.inView]).toEqual([true, false])
		expect(bodies.plays(unit)).toBe(true)
		vi.advanceTimersByTime(600)
		bodies.watch(1 / 60)
		expect(seen(unit, -(VIEW_MARGIN - 0.2), 5)).toBe(true)
		expect(bodies.plays(unit)).toBe(false)
		// in the view: its clips played
		expect(seen(unit, 5, 5)).toBe(true)
		expect(bodies.plays(unit)).toBe(true)
	})

	it('is found near the view further ahead as the camera pans', () => {
		const { bodies, renderer, seen, body } = world()
		const unit = body()
		const x = -(VIEW_MARGIN + 2)
		bodies.watch(1 / 60)
		expect(seen(unit, x, 5)).toBe(false)
		// panning a tenth of a cell a frame, 6 cells a second, toward it
		for (const at of [4.9, 4.8]) {
			;(renderer.camera.position as number[])[0] = at
			bodies.watch(1 / 60)
		}
		expect(seen(unit, x, 5)).toBe(true)
	})
})
