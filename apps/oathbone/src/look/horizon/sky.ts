/**
 * The sky: its colours, the sun or the moon, the stars, high streaks of cloud, a layer of clouds that drifts overhead
 * and banks of tall clouds round the horizon, each lit from where the sun stands. All of it is made where it is drawn,
 * so it turns with the hour and costs a few reads of one small picture for each pixel of open sky
 */
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/render'
import { FAR, FAR_BINDINGS } from './shading'

const SKY = /* wgsl */ `
${FAR}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) way: vec3f,
}
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	var out: Out;
	let clip = frame.viewProjection * vec4f(frame.eye.xyz + position, 1.0);
	// behind everything
	out.clip = vec4f(clip.xy, clip.w, clip.w);
	out.way = position;
	return out;
}

fn hash3(at: vec3f) -> f32 {
	var p = fract(at * vec3f(0.1031, 0.1030, 0.0973));
	p += dot(p, p.yxz + 33.33);
	return fract((p.x + p.y) * p.z);
}

fn stars(way: vec3f) -> f32 {
	let place = way * 190.0;
	let cell = floor(place);
	let pick = hash3(cell);
	let middle = cell + 0.3 + 0.4 * vec3f(hash3(cell + 7.0), hash3(cell + 13.0), hash3(cell + 29.0));
	let spark = smoothstep(0.32, 0.0, distance(place, middle));
	let twinkle = 0.75 + 0.25 * sin(far.high.w * (1.0 + 3.0 * pick) + pick * 90.0);
	return spark * smoothstep(0.988, 1.0, pick) * twinkle;
}

// How thick the drifting layer is over a place of it
fn layerAt(at: vec2f, level: f32) -> f32 {
	let body = noiseAt(at * 0.09, level).r;
	let billow = noiseAt(at * 0.37 + 0.4, level).g;
	let cover = far.cloudLit.w;
	return smoothstep(0.0, 0.5, body * 0.66 + billow * 0.34 - (0.76 - 0.6 * cover));
}

// A bank of tall clouds round the horizon: how much of it is at a place (around, up)
fn bankAt(around: f32, up: f32, tall: f32, seed: f32) -> f32 {
	let mass = noiseAt(vec2f(around * 2.0 + seed, seed), 0.0).r;
	let billow = noiseAt(vec2f(around * 6.0 + seed, up * 2.6 + seed), 0.0).g;
	let small = noiseAt(vec2f(around * 19.0, up * 8.0 + seed), 0.0).g;
	let top = tall * smoothstep(0.62 - 0.45 * far.cloudLit.w, 0.95, mass) * 1.7;
	return smoothstep(-0.01, 0.075, top - up + (billow - 0.55) * 0.13 + (small - 0.5) * 0.05);
}

@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let way = normalize(in.way);
	let toSun = -frame.sunWay.xyz;
	let up = way.y;
	var colour = airColour(way);

	// the sun's face, or the moon's with its halo
	let near = dot(way, toSun);
	let moon = far.glow.w;
	let face = mix(smoothstep(0.99935, 0.99965, near), smoothstep(0.99925, 0.9994, near) * (0.8 + 0.35 * noiseAt(way.xy * 9.0, 0.0).r), moon);
	let halo = pow(max(near, 0.0), mix(900.0, 260.0, moon)) * mix(0.5, 0.35, moon);
	colour += far.low.w * stars(way) * vec3f(0.9, 0.95, 1.1) * smoothstep(0.02, 0.3, up) * (1.0 - face);
	colour = mix(colour, mix(vec3f(1.5, 1.32, 1.0), vec3f(1.15, 1.2, 1.3), moon), face) + far.glow.rgb * halo;

	if (up > 0.0) {
		let lean = normalize(toSun.xz + vec2f(0.0001));
		// high streaks, thin and slow
		let high = way.xz / (up + 0.22);
		let streak = noiseAt(vec2f(dot(high, vec2f(0.8, 0.6)) * 0.06, dot(high, vec2f(-0.6, 0.8)) * 0.32) + far.wind.xy * 0.2, 0.0);
		colour = mix(colour, far.cloudLit.rgb, smoothstep(0.52, 0.9, streak.r) * 0.38 * smoothstep(0.05, 0.4, up));

		// the drifting layer: thinner, hazier and finer towards the horizon
		let place = way.xz / (up + 0.1) + far.wind.xy;
		let level = clamp(log2(0.12 / (up + 0.02)), 0.0, 4.0);
		let thick = layerAt(place, level);
		if (thick > 0.0) {
			let behind = layerAt(place + lean * 0.28, level);
			let lit = clamp(0.62 + (thick - behind) * 0.9 - thick * 0.22 + 0.3 * pow(max(near, 0.0), 8.0), 0.0, 1.0);
			let cloud = mix(mix(far.cloudShade.rgb, far.cloudLit.rgb, lit), airColour(way), 0.55 * smoothstep(0.35, 0.05, up));
			colour = mix(colour, cloud, thick * 0.94 * smoothstep(0.04, 0.2, up));
		}
	}

	// the banks: the far one paler than the near one, both sunk in the air at their feet
	let around = atan2(way.z, way.x) / 6.28318531;
	for (var i = 0; i < 2; i++) {
		let seed = 0.37 + 0.41 * f32(i);
		let tall = select(0.2, 0.13, i == 1);
		// (whole turns of the picture, so that it meets itself behind)
		let drift = far.wind.z * (0.6 + 0.6 * f32(i));
		let there = bankAt(around + drift, up, tall, seed);
		if (there <= 0.0 || up < -0.02) { continue; }
		// lit from the sun's side and from above, by how the billows stand out from each other
		let side = sign(toSun.x * way.z - toSun.z * way.x);
		let toLight = bankAt(around + drift - side * 0.006, up + 0.02, tall, seed);
		let puff = noiseAt(vec2f((around + drift) * 6.0 + seed, up * 2.6 + seed), 0.0).g;
		let lit = clamp(0.35 + (there - toLight) * 0.8 + (puff - 0.5) * 1.3 + up * 1.8, 0.0, 1.0);
		let sunk = mix(0.72, 0.4, f32(i)) * smoothstep(0.2, 0.0, up) + 0.12;
		colour = mix(colour, mix(mix(far.cloudShade.rgb, far.cloudLit.rgb, lit), airColour(way), sunk), there * smoothstep(-0.02, 0.05, up));
	}
	return vec4f(worldSpace(colour), 1.0);
}
`

