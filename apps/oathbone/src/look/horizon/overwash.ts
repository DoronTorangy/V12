/**
 * What comes over a dyke: where the ground behind a wall in the sea is lower than the sea, a blow (`BLOWS`) sends water over
 * its crown, which runs across it and down the land's side; between the blows a few threads trickle there. Each struck
 * place has a strip of its own, laid over the ground from the sea to the dyke's foot
 */
import type { Terrain } from '@v12-engine/engine'
import type { Batch, Geometry, MaterialKind, Renderer } from '@v12-engine/render'
import { LIE, SEA_BINDINGS } from './seaShader'
import { BLOWS, chosen, type Struck } from './seaSpray'
import { AIR, IDENTITY } from './shading'

/** How far it runs at most, in cells, in how many pieces, and how many across */
const [FAR, LONG, WIDE] = [15, 30, 4]
/** A crown higher than this over the sea is not run over; what falls less than this under it behind is no dyke */
const [CROWN, FALL] = [2.2, 1.5]
/** How far over the ground it lies: over what the dyke is clad with */
const OVER = 0.14
/** A dyke's timber leans out from its ground, the more the higher up its side: so much for each cell over its foot */
const CLAD = 0.115

export const OVERWASH = /* wgsl */ `
${AIR}
${LIE}
${BLOWS}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) normal: vec3f,
	// how far across it (-1 to 1) and along it, how far down the dyke's side that is
	@location(2) run: vec3f,
	// how long ago the sea struck, how hard, its number
	@location(3) @interpolate(flat) blow: vec3f,
}
@vertex fn vertexMain(
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) run: vec4f,
) -> Out {
	var out: Out;
	let blow = blowAt(run.w, position.xz);
	out.clip = frame.viewProjection * vec4f(position, 1.0);
	out.at = position;
	out.normal = normal;
	out.run = run.xyz;
	out.blow = vec3f(blow.xy, run.w);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let time = far.breeze.z;
	let far_along = in.run.y;
	let number = in.blow.z;
	// it comes to a place the later the further that is, faster as it falls
	let since = in.blow.x - 0.45 - (sqrt(6.25 + 3.4 * far_along) - 2.5) / 1.7;
	let threads = noiseAt(vec2f(in.run.x * 0.13 + number * 0.37, far_along * 0.012 - time * 0.035), 0.0);
	let lace = textureSampleLevel(ripples, repeatSampler, vec2f(in.run.x * 0.62 + number * 0.31, far_along * 0.16 - time * 0.42), 1.0);
	// (its edges are fingers, and it thins out as it goes)
	let edge = 1.0 - abs(in.run.x);
	let torn = noiseAt(in.at.xz * 0.11 + number * 0.37, 0.0).g - 0.5;
	let finger = smoothstep(0.1, 0.55, edge + (threads.g - 0.5) * 1.2 + torn * 0.9);
	let came = since + (threads.r - 0.5) * 0.8 + torn * 0.9;
	let much = smoothstep(0.35, 0.95, in.blow.y) * smoothstep(0.0, 0.14, came) * exp(-max(came, 0.0) * 0.95) * finger * (0.45 + 0.8 * smoothstep(0.3, 0.7, lace.b * 0.6 + threads.g * 0.5));
	// between the blows a few threads run down the side
	let trickle = smoothstep(0.68, 0.86, threads.g * 0.8 + lace.b * 0.34) * smoothstep(0.1, 1.2, in.run.z) * smoothstep(0.35, 0.9, far.sea.x) * smoothstep(0.0, 0.3, edge) * 0.5;
	let film = clamp(much * 1.25 + trickle, 0.0, 1.0);
	if (film < 0.01) { discard; }
	let way = normalize(in.at - frame.eye.xyz);
	let toSun = -frame.sunWay.xyz;
	let normal = normalize(in.normal + vec3f(lace.r - 0.5, 0.0, lace.g - 0.5) * 1.1);
	let light = min(frame.sunColour.rgb * 0.5 + frame.skyColour.rgb, vec3f(1.0));
	let glance = 0.1 + 0.8 * pow(1.0 - clamp(abs(dot(-way, normal)), 0.0, 1.0), 3.0);
	var mirror = reflect(way, normal);
	mirror.y = abs(mirror.y);
	var colour = mix(far.deep.rgb * light * 1.1, min(airColour(normalize(mirror)), vec3f(0.85)), glance);
	colour += frame.sunColour.rgb * pow(max(dot(normal, normalize(toSun - way)), 0.0), 40.0) * 0.4;
	// white at its front and where it breaks up as it falls
	let white = clamp(much * 1.5 * smoothstep(0.8, 0.1, came) + film * smoothstep(0.42, 0.75, lace.b * 0.7 + threads.g * 0.5) * smoothstep(0.0, 1.5, in.run.z), 0.0, 1.0);
	colour = mix(colour, vec3f(0.8, 0.84, 0.84) * light, white * 0.85);
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), clamp(film * 0.55 + white * 0.4, 0.0, 0.92));
}
`
const KIND: MaterialKind = {
	name: 'oathbone overwash',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'run', format: 'float32x4' }
	],
	copyFloats: () => 0,
	view: () => OVERWASH,
	cascade: () => undefined
}

