/**
 * Textures made of data the game writes: a map of bytes a cell (the fog of war, the ground's tiles), a table, an
 * array of pictures a layer each (the ground's), a field of floats. Written whole or a rectangle at a time; an
 * array's or a picture's mips made on the card.
 *
 * Lite makes pictures from files and from RGBA pixels; it has no texture of one channel, none written a rectangle at
 * a time into a layer with mips of our making, so these are made on the device itself (`engine._device`, the one
 * place the renderer reaches under Lite) and handed to Lite's binding sets as its own `Texture2D` records.
 */
import {
	createComputeTextureResource,
	createComputeTextureViewResource,
	type ComputeTextureResource,
	type EngineContext,
	invalidateComputeTextureResource,
	type Texture2D
} from '@babylonjs/lite'

/**
 * What a texel of a data texture is: a byte, four bytes, a float or four floats
 *
 * @beta
 */
export type DataFormat = 'r8unorm' | 'rgba8unorm' | 'r32float' | 'rgba32float'

/**
 * How a data texture is made (`Renderer.texture`): its size, its texels, its layers or depth, its mips
 *
 * @beta
 */
export interface DataTextureOptions {
	/** Its width in texels */
	width: number
	/** Its height in texels */
	height: number
	/** What a texel of it is */
	format: DataFormat
	/** An array of this many layers (`texture_2d_array` in a shader), where given */
	layers?: number
	/** A volume this many texels deep (`texture_3d` in a shader), where given: `rgba8unorm`, no mips; a slice of it is
	 * written as a layer is (`DataRegion.layer`, and `slices` for more than one at once) */
	depth?: number
	/** Whether a pass of the caller's own draws into it (`Renderer.card`): a picture made on the card and read after */
	target?: boolean
	/** Whether it has mips, made by `mips()` after its first level is written (`rgba8unorm` only) */
	mips?: boolean
	/** What the card calls it, in its errors and captures */
	label?: string
}

/**
 * A rectangle of a level of a layer: the whole of level 0 of layer 0 where left out
 *
 * @beta
 */
export interface DataRegion {
	/** Its left, in texels of the level (0) */
	x?: number
	/** Its top, in texels of the level (0) */
	y?: number
	/** Its width in texels: the level's where left out */
	width?: number
	/** Its height in texels: the level's where left out */
	height?: number
	/** The layer written, or a volume's first slice (0) */
	layer?: number
	/** The level written (0) */
	mip?: number
	/** Of a volume: how many slices from `layer` on `data` holds, one after the other (1 where left out) */
	slices?: number
}

/**
 * A texture of data the game writes, whole or a rectangle at a time, for a kind's bindings
 *
 * @beta
 */
export interface DataTexture {
	/** Its width in texels, as last made */
	readonly width: number
	/** Its height in texels, as last made */
	readonly height: number
	/** How many layers it has (1 where it is no array) */
	readonly layers: number
	/** What a texel of it is */
	readonly format: DataFormat
	/** What a binding set takes for it */
	readonly resource: ComputeTextureResource
	/** @internal The texture itself on the card */
	readonly texture: GPUTexture
	/** Writes a rectangle's texels, row after row, from `data` (whose rows are the rectangle's width) */
	write(data: Uint8Array | Float32Array, region?: DataRegion): void
	/** Makes every mip of a layer (of all, where none is named) from its first level */
	mips(layer?: number): void
	/** Made again at another size, its texels undefined until written: the same object and the same `resource`, which
	 * every binding set that holds it follows by itself (Lite sees the card's texture changed under it) */
	resize(width: number, height: number): void
	/** Frees its texture on the card */
	dispose(): void
}

/** `GPUTextureUsage`'s flags by their numbers: the name is not in every program that reads this file (a package that
 * takes the renderer by its source has the DOM's types of WebGPU, which leave it out) */
const COPY_DST = 0x02
const TEXTURE_BINDING = 0x04
const RENDER_ATTACHMENT = 0x10

const BYTES: Record<DataFormat, number> = { r8unorm: 1, rgba8unorm: 4, r32float: 4, rgba32float: 16 }

/** The device under a Lite engine */
export const deviceOf = (engine: EngineContext): GPUDevice => (engine as unknown as { _device: GPUDevice })._device

const MIP_SOURCE = /* wgsl */ `
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var sourceSampler: sampler;
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> Out {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	var out: Out;
	out.clip = vec4f(at * 2.0 - 1.0, 0.0, 1.0);
	out.uv = vec2f(at.x, 1.0 - at.y);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return textureSampleLevel(source, sourceSampler, in.uv, 0.0);
}
`
const mipPipelines = new WeakMap<GPUDevice, { pipeline: GPURenderPipeline; sampler: GPUSampler }>()
function mipPipeline(device: GPUDevice) {
	let made = mipPipelines.get(device)
	if (!made) {
		const module = device.createShaderModule({ label: 'mips', code: MIP_SOURCE })
		made = {
			pipeline: device.createRenderPipeline({
				label: 'mips',
				layout: 'auto',
				vertex: { module, entryPoint: 'vertexMain' },
				fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: 'rgba8unorm' }] }
			}),
			sampler: device.createSampler({ minFilter: 'linear', magFilter: 'linear' })
		}
		mipPipelines.set(device, made)
	}
	return made
}

