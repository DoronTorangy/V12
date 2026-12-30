/**
 * The ground in a downpour (`tempest.ts`): mud with a film of water on it that throws the light back, and where it is hollow puddles, with the rings the
 * rain makes in them and the sky lying in them. A sheet a hair over the ground; what stands behind a puddle is seen in it by a pass over the picture
 * (`puddleMirror.ts`)
 */
import type { Terrain } from '@v12-engine/engine'
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/render'
import { IDENTITY } from './shading'
import { RINGS, STORM, STORM_BINDINGS } from './stormShader'
import type { Wet } from './tempest'

const SHEET = /* wgsl */ `
${STORM}
${RINGS}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f, @location(1) up: vec3f }
@vertex fn vertexMain(@location(0) position: vec3f, @location(1) normal: vec3f) -> Out {
	return Out(frame.viewProjection * vec4f(position, 1.0), position, normal);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let ray = in.at - frame.eye.xyz;
	let away = length(ray);
	let way = ray / away;
	let place = in.at.xz;
	let share = worldHazeShare(away);
	let there = smoothstep(storm.wet.z, storm.wet.z - 8.0, distance(place, storm.wet.xy)) * share;
	if (there < 0.004) { discard; }
	let broad = noiseAt(place * 0.031, 0.0);
	let fine = noiseAt(place * 0.19 + 0.37, 0.0);
	let grit = noiseAt(place * 0.83, 0.0);
	// ---- standing water: where the ground is lower than it, its shore frayed by what lies in the mud
	let over = storm.wind.z - in.at.y + (fine.g - 0.5) * 0.075 + (grit.r - 0.5) * 0.03;
	let hollow = smoothstep(0.0, 0.018, over) * smoothstep(storm.wind.w, storm.wind.w - 3.0, distance(place, storm.wet.xy));
	// (and in every footprint a little of it, where the ground is flat enough to hold it)
	let trodden = noiseAt(place * 0.27 + 0.63, 0.0).g * 0.6 + noiseAt(place * 0.61 + 0.11, 0.0).g * 0.4;
	let prints = smoothstep(0.55, 0.585, trodden) * smoothstep(0.95, 0.985, in.up.y);
	let pool = max(hollow, prints * 0.9);
	let shore = smoothstep(-0.05, 0.0, over) * (1.0 - pool);
	// ---- which way each bit of it faces
	let near = smoothstep(26.0, 6.0, away);
	let shiver = textureSampleLevel(ripples, repeatSampler, place * 0.42 + storm.wind.xy * storm.now.x * 0.045, 0.0).rg - 0.5;
	let struck = (rings(place, storm.now.x, 0.42) + rings(place + 5.3, storm.now.x + 0.31, 0.27) * 0.8) * storm.now.z * near;
	let e = 0.05;
	let lumps = vec2f(noiseAt((place + vec2f(e, 0.0)) * 0.83, 0.0).r - grit.r, noiseAt((place + vec2f(0.0, e)) * 0.83, 0.0).r - grit.r) * 2.6
		+ vec2f(noiseAt((place + vec2f(e, 0.0)) * 2.9, 0.0).g - noiseAt(place * 2.9, 0.0).g, noiseAt((place + vec2f(0.0, e)) * 2.9, 0.0).g - noiseAt(place * 2.9, 0.0).g) * 1.1 * near;
	let water = normalize(vec3f(shiver.x * 0.05 + struck.x * 0.34, 1.0, shiver.y * 0.05 + struck.y * 0.34));
	let mud = normalize(in.up + vec3f(-lumps.x, 0.0, -lumps.y));
	let up = normalize(mix(mud, water, pool));
	let back = reflect(way, up);
	let level = vec3f(back.x, abs(back.y), back.z);
	// ---- what it throws back: the sky, and the light behind the fighters as a road over the ground
	let grazing = pow(1.0 - clamp(dot(-way, up), 0.0, 1.0), 4.0);
	let sun = max(dot(back, -frame.sunWay.xyz), 0.0);
	let lit = sunlit(in.at, away);
	let sky = airColour(level) * 1.5 + frame.skyColour.rgb * 0.07;
	let road = frame.sunColour.rgb * (pow(sun, 90.0) * 1.7 + pow(sun, 14.0) * 0.26) * lit;
	let blood = smoothstep(0.52, 0.6, noiseAt(place * 0.066 + 0.21, 0.0).g * 0.62 + fine.g * 0.3 + grit.r * 0.08) * smoothstep(26.0, 14.0, distance(place, storm.wet.xy));
	let film = 0.35 + 0.65 * smoothstep(0.35, 0.7, broad.r * 0.6 + fine.r * 0.5);
	let mirror = mix(0.3, 0.95, grazing);
	// a puddle is dark mud under a mirror; the rest is mud, darker for the wet, that glints
	let deep = mix(vec3f(0.026, 0.028, 0.032), vec3f(0.05, 0.004, 0.005), max(blood * 0.8, 0.3 * smoothstep(0.5, 0.7, broad.g)));
	let still = deep * min(frame.skyColour.rgb + 0.2, vec3f(0.75)) + sky * mirror + road * 1.1;
	let glints = frame.sunColour.rgb * (pow(sun, 34.0) * 1.5 + pow(sun, 7.0) * 0.15) * lit * film + sky * grazing * 0.55 * film;
	// (what lies under it is darkened, a road of light laid over it; blood hides it)
	let bright = max(glints.r, max(glints.g, glints.b));
	let stain = mix(vec3f(0.013, 0.014, 0.017), vec3f(0.062, 0.0045, 0.005), blood) * (frame.skyColour.rgb + 0.25);
	let hides = mix(mix(0.42, 0.62, shore) * (0.6 + 0.4 * film), 0.86, blood);
	let ground = clamp(hides + bright, 0.0, 0.95);
	let colour = mix(stain + glints / ground, still, pool);
	let alpha = mix(ground, clamp(0.74 + 0.25 * smoothstep(0.0, 0.08, over), 0.0, 0.97), pool) * there;
	// (however hard the light lies on it, water in the mud stays grey: white, it reads as snow)
	let most = max(colour.r, max(colour.g, colour.b));
	return vec4f(shaded(worldMist(worldSpace(colour * 0.4 / (0.4 + most)), in.at), in.at), alpha);
}
`
const KIND: MaterialKind = {
	name: 'oathbone wet hill',
	streams: [{ name: 'normal', format: 'float32x3' }],
	copyFloats: () => 0,
	view: () => SHEET,
	cascade: () => undefined
}

