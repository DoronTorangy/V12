/**
 * The debug views that draw the view's batches with pipelines of their own (`Renderer.debug`, the client's
 * `DebugView`): **3, the wireframe** (every triangle drawn as its three sides: Babylon's `forceWireframe`), and **4,
 * the overdraw** (how many times each pixel is drawn: every draw adds a step, red first, then green, then blue,
 * through the depth, nothing written to it: the client's `debugDraws.ts` overdraw).
 *
 * Each is the kind's own view shader in another pipeline, its vertex stage as it is (a unit's pose, a bush's sway),
 * its fragment stage returning the frame's `debugView` (shaders.ts: a kind that draws a debug view calls it first).
 * The wireframe draws `line-list` over a geometry's sides: its indices taken two by two, side by side, made from its
 * triangles' on the card once it is first drawn so (`lineIndices`: a compute pass, the triangles' indices never on
 * the processor), made again as they are written. The overdraw blends what each draw returns onto what is there
 * (one and one), its depth `always`. A kind that draws no debug view (the sky's) is left out of the overdraw and
 * drawn as it is in the wireframe; a side view and the streams are drawn as they are
 */
import { createStorageBuffer, disposeStorageBuffer, type EngineContext, type StorageBuffer } from '@babylonjs/lite'
import { deviceOf } from './textures'

/**
 * `Renderer.debug`: the wireframe
 *
 * @beta
 */
export const DEBUG_WIREFRAME = 3
/**
 * `Renderer.debug`: the overdraw
 *
 * @beta
 */
export const DEBUG_OVERDRAW = 4

/**
 * How a debug view draws the view's batches: as its sides (`lines`), each draw added (`count`), or as they are ('')
 *
 * @beta
 */
export type DebugDraw = 'lines' | 'count' | ''

/**
 * What `Renderer.debug` draws the view's batches as
 *
 * @beta
 */
export const debugDrawOf = (debug: number): DebugDraw => (debug === DEBUG_WIREFRAME ? 'lines' : debug === DEBUG_OVERDRAW ? 'count' : '')

/**
 * What a debug draw changes of a kind's view pipeline: the wireframe its topology, the overdraw its blend and depth
 *
 * @beta
 */
export function debugPipeline(draw: DebugDraw): { primitive?: GPUPrimitiveState; target?: { blend: GPUBlendState }; depth?: { depthWriteEnabled: boolean; depthCompare: GPUCompareFunction } } {
	if (draw === 'lines') return { primitive: { topology: 'line-list' } }
	if (draw === 'count')
		return {
			target: { blend: { color: { srcFactor: 'one', dstFactor: 'one', operation: 'add' }, alpha: { srcFactor: 'one', dstFactor: 'one', operation: 'add' } } },
			depth: { depthWriteEnabled: false, depthCompare: 'always' }
		}
	return {}
}

/** Triangles a workgroup of the sides' pass takes, and workgroups across before another row */
const GROUP = 64
const ACROSS = 32768
/** `GPUBufferUsage`'s, by value: the global is not in every page's types */
const UNIFORM = 0x40
const COPY_DST = 0x8

/** The sides of triangles from their indices: triangle t's a, b, c into the lines a b, b c, c a */
export const LINES_WGSL = /* wgsl */ `
@group(0) @binding(0) var<storage, read> triangles: array<u32>;
@group(0) @binding(1) var<storage, read_write> lines: array<u32>;
@group(0) @binding(2) var<uniform> count: vec4u;
@compute @workgroup_size(${GROUP}) fn sides(@builtin(global_invocation_id) id: vec3u) {
	let t = id.x + id.y * ${GROUP * ACROSS}u;
	if (t >= count.x) { return; }
	let a = triangles[t * 3u];
	let b = triangles[t * 3u + 1u];
	let c = triangles[t * 3u + 2u];
	lines[t * 6u] = a;
	lines[t * 6u + 1u] = b;
	lines[t * 6u + 2u] = b;
	lines[t * 6u + 3u] = c;
	lines[t * 6u + 4u] = c;
	lines[t * 6u + 5u] = a;
}
`

/**
 * The sides of a triangle list on the processor, as `LINES_WGSL` makes them on the card: for tests
 *
 * @beta
 */
export function sidesOf(triangles: Uint32Array): Uint32Array {
	const lines = new Uint32Array(Math.floor(triangles.length / 3) * 6)
	for (let t = 0; t < lines.length / 6; t++) {
		const [a, b, c] = [triangles[t * 3], triangles[t * 3 + 1], triangles[t * 3 + 2]]
		lines.set([a, b, b, c, c, a], t * 6)
	}
	return lines
}

/** What the wireframe draws geometries' sides with: their sides' indices, made on the card */
export interface LineIndices {
	/** A geometry's sides (twice its indices), made the first time */
	of(geometry: { indices: StorageBuffer; indexCount: number }): StorageBuffer
	/** Made again from its indices, where they were made: after its indices were written */
	again(geometry: { indices: StorageBuffer; indexCount: number }): void
	/** Freed with its geometry */
	forget(geometry: { indices: StorageBuffer }): void
}

/** The geometries' sides for the wireframe, each made once it is asked for (`raw`: a buffer of Lite's on the card) */
export function lineIndices(engine: EngineContext, raw: (buffer: StorageBuffer) => GPUBuffer): LineIndices {
	const made = new WeakMap<object, StorageBuffer>()
	let pipeline: GPUComputePipeline | undefined
	const run = (geometry: { indices: StorageBuffer; indexCount: number }, lines: StorageBuffer): void => {
		const device = deviceOf(engine)
		pipeline ??= device.createComputePipeline({ label: 'wireframe sides', layout: 'auto', compute: { module: device.createShaderModule({ label: 'wireframe sides', code: LINES_WGSL }), entryPoint: 'sides' } })
		const triangles = Math.floor(geometry.indexCount / 3)
		if (!triangles) return
		const count = device.createBuffer({ label: 'wireframe sides count', size: 16, usage: UNIFORM | COPY_DST })
		device.queue.writeBuffer(count, 0, new Uint32Array([triangles, 0, 0, 0]))
		const group = device.createBindGroup({
			layout: pipeline.getBindGroupLayout(0),
			entries: [
				{ binding: 0, resource: { buffer: raw(geometry.indices) } },
				{ binding: 1, resource: { buffer: raw(lines) } },
				{ binding: 2, resource: { buffer: count } }
			]
		})
		const encoder = device.createCommandEncoder({ label: 'wireframe sides' })
		const pass = encoder.beginComputePass()
		pass.setPipeline(pipeline)
		pass.setBindGroup(0, group)
		const groups = Math.ceil(triangles / GROUP)
		pass.dispatchWorkgroups(Math.min(groups, ACROSS), Math.ceil(groups / ACROSS))
		pass.end()
		device.queue.submit([encoder.finish()])
		count.destroy()
	}
	return {
		of(geometry) {
			let lines = made.get(geometry)
			if (!lines) {
				lines = createStorageBuffer(engine, Math.max(4, geometry.indexCount * 8), { label: 'wireframe sides', index: true, writable: true })
				made.set(geometry, lines)
				run(geometry, lines)
			}
			return lines
		},
		again(geometry) {
			const lines = made.get(geometry)
			if (lines) run(geometry, lines)
		},
		forget(geometry) {
			const lines = made.get(geometry)
			if (!lines) return
			made.delete(geometry)
			disposeStorageBuffer(lines)
		}
	}
}
