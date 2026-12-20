/**
 * Which places of a pass's kept copies the renderer writes again (`placeStale`, `packages/render/src/culling.ts`, what
 * its `keep` asks of each copy): the sandbox's water was drawn nowhere it had been out of view on its first frame.
 * Its parts are meshes in the world's own places (one copy, the identity matrix): culled the first frame, the place
 * kept nothing; seen later, its zeros passed for a copy at the origin, were never written, and the part was drawn
 * with a matrix of zeros. A place past those kept last is written; one kept is written again only if its copy moved.
 */
import { placeStale } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'

const IDENTITY = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
const at = (x: number, z: number) => new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, x, 0, z, 1])

describe('the places of the copies a pass keeps', () => {
	it('writes a place kept by none last frame, though its zeros stand where the copy stands', () => {
		const data = new Float32Array(16)
		// (kept none last frame: the part was out of view)
		expect(placeStale(data, 0, 16, 0, IDENTITY, 0)).toBe(true)
	})

	it('leaves a place kept last frame whose copy stands where it stood', () => {
		const data = new Float32Array(IDENTITY)
		expect(placeStale(data, 0, 16, 1, IDENTITY, 0)).toBe(false)
		const moved = at(3, 0)
		data.set(moved)
		expect(placeStale(data, 0, 16, 1, moved, 0)).toBe(false)
	})

	it('writes a place kept last frame whose copy moved, and one past those kept, by its stride', () => {
		const stride = 20
		const data = new Float32Array(stride * 2)
		data.set(at(1, 2), 0)
		data.set(at(5, 5), stride)
		const matrices = new Float32Array(32)
		matrices.set(at(1, 2), 0)
		matrices.set(at(5, 5), 16)
		expect(placeStale(data, 0, stride, 1, matrices, 0)).toBe(false)
		expect(placeStale(data, 0, stride, 1, at(1, 3), 0)).toBe(true)
		// (written two frames ago, kept by none last frame: what it holds may be from before a touch)
		expect(placeStale(data, 1, stride, 1, matrices, 16)).toBe(true)
	})
})