export class WetGround {
	private readonly material: Material
	private drawn?: { geometry: Geometry; batch: Batch }
	private of?: Wet

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		resources: Record<string, unknown>
	) {
		// (under the water's own sheet, over the engine's marks on the ground)
		this.material = renderer.kindMaterial(KIND, { bindings: STORM_BINDINGS, resources, backFaceCulling: false, blend: true, order: 0.4 })
	}

	/** Every frame: the sheet is made where the ground is wet, once */
	frame(wet: Wet | undefined): void {
		if (wet === this.of) return
		this.of = wet
		this.drop()
		if (wet) this.make(wet)
	}

	private make({ middle, reach }: Wet): void {
		const { width, depth, vertsX, heights } = this.terrain
		const [x0, z0] = [Math.max(Math.floor(middle.x - reach), 1), Math.max(Math.floor(middle.z - reach), 1)]
		const [x1, z1] = [Math.min(Math.ceil(middle.x + reach), width - 1), Math.min(Math.ceil(middle.z + reach), depth - 1)]
		const across = x1 - x0 + 1
		const [positions, normals, indices]: number[][] = [[], [], []]
		for (let z = z0; z <= z1; z++)
			for (let x = x0; x <= x1; x++) {
				const i = z * vertsX + x
				const [dx, dz] = [(heights[i + 1] - heights[i - 1]) / 2, (heights[i + vertsX] - heights[i - vertsX]) / 2]
				const long = Math.hypot(dx, 1, dz)
				positions.push(x, heights[i] + 0.022, z)
				normals.push(-dx / long, 1 / long, -dz / long)
			}
		for (let z = 0; z < z1 - z0; z++)
			for (let x = 0; x < x1 - x0; x++) {
				const a = z * across + x
				indices.push(a, a + 1, a + across, a + 1, a + across + 1, a + across)
			}
		const geometry = this.renderer.geometry({
			positions: new Float32Array(positions),
			normals: new Float32Array(normals),
			indices: new Uint32Array(indices)
		})
		this.drawn = { geometry, batch: this.renderer.batch(geometry, this.material, new Float32Array(IDENTITY), 1) }
	}

	private drop(): void {
		this.drawn?.batch.dispose()
		this.drawn?.geometry.dispose()
		this.drawn = undefined
	}

	dispose(): void {
		this.drop()
	}
}
