/**
 * The lite twin of `copyCulling.test.ts` and `partCulling.test.ts`: the same behaviours of a pass's culling, on the
 * renderer of our own through the test renderer (`@v12-engine/render/testing`), whose frame culls the view by the
 * renderer's own culling (`culling.ts`: `copyOut`, `partRuns`, `boxOut`, as `keep` asks them). A batch's copies out of
 * the view are left out of its draw, its own matrices and count as they were; a copy that moves is followed once the
 * batch is touched; the copies kept are those the matrices give; what a copy carries changing culls nothing again; a
 * shadow swept along a low sun brings a caster in; a geometry merged in parts is drawn by the runs of the parts in view.
 */
import { addPlane, copyOut, createCull, type GeometryParts, partRuns, sphereOut, sweepLength, type Sweep } from '@v12-engine/render'
import { createTestRenderer, type TestBatch, type TestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'

/** A box a cell across, its middle at the origin */
function cube() {
	const positions = new Float32Array([-0.5, -0.5, -0.5, 0.5, -0.5, -0.5, 0.5, 0.5, -0.5, -0.5, 0.5, -0.5, -0.5, -0.5, 0.5, 0.5, -0.5, 0.5, 0.5, 0.5, 0.5, -0.5, 0.5, 0.5])
	const indices = new Uint32Array([0, 1, 2, 0, 2, 3, 4, 6, 5, 4, 7, 6, 0, 4, 5, 0, 5, 1, 3, 2, 6, 3, 6, 7, 0, 3, 7, 0, 7, 4, 1, 5, 6, 1, 6, 2])
	return { positions, indices }
}

const translation = (x: number, y: number, z: number, out = new Float32Array(16), at = 0): Float32Array => {
	out.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], at)
	return out
}

/** The old test's world: the camera at (0, 40, -20) on the origin, a box at each x */
function world(xs: number[], options: { cull?: boolean; far?: number; capacity?: number } = {}) {
	const renderer = createTestRenderer({ cull: options.cull })
	Object.assign(renderer.camera, { position: [0, 40, -20], target: [0, 0, 0], near: 1, far: options.far ?? 10000 })
	const matrices = new Float32Array(Math.max(xs.length, options.capacity ?? 0) * 16)
	xs.forEach((x, i) => translation(x, 0, 0, matrices, i * 16))
	const extra = new Float32Array((matrices.length / 16) * 4).fill(1)
	const batch = renderer.batch(renderer.geometry(cube()), renderer.material({ tinted: true }), matrices, xs.length, { extra }) as TestBatch
	const frame = () => {
		renderer.frame()
		return batch.seenCount
	}
	return { renderer, batch, matrices, extra, frame }
}

/** The copies in view worked out straight from the matrices and the view's planes as the renderer last had them */
function directlyInView(renderer: TestRenderer, batch: TestBatch): number[] {
	const { centre, radius } = batch.geometry
	const planes = renderer.viewPlanes
	const chosen: number[] = []
	for (let i = 0; i < batch.count; i++) {
		const m = batch.matrices.subarray(i * 16, i * 16 + 16)
		const x = m[0] * centre[0] + m[4] * centre[1] + m[8] * centre[2] + m[12]
		const y = m[1] * centre[0] + m[5] * centre[1] + m[9] * centre[2] + m[13]
		const z = m[2] * centre[0] + m[6] * centre[1] + m[10] * centre[2] + m[14]
		const r = radius * Math.max(Math.hypot(m[0], m[1], m[2]), Math.hypot(m[4], m[5], m[6]), Math.hypot(m[8], m[9], m[10]))
		let inside = true
		for (let p = 0; p < 4; p++) if (planes[p * 4] * x + planes[p * 4 + 1] * y + planes[p * 4 + 2] * z + planes[p * 4 + 3] < -r) inside = false
		if (inside) chosen.push(i)
	}
	return chosen
}

const chosenOf = (batch: TestBatch): number[] => [...batch.seen.subarray(0, batch.seenCount)]

/** A seeded run of numbers in [0, 1) */
function numbers(seed: number) {
	return () => {
		seed = (seed * 1664525 + 1013904223) >>> 0
		return seed / 2 ** 32
	}
}

