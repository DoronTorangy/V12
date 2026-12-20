/**
 * Clouds that are somewhere (`MapCloudLayer`), drawn: the client's `CloudLayerView` and `CloudVolumeView`
 * (`client/cloudLayer.ts`, `client/cloudVolume.ts`) on the renderer. Their shadows on the world are the frame's
 * (`worldCloud` in the renderer's `FRAME`, set by `LiteEnvironment`), which also writes their picture and their
 * patches into the renderer's `cloudPicture` and `cloudMask` and says how far they drifted (`world.clouds`); this
 * draws the clouds themselves, from those same three.
 *
 * **Flat**: a plane the map's size at the layer's height, its picture where the shadows sample it, in the layer's
 * colour, as much as its opacity says, fading out as the camera comes down to it (nothing is drawn under that). The
 * scene's fog over it; no mist, no shadow of its own, no fog of war. Among the blended after the water and the falls.
 *
 * **A volume** (`volumetric`, at high effects): a box over the map between the layer's height and its thickness
 * above. Each frame the view's rays are marched through a noise that tiles in three directions (`cloudNoise`, one
 * texture) into a target at half the canvas's size, by a pass of our own on the card before the frame's (the
 * client's render target before its scene's); then the box's far sides are drawn in the view over the scene with
 * what the target has at each pixel, where nothing on the map hides them. The march is the client's WGSL with its
 * constants: at most 24 steps a ray and a read towards the sun at each, which is its whole cost.
 *
 * What differs from the client's: the march's rays are the camera's without the temporal blend's jitter (a part of
 * a pixel of a target a half as wide); the march is one triangle over the target and not the box's far sides (a ray
 * that misses the box writes nothing, as there).
 */
import type { MapEnvironment, MapRegion, Vec2 } from '@v12-engine/engine'
import { smoothstep } from '@v12-engine/engine'
import {
	type Batch,
	type Binding,
	type DataTexture,
	FRAME,
	type Geometry,
	type Material,
	type MaterialKind,
	type Renderer,
	type Stream,
	textureBinding,
	type Uniforms,
	uniformBinding
} from '@v12-engine/render'
import type { MapCloudLayer } from '#client/client/maps/looks'
import type { WindNow } from '#client/client/wind'
import { type ViewCamera, viewProjectionToRef } from '../camera'
import { mat4, type Rgb } from '../maths'
import { BIG, CLOUD_VOLUME, cloudEdge, cloudNoise, EXTINCTION, FINE, NOISE_SIZE, SCALE, STEP_CELLS, STEPS, SUN_REACH, SUN_SHADE, TAPER } from './cloudNoise'

/** The layer's defaults (the client's `CLOUD_LAYER`) */
const LAYER = { height: 20, scale: 24, cover: 0.5, opacity: 0.6 }
/** How many clouds across one picture of them goes, before it repeats */
const ACROSS = 4
/** How far above the layer the camera starts to see it, and is under it no more: it fades in between */
const FADE = [4, 14] as const
/** Where the clouds stand among what blends: after the water (0) and the waterfalls (1, 2), before the marks on the ground */
export const CLOUD_ORDER = 3

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1)
/** A number as a shader writes a float: with its point, whole or not */
const f = (x: number) => x.toFixed(2)

// ---- the flat layer

const PLANE_BINDINGS: readonly Binding[] = [uniformBinding('layer', 0)]

/** The plane's WGSL: the layer's colour by its picture's alpha where the shadows sample it, inside its patches */
const planeSource = /* wgsl */ `
${FRAME}
struct Layer {
	// its colour, and how much of it shows now
	colour: vec4f,
}
@group(1) @binding(0) var<uniform> layer: Layer;
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
}
@vertex fn vertexMain(@location(0) position: vec3f, @location(1) world0: vec4f, @location(2) world1: vec4f, @location(3) world2: vec4f, @location(4) world3: vec4f) -> Out {
	let at = mat4x4f(world0, world1, world2, world3) * vec4f(position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let place = in.world.xz;
	var alpha = textureSample(cloudPicture, repeatSampler, (place - world.cloud.xy) / world.cloud.z).a * layer.colour.a;
	if (world.cloudMap.x > 0.5) { alpha *= textureSampleLevel(cloudMask, mapSampler, place / world.fog.xy, 0.0).a; }
	let share = worldHazeShare(distance(in.world, frame.eye.xyz));
	return vec4f(worldSpace(worldHaze(layer.colour.rgb, share)), alpha);
}
`

