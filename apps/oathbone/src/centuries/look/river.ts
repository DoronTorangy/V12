/**
 * The river of the Tithefield, drawn: clear blue water over its bed, darker where it is deep, with the sun's net of light on the bed, a white edge that comes and
 * goes, and glints that run down it. A mesh over the river alone: what the campaign's sea costs (`look/horizon`) is for a sea. It hides nobody and slows
 * nobody: the rules know nothing of it
 */
import { type LiteSkyFactory, loadTurn, RIPPLE_SIZE, ripplePicture, RIPPLES_WGSL } from '@v12-engine/client'
import type { MapEnvironment, Terrain } from '@v12-engine/engine'
import { type Batch, FRAME, type Geometry, type MaterialKind, type Renderer, textureBinding, type Uniforms, uniformBinding } from '@v12-engine/render'
import { MARGIN, RIVER, RIVER_LEVEL, SIZE, upright } from '../maps/tithefield'

/** How far from its middle water is looked for, in cells: it is nowhere wider */
const REACH = 11.5

const WATER = /* wgsl */ `
${FRAME}
struct River {
	// by the shore, and the seconds gone by
	shallow: vec4f,
	// in the middle, and how high it stands
	deep: vec4f,
	// which way it runs
	way: vec4f,
}
@group(1) @binding(0) var<uniform> river: River;
@group(1) @binding(1) var ripples: texture_2d<f32>;
${RIPPLES_WGSL}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) depth: f32 }
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	// (as high as the ground is under it: the water is level)
	let at = vec3f(position.x, river.deep.w, position.z);
	return Out(frame.viewProjection * vec4f(at, 1.0), at, river.deep.w - position.y);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let time = river.shallow.w;
	let away = distance(in.at, frame.eye.xyz);
	let level = log2(max(away * 0.16, 1.0));
	let way = river.way.xy;
	let side = vec2f(way.x * 0.8 - way.y * 0.6, way.y * 0.8 + way.x * 0.6);
	let at = in.at.xz;
	// two sheets of small waves, one a little across the other, both carried down it
	let one = ripplesAt(ripples, at - way * time * 0.75, 7.3, way, level - 2.9);
	let two = ripplesAt(ripples, at - side * time * 0.5 + 3.1, 4.6, side, level - 2.2);
	let broad = ripplesAt(ripples, at - way * time * 1.1, 23.0, side, level - 4.5);
	let slope = one.xy * 0.5 + two.xy * 0.4 + broad.xy * 0.3;
	let depth = in.depth + (broad.w - 0.4) * 0.03;
	let deep = smoothstep(0.02, 0.4, depth);
	let light = min(frame.sunColour.rgb * 0.45 * mix(0.45, 1.0, sunlit(in.at, away)) + frame.skyColour.rgb, vec3f(1.0));
	var colour = mix(river.shallow.rgb, river.deep.rgb, deep);
	// a wave's side to the sun is lighter than its lee
	colour *= 1.0 + clamp(dot(slope, normalize(frame.sunWay.xz + vec2f(0.0001))), -0.5, 0.5) * 0.5;
	// the net of light: where two webs meet
	let net = smoothstep(0.5, 1.05, one.z * 0.62 + two.z * 0.62);
	colour += river.shallow.rgb * net * 0.4 * (1.0 - 0.5 * deep);
	// its white edge: a thin line that comes and goes, and lace behind it
	let lap = 0.05 + 0.025 * sin(time * 1.1 + broad.w * 9.0 + at.x * 0.35);
	let line = smoothstep(lap + 0.03, lap, depth) * smoothstep(-0.02, 0.015, depth);
	let lace = smoothstep(0.17, 0.05, depth) * smoothstep(0.5, 0.8, two.z * 0.7 + one.z * 0.4) * 0.5;
	let foam = clamp(line * (0.45 + 0.55 * two.z) + lace, 0.0, 1.0);
	colour = mix(colour, vec3f(0.92, 0.97, 1.0), foam * 0.8) * light;
	// glints: where a wave leans the sun into the eye
	let normal = normalize(vec3f(-slope.x, 1.6, -slope.y));
	let half = normalize(-frame.sunWay.xyz - normalize(in.at - frame.eye.xyz));
	colour += frame.sunColour.rgb * pow(max(dot(normal, half), 0.0), 90.0) * 0.3;
	colour += lamps(in.at, vec3f(0.0, 1.0, 0.0)) * 0.25;
	let cover = max(mix(0.3, 0.8, deep), foam * 0.8) * smoothstep(-0.015, 0.035, depth);
	return vec4f(worldFogOfWar(worldMist(worldSpace(colour), in.at), at), cover);
}
`
const KIND: MaterialKind = { name: 'centuries river', streams: [], copyFloats: () => 0, view: () => WATER, cascade: () => undefined }

