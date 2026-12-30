/** Where the copies of batches are kept on the card (`packages/render/src/shelves.ts`) */
import { describe, expect, it, vi } from 'vitest'
import type { EngineContext } from '@babylonjs/lite'
import { createShelves, joined } from '@v12-engine/render/testing'

// (Lite reads it as it is loaded)
vi.hoisted(() => ((globalThis as { GPUBufferUsage?: unknown }).GPUBufferUsage ??= { STORAGE: 128, COPY_DST: 8, COPY_SRC: 4, VERTEX: 32 }))

function made() {
	const writes: { floats: number[]; from: number }[] = []
	const gone: unknown[] = []
	const device = {
		limits: { maxStorageBufferBindingSize: 1 << 30, maxBufferSize: 1 << 30 },
		createBuffer: (given: { size: number }) => {
			const buffer = { size: given.size, destroy: () => gone.push(buffer) }
			return buffer
		}
	}
	const queue = {
		writeBuffer: (_: unknown, at: number, data: Float32Array, from: number, count: number) =>
			writes.push({ from: at / 4, floats: [...data.subarray(from, from + count)] })
	}
	const engine = { _device: device, device, _storageBuffers: new Set(), _resourceEpoch: 0, _resources: new Set() }
	return { shelves: createShelves(engine as unknown as EngineContext, queue as unknown as GPUQueue), writes, gone }
}

describe('the shelves of copies', () => {
	it('holds many batches in one buffer, each on a stretch of its own', () => {
		const { shelves } = made()
		const one = shelves.take(10, 20, 'moving')
		const two = shelves.take(5, 20, 'moving')
		expect(two.buffer).toBe(one.buffer)
		expect([one.first, two.first]).toEqual([0, 10])
		expect([one.data.length, two.data.length]).toEqual([200, 100])
		// (what stands still, and what is of another size, on others; more than a shelf holds, on one of its own)
		shelves.take(5, 20, 'still')
		shelves.take(5, 24, 'moving')
		expect(shelves.take(9000, 20, 'moving').data.length).toBe(180000)
		expect(shelves.count).toBe(4)
	})

	it('sends what was touched, neighbours by one write, once', () => {
		const { shelves, writes } = made()
		const one = shelves.take(2, 4, 'moving')
		const two = shelves.take(2, 4, 'moving')
		one.data.fill(1)
		two.data.fill(2)
		two.touch(0, 4)
		one.touch(4, 8)
		one.touch(3, 3)
		shelves.flush()
		expect(writes).toEqual([{ from: 4, floats: [1, 1, 1, 1, 2, 2, 2, 2] }])
		shelves.flush()
		expect(writes.length).toBe(1)
	})

	it('gives a place that was given back to the next, empty, and lets go of a shelf nobody is on', () => {
		const { shelves, gone } = made()
		const one = shelves.take(8, 4, 'moving')
		const two = shelves.take(8, 4, 'moving')
		one.data.fill(7)
		one.free()
		one.free()
		const three = shelves.take(6, 4, 'moving')
		expect(three.first).toBe(0)
		expect(three.data.every((each) => each === 0)).toBe(true)
		three.beside()
		two.free()
		expect(shelves.count).toBe(1)
		three.free()
		expect(shelves.count).toBe(0)
		// (its own buffer and the one beside it)
		expect(gone.length).toBe(2)
	})

	it('knows nothing of the matrices beside at first, and sends them by themselves', () => {
		const { shelves, writes } = made()
		shelves.take(1, 4, 'moving')
		const two = shelves.take(1, 4, 'moving')
		const beside = two.beside()
		expect(beside.data.length).toBe(16)
		expect(beside.data.every(Number.isNaN)).toBe(true)
		beside.data.fill(3)
		beside.touch(0, 16)
		shelves.flush()
		expect(writes).toEqual([{ from: 16, floats: Array(16).fill(3) }])
	})

	it('joins runs that lie near each other', () => {
		expect(
			joined(
				[
					[20, 30],
					[0, 5],
					[6, 10],
					[2, 4]
				],
				1
			)
		).toEqual([
			[0, 10],
			[20, 30]
		])
		expect(joined([], 1)).toEqual([])
	})
})
