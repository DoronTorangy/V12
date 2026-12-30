import { type EngineContext, type StorageBuffer } from '@babylonjs/lite'
import { freeVertices } from '@v12-engine/render/testing'
import { expect, it } from 'vitest'

it('frees a geometry without having every draw bound again', () => {
	let freed = 0
	const engine = { _resourceEpoch: 7, _storageBuffers: new Set<unknown>() }
	const buffer = { _engine: engine, _buffer: { destroy: () => freed++ }, _destroyed: false }
	engine._storageBuffers.add(buffer)
	engine._storageBuffers.add({})
	freeVertices(engine as unknown as EngineContext, buffer as unknown as StorageBuffer)
	expect(freed).toBe(1)
	expect(buffer._destroyed).toBe(true)
	expect(engine._resourceEpoch).toBe(7)
	// (again is nothing)
	freeVertices(engine as unknown as EngineContext, buffer as unknown as StorageBuffer)
	expect(freed).toBe(1)
})