describe('a batch culled (copyCulling.test.ts: CopyCulling)', () => {
	it('draws the copies in view alone, and leaves the batch as it was', () => {
		const { batch, matrices, frame, renderer } = world([0, 2, 300, -300])
		const before = matrices.slice()
		expect(frame()).toBe(2)
		expect(chosenOf(batch)).toEqual([0, 1])
		expect(batch.count).toBe(4)
		expect(batch.matrices).toBe(matrices)
		expect([...matrices]).toEqual([...before])
		expect(renderer.stats()).toMatchObject({ copies: 2, triangles: 24, draws: 2 })
	})

	it('draws them all where all are in view, or when turned off', () => {
		expect(world([0, 2, 4]).frame()).toBe(3)
		expect(world([0, 3000], { cull: false }).frame()).toBe(2)
	})

	it('follows copies that move into the view, once the batch is told', () => {
		const { batch, matrices, frame } = world([0, 3000])
		expect(frame()).toBe(1)
		translation(1, 0, 0, matrices, 16)
		batch.touch()
		expect(frame()).toBe(2)
	})
})

describe('a batch culled, each copy kept in the world (copyCulling.test.ts)', () => {
	it('chooses the copies the matrices give directly, for turned, scaled and moved copies', () => {
		const random = numbers(7)
		const n = 400
		const { renderer, batch, matrices, frame } = world(Array.from({ length: n }, () => 0))
		for (let i = 0; i < n; i++) {
			const scale = 0.2 + random() * 3
			const tall = scale * (0.5 + random())
			const yaw = random() * 7
			const [c, s] = [Math.cos(yaw), Math.sin(yaw)]
			matrices.set([c * scale, 0, -s * scale, 0, 0, tall, 0, 0, s * scale, 0, c * scale, 0, (random() - 0.5) * 160 + 3, random() * 4, (random() - 0.5) * 160 - 2, 1], i * 16)
		}
		batch.touch()
		for (let turn = 0; turn < 6; turn++) {
			renderer.camera.position = [Math.sin(turn) * 30, 30 + turn * 4, Math.cos(turn) * 30 - 10]
			renderer.camera.target = [turn * 5 - 15, 0, turn * 3]
			frame()
			const chosen = chosenOf(batch)
			expect(chosen.length).toBeGreaterThan(0)
			expect(chosen.length).toBeLessThan(n)
			expect(chosen).toEqual(directlyInView(renderer, batch))
		}
	})

	it('works the copies out again when its copies change', () => {
		const { renderer, batch, matrices, frame } = world([0, 2, 300])
		expect(frame()).toBe(2)
		// (the batch has no place of its own: its copies moved as the old test's mesh moved)
		for (let i = 0; i < 3; i++) matrices[i * 16 + 12] -= 300
		batch.touch()
		expect(frame()).toBe(1)
		expect(chosenOf(batch)).toEqual([2])
		translation(0, 0, 0, matrices, 0)
		batch.touch(3, 0, 1)
		expect(frame()).toBe(2)
		expect(chosenOf(batch)).toEqual([0, 2])
		expect(chosenOf(batch)).toEqual(directlyInView(renderer, batch))
	})

	it('keeps them through a change of colour: what a copy carries sent again, no sphere worked out', () => {
		const { renderer, batch, matrices, extra, frame } = world([0, 2, 300])
		expect(frame()).toBe(2)
		// (a copy's sphere is worked out by `touch` alone, from its matrix: `copySpheres`)
		const spheres = batch.spheres.slice()
		const touched = batch.touched
		extra[3] = 0.5
		batch.touchExtra(0, 1)
		renderer.camera.position = [1, 40, -20]
		expect(frame()).toBe(2)
		expect(batch.extraTouched).toBe(1)
		expect(batch.touched).toBe(touched)
		expect([...batch.spheres]).toEqual([...spheres])
		translation(1, 0, 1, matrices, 32)
		batch.touch()
		expect(frame()).toBe(3)
		expect([...batch.spheres]).not.toEqual([...spheres])
	})
})

