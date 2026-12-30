/**
 * The particles' draw: every particle of every system alive, whatever its picture and whether it is added or laid
 * over, one instanced draw of a quad (`Renderer.stream`); a second only for those that multiply, a third for those
 * drawn over everything. The quad is turned in the vertex shader as Babylon's particle shader turns it
 * (`ShadersWGSL/particles.vertex.js`): to the camera, to the camera but upright, long along the particle's way as
 * seen from the eye, or lying flat on the way it faces. The fragment is Babylon's (`particles.fragment.js`): the
 * picture times the particle's colour, into the picture's space; nothing of the world's (no fog of war, no mist), as
 * Babylon's particles had none. No shader here can leave a pixel out.
 *
 * One state of the card serves the added and the laid over: the fragment writes its colour times its alpha, with
 * the alpha where it is laid over and 0 where it is added, and the card adds that to what is behind less the alpha.
 * The depth is read (what stands in front hides them) and never written.
 */
import { type CameraState, FRAME, type Renderer, type SideView, type Stream, textureBinding, uniformBinding, type Uniforms } from '@v12-engine/render'
import { BLEND, PARTICLE_FLOATS, type ParticleSystem } from './particles'
import type { FxSheets } from './sheets'

const particleSource = (multiply: boolean, size: number) => /* wgsl */ `
${FRAME}
struct Facing {
	// the camera's right and up
	right: vec4f,
	up: vec4f,
}
@group(1) @binding(0) var<uniform> facing: Facing;
@group(1) @binding(1) var sheets: texture_2d_array<f32>;
struct Particle {
	@location(0) at: vec3f,
	@location(1) size: vec2f,
	@location(2) angle: f32,
	@location(3) colour: vec4f,
	@location(4) way: vec3f,
	// the layer of its picture (ten bits), how it faces (two), 1 where it is added, 1 where it is eaten away as it fades,
	// how much nearer to the eye it is tested (eight, in sixteenths of a cell)
	@location(5) word: u32,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) colour: vec4f,
	@location(2) @interpolate(flat) word: u32,
}
const CORNER = array<vec2f, 6>(vec2f(0.0, 0.0), vec2f(1.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 0.0), vec2f(1.0, 1.0), vec2f(0.0, 1.0));
// Babylon's rotate(): the quad in the frame whose y is \`yaxis\`
fn frameOf(yaxis: vec3f, c: vec3f) -> vec3f {
	let x = normalize(cross(vec3f(0.0, 1.0, 0.0), yaxis));
	let z = normalize(cross(yaxis, x));
	return x * c.x + yaxis * c.y + z * c.z;
}
@vertex fn vertexMain(@builtin(vertex_index) index: u32, particle: Particle) -> Out {
	let offset = CORNER[index];
	let corner = (offset - 0.5) * particle.size;
	let c = cos(particle.angle);
	let s = sin(particle.angle);
	let turned = vec2f(corner.x * c - corner.y * s, corner.x * s + corner.y * c);
	let mode = (particle.word >> 10u) & 3u;
	var at: vec3f;
	if (mode == 1u) {
		// upright: about the up axis, towards the eye
		var away = particle.at - frame.eye.xyz;
		away.y = 0.0;
		at = particle.at + frameOf(normalize(away), vec3f(turned.x, 0.0, turned.y));
	} else if (mode == 2u) {
		// long along its way, as seen from the eye
		let away = normalize(particle.at - frame.eye.xyz);
		let across = normalize(cross(normalize(particle.way), away));
		let along = normalize(cross(away, across));
		at = particle.at + across * turned.x + along * turned.y;
	} else if (mode == 3u) {
		// lying flat, facing its way
		at = particle.at + frameOf(normalize(particle.way), vec3f(turned.x, 0.0, turned.y));
	} else {
		at = particle.at + facing.right.xyz * turned.x + facing.up.xyz * turned.y;
	}
	var out: Out;
	out.clip = frame.viewProjection * vec4f(at, 1.0);
	let front = f32((particle.word >> 14u) & 255u) / 16.0;
	if (front > 0.0) {
		// (its place on the screen stays, only its depth is that of a place nearer to the eye)
		let toEye = frame.eye.xyz - at;
		let far = length(toEye);
		let nearer = frame.viewProjection * vec4f(at + toEye / far * min(front, far * 0.8), 1.0);
		out.clip.z = nearer.z / nearer.w * out.clip.w;
	}
	// (a layer's first line of texels is its picture's top; half a texel in from its edges, where the sampler would
	// bring in the other side)
	out.uv = vec2f(offset.x, 1.0 - offset.y) * ${((size - 1) / size).toFixed(6)} + ${(0.5 / size).toFixed(6)};
	out.colour = particle.colour;
	out.word = particle.word;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let texel = textureSample(sheets, repeatSampler, in.uv, i32(in.word & 1023u));
	var base = texel * in.colour;
	if ((in.word & 8192u) != 0u) {
		// the faint parts of its picture first, what is left as strong as it was
		let gone = (1.0 - in.colour.a) * 1.25;
		base.a = smoothstep(0.0, 0.3, texel.a) * smoothstep(gone - 0.25, gone, texel.a);
	}
	${
		multiply
			? /* wgsl */ `
	let through = in.colour.a * texel.a;
	return vec4f(worldSpace(base.rgb * through + (1.0 - through)), 1.0);`
			: /* wgsl */ `
	return vec4f(worldSpace(base.rgb) * base.a, select(base.a, 0.0, (in.word & 4096u) != 0u));`
	}
}
`

