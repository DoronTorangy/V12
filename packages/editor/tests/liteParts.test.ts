/** The pure parts of the editor's stage on the renderer of our own: a line's record, a box's edges, the frames' cap, a view's size, a flag's copies, what fits a map's texture */
import { describe, expect, it, vi } from 'vitest'
import { frameDue } from '#editor/lite/engineFace'
import { boxEdges, LINE_FLOATS, writeLine } from '#editor/lite/lineStream'
import { fitting } from '#editor/lite/mapTextures'
import { flagParts } from '#editor/lite/marks'
import { viewSize } from '#editor/lite/viewports'
import { insideArea } from '#editor/lite/areas'

describe('a line of the stream', () => {
	it('is twelve floats: an end and the width, the other end, the colour and how opaque', () => {
		const records = new Float32Array(LINE_FLOATS * 3)
		writeLine(records, 1, 1, 2, 3, 4, 5, 6, 2.5, [0.25, 0.5, 0.75], 0.5)
		expect([...records.subarray(0, LINE_FLOATS)]).toEqual(new Array(LINE_FLOATS).fill(0))
		expect([...records.subarray(LINE_FLOATS, LINE_FLOATS * 2)]).toEqual([1, 2, 3, 2.5, 4, 5, 6, 0, 0.25, 0.5, 0.75, 0.5])
		expect([...records.subarray(LINE_FLOATS * 2)]).toEqual(new Array(LINE_FLOATS).fill(0))
	})

	it('is opaque where nothing says', () => {
		const records = new Float32Array(LINE_FLOATS)
		writeLine(records, 0, 0, 0, 0, 1, 0, 0, 1, [1, 1, 1])
		expect(records[11]).toBe(1)
	})
})

describe('the edges of a box', () => {
	it('are twelve, each between two corners that differ along one axis', () => {
		const points = boxEdges([0, 0, 0], [2, 3, 4])
		expect(points.length).toBe(12 * 6)
		const lengths: number[] = []
		for (let i = 0; i < points.length; i += 6) lengths.push(Math.hypot(points[i + 3] - points[i], points[i + 4] - points[i + 1], points[i + 5] - points[i + 2]))
		expect(lengths.sort()).toEqual([2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4])
	})

	it('are placed by a matrix of the engine’s layout', () => {
		// moved by (10, 20, 30)
		const moved = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 10, 20, 30, 1]
		const points = boxEdges([-1, -1, -1], [1, 1, 1], moved)
		expect(Math.min(...points.filter((_, i) => i % 3 === 0))).toBe(9)
		expect(Math.max(...points.filter((_, i) => i % 3 === 1))).toBe(21)
		expect(Math.min(...points.filter((_, i) => i % 3 === 2))).toBe(29)
	})
})

describe('the editor’s own frame under a cap', () => {
	it('is every frame with no cap', () => {
		expect(frameDue(1000, 999, undefined)).toBe(true)
		expect(frameDue(1000, 999, 0)).toBe(true)
	})

	it('is left out of the frames in between: 15 a second of a screen’s 120', () => {
		let last = -Infinity
		let ran = 0
		for (let frame = 0; frame < 120; frame++) {
			const now = (frame * 1000) / 120
			if (!frameDue(now, last, 15)) continue
			last = now
			ran++
		}
		expect(ran).toBe(15)
	})
})

describe('a panel’s view', () => {
	it('is as big as its place on the page in the screen’s pixels, twice at most, and no wider than its cap', () => {
		expect(viewSize(300, 200, 1)).toEqual({ width: 300, height: 200 })
		expect(viewSize(300, 200, 3)).toEqual({ width: 600, height: 400 })
		expect(viewSize(800, 400, 2)).toEqual({ width: 1024, height: 512 })
		expect(viewSize(800, 400, 2, 400)).toEqual({ width: 400, height: 200 })
	})
})

describe('a flag at a start', () => {
	it('is a base, a pole and a cloth, from the ground up', () => {
		const [base, pole, cloth] = flagParts(10, 2, 20)
		expect(base).toEqual({ solid: 'cylinder', x: 10, y: 2.1, z: 20, scale: [4, 0.2, 4] })
		expect(pole.y).toBe(4.5)
		expect(pole.scale[1]).toBe(5)
		expect(cloth.solid).toBe('box')
		expect(cloth.x).toBe(10.8)
	})
})

describe('a texture as big as the map the renderer was made for', () => {
	const texture = (width: number, height: number, format: 'r8unorm' | 'rgba8unorm') => ({ width, height, layers: 1, format, write: vi.fn(), mips: vi.fn(), dispose: vi.fn() })

	it('takes all of it of its own size, and a rectangle inside it', () => {
		const real = texture(8, 4, 'rgba8unorm')
		const refused = vi.fn()
		const guarded = fitting(real as never, refused)
		guarded.write(new Uint8Array(8 * 4 * 4))
		guarded.write(new Uint8Array(2 * 2 * 4), { x: 6, y: 2, width: 2, height: 2 })
		expect(real.write).toHaveBeenCalledTimes(2)
		expect(refused).not.toHaveBeenCalled()
	})

	it('leaves out what is of another map’s size, and says so', () => {
		const real = texture(8, 4, 'r8unorm')
		const refused = vi.fn()
		const guarded = fitting(real as never, refused)
		guarded.write(new Uint8Array(16 * 16))
		guarded.write(new Uint8Array(4 * 4), { x: 6, y: 2, width: 4, height: 4 })
		expect(real.write).not.toHaveBeenCalled()
		expect(refused).toHaveBeenCalledTimes(2)
	})
})

describe('what a box or a lasso of the screen holds', () => {
	it('is the client’s rule: inside the box, or inside the lasso’s corners in turn', () => {
		expect(insideArea({ x: 10, y: 10, width: 20, height: 20 }, 15, 29)).toBe(true)
		expect(insideArea({ x: 10, y: 10, width: 20, height: 20 }, 31, 15)).toBe(false)
		const lasso = [
			{ x: 0, y: 0 },
			{ x: 10, y: 0 },
			{ x: 0, y: 10 }
		]
		expect(insideArea(lasso, 2, 2)).toBe(true)
		expect(insideArea(lasso, 8, 8)).toBe(false)
	})
})