/** The strips of the places where the sea comes over, as a mesh's buffers: nothing where it does so nowhere */
export function overwashShape(
	terrain: Terrain,
	places: readonly Struck[]
): { positions: number[]; normals: number[]; runs: number[]; indices: number[] } {
	const shape = { positions: [] as number[], normals: [] as number[], runs: [] as number[], indices: [] as number[] }
	const { vertsX, vertsZ, heights } = terrain
	const height = (x: number, z: number) => {
		const [cx, cz] = [Math.min(Math.max(x, 0), vertsX - 1.001), Math.min(Math.max(z, 0), vertsZ - 1.001)]
		const [x0, z0] = [Math.floor(cx), Math.floor(cz)]
		const [u, v] = [cx - x0, cz - z0]
		const i = z0 * vertsX + x0
		return (heights[i] * (1 - u) + heights[i + 1] * u) * (1 - v) + (heights[i + vertsX] * (1 - u) + heights[i + vertsX + 1] * u) * v
	}
	chosen(places).forEach(({ x, y, z, wayX, wayZ, size }, i) => {
		// (away from the sea; its crown, and the ground behind that)
		const along = (far: number) => height(x - wayX * far, z - wayZ * far)
		const steps = Array.from({ length: LONG + 1 }, (_, step) => (step / LONG) * FAR)
		const grounds = steps.map(along)
		const crown = Math.max(...grounds)
		if (crown - y > CROWN) return
		const top = grounds.indexOf(crown)
		const foot = grounds.findIndex((ground, step) => step > top && y - ground > FALL && ground - Math.min(...grounds.slice(step)) < 0.15)
		const first = grounds.findIndex((ground) => ground > y)
		if (foot < 0 || first < 0) return
		const start = shape.positions.length / 3
		for (let step = first; step <= foot; step++) {
			for (let k = 0; k <= WIDE; k++) {
				const across = (k / WIDE) * 2 - 1
				const wide = across * (size + steps[step] * 0.12) * 1.3
				const [px, pz] = [x - wayX * steps[step] - wayZ * wide, z - wayZ * steps[step] + wayX * wide]
				const normal = [height(px - 0.5, pz) - height(px + 0.5, pz), 1, height(px, pz - 0.5) - height(px, pz + 0.5)]
				const long = Math.hypot(...normal)
				const out = OVER + (step > top && grounds[step] < crown - 0.1 ? (grounds[step] - grounds[foot]) * CLAD : 0)
				shape.positions.push(...[px, height(px, pz), pz].map((at, part) => at + (normal[part] / long) * out))
				shape.normals.push(...normal.map((part) => part / long))
				shape.runs.push(across, steps[step], Math.max(crown - grounds[step], 0), i + 1)
				if (step === foot || k === WIDE) continue
				const a = start + (step - first) * (WIDE + 1) + k
				shape.indices.push(a, a + 1, a + WIDE + 1, a + 1, a + WIDE + 2, a + WIDE + 1)
			}
		}
	})
	return shape
}

export class Overwash {
	private drawn?: { geometry: Geometry; batch: Batch }

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		private readonly resources: Record<string, unknown>
	) {}

	/** Where the sea strikes, from now on */
	strike(places: readonly Struck[]): void {
		this.dispose()
		const { positions, normals, runs, indices } = overwashShape(this.terrain, places)
		if (!indices.length) return
		const { renderer, resources } = this
		const geometry = renderer.geometry({
			positions: new Float32Array(positions),
			normals: new Float32Array(normals),
			indices: new Uint32Array(indices),
			streams: { run: new Float32Array(runs) }
		})
		const material = renderer.kindMaterial(KIND, { bindings: SEA_BINDINGS, resources, backFaceCulling: false, blend: true, order: 0.6 })
		this.drawn = { geometry, batch: renderer.batch(geometry, material, new Float32Array(IDENTITY), 1) }
	}

	dispose(): void {
		this.drawn?.batch.dispose()
		this.drawn?.geometry.dispose()
		this.drawn = undefined
	}
}
