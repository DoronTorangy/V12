/**
 * The lite twin of `cascadeReach.test.ts`: the cascades of the sun's shadows no pixel reads are not drawn, on the
 * renderer of our own (`nearestRead` and the renderer's `show`, in `@v12-engine/render`'s `culling.ts`; the test
 * renderer works it out as the real one does). A pixel reads the cascade of the slab of the view's depth it is in;
 * where everything drawn that reads the shadows lies past a cascade's end, that cascade, and any before it, is left
 * undrawn. The nearest is the nearest point of each thing's box inside the view (taken 1 % wider), along its axis.
 */
import { createReadView, nearestRead, type ReadView, setReadView, type Vec3 } from '@v12-engine/render'
import { createTestRenderer, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { PART_SHADOWS, UnitParts } from '#client/lite/units/parts'

const FOV = 0.6
const ASPECT = 16 / 9

/** The RTS view at `distance` from a focus at (100, 0, 100), `pitch` degrees down, the RTS lens (the old test's) */
function look(distance: number, pitch = 49.4): { position: Vec3; target: Vec3 } {
	const down = (pitch * Math.PI) / 180
	return { position: [100, distance * Math.sin(down), 100 - distance * Math.cos(down)], target: [100, 0, 100] }
}

const normal = (v: readonly number[]): Vec3 => {
	const length = Math.hypot(v[0], v[1], v[2])
	return [v[0] / length, v[1] / length, v[2] / length]
}

/** The view of the camera as it reads the shadows, from 1 to 400 */
function viewOf(at = look(60.8)): ReadView {
	const z = normal([at.target[0] - at.position[0], at.target[1] - at.position[1], at.target[2] - at.position[2]])
	const right = normal([z[2], 0, -z[0]])
	const up = normal([right[1] * z[2] - right[2] * z[1], right[2] * z[0] - right[0] * z[2], right[0] * z[1] - right[1] * z[0]])
	const view = createReadView()
	setReadView(view, at.position, z, right, up, Math.tan(FOV / 2) * ASPECT, Math.tan(FOV / 2), 1, 400)
	return view
}

/** How far along the view the ground (`y` 0) is at the bottom of the screen, the view taken 1 % wider */
function groundAtBottom(distance: number, pitch = 49.4): number {
	const down = (pitch * Math.PI) / 180
	return (distance * Math.sin(down)) / (Math.sin(down) + 1.01 * Math.tan(FOV / 2) * Math.cos(down))
}

/** The nearest of a box that is seen, by points of its sides on a grid, each kept where it is in the view (taken 1 % wider) */
function seenNearest(at: { position: Vec3; target: Vec3 }, min: Vec3, max: Vec3, steps = 40): number {
	const z = normal([at.target[0] - at.position[0], at.target[1] - at.position[1], at.target[2] - at.position[2]])
	const right = normal([z[2], 0, -z[0]])
	const up = [right[1] * z[2] - right[2] * z[1], right[2] * z[0] - right[0] * z[2], right[0] * z[1] - right[1] * z[0]]
	let nearest = Infinity
	const p = [0, 0, 0]
	for (let axis = 0; axis < 3; axis++)
		for (const side of [0, 1])
			for (let i = 0; i <= steps; i++)
				for (let j = 0; j <= steps; j++) {
					const t = [0, 0, 0]
					t[axis] = side
					t[(axis + 1) % 3] = i / steps
					t[(axis + 2) % 3] = j / steps
					for (let k = 0; k < 3; k++) p[k] = min[k] + (max[k] - min[k]) * t[k] - at.position[k]
					const depth = p[0] * z[0] + p[1] * z[1] + p[2] * z[2]
					if (depth < 1 || depth > 400) continue
					const x = (p[0] * right[0] + p[1] * right[1] + p[2] * right[2]) / depth
					const y = (p[0] * up[0] + p[1] * up[1] + p[2] * up[2]) / depth
					if (Math.abs(x) > Math.tan(FOV / 2) * ASPECT || Math.abs(y) > Math.tan(FOV / 2)) continue
					nearest = Math.min(nearest, depth)
				}
	return nearest
}

describe('the view as what reads the shadows is measured against it (cascadeReach.test.ts: ViewFrustum)', () => {
	it('finds the nearest seen point of a box, never farther than the nearest seen and no nearer by more than its 1 % wider view', () => {
		const at = look(60.8)
		const view = viewOf(at)
		let seed = 7
		const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646
		let seen = 0
		for (let n = 0; n < 60; n++) {
			const min: Vec3 = [60 + random() * 70, -2 + random() * 20, 50 + random() * 100]
			const max: Vec3 = [min[0] + 0.5 + random() * 30, min[1] + 0.5 + random() * 15, min[2] + 0.5 + random() * 30]
			const found = nearestRead(view, min[0], min[1], min[2], max[0], max[1], max[2])
			const sampled = seenNearest(at, min, max)
			if (!Number.isFinite(sampled)) continue
			seen++
			expect(found).toBeLessThanOrEqual(sampled + 1e-6)
			expect(found).toBeGreaterThan(sampled - 0.5 - 0.02 * sampled)
		}
		expect(seen).toBeGreaterThan(30)
	})

	it('reads the ground at the bottom of the screen from far, a tree there nearer; nothing out of the view', () => {
		const view = viewOf()
		// the whole map's ground, a cell thick: much of it behind the camera and off the sides
		const ground = nearestRead(view, -100, -1, -100, 300, 0, 300)
		expect(ground).toBeCloseTo(groundAtBottom(60.8), 4)
		expect(ground).toBeGreaterThan(47)
		expect(nearestRead(view, -100, 0, -100, 300, 6, 300)).toBeGreaterThan(37)
		expect(nearestRead(view, -100, 0, -100, 300, 6, 300)).toBeLessThan(ground)
		// behind the camera, past its side
		expect(nearestRead(view, 95, 0, 0, 105, 2, 5)).toBe(Infinity)
		expect(nearestRead(view, 300, 0, 100, 310, 2, 110)).toBe(Infinity)
		// nothing worked out where it cannot be nearer than asked
		expect(nearestRead(view, -100, -1, -100, 300, 0, 300, 10)).toBeGreaterThanOrEqual(10)
	})
})

describe('the cascades no pixel reads, left undrawn (cascadeReach.test.ts: ShadowReaders)', () => {
	/** The test renderer looking as the old test did, its shadows 120 deep in three cascades; the ground and parts on it */
	function stage(distance = 60.8): { renderer: TestRenderer; parts: UnitParts; put: (x: number, z: number, size?: number, y?: number) => void; frame: () => void } {
		const renderer = createTestRenderer()
		Object.assign(renderer.camera, { ...look(distance), fov: FOV, near: 1, far: 400 })
		Object.assign(renderer.sun, { direction: [0.3, -1, 0.2], shadowDistance: 120, lambda: 0.6 })
		// the ground: one copy of the whole map's geometry (as the lite ground draws it), lit, receiving
		const ground = renderer.geometry({ positions: new Float32Array([-100, 0, -100, 300, 0, -100, 300, 0, 300, -100, 0, 300]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) })
		renderer.batch(ground, renderer.material({}), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 1)
		const parts = new UnitParts(renderer, 64, PART_SHADOWS)
		const put = (x: number, z: number, size = 1, y = 0) => {
			const body = parts.body([{ shape: 'box', size: [size, size, size], offset: [0, size / 2, 0], color: [0.5, 0.5, 0.5] }])
			parts.stand(body, true, undefined, '')
			parts.follow(body, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1]))
		}
		const frame = () => {
			parts.flush()
			renderer.frame()
		}
		return { renderer, parts, put, frame }
	}
	/** Where each cascade ends (the renderer's split) */
	const ends = (near: number, far: number, lambda = 0.6) => [1, 2, 3].map((c) => lambda * near * Math.pow(far / near, c / 3) + (1 - lambda) * (near + ((far - near) * c) / 3))

	it('draws none of the cascades that end nearer than the ground at the bottom of the screen from far', () => {
		const { renderer, put, frame } = stage()
		// a unit at the focus: cast into the cascade it is read in
		put(100, 100)
		frame()
		const stats = renderer.stats()
		const nearest = groundAtBottom(60.8)
		expect(stats.nearestRead).toBeCloseTo(nearest, 0)
		const unread = ends(1, 120).filter((end) => end <= nearest).length
		expect(unread).toBeGreaterThan(0)
		expect(stats.unread).toBe(unread)
		// what those would have drawn, not kept
		for (let c = 0; c < unread; c++) expect(stats.cascades[c].copies).toBe(0)
		expect(stats.cascades.slice(unread).some((each) => each.copies > 0)).toBe(true)
	})

	it('draws more of them where something that reads them is nearer: a unit low on the screen, one by the camera; not for what reads none', () => {
		const { renderer, put, frame } = stage()
		const at = look(60.8)
		const z = normal([at.target[0] - at.position[0], at.target[1] - at.position[1], at.target[2] - at.position[2]])
		/** A point `depth` along the view from the camera */
		const along = (depth: number) => [0, 1, 2].map((k) => at.position[k] + z[k] * depth)
		// (unlit, it reads no shadow: counts for nothing)
		const close = along(10)
		const unlit = renderer.geometry({ positions: new Float32Array([-1, 0, -1, 1, 0, -1, 1, 2, -1]), indices: new Uint32Array([0, 1, 2]) })
		renderer.batch(unlit, renderer.material({ unlit: true }), new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, close[0], close[1], close[2], 1]), 1)
		frame()
		expect(renderer.stats().unread).toBe(2)
		// between the first cascade's end and the second's: the second is read
		const middle = along(30)
		put(middle[0], middle[2], 1, middle[1])
		frame()
		expect(renderer.stats().unread).toBe(1)
		expect(renderer.stats().nearestRead).toBeLessThan(30)
		// by the camera: every one
		put(close[0], close[2], 1, close[1])
		frame()
		expect(renderer.stats().unread).toBe(0)
	})

	it('draws them all close up, where the ground under the camera is read', () => {
		const { renderer, frame } = stage(12)
		frame()
		expect(renderer.stats().unread).toBe(0)
	})
})
