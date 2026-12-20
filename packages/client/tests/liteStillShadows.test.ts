/**
 * The lite twin of `staticShadows.test.ts`: the shadows of what does not move kept (the renderer's still layer, a
 * cascade's depth of what stands still drawn apart and put back under what moves: `packages/render`'s frame, as the
 * test renderer decides it, `cascadesNow`). A cascade's still layer is drawn again only where its box moved (the
 * camera, the sun) or something still in it changed: a copy came, went or moved, what it carries changed, its
 * material, its vertices; what moves (a unit's parts: `BatchOptions.moving`) is drawn over it without drawing it again,
 * and a cascade where nothing changed is not drawn at all. A cascade no pixel reads draws nothing, and is drawn whole
 * again as soon as one does. Off (`shadowCache: false`), every cascade's still layer is drawn every frame.
 *
 * Obsolete on lite: every part drawn whole where there is no WebGPU (Babylon's NullEngine and WebGL path of
 * `StaticShadowCache`: the renderer is WebGPU's alone); a caster taken as moving once seen moved two frames running
 * (`seenMoving`, a sword in a hand): on lite what moves is said by the view that makes the batch (`moving`: a unit's
 * parts, what it holds among them, a swaying bush), never guessed from Babylon's world matrices; the copies' culling
 * said for a part and let go of (Babylon's `CopyCulling.cullPass`): the renderer culls each cascade's copies itself
 * (`liteShadowCasters`); the shadows' bias kept by the cache: the renderer's bias is a constant of its cascades
 * (`cascadeBias`, `liteShadowBias`), not a setting that changes.
 *
 * A batch let go of (`Batch.dispose`: a merged chunk retired, a model's batch gone) with copies in a cascade has that
 * cascade drawn whole again the next frame, its still layer too (the renderer's `View.lost`), so its shadow goes with it.
 */
import { createTestRenderer, type TestRendererOptions } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { solid } from '#client/lite/units/solids'

const at = (x: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1])

function world(options: TestRendererOptions = {}) {
	const renderer = createTestRenderer(options)
	const box = solid('box')
	const geometry = renderer.geometry({ positions: box.positions, normals: box.normals, indices: box.indices })
	const stone = renderer.material({ colour: [0.5, 0.5, 0.5] } as never)
	const wet = renderer.material({ colour: [0.3, 0.3, 0.3] } as never)
	const rocks = at(0, 0)
	const rock = renderer.batch(geometry, stone, rocks, 1, { castsShadows: true })
	const unit = renderer.batch(geometry, stone, at(2, 0), 1, { castsShadows: true, moving: true })
	/** A frame: which of the cascades that are read drew their still layer again, and which drew at all */
	const frame = () => {
		renderer.frame()
		const read = renderer.cascadesNow.slice(0, 3)
		return { still: read.map((each) => each.still), drawn: read.map((each) => each.drawn), stats: renderer.stats() }
	}
	// (the first frames draw every cascade)
	frame()
	frame()
	return { renderer, geometry, stone, wet, rocks, rock, unit, frame }
}

const none = [false, false, false]