/** The flat layer's kind of material */
export const CLOUD_PLANE: MaterialKind = {
	name: 'cloud layer',
	streams: [],
	copyFloats: () => 0,
	view: () => planeSource,
	cascade: () => undefined
}

// ---- the volume

/** The march's uniforms, in floats: a matrix and seven vectors */
const MARCH_FLOATS = 16 + 7 * 4
const MARCH_AT = { inverse: 0, eye: 16, box: 20, move: 24, sun: 28, lit: 32, shade: 36, size: 40 } as const

/**
 * The march (the client's `CloudVolumePlugin`, its WGSL as it is): from where the ray enters the box to where it
 * leaves, a step every `STEP_CELLS` (`STEPS` at most), at each the density of the noise there (its shape and
 * detail, tapering to the top, inside the patches), the shade of the cloud between it and the sun (one read), and
 * what is left to see through. Writes the colour by its alpha
 */
export const marchSource = /* wgsl */ `
struct March {
	// what turns a place of the screen back into the world
	inverse: mat4x4f,
	// where the camera stands; w: 1 for a view without perspective
	eye: vec4f,
	// the box: its base, its thickness, the map's width and depth
	box: vec4f,
	// how far the clouds drifted (x, z), a tile of noise in cells, where cloud begins
	drift: vec4f,
	// towards the sun, and how thick the clouds are
	sun: vec4f,
	// lit by the sun; w: 1 inside the map's patches only
	lit: vec4f,
	// in the shade; w: a cloud's size
	shade: vec4f,
	// the target's width and height
	size: vec4f,
}
@group(0) @binding(0) var<uniform> march: March;
@group(0) @binding(1) var cloudVolumeNoise: texture_3d<f32>;
@group(0) @binding(2) var cloudVolumeNoiseSampler: sampler;
@group(0) @binding(3) var cloudVolumeMask: texture_2d<f32>;
@group(0) @binding(4) var cloudVolumeMaskSampler: sampler;
fn cloudVolumeAt(p: vec3f) -> f32 {
	let at = vec3f((p.x - march.drift.x) / march.drift.z, (p.y - march.box.x) / march.shade.w, (p.z - march.drift.y) / march.drift.z);
	let n = textureSampleLevel(cloudVolumeNoise, cloudVolumeNoiseSampler, at, 0.0).rg;
	let h = (p.y - march.box.x) / march.box.y;
	let profile = smoothstep(0.0, 0.12, h) * (1.0 - smoothstep(0.5, 1.0, h));
	var shape = n.r * ${f(BIG)} + n.g * ${f(FINE)} - (1.0 - profile) * ${f(TAPER)};
	if (march.lit.w > 0.5) {
		shape = shape - (1.0 - textureSampleLevel(cloudVolumeMask, cloudVolumeMaskSampler, p.xz / march.box.zw, 0.0).a);
	}
	return smoothstep(march.drift.w - 0.04, march.drift.w + 0.08, shape);
}
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	return vec4f(at * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fragmentMain(@builtin(position) position: vec4f) -> @location(0) vec4f {
	let screen = vec2f(position.x / march.size.x * 2.0 - 1.0, 1.0 - position.y / march.size.y * 2.0);
	let nearAt = march.inverse * vec4f(screen, 0.0, 1.0);
	let farAt = march.inverse * vec4f(screen, 1.0, 1.0);
	let cvNearPoint = nearAt.xyz / nearAt.w;
	let cvEye = select(march.eye.xyz, cvNearPoint, march.eye.w > 0.5);
	var cvDir = normalize(farAt.xyz / farAt.w - cvNearPoint);
	cvDir = select(cvDir, vec3f(1e-6), cvDir == vec3f(0.0));
	let cvMin = vec3f(0.0, march.box.x, 0.0);
	let cvMax = vec3f(march.box.z, march.box.x + march.box.y, march.box.w);
	let cvT0 = (cvMin - cvEye) / cvDir;
	let cvT1 = (cvMax - cvEye) / cvDir;
	let cvNear = min(cvT0, cvT1);
	let cvFar = max(cvT0, cvT1);
	let cvEnter = max(max(cvNear.x, cvNear.y), max(cvNear.z, 0.0));
	let cvExit = min(min(cvFar.x, cvFar.y), cvFar.z);
	let cvLength = max(cvExit - cvEnter, 0.0);
	// (a ray that misses the box: the client drew nothing there, its box's sides being elsewhere)
	if (cvLength <= 0.0) { return vec4f(0.0); }
	let cvCount = clamp(i32(ceil(cvLength / ${f(STEP_CELLS)})), 6, ${STEPS});
	let cvStep = cvLength / f32(cvCount);
	let cvJitter = fract(52.9829189 * fract(0.06711056 * position.x + 0.00583715 * position.y));
	var cvLeft = 1.0;
	var cvLight = vec3f(0.0);
	let cvSun = march.sun.xyz * ${f(SUN_REACH)};
	for (var i = 0; i < ${STEPS}; i++) {
		if (i >= cvCount) { break; }
		let p = cvEye + cvDir * (cvEnter + (f32(i) + cvJitter) * cvStep);
		let d = cloudVolumeAt(p);
		if (d > 0.001) {
			let lit = exp(-cloudVolumeAt(p + cvSun) * ${f(SUN_SHADE)});
			let a = 1.0 - exp(-d * cvStep * ${f(EXTINCTION)} * march.sun.w);
			cvLight += cvLeft * a * mix(march.shade.rgb, march.lit.rgb, lit);
			cvLeft *= 1.0 - a;
			if (cvLeft < 0.02) { break; }
		}
	}
	return vec4f(cvLight, 1.0 - cvLeft);
}
`