const ATTRIBUTES: GPUVertexAttribute[] = [
	{ shaderLocation: 0, offset: 0, format: 'float32x3' },
	{ shaderLocation: 1, offset: 12, format: 'float32x2' },
	{ shaderLocation: 2, offset: 20, format: 'float32' },
	{ shaderLocation: 3, offset: 24, format: 'float32x4' },
	{ shaderLocation: 4, offset: 40, format: 'float32x3' },
	{ shaderLocation: 5, offset: 52, format: 'uint32' }
]

/** Where the particles stand among what blends: after the water, the waterfalls and the marks on the ground */
export const PARTICLE_ORDER = 30
/** Those drawn over everything: after every other thing that blends but the pings */
export const OVER_ORDER = 95

export interface ParticleDrawOptions {
	/** The most particles drawn at once (65,536: twice the budget, past which effects are ended) */
	capacity?: number
}

/**
 * Where the effects' streams are drawn and whose camera they face: the main view's where left out, or a side view's
 * alone (a stage of a panel's own: `FxViewOptions.view`)
 */
export interface FxPlace {
	views?: readonly ('main' | SideView)[]
	camera?: () => CameraState
}

/** What a frame drew of the particles */
export interface ParticleDrawStats {
	/** Particles sent */
	particles: number
	/** Systems that had some */
	systems: number
	draws: number
}

interface Lane {
	stream: Stream
	floats: Float32Array
	words: Uint32Array
	count: number
}

export class ParticleDraw {
	private readonly facing: Uniforms
	private readonly lanes: (Lane | undefined)[] = [undefined, undefined, undefined]
	private readonly capacity: number
	readonly stats: ParticleDrawStats = { particles: 0, systems: 0, draws: 0 }

	constructor(
		private readonly renderer: Renderer,
		private readonly sheets: FxSheets,
		options: ParticleDrawOptions = {},
		private readonly place: FxPlace = {}
	) {
		this.capacity = options.capacity ?? 65_536
		this.facing = renderer.uniforms(new Float32Array(8))
		// (the pipelines of the three made now, not at the first effect of each: the one that draws nearly all of them, the
		// one that multiplies and the one over everything; a pipeline first made as a frame draws it is made on the GPU
		// process's own thread, the frame waiting)
		for (let kind = 0; kind < 3; kind++) this.lane(kind)
	}

	/** The stream of a kind of draw, made as it is first wanted: 0 added and laid over, 1 multiplied, 2 over everything */
	private lane(kind: number): Lane {
		let lane = this.lanes[kind]
		if (!lane) {
			const stream = this.renderer.stream({
				name: `particles ${kind}`,
				source: particleSource(kind === 1, this.sheets.size),
				bindings: [uniformBinding('facing', 0), textureBinding('sheets', 1, { array: true })],
				resources: { facing: this.facing.resource, sheets: this.sheets.texture.resource },
				attributes: ATTRIBUTES,
				stride: PARTICLE_FLOATS * 4,
				vertices: 6,
				// (those that multiply and those over everything are few)
				capacity: kind === 0 ? this.capacity : Math.min(this.capacity, 8192),
				blend: kind === 1 ? 'multiply' : 'premultiplied',
				depthCompare: kind === 2 ? 'always' : 'less-equal',
				order: kind === 2 ? OVER_ORDER : PARTICLE_ORDER + kind * 0.5,
				views: this.place.views
			})
			this.lanes[kind] = lane = { stream, floats: new Float32Array(stream.data), words: new Uint32Array(stream.data), count: 0 }
		}
		return lane
	}

	/** A frame: the camera's axes, and every system's particles that is seen, in the systems' order, sent and drawn */
	draw(systems: readonly ParticleSystem[]): void {
		const camera = this.place.camera?.() ?? this.renderer.camera
		const fx = camera.target[0] - camera.position[0]
		const fy = camera.target[1] - camera.position[1]
		const fz = camera.target[2] - camera.position[2]
		const flat = Math.hypot(fx, fz) || 1
		const long = Math.hypot(fx, fy, fz) || 1
		// right: up × forward; up: forward × right (the renderer's view)
		const rx = fz / flat
		const rz = -fx / flat
		const data = this.facing.data
		data[0] = rx
		data[1] = 0
		data[2] = rz
		data[4] = (fy * rz) / long
		data[5] = (fz * rx - fx * rz) / long
		data[6] = (-fy * rx) / long
		this.facing.write()

		const { stats, lanes } = this
		stats.particles = stats.systems = stats.draws = 0
		for (const lane of lanes) if (lane) lane.count = 0
		for (let s = 0; s < systems.length; s++) {
			const system = systems[s]
			if (!system.visible || !system.count) continue
			const lane = this.lane(system.over ? 2 : system.blend === BLEND.multiply ? 1 : 0)
			const wrote = system.write(lane.floats, lane.words, lane.count, lane.stream.capacity - lane.count)
			lane.count += wrote
			stats.particles += wrote
			if (wrote) stats.systems++
		}
		for (const lane of lanes) {
			if (!lane) continue
			if (lane.count || lane.stream.count) lane.stream.send(lane.count)
			if (lane.count) stats.draws++
		}
	}

	dispose(): void {
		for (const lane of this.lanes) lane?.stream.dispose()
		this.facing.dispose()
	}
}