describe('the copies of a pass of the shadows (copyCulling.test.ts)', () => {
	/** The sun low from +x, 14 degrees up; the floor at 0 */
	const low: Sweep = { x: -Math.cos(0.244), y: -Math.sin(0.244), z: 0, floor: 0, longest: 300 }

	it('takes a shadow as long as the thing is high over the floor at the sun, the map across at most', () => {
		expect(sweepLength(low, 6)).toBeCloseTo(6 / Math.sin(0.244))
		expect(sweepLength(low, -1)).toBe(0)
		expect(sweepLength({ ...low, y: 0 }, 6)).toBe(300)
		expect(sweepLength({ ...low, x: 0, y: -1 }, 6)).toBeCloseTo(6)
	})

	it('keeps a copy out of the planes whose shadow falls into them, at a low sun alone, and only from the side the sun is', () => {
		// the view's planes as the frame had them, swept as a cascade's are: copies 80 cells out on either side
		const { renderer, batch, frame } = world([0, 80, -80])
		expect(frame()).toBe(1)
		const swept = (sweep: Sweep) => {
			const cull = createCull()
			cull.sweep = sweep
			for (let p = 0; p < 4; p++) addPlane(cull, ...(Array.from(renderer.viewPlanes.subarray(p * 4, p * 4 + 4)) as [number, number, number, number]), sweep)
			return [0, 1, 2].filter((i) => !copyOut(cull, batch.spheres, i, 0))
		}
		// a box a cell high throws its shadow some 4 cells at this sun: none in
		expect(swept(low)).toEqual([0])
		// standing 31 high (the floor 30 under it), it reaches 130 cells: the copy up the sun's way comes in
		expect(swept({ ...low, floor: -30 })).toEqual([0, 1])
		// at noon, none
		expect(swept({ ...low, x: 0, y: -1, floor: -30 })).toEqual([0])
	})

	it('leaves small things out of the shadows past their own distance, one by one', () => {
		const cull = createCull()
		const spheres = new Float32Array(400 * 4)
		for (let i = 0; i < 400; i++) spheres.set([30, 0, 0, 0.5], i * 4)
		const kept = (near: number) => Array.from({ length: 400 }, (_, i) => i).filter((i) => !copyOut(cull, spheres, i, 0, { near, fade: 10 })).length
		expect(kept(41)).toBe(400)
		expect(kept(20)).toBe(0)
		const some = kept(35)
		expect(some).toBeGreaterThan(100)
		expect(some).toBeLessThan(300)
		// (with no cull planes and no casting cut-off, nothing is left out)
		expect(sphereOut(cull, 1e6, 0, 0, 1)).toBe(false)
	})
})

/** A geometry of a triangle at each x given, a part each, with a box of a cell around it */
function merged(xs: number[]): { positions: Float32Array; indices: Uint32Array; parts: GeometryParts } {
	const positions: number[] = []
	const indices: number[] = []
	const boxes: number[] = []
	xs.forEach((x, i) => {
		positions.push(x, 0, 0, x + 0.5, 0, 0, x, 0, 0.5)
		indices.push(i * 3, i * 3 + 1, i * 3 + 2)
		boxes.push(x - 1, -1, -1, x + 1, 1, 1)
	})
	return {
		positions: Float32Array.from(positions),
		indices: Uint32Array.from(indices),
		parts: { starts: Uint32Array.from(xs.map((_, i) => i * 3).concat(xs.length * 3)), boxes: Float32Array.from(boxes) }
	}
}

/** The old test's world for parts: one copy, the identity, of a geometry in parts */
function partsWorld(xs: number[], cull = true) {
	const renderer = createTestRenderer({ cull })
	Object.assign(renderer.camera, { position: [0, 40, -20], target: [0, 0, 0], near: 1, far: 200 })
	const { positions, indices, parts } = merged(xs)
	const batch = renderer.batch(renderer.geometry({ positions, indices }), renderer.material({}), translation(0, 0, 0), 1, { parts }) as TestBatch
	const frame = () => {
		renderer.frame()
		const runs: [number, number][] = []
		for (let run = 0; run < batch.runCount; run++) runs.push([batch.runs![run * 2], batch.runs![run * 2 + 1]])
		return { drawn: runs, triangles: renderer.stats().triangles }
	}
	return { renderer, batch, parts, frame }
}

