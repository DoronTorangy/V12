/** The far land, drawn: in the scene's own light, melting into the colour of the air. The sea over its bed is the water's (`water.ts`) */
import type { MaterialKind, Renderer } from '@v12-engine/render'
import type { FarShape } from './shape'
import { AIR, FAR_BINDINGS, FARTHER, IDENTITY } from './shading'

const LAND = /* wgsl */ `
${AIR}
${FARTHER}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) normal: vec3f,
	@location(2) paint: vec4f,
}
@vertex fn vertexMain(@location(0) position: vec3f, @location(1) normal: vec3f, @location(2) paint: vec4f) -> Out {
	var out: Out;
	out.clip = frame.viewProjection * vec4f(drawnAt(position), 1.0);
	out.at = position;
	out.normal = normal;
	out.paint = paint;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let away = distance(in.at, frame.eye.xyz);
	let level = clamp(log2(away / 90.0), 0.0, 5.0);
	// crags on the heights, finer than the ground's points
	let high = smoothstep(18.0, 70.0, in.at.y);
	let crag = vec2f(noiseAt(in.at.xz * 0.013, level * 0.5).g, noiseAt(in.at.zx * 0.0117 + 0.37, level * 0.5).g) - 0.5 + (vec2f(noiseAt(in.at.xz * 0.041, level * 0.5).g, noiseAt(in.at.zx * 0.037 + 0.71, level * 0.5).g) - 0.5) * 0.6;
	let normal = normalize(normalize(in.normal) + vec3f(crag.x, 0.0, crag.y) * high * 0.9);
	let broad = noiseAt(in.at.xz * 0.009, level).r;
	let fine = noiseAt(in.at.xz * 0.06, level).g;
	// a wood seen from afar: crowns light above, dark between
	let crowns = noiseAt(in.at.xz * 0.11, level).g;
	var colour = in.paint.rgb * (0.72 + 0.4 * broad + 0.22 * fine);
	if (in.paint.a > 1.5) {
		// a tree by itself: its leaves in clumps, light and dark
		let leaves = noiseAt(vec2f(in.at.x + in.at.y * 0.7, in.at.z - in.at.y * 0.6) * 0.31, clamp(level - 1.0, 0.0, 5.0)).g;
		colour = in.paint.rgb * (0.5 + 1.0 * leaves);
	} else {
		colour = mix(colour, colour * (0.45 + 1.1 * crowns), in.paint.a * 0.8);
	}
	let drift = noiseAt(in.at.xz * 0.0016 + far.wind.xy * 0.05, 0.0).r;
	let shadow = 1.0 - 0.45 * smoothstep(0.75 - 0.45 * far.cloudLit.w, 0.95 - 0.4 * far.cloudLit.w, drift);
	let sun = max(dot(normal, -frame.sunWay.xyz), 0.0) * shadow;
	let sky = mix(frame.groundColour.rgb, frame.skyColour.rgb, normal.y * 0.5 + 0.5);
	let light = min(frame.sunColour.rgb * sun + sky, vec3f(1.0));
	// mountains are painted with a lit side and a shaded one wherever the sun stands: a light from beside it, unclamped
	let toSun = -frame.sunWay.xyz;
	let aside = normalize(vec3f(toSun.x * 0.45 - toSun.z * 0.89, max(toSun.y, 0.3), toSun.x * 0.89 + toSun.z * 0.45));
	let form = smoothstep(-0.05, 0.75, dot(normal, aside));
	let painted = mix(sky * vec3f(0.46, 0.54, 0.74), min(sky * 0.55 + frame.sunColour.rgb * 0.5, vec3f(1.05)), form * (0.6 + 0.4 * shadow));
	colour *= mix(light, painted, high);
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), 1.0);
}
`

const KIND: MaterialKind = {
	name: 'oathbone far land',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'paint', format: 'float32x4' }
	],
	copyFloats: () => 0,
	view: () => LAND,
	cascade: () => undefined
}

/** The shapes of the far land, drawn with the numbers and the noise of `resources` */
export function drawLand(renderer: Renderer, resources: Record<string, unknown>, shapes: FarShape[]): { dispose(): void } {
	const material = renderer.kindMaterial(KIND, { bindings: FAR_BINDINGS, resources, backFaceCulling: false, order: 'last' })
	const drawn = shapes
		.filter((shape) => shape.indices.length)
		.map(({ positions, normals, paints, indices }) => {
			const geometry = renderer.geometry({ positions, normals, indices, streams: { paint: paints } })
			// (all round the map, and drawn nearer than it is: never out of the view)
			geometry.bounds([0, 0, 0], 1e9)
			return { geometry, batch: renderer.batch(geometry, material, new Float32Array(IDENTITY), 1) }
		})
	return {
		dispose() {
			for (const { batch, geometry } of drawn) {
				batch.dispose()
				geometry.dispose()
			}
		}
	}
}