const SHOW_FLOATS = 12

/**
 * The showing (the client's `CloudVolumeShowPlugin`): the box's far sides over the scene, what the march's target
 * has where the fragment is on the screen, as it is (its colour already by its alpha). A copy is the box and the
 * screen's size; a side towards the eye is drawn as nothing
 */
const showSource = /* wgsl */ `
${FRAME}
@group(1) @binding(0) var cloudVolumePicture: texture_2d<f32>;
struct Box {
	@location(0) least: vec4f,
	@location(1) size: vec4f,
	@location(2) screen: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) @interpolate(flat) screen: vec2f,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
@vertex fn vertexMain(@builtin(vertex_index) index: u32, box: Box) -> Out {
	let side = index / 6u;
	let axis = side / 2u;
	let high = f32(side % 2u);
	let corner = CORNER[index % 6u];
	var p = vec3f(0.0);
	p[axis] = high;
	p[(axis + 1u) % 3u] = corner.x;
	p[(axis + 2u) % 3u] = corner.y;
	let most = box.least.xyz + box.size.xyz;
	let eye = frame.eye.xyz;
	// a side the eye is outside of faces it: only the far sides are drawn, so a camera inside the clouds sees them too
	let facing = select(eye[axis] < box.least[axis], eye[axis] > most[axis], high > 0.5);
	var out: Out;
	out.clip = select(frame.viewProjection * vec4f(box.least.xyz + p * box.size.xyz, 1.0), vec4f(0.0, 0.0, 0.0, 0.0), facing);
	out.screen = box.screen.xy;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return textureSampleLevel(cloudVolumePicture, mapSampler, in.clip.xy / in.screen, 0.0);
}
`

/** What the layer needs of what is around it */
export interface CloudLayerHost {
	/** The map's size in cells */
	size(): { width: number; depth: number }
	/** The canvas the renderer draws on: the march's target is half its size */
	canvas: { readonly width: number; readonly height: number }
	/** The map's regions: what patches lie over by name (told for the mask: `LiteEnvironment` makes it) */
	regions?(): readonly MapRegion[]
}

type CloudRenderer = Pick<Renderer, 'uniforms' | 'geometry' | 'kindMaterial' | 'batch' | 'texture' | 'stream' | 'card' | 'camera' | 'sun' | 'world' | 'cloudMask'>

const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** The numbers of `GPUTextureUsage` and `GPUBufferUsage` the march asks for (the names are not in every program that reads this file) */
const BUFFER_UNIFORM = 0x40
const BUFFER_COPY_DST = 0x08

/**
 * The cloud layer of a world, drawn: one of the environment's parts (`EnvironmentPart`). The plane or the volume as
 * the layer and the quality say, placed where `LiteEnvironment` drifted the shadows to
 */
export class CloudLayerView {
	private layer?: MapCloudLayer
	/** Whether the quality allows a volume: high only */
	private high = true
	private sky: Readonly<Rgb> = [0.02, 0.02, 0.03]
	private disposed = false

	// the flat layer
	private readonly uniforms: Uniforms
	private material?: Material
	private geometry?: Geometry
	private batch?: Batch
	private readonly matrix = new Float32Array(IDENTITY)
	private size = ''
	private shown = false

