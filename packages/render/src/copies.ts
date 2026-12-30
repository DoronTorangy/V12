import { disposeStorageBuffer, type EngineContext, type StorageBuffer } from '@babylonjs/lite'

/**
 * Frees a buffer that draws read as vertices, copies or indices, and that no binding set holds.
 *
 * Lite counts what is freed of an engine, and makes every bind group of every draw again once the count has moved: right
 * for a texture or a uniform buffer, which a bind group may hold, and a hitch for nothing where a geometry goes. A few
 * hundred draws were bound again in each frame in which something broken was cleared away; a town that falls clears away
 * something in most of them. The buffers of `createStorageBuffer(…, { vertex: true })` are set on the pass, never bound,
 * so the count is put back.
 *
 * @beta
 */
export function freeVertices(engine: EngineContext, buffer: StorageBuffer): void {
	const counted = engine as unknown as { _resourceEpoch?: number }
	const before = counted._resourceEpoch
	disposeStorageBuffer(buffer)
	if (before !== undefined) counted._resourceEpoch = before
	else delete counted._resourceEpoch
}