export async function createDataTexture(engine: EngineContext, options: DataTextureOptions): Promise<DataTexture> {
	const device = deviceOf(engine)
	const { width, height, format } = options
	const layers = options.layers ?? 1
	const volume = options.depth !== undefined
	if (volume && (format !== 'rgba8unorm' || options.mips || options.layers !== undefined)) throw new Error('A volume is rgba8unorm, with no mips and no layers')
	if (options.mips && Math.max(width, height) > 1 && format !== 'rgba8unorm') throw new Error(`Mips are made for rgba8unorm textures, not ${format}`)
	const levelsOf = (across: number, down: number): number => (options.mips ? Math.floor(Math.log2(Math.max(across, down))) + 1 : 1)
	const made = (across: number, down: number): GPUTexture =>
		device.createTexture({
			label: options.label,
			size: { width: across, height: down, depthOrArrayLayers: volume ? options.depth! : layers },
			...(volume && { dimension: '3d' as const }),
			format,
			mipLevelCount: levelsOf(across, down),
			usage: TEXTURE_BINDING | COPY_DST | (levelsOf(across, down) > 1 || options.target ? RENDER_ATTACHMENT : 0)
		})
	let texture = made(width, height)
	const array = options.layers !== undefined
	const viewOf = (of: GPUTexture): GPUTextureView => of.createView({ dimension: volume ? '3d' : array ? '2d-array' : '2d' })
	const record = {
		texture,
		view: viewOf(texture),
		sampler: device.createSampler({}),
		width,
		height,
		invertY: false,
		...(array && { layers })
	} as unknown as Texture2D
	const sampleType = format === 'r32float' || format === 'rgba32float' ? ('unfilterable-float' as const) : ('float' as const)
	const resource = volume
		? await createComputeTextureViewResource(engine, record, { viewDimension: '3d', sampleType })
		: array
			? await createComputeTextureViewResource(engine, record, { viewDimension: '2d-array', sampleType })
			: await createComputeTextureResource(engine, record, { sampleType })
	const texel = BYTES[format]
	let across = width
	let down = height
	let levels = levelsOf(width, height)
	return {
		get width() {
			return across
		},
		get height() {
			return down
		},
		layers,
		format,
		resource,
		get texture() {
			return texture
		},
		write(data, region = {}) {
			const mip = region.mip ?? 0
			const w = region.width ?? Math.max(1, across >> mip)
			const h = region.height ?? Math.max(1, down >> mip)
			device.queue.writeTexture(
				{ texture, mipLevel: mip, origin: { x: region.x ?? 0, y: region.y ?? 0, z: region.layer ?? 0 } },
				data as Uint8Array<ArrayBuffer> | Float32Array<ArrayBuffer>,
				{ bytesPerRow: w * texel, rowsPerImage: h },
				{ width: w, height: h, depthOrArrayLayers: region.slices ?? 1 }
			)
		},
		mips(layer) {
			if (levels < 2) return
			const { pipeline, sampler } = mipPipeline(device)
			const encoder = device.createCommandEncoder({ label: 'mips' })
			for (let at = layer ?? 0; at < (layer === undefined ? layers : layer + 1); at++)
				for (let level = 1; level < levels; level++) {
					const from = texture.createView({ dimension: '2d', baseArrayLayer: at, arrayLayerCount: 1, baseMipLevel: level - 1, mipLevelCount: 1 })
					const to = texture.createView({ dimension: '2d', baseArrayLayer: at, arrayLayerCount: 1, baseMipLevel: level, mipLevelCount: 1 })
					const pass = encoder.beginRenderPass({ colorAttachments: [{ view: to, loadOp: 'clear', storeOp: 'store' }] })
					pass.setPipeline(pipeline)
					pass.setBindGroup(
						0,
						device.createBindGroup({
							layout: pipeline.getBindGroupLayout(0),
							entries: [
								{ binding: 0, resource: from },
								{ binding: 1, resource: sampler }
							]
						})
					)
					pass.draw(3)
					pass.end()
				}
			device.queue.submit([encoder.finish()])
		},
		resize(nextWidth, nextHeight) {
			const w = Math.max(1, Math.floor(nextWidth))
			const h = Math.max(1, Math.floor(nextHeight))
			if (w === across && h === down) return
			const old = texture
			texture = made(w, h)
			across = w
			down = h
			levels = levelsOf(w, h)
			// (the record Lite was handed is the same one: its texture and view changed, the resource told so; the old
			// texture is gone once the card is done with what was sent before)
			Object.assign(record, { texture, view: viewOf(texture), width: w, height: h })
			invalidateComputeTextureResource(resource)
			old.destroy()
		},
		dispose() {
			texture.destroy()
		}
	}
}
