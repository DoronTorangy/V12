/**
 * Pictures of models baked on the card (the client's `ImpostorBaker` without a scene of Babylon's): a model drawn
 * from 16 directions around, looking down as an RTS camera does, and once from above, into an atlas of its colours
 * unlit (5 by 4 views of 256), with two atlases a quarter the size of how its surface takes light from each side:
 * three suns along x, y and z, each with the model's own shadow, in red, green and blue: from the plus side (`up`)
 * and from the minus side (`down`). A card shows two views of it lit by the scene's lights (`shaders.ts`, IMPOSTOR).
 *
 * The passes are the baker's own, straight on the card under the renderer (`Renderer.card`): nothing is read back,
 * so a picture is there the frame after it is asked for (the client's bake reads 51 views back and keeps the result
 * between visits; here there is nothing to keep).
 *
 * What differs from the client's atlases: the atlases of light are drawn at their own size with four samples a
 * pixel and hold their light times their cover (the client halves the big ones twice, by cover, on the page's
 * thread); a row of the atlas is a row of the view from the top (the client's read back are bottom first), which
 * the card's own corners answer.
 */
import { type DataTexture, type Geometry, lookTo, multiply, orthographic, type Picture, type Renderer } from '@v12-engine/render'
import { IMPOSTOR_AROUND, IMPOSTOR_COLUMNS, IMPOSTOR_ROWS } from './shaders'

/** A view's side in the atlas of colours, in pixels */
export const IMPOSTOR_VIEW = 256
const VIEWS = IMPOSTOR_AROUND + 1
const WIDTH = IMPOSTOR_VIEW * IMPOSTOR_COLUMNS
const HEIGHT = IMPOSTOR_VIEW * IMPOSTOR_ROWS
/** How many times smaller on a side the atlases of light are: light changes slowly across a picture */
const LIGHT_SMALLER = 4
/** How far above the horizon the views around are taken from */
export const IMPOSTOR_ELEVATION = (50 * Math.PI) / 180
/** The side of a sun's shadow of the model while its light is baked */
const BAKE_SHADOWS = 1024

/** A part of a model as the baker draws it */
export interface BakedPiece {
	geometry: Geometry
	/** Its picture; none for one in plain colours, which are in its vertices (`colour`) */
	picture?: Picture
	/** Its own colour with what it glows with, as a white light shows it; a: the alpha under which a pixel is left out */
	colour: readonly [number, number, number, number]
	twoSided: boolean
}

export interface BakedImpostor {
	atlas: DataTexture
	up: DataTexture
	down: DataTexture
	/** How big the card is: the model's sphere across, in its own units */
	size: number
	/** The card's middle above the model's foot */
	middle: number
	dispose(): void
}

const SOURCE = (plain: boolean, pass: 'colour' | 'depth' | 'light'): string => /* wgsl */ `
struct View { viewProjection: mat4x4f }
struct Piece { colour: vec4f, sides: vec4f }
@group(0) @binding(0) var<uniform> view: View;
@group(1) @binding(0) var<uniform> piece: Piece;
@group(1) @binding(1) var picture: texture_2d<f32>;
@group(1) @binding(2) var pictureSampler: sampler;
${
	pass === 'light'
		? `struct Suns { matrices: array<mat4x4f, 3>, side: vec4f }
@group(2) @binding(0) var<uniform> suns: Suns;
@group(2) @binding(1) var shadowX: texture_depth_2d;
@group(2) @binding(2) var shadowY: texture_depth_2d;
@group(2) @binding(3) var shadowZ: texture_depth_2d;
@group(2) @binding(4) var shadowSampler: sampler_comparison;
fn sunReaches(map: texture_depth_2d, matrix: mat4x4f, at: vec3f) -> f32 {
	let place = matrix * vec4f(at, 1.0);
	return textureSampleCompareLevel(map, shadowSampler, vec2f(place.x * 0.5 + 0.5, 0.5 - place.y * 0.5), place.z - 0.004);
}`
		: ''
}
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	${plain ? '@location(2) colour: vec3f,' : '@location(2) uv: vec2f,'}
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) normal: vec3f,
	@location(2) paint: vec3f,
}
@vertex fn vertexMain(in: In) -> Out {
	var out: Out;
	out.clip = view.viewProjection * vec4f(in.position, 1.0);
	out.at = in.position;
	out.normal = in.normal;
	out.paint = ${plain ? 'in.colour' : 'vec3f(in.uv, 0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out, @builtin(front_facing) front: bool) ${pass === 'depth' ? '' : '-> @location(0) vec4f '}{
	${plain ? 'let texel = vec4f(in.paint, 1.0);' : 'let texel = textureSample(picture, pictureSampler, in.paint.xy);'}
	if (texel.a < piece.colour.a) { discard; }
	${
		pass === 'colour'
			? 'return vec4f(clamp(piece.colour.rgb, vec3f(0.0), vec3f(1.0)) * texel.rgb, 1.0);'
			: pass === 'light'
				? `var normal = normalize(in.normal);
	if (piece.sides.x > 0.5 && !front) { normal = -normal; }
	// (a little off the surface, along its normal: its own shadow does not speckle it)
	let at = in.at + normal * suns.side.y;
	let reaches = vec3f(sunReaches(shadowX, suns.matrices[0], at), sunReaches(shadowY, suns.matrices[1], at), sunReaches(shadowZ, suns.matrices[2], at));
	return vec4f(max(normal * suns.side.x, vec3f(0.0)) * reaches, 1.0);`
				: ''
	}
}
`