	// the volume
	private volume?: CloudVolume
	private making = false

	constructor(
		private readonly renderer: CloudRenderer,
		private readonly host: CloudLayerHost
	) {
		this.uniforms = renderer.uniforms(new Float32Array(4))
	}

	/** The map's look as it is now: its cloud layer, and the colour behind everything (the shade of a volume leans to it) */
	apply(environment: MapEnvironment, backdrop: Readonly<Rgb>): void {
		this.sky = backdrop
		this.set(environment.cloudLayer)
	}

	backdrop(colour: Readonly<Rgb>): void {
		this.sky = colour
	}

	/** A frame of an easing: the layer is slow to change, gone over at once half way (the client's `drawSlow`) */
	ease(_environment: MapEnvironment, to: MapEnvironment, t: number, backdrop: Readonly<Rgb>): void {
		this.sky = backdrop
		if (t >= 0.5 && this.eased !== to) {
			this.eased = to
			this.set(to.cloudLayer)
		}
	}
	/** The look an easing last went over to */
	private eased?: MapEnvironment

	/** The map's layer from now on: none takes it away */
	set(layer: MapCloudLayer | undefined): void {
		if (this.disposed) return
		this.layer = layer
		if (!layer) {
			this.clear()
			return
		}
		const { renderer } = this
		const { width, depth } = this.host.size()
		const size = `${width}x${depth}`
		if (!this.geometry || size !== this.size) {
			this.batch?.dispose()
			this.geometry?.dispose()
			this.size = size
			this.geometry = renderer.geometry({ positions: new Float32Array([0, 0, 0, width, 0, 0, width, 0, depth, 0, 0, depth]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) })
			this.batch = undefined
		}
		this.material ??= renderer.kindMaterial(CLOUD_PLANE, {
			bindings: PLANE_BINDINGS,
			resources: { layer: this.uniforms.resource },
			backFaceCulling: false,
			blend: true,
			order: CLOUD_ORDER
		})
		this.matrix[13] = layer.height ?? LAYER.height
		this.batch ??= renderer.batch(this.geometry, this.material, this.matrix, 0, { castsShadows: false })
		this.batch.touch(this.shown && !this.volumetric ? 1 : 0)
		const colour = layer.color ?? [1, 1, 1]
		this.uniforms.data.set([colour[0], colour[1], colour[2]], 0)
		// a volume where the map says so and the quality allows; the plane, with the same clouds, otherwise
		if (layer.volumetric && this.high) {
			if (!this.volume && !this.making) {
				this.making = true
				void CloudVolume.make(renderer, this.host.canvas).then((volume) => {
					this.making = false
					if (this.disposed || !this.layer?.volumetric || !this.high) return volume.dispose()
					this.volume = volume
					this.set(this.layer)
				})
			}
		} else {
			this.volume?.dispose()
			this.volume = undefined
		}
	}

	/** Whether the quality allows the layer as a volume (high only): the plane, with the same clouds, where not */
	setDetail(high: boolean): void {
		if (this.high === high) return
		this.high = high
		if (this.layer) this.set(this.layer)
	}

	/** Whether it is drawn as a volume now */
	get volumetric(): boolean {
		return !!this.volume
	}

	/** How much of the flat layer shows now, 0 to 1: none under it, or while it is a volume */
	get opacity(): number {
		return this.shown && !this.volumetric ? this.uniforms.data[3] : 0
	}

	/** Every frame: the plane fades as the camera comes near it; the volume is marched for the camera as it stands */
	frame(_dt: number, _focus?: Vec2, _ground?: number, _wind?: WindNow): void {
		const { layer, renderer, batch } = this
		if (!layer || !batch || this.disposed) return
		const height = layer.height ?? LAYER.height
		const opacity = clamp01(layer.opacity ?? LAYER.opacity)
		const { volume } = this
		const alpha = volume ? 0 : opacity * smoothstep(height + FADE[0], height + FADE[1], renderer.camera.position[1])
		const { data } = this.uniforms
		if (alpha !== data[3]) {
			data[3] = alpha
			this.uniforms.write()
		}
		// (nothing of it shows from under it: no draw at all)
		const shown = alpha > 0
		if (shown !== this.shown) {
			this.shown = shown
			batch.touch(shown ? 1 : 0)
		}
		if (!volume) return
		const { width, depth } = this.host.size()
		const scale = layer.scale ?? LAYER.scale
		const drift = renderer.world.clouds?.drift ?? NO_DRIFT
		const colour = layer.color ?? WHITE
		volume.frame({
			width,
			depth,
			base: height,
			thickness: layer.thickness ?? CLOUD_VOLUME.thickness,
			repeat: scale * ACROSS,
			scale,
			edge: cloudEdge(layer.cover ?? LAYER.cover),
			opacity,
			colour,
			sky: this.sky,
			driftX: drift[0],
			driftZ: drift[1],
			masked: !!renderer.world.clouds?.masked
		})
	}