const KIND: MaterialKind = { name: 'oathbone sky', streams: [], copyFloats: () => 0, view: () => SKY, cascade: () => undefined }

const REACH = 1000
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]

/** A box round the eye: a pixel's way out is the same whatever the shape */
function boxAround(): { positions: Float32Array; indices: Uint32Array } {
	const corner = (i: number) => [i & 1 ? REACH : -REACH, i & 2 ? REACH : -REACH, i & 4 ? REACH : -REACH]
	const sides = [
		[0, 1, 3, 2],
		[4, 5, 7, 6],
		[0, 1, 5, 4],
		[2, 3, 7, 6],
		[0, 2, 6, 4],
		[1, 3, 7, 5]
	]
	return {
		positions: new Float32Array([0, 1, 2, 3, 4, 5, 6, 7].flatMap(corner)),
		indices: new Uint32Array(sides.flatMap(([a, b, c, d]) => [a, b, c, a, c, d]))
	}
}

/** The sky, drawn with the numbers and the noise of `resources` */
export function drawSky(renderer: Renderer, resources: Record<string, unknown>): { dispose(): void } {
	const geometry: Geometry = renderer.geometry(boxAround())
	geometry.bounds([0, 0, 0], 1e9)
	const material: Material = renderer.kindMaterial(KIND, { bindings: FAR_BINDINGS, resources, backFaceCulling: false, order: 'last' })
	const batch: Batch = renderer.batch(geometry, material, new Float32Array(IDENTITY), 1)
	return {
		dispose() {
			batch.dispose()
			geometry.dispose()
		}
	}
}