describe('the still layer of each cascade (staticShadows.test.ts)', () => {
	it('is drawn the first frames, then kept while nothing in it changes: the cascade not drawn at all', () => {
		const { frame } = world()
		const settled = frame()
		expect(settled.still).toEqual(none)
		expect(settled.drawn).toEqual(none)
		expect([settled.stats.stillDrawn, settled.stats.cascadesDrawn]).toEqual([0, 0])
		expect(frame().drawn).toEqual(none)
	})

	it('draws what moves over it without drawing it again', () => {
		const { unit, frame } = world()
		frame()
		unit.matrices[12] = 2.5
		unit.touch()
		const moved = frame()
		expect(moved.still).toEqual(none)
		// the cascades the unit casts into drawn: the still layer put back, the unit over it
		expect(moved.drawn.some(Boolean)).toBe(true)
		expect(moved.stats.stillDrawn).toBe(0)
		// (its vertices moving, standing where it was: the same)
		unit.animated()
		const posed = frame()
		expect([posed.still, posed.drawn.some(Boolean)]).toEqual([none, true])
	})

	it('draws it again where what stands still moved, came or went, what it carries, its material or its vertices changed', () => {
		const { renderer, rock, rocks, stone, wet, geometry, frame } = world()
		frame()
		const again = () => frame().still.some(Boolean)
		// moved
		rocks[12] = 1
		rock.touch()
		expect(again()).toBe(true)
		expect(again()).toBe(false)
		// a copy more, and none
		const two = new Float32Array(32)
		two.set(at(-1, 0))
		two.set(at(1, 1), 16)
		const pair = renderer.batch(geometry, stone, two, 1, { castsShadows: true })
		expect(again()).toBe(true)
		expect(again()).toBe(false)
		pair.touch(2)
		expect(again()).toBe(true)
		pair.touch(0)
		expect(again()).toBe(true)
		expect(again()).toBe(false)
		// another material
		rock.use(wet)
		expect(again()).toBe(true)
		expect(again()).toBe(false)
		// its vertices moved where it stands (a tree swaying)
		rock.animated()
		expect(again()).toBe(true)
		expect(again()).toBe(false)
	})

	it('draws it again where a still caster in it was let go of (Batch.dispose), and only then', () => {
		const { renderer, geometry, stone, frame } = world()
		frame()
		const pair = renderer.batch(geometry, stone, at(1, 1), 1, { castsShadows: true })
		expect(frame().still.some(Boolean)).toBe(true)
		const before = frame()
		expect(before.still).toEqual(none)
		pair.dispose()
		const gone = frame()
		// (the cascades it cast into: its shadow out of the still layer)
		expect(gone.still.some(Boolean)).toBe(true)
		expect(gone.drawn.some(Boolean)).toBe(true)
		expect(frame().still).toEqual(none)
		// one with no copy in a cascade let go of: nothing drawn again
		const empty = renderer.batch(geometry, stone, at(1, 1), 0, { castsShadows: true })
		frame()
		frame()
		empty.dispose()
		expect(frame().drawn).toEqual(none)
	})

	it('draws the cascade again where a moving caster in it was let go of', () => {
		const { unit, frame } = world()
		frame()
		expect(frame().drawn).toEqual(none)
		unit.dispose()
		expect(frame().drawn.some(Boolean)).toBe(true)
		expect(frame().drawn).toEqual(none)
	})

	it('draws it again where the cascade’s box moved: the camera, the sun', () => {
		const { renderer, frame } = world()
		frame()
		renderer.camera.position = [20, 30, -30]
		renderer.camera.target = [20, 0, 0]
		expect(frame().still.some(Boolean)).toBe(true)
		expect(frame().still).toEqual(none)
		renderer.sun.direction = [0.5, -1, -0.4]
		expect(frame().still.some(Boolean)).toBe(true)
		expect(frame().still).toEqual(none)
	})

	it('draws nothing of a cascade no pixel reads, and draws it whole once one does', () => {
		const { renderer, frame } = world()
		frame()
		// from 42 cells off the nearest that reads the shadows is past the first cascade's end: it draws nothing
		const far = frame()
		expect(far.stats.unread).toBeGreaterThan(0)
		expect(far.drawn[0]).toBe(false)
		// up close: read again, and drawn whole the first frame it is
		renderer.camera.position = [0, 4, -4]
		const near = frame()
		expect(near.stats.unread).toBe(0)
		expect(near.still[0]).toBe(true)
	})

	it('is drawn every frame with the cache off', () => {
		const { frame } = world({ shadowCache: false })
		const each = frame()
		expect(each.still.filter(Boolean).length).toBe(each.stats.cascadesDrawn)
		expect(each.stats.stillDrawn).toBeGreaterThan(0)
		expect(frame().stats.stillDrawn).toBe(each.stats.stillDrawn)
	})
})