/** A side as the old test's `Plane`: a point is in where a*x + b*y + c*z + d >= 0 */
const sides = (planes: [number, number, number, number][], sweep?: Sweep) => {
	const cull = createCull()
	cull.sweep = sweep
	for (const plane of planes) addPlane(cull, ...plane, sweep)
	return cull
}

describe('the runs of parts a pass sees (partCulling.test.ts: partsIn)', () => {
	const parts: GeometryParts = {
		starts: Uint32Array.from([0, 3, 9, 12, 15]),
		boxes: Float32Array.from([0, 0, 0, 1, 1, 1, 2, 0, 0, 3, 1, 1, 4, 0, 0, 5, 1, 1, 6, 0, 0, 7, 1, 1])
	}
	const runsOf = (cull: ReturnType<typeof sides>) => {
		const out = new Uint32Array(parts.starts.length * 2)
		return [...out.subarray(0, partRuns(parts, cull, out) * 2)]
	}

	it('runs the parts in a row that are inside together', () => {
		// x under 4.5: the first three parts, one run
		expect(runsOf(sides([[-1, 0, 0, 4.5]]))).toEqual([0, 12])
		// the middle two: one run from the second's start
		expect(runsOf(sides([[1, 0, 0, -2.5], [-1, 0, 0, 4.5]]))).toEqual([3, 9])
		expect(runsOf(sides([[-1, 0, 0, 1.5]]))).toEqual([0, 3])
	})

	it('keeps a part whose box reaches over a side, and leaves out one wholly past it', () => {
		expect(runsOf(sides([[-1, 0, 0, 2.5]]))).toEqual([0, 9])
	})

	it('keeps a part past a side whose shadow falls in through it, at a low sun', () => {
		const low = { x: -Math.cos(0.244), y: -Math.sin(0.244), z: 0, floor: 0, longest: 300 }
		expect(runsOf(sides([[-1, 0, 0, 1.5]], low))).toEqual([0, 12])
		expect(runsOf(sides([[-1, 0, 0, 1.5]], { ...low, x: 0, y: -1 }))).toEqual([0, 3])
	})
})

describe('a geometry drawn in parts (partCulling.test.ts: drawInParts)', () => {
	it('draws the parts in view alone, as runs, and counts their triangles alone', () => {
		const { frame, batch } = partsWorld([0, 2, 300, -300])
		const { drawn, triangles } = frame()
		expect(drawn).toEqual([[0, 6]])
		expect(triangles).toBe(2)
		// the geometry as it was
		expect(batch.geometry.indexCount).toBe(12)
	})

	it('draws a run for each stretch of parts in view', () => {
		expect(partsWorld([0, 300, 2]).frame().drawn).toEqual([
			[0, 3],
			[6, 3]
		])
	})

	it('draws it whole, in one draw, where all is in view or nothing culls', () => {
		expect(partsWorld([0, 2, 4]).frame().drawn).toEqual([[0, 9]])
		expect(partsWorld([0, 300], false).frame().drawn).toEqual([[0, 6]])
	})

	it('follows the view as it moves, and leaves the geometry undrawn where no part is in it', () => {
		const { frame, renderer } = partsWorld([0, 300])
		expect(frame().drawn).toEqual([[0, 3]])
		Object.assign(renderer.camera, { position: [300, 40, -20], target: [300, 0, 0] })
		expect(frame().drawn).toEqual([[3, 3]])
		Object.assign(renderer.camera, { position: [150, 40, -20], target: [150, 0, 0] })
		// the geometry's sphere is in view, none of its parts
		expect(frame().drawn).toEqual([])
		expect(renderer.stats().draws).toBe(1)
	})

	it('says the parts a batch is drawn by', () => {
		const { batch, parts } = partsWorld([0, 1])
		expect(batch.options.parts).toBe(parts)
	})
})