/** The cells about the river, their corners as high as the ground there */
function shape({ heights, vertsX }: Terrain): { positions: Float32Array; indices: Uint32Array } {
	const [from, to] = RIVER.map(upright)
	const length = Math.hypot(to.x - from.x, to.z - from.z)
	const [wayX, wayZ] = [(to.x - from.x) / length, (to.z - from.z) / length]
	const points: number[] = []
	const indices: number[] = []
	const known = new Map<number, number>()
	const corner = (x: number, z: number) => {
		const at = z * vertsX + x
		const was = known.get(at)
		if (was !== undefined) return was
		points.push(x, heights[at], z)
		known.set(at, known.size)
		return known.size - 1
	}
	for (let z = MARGIN; z < MARGIN + SIZE; z++)
		for (let x = MARGIN; x < MARGIN + SIZE; x++) {
			const [dx, dz] = [x + 0.5 - from.x, z + 0.5 - from.z]
			if (Math.abs(dx * wayZ - dz * wayX) > REACH) continue
			const i = z * vertsX + x
			if (Math.min(heights[i], heights[i + 1], heights[i + vertsX], heights[i + vertsX + 1]) > RIVER_LEVEL) continue
			const [a, b, c, d] = [corner(x, z), corner(x + 1, z), corner(x, z + 1), corner(x + 1, z + 1)]
			indices.push(a, b, c, b, d, c)
		}
	return { positions: new Float32Array(points), indices: new Uint32Array(indices) }
}

class RiverView {
	private readonly numbers: Uniforms
	private readonly data = new Float32Array(12)
	private geometry?: Geometry
	private batch?: Batch
	private disposed = false

	constructor(renderer: Renderer, terrain: Terrain) {
		this.data[7] = RIVER_LEVEL
		const [from, to] = RIVER.map(upright)
		const length = Math.hypot(to.x - from.x, to.z - from.z)
		this.data.set([(to.x - from.x) / length, (to.z - from.z) / length], 8)
		this.numbers = renderer.uniforms(this.data)
		// (the mode's other maps have no river)
		if (terrain.width === SIZE + MARGIN * 2) void this.start(renderer, terrain)
	}

	private async start(renderer: Renderer, terrain: Terrain): Promise<void> {
		const { positions, indices } = shape(terrain)
		if (!indices.length) return
		const ripples = await renderer.texture({ width: RIPPLE_SIZE, height: RIPPLE_SIZE, format: 'rgba8unorm', mips: true, label: 'ripples' })
		await loadTurn()
		if (this.disposed) return ripples.dispose()
		ripples.write(ripplePicture())
		ripples.mips()
		const material = renderer.kindMaterial(KIND, {
			bindings: [uniformBinding('river', 0), textureBinding('ripples', 1)],
			resources: { river: this.numbers.resource, ripples: ripples.resource },
			backFaceCulling: false,
			blend: true,
			order: 0.5
		})
		this.geometry = renderer.geometry({ positions, indices })
		this.batch = renderer.batch(this.geometry, material, new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]), 1)
		this.ripples = ripples
	}
	private ripples?: { dispose(): void }

	set({ water }: MapEnvironment): void {
		this.data.set(water?.shallow ?? [0.2, 0.56, 0.68], 0)
		this.data.set(water?.deep ?? [0.06, 0.3, 0.5], 4)
		this.numbers.write()
	}

	frame(dt: number): void {
		// (it starts again after some hours, where nobody sees it)
		this.data[3] = (this.data[3] + dt) % 7200
		this.numbers.write()
	}

	dispose(): void {
		this.disposed = true
		this.batch?.dispose()
		this.geometry?.dispose()
		this.ripples?.dispose()
		this.numbers.dispose()
	}
}

export const river: LiteSkyFactory = ({ renderer, terrain }) => new RiverView(renderer, terrain)