	private clear(): void {
		this.batch?.dispose()
		this.geometry?.dispose()
		this.volume?.dispose()
		this.batch = this.geometry = this.volume = undefined
		this.size = ''
		this.shown = false
	}

	dispose(): void {
		if (this.disposed) return
		this.clear()
		this.disposed = true
		this.uniforms.dispose()
	}
}

const NO_DRIFT: readonly [number, number] = [0, 0]
const WHITE: Readonly<Rgb> = [1, 1, 1]

/** What the volume is told of the layer each frame */
interface VolumeLook {
	width: number
	depth: number
	base: number
	thickness: number
	repeat: number
	scale: number
	edge: number
	opacity: number
	colour: Readonly<Rgb>
	sky: Readonly<Rgb>
	driftX: number
	driftZ: number
	masked: boolean
}

/** The volume's noise, its march into a target at a part of the canvas's size, and its showing over the scene */
class CloudVolume {
	private readonly device: GPUDevice
	private readonly pipeline: GPURenderPipeline
	private readonly buffer: GPUBuffer
	private readonly data = new Float32Array(MARCH_FLOATS)
	private bindGroup: GPUBindGroup
	private target?: DataTexture
	private view?: GPUTextureView
	private stream?: Stream
	private record?: Float32Array
	private sized = ''
	private sizing = false
	private readonly camera = new Float32Array(16)
	private readonly inverse = new Float32Array(16)
	/** The pass, its one attachment given the target's view each time the target is made */
	private readonly attachment: GPURenderPassColorAttachment = { view: undefined as unknown as GPUTextureView, clearValue: { r: 0, g: 0, b: 0, a: 0 }, loadOp: 'clear', storeOp: 'store' }
	private readonly pass: GPURenderPassDescriptor = { label: 'cloud volume', colorAttachments: [this.attachment] }
	private disposed = false

	static async make(renderer: CloudRenderer, canvas: { readonly width: number; readonly height: number }): Promise<CloudVolume> {
		const noise = await renderer.texture({ label: 'cloud noise', width: NOISE_SIZE, height: NOISE_SIZE, depth: NOISE_SIZE, format: 'rgba8unorm' })
		noise.write(cloudNoise(), { slices: NOISE_SIZE })
		return new CloudVolume(renderer, canvas, noise)
	}