/** Bakes the pictures of models, one at a time */
export class ImpostorBaker {
	private readonly device: GPUDevice
	private readonly layouts: GPUBindGroupLayout[]
	private readonly pipelines = new Map<string, GPURenderPipeline>()
	private readonly viewBuffers: GPUBuffer[]
	private readonly viewGroups: GPUBindGroup[]
	private readonly sunBuffers: GPUBuffer[]
	private readonly sunViewGroups: GPUBindGroup[]
	private readonly sideBuffers: GPUBuffer[]
	private readonly sideGroups: GPUBindGroup[]
	private readonly depth: GPUTextureView
	private readonly lightColour: GPUTextureView
	private readonly lightDepth: GPUTextureView
	private readonly shadows: GPUTextureView[]
	private readonly white: GPUTextureView
	private readonly sampler: GPUSampler
	private readonly owned: GPUTexture[] = []

	constructor(private readonly renderer: Renderer) {
		const device = (this.device = renderer.card.device)
		const VERTEX = 1
		const FRAGMENT = 2
		this.layouts = [
			device.createBindGroupLayout({ entries: [{ binding: 0, visibility: VERTEX, buffer: {} }] }),
			device.createBindGroupLayout({
				entries: [
					{ binding: 0, visibility: FRAGMENT, buffer: {} },
					{ binding: 1, visibility: FRAGMENT, texture: {} },
					{ binding: 2, visibility: FRAGMENT, sampler: {} }
				]
			}),
			device.createBindGroupLayout({
				entries: [
					{ binding: 0, visibility: FRAGMENT, buffer: {} },
					{ binding: 1, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
					{ binding: 2, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
					{ binding: 3, visibility: FRAGMENT, texture: { sampleType: 'depth' } },
					{ binding: 4, visibility: FRAGMENT, sampler: { type: 'comparison' } }
				]
			})
		]
		// (GPUBufferUsage and GPUTextureUsage by their numbers: UNIFORM | COPY_DST, RENDER_ATTACHMENT, TEXTURE_BINDING)
		const uniform = (floats: number) => device.createBuffer({ size: floats * 4, usage: 0x40 | 0x08 })
		const texture = (width: number, height: number, format: GPUTextureFormat, sampleCount = 1, sampled = false) => {
			const made = device.createTexture({ size: { width, height }, format, sampleCount, usage: 0x10 | (sampled ? 0x04 : 0) })
			this.owned.push(made)
			return made.createView()
		}
		this.viewBuffers = Array.from({ length: VIEWS }, () => uniform(16))
		this.viewGroups = this.viewBuffers.map((buffer) => device.createBindGroup({ layout: this.layouts[0], entries: [{ binding: 0, resource: { buffer } }] }))
		// the six suns: along x, y and z from the plus side, then from the minus side
		this.sunBuffers = Array.from({ length: 6 }, () => uniform(16))
		this.sunViewGroups = this.sunBuffers.map((buffer) => device.createBindGroup({ layout: this.layouts[0], entries: [{ binding: 0, resource: { buffer } }] }))
		this.depth = texture(WIDTH, HEIGHT, 'depth32float')
		this.lightColour = texture(WIDTH / LIGHT_SMALLER, HEIGHT / LIGHT_SMALLER, 'rgba8unorm', 4)
		this.lightDepth = texture(WIDTH / LIGHT_SMALLER, HEIGHT / LIGHT_SMALLER, 'depth32float', 4)
		this.shadows = Array.from({ length: 6 }, () => texture(BAKE_SHADOWS, BAKE_SHADOWS, 'depth32float', 1, true))
		const white = device.createTexture({ size: { width: 1, height: 1 }, format: 'rgba8unorm', usage: 0x04 | 0x02 })
		device.queue.writeTexture({ texture: white }, new Uint8Array([255, 255, 255, 255]), {}, { width: 1, height: 1 })
		this.owned.push(white)
		this.white = white.createView()
		this.sampler = device.createSampler({ minFilter: 'linear', magFilter: 'linear', mipmapFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' })
		const compare = device.createSampler({ compare: 'less-equal', minFilter: 'linear', magFilter: 'linear' })
		this.sideBuffers = [uniform(52), uniform(52)]
		this.sideGroups = this.sideBuffers.map((buffer, side) =>
			device.createBindGroup({
				layout: this.layouts[2],
				entries: [
					{ binding: 0, resource: { buffer } },
					{ binding: 1, resource: this.shadows[side * 3] },
					{ binding: 2, resource: this.shadows[side * 3 + 1] },
					{ binding: 3, resource: this.shadows[side * 3 + 2] },
					{ binding: 4, resource: compare }
				]
			})
		)
	}

	private pipeline(plain: boolean, pass: 'colour' | 'depth' | 'light'): GPURenderPipeline {
		const key = `${plain} ${pass}`
		let made = this.pipelines.get(key)
		if (!made) {
			const module = this.device.createShaderModule({ label: `impostor ${key}`, code: SOURCE(plain, pass) })
			made = this.device.createRenderPipeline({
				label: `impostor ${key}`,
				layout: this.device.createPipelineLayout({ bindGroupLayouts: pass === 'light' ? this.layouts : this.layouts.slice(0, 2) }),
				vertex: {
					module,
					entryPoint: 'vertexMain',
					buffers: [
						{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
						{ arrayStride: 12, attributes: [{ shaderLocation: 1, offset: 0, format: 'float32x3' }] },
						plain
							? { arrayStride: 12, attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x3' }] }
							: { arrayStride: 8, attributes: [{ shaderLocation: 2, offset: 0, format: 'float32x2' }] }
					]
				},
				fragment: { module, entryPoint: 'fragmentMain', targets: pass === 'depth' ? [] : [{ format: 'rgba8unorm' }] },
				// (both sides of everything: a picture is of the model whole; the faces wound as the renderer's are)
				primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: 'none' },
				depthStencil: { format: 'depth32float', depthWriteEnabled: true, depthCompare: 'less-equal' },
				multisample: { count: pass === 'light' ? 4 : 1 }
			})
			this.pipelines.set(key, made)
		}
		return made
	}

	/** The picture of a model of these pieces, in the box `min` to `max` */
	bake(pieces: readonly BakedPiece[], min: readonly number[], max: readonly number[], label: string): Promise<BakedImpostor> {
		return this.bakeNow(pieces, min, max, label)
	}

	private async bakeNow(pieces: readonly BakedPiece[], min: readonly number[], max: readonly number[], label: string): Promise<BakedImpostor> {
		const { device, renderer } = this
		const middle = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2]
		const radius = Math.max(Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2, 0.01)
		const [atlas, up, down] = await Promise.all([
			renderer.texture({ label: `impostor ${label}`, width: WIDTH, height: HEIGHT, format: 'rgba8unorm', mips: true }),
			renderer.texture({ label: `impostor up ${label}`, width: WIDTH / LIGHT_SMALLER, height: HEIGHT / LIGHT_SMALLER, format: 'rgba8unorm', mips: true }),
			renderer.texture({ label: `impostor down ${label}`, width: WIDTH / LIGHT_SMALLER, height: HEIGHT / LIGHT_SMALLER, format: 'rgba8unorm', mips: true })
		])
		const view = new Float32Array(16)
		const projection = new Float32Array(16)
		const matrix = new Float32Array(16)
		orthographic(-radius, radius, -radius, radius, 0.01, radius * 6, projection)
		const looking = (eye: number[], up: number[]): Float32Array<ArrayBuffer> => {
			lookTo(eye, [middle[0] - eye[0], middle[1] - eye[1], middle[2] - eye[2]], up, view)
			return multiply(view, projection, matrix).slice() as Float32Array<ArrayBuffer>
		}
		for (let at = 0; at < VIEWS; at++) {
			const around = (at * Math.PI * 2) / IMPOSTOR_AROUND
			const above = at === IMPOSTOR_AROUND ? Math.PI / 2 - 0.001 : IMPOSTOR_ELEVATION
			const eye = [
				middle[0] + Math.sin(around) * Math.cos(above) * radius * 3,
				middle[1] + Math.sin(above) * radius * 3,
				middle[2] + Math.cos(around) * Math.cos(above) * radius * 3
			]
			device.queue.writeBuffer(this.viewBuffers[at], 0, looking(eye, [0, 1, 0]))
		}
		const texel = (radius * 2) / BAKE_SHADOWS
		for (let side = 0; side < 2; side++) {
			const sign = side === 0 ? 1 : -1
			const data = new Float32Array(52)
			for (let axis = 0; axis < 3; axis++) {
				const eye = [middle[0], middle[1], middle[2]]
				eye[axis] += sign * radius * 3
				const sun = looking(eye, axis === 1 ? [1, 0, 0] : [0, 1, 0])
				device.queue.writeBuffer(this.sunBuffers[side * 3 + axis], 0, sun)
				data.set(sun, axis * 16)
			}
			data.set([sign, texel * 2, 0, 0], 48)
			device.queue.writeBuffer(this.sideBuffers[side], 0, data)
		}
		// what each piece binds: its colour and its picture
		const made = pieces.map((piece) => {
			const buffer = device.createBuffer({ size: 32, usage: 0x40 | 0x08 })
			device.queue.writeBuffer(buffer, 0, new Float32Array([...piece.colour, piece.twoSided ? 1 : 0, 0, 0, 0]))
			const group = device.createBindGroup({
				layout: this.layouts[1],
				entries: [
					{ binding: 0, resource: { buffer } },
					{ binding: 1, resource: piece.picture ? renderer.card.view(piece.picture) : this.white },
					{ binding: 2, resource: this.sampler }
				]
			})
			return { piece, buffer, group, buffers: renderer.card.buffers(piece.geometry) }
		})
		const drawAll = (pass: GPURenderPassEncoder, kind: 'colour' | 'depth' | 'light') => {
			for (const { piece, group, buffers } of made) {
				const plain = !piece.picture
				pass.setPipeline(this.pipeline(plain, kind))
				pass.setBindGroup(1, group)
				pass.setVertexBuffer(0, buffers.positions)
				pass.setVertexBuffer(1, buffers.streams.get('normal')!)
				pass.setVertexBuffer(2, buffers.streams.get(plain ? 'colour' : 'uv')!)
				pass.setIndexBuffer(buffers.indices, 'uint32')
				pass.drawIndexed(piece.geometry.indexCount)
			}
		}
		const everyView = (pass: GPURenderPassEncoder, kind: 'colour' | 'light', side: number) => {
			for (let at = 0; at < VIEWS; at++) {
				pass.setViewport((at % IMPOSTOR_COLUMNS) * side, Math.floor(at / IMPOSTOR_COLUMNS) * side, side, side, 0, 1)
				pass.setScissorRect((at % IMPOSTOR_COLUMNS) * side, Math.floor(at / IMPOSTOR_COLUMNS) * side, side, side)
				pass.setBindGroup(0, this.viewGroups[at])
				drawAll(pass, kind)
			}
			pass.end()
		}
		const encoder = device.createCommandEncoder({ label: `impostor ${label}` })
		const first = (of: DataTexture) => renderer.card.texture(of).createView({ baseMipLevel: 0, mipLevelCount: 1 })
		const depthOf = (target: GPUTextureView): GPURenderPassDepthStencilAttachment => ({ view: target, depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'discard' })
		everyView(
			encoder.beginRenderPass({
				colorAttachments: [{ view: first(atlas), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }],
				depthStencilAttachment: depthOf(this.depth)
			}),
			'colour',
			IMPOSTOR_VIEW
		)
		for (let sun = 0; sun < 6; sun++) {
			const pass = encoder.beginRenderPass({
				colorAttachments: [],
				depthStencilAttachment: { view: this.shadows[sun], depthClearValue: 1, depthLoadOp: 'clear', depthStoreOp: 'store' }
			})
			pass.setBindGroup(0, this.sunViewGroups[sun])
			drawAll(pass, 'depth')
			pass.end()
		}
		for (let side = 0; side < 2; side++) {
			const pass = encoder.beginRenderPass({
				colorAttachments: [
					{ view: this.lightColour, resolveTarget: first(side === 0 ? up : down), clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'discard' }
				],
				depthStencilAttachment: depthOf(this.lightDepth)
			})
			pass.setBindGroup(2, this.sideGroups[side])
			everyView(pass, 'light', IMPOSTOR_VIEW / LIGHT_SMALLER)
		}
		device.queue.submit([encoder.finish()])
		for (const each of made) each.buffer.destroy()
		atlas.mips()
		up.mips()
		down.mips()
		return {
			atlas,
			up,
			down,
			size: radius * 2,
			middle: middle[1] - min[1],
			dispose() {
				atlas.dispose()
				up.dispose()
				down.dispose()
			}
		}
	}

	dispose(): void {
		for (const texture of this.owned) texture.destroy()
		for (const buffer of [...this.viewBuffers, ...this.sunBuffers, ...this.sideBuffers]) buffer.destroy()
	}
}
