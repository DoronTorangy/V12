/**
 * What the tests of the units on the renderer (`lite/units`) stand them on: the shared art's files read from the
 * disk, and a renderer that keeps what it is handed and draws nothing
 */
import { lookTo, multiply, perspective, type Renderer, sidePlanes } from '@v12-engine/render'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

/** A file of the shared art, by its path under `assets/groups` */
export const art = (path: string): ArrayBuffer => {
	const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path}`, import.meta.url)))
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}

/** A model's file by its path in `models/` (`characters/knight.glb`): the group it is of is its first folder */
export const model = (src: string): ArrayBuffer => art(`${src.slice(0, src.indexOf('/'))}/models/${src}`)

/** A batch as the renderer that draws nothing keeps it */
export interface KeptBatch {
	material: { flags: string; kind: { name: string }; resources?: Record<string, unknown> }
	matrices: Float32Array
	extra?: Float32Array
	count: number
	options: Record<string, unknown>
	gone: boolean
	/** What the layers keep of it: its matrices of the frame before (what moves), the copies marked for an outline by their place, its glow, the frames its pose was said changed in */
	previous?: Float32Array
	outlined: Map<number, { style: unknown; thing: number }>
	glow?: readonly number[]
	animated: number
}

/**
 * A renderer that keeps what it is handed and draws nothing: its batches with how many copies each was last told,
 * the camera the units read, and the files of models fetched from the disk (`fetch`, `createImageBitmap` and
 * `ImageData` stood in for while the tests run)
 */
export function keptRenderer(): {
	renderer: Renderer
	batches: KeptBatch[]
	/** The pictures made on it (`Renderer.picture`), and whether each was freed */
	pictures: { gone: boolean }[]
	copies(filter?: (batch: KeptBatch) => boolean): number
} {
	const batches: KeptBatch[] = []
	const pictures: { gone: boolean }[] = []
	const globals = globalThis as Record<string, unknown>
	globals.fetch = async (url: string) => ({ ok: true, status: 200, arrayBuffer: async () => model(url) })
	globals.createImageBitmap ??= async () => ({ width: 1, height: 1, close() {} })
	globals.ImageData ??= class {
		constructor(
			readonly data: Uint8ClampedArray,
			readonly width: number,
			readonly height: number
		) {}
	}
	// the view's four sides as the renderer says them (`viewPlanes`), here of the camera as it is when they are read
	const planes = new Float32Array(16)
	const view = new Float32Array(16)
	const projection = new Float32Array(16)
	const both = new Float32Array(16)
	const placed = { position: [24, 30, 4], target: [24, 0, 24] }
	const look = (): void => {
		const { position, target } = placed
		lookTo(position as [number, number, number], target.map((value, axis) => value - position[axis]) as [number, number, number], [0, 1, 0], view)
		perspective(0.8, 1.5, 0.1, 500, projection)
		multiply(view, projection, both)
		sidePlanes(both, planes)
	}
	look()
	const renderer = {
		// (a test puts the camera elsewhere by giving it another place or another aim)
		camera: {
			get position() {
				return placed.position
			},
			set position(position: number[]) {
				placed.position = position
				look()
			},
			get target() {
				return placed.target
			},
			set target(target: number[]) {
				placed.target = target
				look()
			},
			fov: 0.8,
			near: 0.1,
			far: 500
		},
		viewPlanes: planes,
		prepare: async () => {},
		samplers: { picture: {}, map: {} },
		sampler: () => ({}),
		geometry: () => ({ bounds() {}, dispose() {} }),
		kindMaterial: (kind: { name: string; copyFloats(flags: string): number }, options: { flags?: string; resources?: Record<string, unknown> }) => ({ kind, flags: options.flags ?? '', resources: options.resources }),
		batch(_geometry: unknown, material: KeptBatch['material'], matrices: Float32Array, count: number, options: Record<string, unknown> = {}) {
			const kept: KeptBatch = {
				material,
				matrices,
				extra: options.extra as Float32Array | undefined,
				count,
				options,
				gone: false,
				previous: options.moving && options.velocity !== false && options.seen !== false ? new Float32Array(matrices.length) : undefined,
				outlined: new Map(),
				animated: 0
			}
			batches.push(kept)
			return {
				touch: (now: number) => (kept.count = now),
				touchExtra() {},
				animated: () => kept.animated++,
				previous: kept.previous,
				outline: (copy: number, style: unknown, thing = 0) => (style ? kept.outlined.set(copy, { style, thing }) : kept.outlined.delete(copy)),
				glow: (colour: readonly number[] | undefined) => (kept.glow = colour),
				dispose: () => (kept.gone = true)
			}
		},
		texture: async () => ({ resource: {}, write() {}, dispose() {} }),
		// a Picture as the renderer's has it, freed by its own dispose (the units' models free theirs as they go)
		picture: async () => {
			const kept = { gone: false }
			pictures.push(kept)
			return { resource: {}, view: {}, sampler: {}, dispose: () => (kept.gone = true) }
		},
		uniforms: (data: Float32Array) => ({ resource: {}, data, write() {}, dispose() {} })
	}
	return {
		renderer: renderer as unknown as Renderer,
		batches,
		pictures,
		copies: (filter = () => true) => batches.filter((batch) => !batch.gone && filter(batch)).reduce((sum, batch) => sum + batch.count, 0)
	}
}