	private constructor(
		private readonly renderer: CloudRenderer,
		private readonly canvas: { readonly width: number; readonly height: number },
		private readonly noise: DataTexture
	) {
		const device = (this.device = renderer.card.device)
		const module = device.createShaderModule({ label: 'cloud volume', code: marchSource })
		this.pipeline = device.createRenderPipeline({
			label: 'cloud volume',
			layout: 'auto',
			vertex: { module, entryPoint: 'vertexMain' },
			fragment: { module, entryPoint: 'fragmentMain', targets: [{ format: 'rgba8unorm' }] }
		})
		this.buffer = device.createBuffer({ label: 'cloud volume', size: MARCH_FLOATS * 4, usage: BUFFER_UNIFORM | BUFFER_COPY_DST })
		this.bindGroup = device.createBindGroup({
			label: 'cloud volume',
			layout: this.pipeline.getBindGroupLayout(0),
			entries: [
				{ binding: 0, resource: { buffer: this.buffer } },
				{ binding: 1, resource: renderer.card.texture(noise).createView({ dimension: '3d' }) },
				{ binding: 2, resource: device.createSampler({ minFilter: 'linear', magFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat', addressModeW: 'repeat' }) },
				{ binding: 3, resource: renderer.card.view(renderer.cloudMask) },
				{ binding: 4, resource: device.createSampler({ minFilter: 'linear', magFilter: 'linear' }) }
			]
		})
	}

	/** The target and the showing at the canvas's size, made again when it changed */
	private async fit(): Promise<void> {
		const { canvas, renderer } = this
		const size = `${canvas.width}x${canvas.height}`
		if (size === this.sized || this.sizing) return
		this.sizing = true
		const width = Math.max(1, Math.floor(canvas.width * SCALE))
		const height = Math.max(1, Math.floor(canvas.height * SCALE))
		const target = await renderer.texture({ label: 'cloud volume', width, height, format: 'rgba8unorm', target: true })
		this.sizing = false
		if (this.disposed) return target.dispose()
		this.stream?.dispose()
		this.target?.dispose()
		this.target = target
		this.view = renderer.card.view(target)
		this.attachment.view = this.view
		this.sized = size
		this.data.set([width, height, 0, 0], MARCH_AT.size)
		this.stream = renderer.stream({
			name: 'cloud volume',
			source: showSource,
			bindings: [textureBinding('cloudVolumePicture', 0)],
			resources: { cloudVolumePicture: target.resource },
			attributes: [0, 1, 2].map((at) => ({ shaderLocation: at, offset: at * 16, format: 'float32x4' as const })),
			stride: SHOW_FLOATS * 4,
			vertices: 36,
			capacity: 1,
			blend: 'premultiplied',
			order: CLOUD_ORDER
		})
		this.record = new Float32Array(this.stream.data)
		this.record.set([canvas.width, canvas.height, 0, 0], 8)
		this.boxed = ''
	}

	private boxed = ''

	/** A frame: the march for the camera as it stands, sent before the frame's own passes; the box where it is */
	frame(look: VolumeLook): void {
		if (this.disposed) return
		void this.fit()
		const { stream, record, view, renderer, data, device } = this
		if (!stream || !record || !view) return
		const box = `${look.width} ${look.depth} ${look.base} ${look.thickness}`
		if (box !== this.boxed) {
			this.boxed = box
			record.set([0, look.base, 0, 0, look.width, look.thickness, look.depth, 0], 0)
			stream.send(1)
		}
		// the camera as the renderer has it, without the jitter
		const camera = renderer.camera as unknown as ViewCamera
		viewProjectionToRef(camera, this.canvas.width / this.canvas.height || 1, this.camera)
		mat4.invertToRef(this.camera, this.inverse)
		data.set(this.inverse, MARCH_AT.inverse)
		data[MARCH_AT.eye] = camera.position[0]
		data[MARCH_AT.eye + 1] = camera.position[1]
		data[MARCH_AT.eye + 2] = camera.position[2]
		data[MARCH_AT.eye + 3] = camera.ortho ? 1 : 0
		data[MARCH_AT.box] = look.base
		data[MARCH_AT.box + 1] = look.thickness
		data[MARCH_AT.box + 2] = look.width
		data[MARCH_AT.box + 3] = look.depth
		data[MARCH_AT.move] = look.driftX
		data[MARCH_AT.move + 1] = look.driftZ
		data[MARCH_AT.move + 2] = look.repeat
		data[MARCH_AT.move + 3] = look.edge
		// lit from where the sun is now
		const sun = renderer.sun.direction
		const long = Math.hypot(sun[0], sun[1], sun[2]) || 1
		data[MARCH_AT.sun] = -sun[0] / long
		data[MARCH_AT.sun + 1] = -sun[1] / long
		data[MARCH_AT.sun + 2] = -sun[2] / long
		// (how much it shows is how thick the clouds are: at less than 1 they thin, soft at their edges still)
		data[MARCH_AT.sun + 3] = look.opacity
		const [r, g, b] = look.colour
		data[MARCH_AT.lit] = r
		data[MARCH_AT.lit + 1] = g
		data[MARCH_AT.lit + 2] = b
		data[MARCH_AT.lit + 3] = look.masked ? 1 : 0
		// lit by the sun in its colour; in the shade, darker and a little of the sky's colour
		data[MARCH_AT.shade] = r * 0.36 + look.sky[0] * 0.2
		data[MARCH_AT.shade + 1] = g * 0.36 + look.sky[1] * 0.2
		data[MARCH_AT.shade + 2] = b * 0.36 + look.sky[2] * 0.24
		data[MARCH_AT.shade + 3] = look.scale
		device.queue.writeBuffer(this.buffer, 0, data)
		const encoder = device.createCommandEncoder({ label: 'cloud volume' })
		const pass = encoder.beginRenderPass(this.pass)
		pass.setPipeline(this.pipeline)
		pass.setBindGroup(0, this.bindGroup)
		pass.draw(3)
		pass.end()
		device.queue.submit([encoder.finish()])
	}

	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		this.stream?.dispose()
		this.target?.dispose()
		this.noise.dispose()
		this.buffer.destroy()
	}
}
