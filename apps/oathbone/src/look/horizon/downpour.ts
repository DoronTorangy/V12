/**
 * What `tempest.ts` says, drawn: the rain about the eye, the crowns it throws up where it lands, a bolt of lightning, and the bank of fog that stands round
 * it all and hides where the land ends. All of it is worked out on the card from a drop's number and the clock: nothing is kept from one frame to the next
 */
import { RIPPLE_SIZE, ripplePicture } from '@v12-engine/client'
import type { Terrain } from '@v12-engine/engine'
import type { Batch, DataTexture, Geometry, Material, MaterialKind, Renderer, Uniforms } from '@v12-engine/render'
import { PuddleMirror } from './puddleMirror'
import { STORM, STORM_BINDINGS, STORM_FLOATS } from './stormShader'
import { tempest } from './tempest'
import { WetGround } from './wetGround'

/** Drops near the eye, drops further off (each a stroke for many), and crowns on the ground */
const [NEAR, OFF, CROWNS] = [7000, 7000, 3000]
/** The bank of fog is so many pieces of a ring, so far off */
const [PIECES, RING] = [32, 120]

const COPIES = /* wgsl */ `
	@location(0) corner: vec3f,
	@location(1) world0: vec4f,
	@location(2) world1: vec4f,
	@location(3) world2: vec4f,
	@location(4) world3: vec4f,
`

const DROPS = /* wgsl */ `
${STORM}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) at: vec3f,
	@location(2) much: f32,
}
@vertex fn vertexMain(${COPIES}) -> Out {
	var out: Out;
	out.clip = vec4f(0.0, 0.0, -2.0, 1.0);
	let number = world0.w;
	let off = step(${NEAR}.5, number);
	let luck = chance(vec2f(number, 11.0));
	let more = chance(vec2f(number, 29.0));
	if (more.w > storm.now.z) { return out; }
	// they are in a box about the eye, and what leaves it comes in again on the other side
	let box = mix(vec3f(17.0, 11.0, 17.0), vec3f(62.0, 26.0, 62.0), off);
	let middle = frame.eye.xyz + vec3f(storm.looks.x, 0.0, storm.looks.y) * box.x * 0.4 + vec3f(0.0, box.y * 0.12, 0.0);
	let falls = vec3f(storm.wind.x * (0.8 + 0.4 * luck.w), -(11.5 + 4.0 * more.x), storm.wind.y * (0.8 + 0.4 * luck.w));
	let place = middle + (fract((luck.xyz * box + falls * storm.now.x - middle) / box + 0.5) - 0.5) * box;
	let ray = place - frame.eye.xyz;
	let away = length(ray);
	let way = ray / away;
	// as long as it falls while a shutter is open; never thinner than a pixel, but fainter for it
	let long = length(falls) * mix(0.021, 0.034, off) * clamp(storm.now.y, 0.12, 1.4);
	let along = normalize(falls);
	let side = normalize(cross(along, way));
	let pixel = away * 0.00085;
	let wide = mix(0.0022, 0.0055, off) * (0.7 + 0.9 * more.y);
	let at = place + side * corner.x * max(wide, pixel) + along * corner.y * long * 0.5;
	out.clip = frame.viewProjection * vec4f(at, 1.0);
	out.uv = corner.xy;
	out.at = at;
	// (it comes in sheets)
	let sheet = 0.45 + 1.1 * noiseAt((place.xz - storm.wind.xy * storm.now.x) * 0.018, 0.0).r;
	let edge = smoothstep(0.5, 0.36, max(abs(place.x - middle.x), abs(place.z - middle.z)) / box.x);
	out.much = sheet * edge * smoothstep(0.9, 2.8, away) * min(wide / pixel, 1.0) * mix(0.6, 0.3, off);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let way = normalize(in.at - frame.eye.xyz);
	let shape = (1.0 - in.uv.x * in.uv.x) * smoothstep(1.0, 0.55, abs(in.uv.y));
	let light = lightOn(way);
	let alpha = shape * in.much * worldHazeShare(distance(in.at, frame.eye.xyz) * 0.8);
	return vec4f(worldSpace(min(light * 1.15 + 0.03, vec3f(1.0))), alpha);
}
`

const SPLASHES = /* wgsl */ `
${STORM}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) at: vec3f,
	// how old it is (0 to 1), its own number, how much there is of it
	@location(2) how: vec3f,
}
@vertex fn vertexMain(${COPIES}) -> Out {
	var out: Out;
	out.clip = vec4f(0.0, 0.0, -2.0, 1.0);
	let number = world0.w;
	let luck = chance(vec2f(number, 3.0));
	let every = 0.26 + 0.2 * luck.x;
	let count = storm.now.x / every + luck.y;
	let one = chance(vec2f(number * 1.7, floor(count) - 9000.0 * floor(count / 9000.0)));
	if (one.w > storm.now.z) { return out; }
	let life = fract(count);
	// thick about the eye, thinner further off
	let box = select(12.0, 34.0, luck.z > 0.55);
	let middle = frame.eye.xz + storm.looks.xy * box * 0.42;
	let place = middle + (fract((one.xy * box - middle) / box + 0.5) - 0.5) * box;
	let ground = landAt(place);
	let begun = vec3f(place.x, max(ground, select(-1e3, storm.wind.z, distance(place, storm.wet.xy) < storm.wind.w)) + 0.02, place.y);
	let ray = begun - frame.eye.xyz;
	let away = length(ray);
	let size = (0.03 + 0.06 * one.z * one.z) * (0.45 + 0.75 * sqrt(life)) * (1.0 + away * 0.018);
	let side = normalize(cross(vec3f(0.0, 1.0, 0.0), ray));
	let at = begun + side * corner.x * size + vec3f(0.0, (corner.y + 1.0) * size * 0.72, 0.0);
	out.clip = frame.viewProjection * vec4f(at, 1.0);
	out.uv = corner.xy;
	out.at = at;
	out.how = vec3f(life, luck.w * 40.0 + one.x * 7.0, smoothstep(0.4, 1.2, away) * worldHazeShare(away));
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// a crown: a few thin jets thrown out from one foot, broken into drops as they fall apart, and the ring it leaves
	let foot = vec2f(in.uv.x, (in.uv.y + 1.0) * 0.5);
	var shape = 0.0;
	for (var i = 0; i < 6; i++) {
		let luck = chance(vec2f(in.how.y, f32(i) + 1.0));
		let lean = (f32(i) - 2.5) * 0.3 + (luck.x - 0.5) * 0.34;
		let high = (0.35 + 0.6 * luck.y * luck.y) * 4.0 * in.how.x * (1.0 - in.how.x) + 0.03;
		let tip = vec2f(lean * (0.3 + 1.1 * in.how.x), high * (1.0 - abs(lean) * 0.5));
		let t = clamp(dot(foot, tip) / dot(tip, tip), 0.0, 1.0);
		let broken = smoothstep(0.25, 0.75, sin(t * 11.0 + luck.z * 6.0) * 0.5 + 0.9 - in.how.x * 1.3);
		shape = max(shape, smoothstep(0.045, 0.0, length(foot - tip * t)) * (0.25 + 0.6 * t) * broken);
	}
	shape = max(shape, smoothstep(0.16, 0.0, abs(length(vec2f(foot.x, foot.y * 5.0)) - in.how.x * 0.8)) * 0.35);
	let alpha = shape * in.how.z * (1.0 - in.how.x * in.how.x) * 0.5;
	if (alpha < 0.01) { discard; }
	return vec4f(worldSpace(min(lightOn(normalize(in.at - frame.eye.xyz)) * 1.1 + 0.02, vec3f(1.0))), alpha);
}
`

const BANK = /* wgsl */ `
${STORM}
struct Out { @builtin(position) clip: vec4f, @location(0) at: vec3f }
@vertex fn vertexMain(${COPIES}) -> Out {
	let round = (world0.w + corner.x * 0.505) * ${(2 * Math.PI) / PIECES};
	let at = vec3f(frame.eye.x + sin(round) * ${RING}.0, frame.eye.y + corner.y * 72.0, frame.eye.z + cos(round) * ${RING}.0);
	return Out(frame.viewProjection * vec4f(at, 1.0), at);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let way = normalize(in.at - frame.eye.xyz);
	let round = atan2(way.x, way.z) / 6.2832;
	// its upper edge is torn, and goes with the wind
	let torn = noiseAt(vec2f(round * 5.0 + storm.now.x * 0.0035, way.y * 1.3), 1.0).r * 0.65 + noiseAt(vec2f(round * 17.0 + storm.now.x * 0.008, way.y * 3.1 + 0.4), 1.0).g * 0.35;
	let thick = smoothstep(0.46, 0.05, way.y + (torn - 0.5) * 0.3);
	let flat = normalize(vec3f(way.x, 0.0001, way.z));
	let colour = airColour(flat) * (0.9 + 0.22 * torn);
	return vec4f(worldSpace(min(colour, vec3f(1.0))), thick * step(0.0, storm.now.z));
}
`

const BOLT = /* wgsl */ `
${STORM}
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vertexMain(${COPIES}) -> Out {
	let foot = vec3f(storm.bolt.x, storm.strike.z, storm.bolt.y);
	let ray = foot - frame.eye.xyz;
	let side = normalize(vec3f(ray.z, 0.0, -ray.x));
	let at = foot + side * corner.x * storm.bolt.w + vec3f(0.0, (corner.y + 1.0) * 0.5 * storm.bolt.z, 0.0);
	return Out(frame.viewProjection * vec4f(at, 1.0), vec2f(corner.x * storm.bolt.w, (corner.y + 1.0) * 0.5 * storm.bolt.z));
}
// how far to the side its way has strayed at a height: large bends, small ones on them
fn strays(high: f32, seed: f32) -> f32 {
	var out = 0.0;
	var reach = 3.4;
	var step = 7.0;
	for (var i = 0; i < 5; i++) {
		let at = high / step + seed * 3.7;
		let one = chance(vec2f(floor(at), seed + f32(i) * 5.0)).x;
		let two = chance(vec2f(floor(at) + 1.0, seed + f32(i) * 5.0)).x;
		out += (mix(one, two, fract(at)) - 0.5) * reach;
		reach *= 0.52;
		step *= 0.46;
	}
	return out;
}
fn glowOf(away: f32, wide: f32) -> f32 {
	return smoothstep(wide, wide * 0.25, away) + 0.16 * wide / (away + wide * 0.8) + 0.05 * exp(-away * 0.42);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let seed = storm.strike.y;
	let high = in.uv.y;
	let top = storm.bolt.z;
	var much = glowOf(abs(in.uv.x - strays(high, seed)), 0.17);
	// its branches leave it on the way down, and die in the air
	for (var i = 0; i < 6; i++) {
		let luck = chance(vec2f(seed + 0.5, f32(i) + 2.0));
		let leaves = top * (0.3 + 0.66 * luck.x);
		let long = top * (0.12 + 0.26 * luck.y);
		let down = leaves - high;
		if (down < 0.0 || down > long) { continue; }
		let line = strays(leaves, seed) + sign(luck.z - 0.5) * down * (0.45 + 0.7 * luck.w) + strays(high * 1.3, seed + 9.0 + f32(i)) * smoothstep(0.0, 6.0, down) - strays(leaves * 1.3, seed + 9.0 + f32(i)) * smoothstep(0.0, 6.0, down);
		much += glowOf(abs(in.uv.x - line), 0.075) * 0.7 * (1.0 - down / long);
	}
	let edge = smoothstep(storm.bolt.w, storm.bolt.w * 0.6, abs(in.uv.x)) * smoothstep(top, top * 0.8, high);
	return vec4f(vec3f(0.78, 0.88, 1.0) * (0.75 + min(much, 1.5) * 1.7), clamp(much * edge * storm.strike.x, 0.0, 1.0));
}
`

const kind = (name: string, source: string): MaterialKind => ({
	name,
	streams: [],
	copyFloats: () => 0,
	view: () => source,
	cascade: () => undefined
})

export class Downpour {
	private readonly numbers: Uniforms
	private readonly quad: Geometry
	private lands?: DataTexture
	private ripples?: DataTexture
	private drops?: Batch
	private splashes?: Batch
	private bolt?: Batch
	private bank?: Batch
	private ground?: WetGround
	private readonly mirror: PuddleMirror
	private disposed = false

	constructor(
		private readonly renderer: Renderer,
		private readonly terrain: Terrain,
		private readonly resources: Record<string, unknown>
	) {
		this.mirror = new PuddleMirror(renderer)
		this.numbers = renderer.uniforms(new Float32Array(STORM_FLOATS))
		this.quad = renderer.geometry({
			positions: new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]),
			indices: new Uint32Array([0, 1, 2, 0, 2, 3])
		})
		this.quad.bounds([0, 0, 0], 1e9)
		void this.start()
	}

	private async start(): Promise<void> {
		const { renderer, terrain } = this
		const { vertsX: width, vertsZ: height, heights } = terrain
		const [lands, ripples] = await Promise.all([
			renderer.texture({ width, height, format: 'r32float', label: 'how the land lies' }),
			renderer.texture({ width: RIPPLE_SIZE, height: RIPPLE_SIZE, format: 'rgba8unorm', mips: true, label: 'ripples of puddles' })
		])
		if (this.disposed) return [lands, ripples].forEach((texture) => texture.dispose())
		lands.write(Float32Array.from(heights))
		ripples.write(ripplePicture())
		ripples.mips()
		Object.assign(this, { lands, ripples })
		const resources = { ...this.resources, storm: this.numbers.resource, lands: lands.resource, ripples: ripples.resource }
		this.ground = new WetGround(renderer, terrain, resources)
		const material = (name: string, source: string, order: number): Material =>
			renderer.kindMaterial(kind(name, source), { bindings: STORM_BINDINGS, resources, backFaceCulling: false, blend: true, order })
		// (behind all else that is seen through)
		this.bank = this.many(material('oathbone fog bank', BANK, 0.05), PIECES)
		this.bolt = this.many(material('oathbone bolt', BOLT, 0.45), 1)
		this.splashes = this.many(material('oathbone splashes', SPLASHES, 0.8), CROWNS)
		this.drops = this.many(material('oathbone rain', DROPS, 0.9), NEAR + OFF)
	}

	/** So many of a quad, each told its number where a matrix has nothing */
	private many(material: Material, count: number): Batch {
		const matrices = new Float32Array(count * 16)
		for (let i = 0; i < count; i++) matrices.set([1, 0, 0, i + 1, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], i * 16)
		return this.renderer.batch(this.quad, material, matrices, count)
	}

	/** Every frame there is a storm in */
	frame(): void {
		const { wet, clock, rate, rain, wind, flash, bolt } = tempest
		const { data } = this.numbers
		const { viewProjection: m } = this.renderer
		// (which way the eye looks, over the ground: the last row of what turns the world into the picture is its depth)
		const [lookX, lookZ] = [m[3], m[11]]
		const long = Math.hypot(lookX, lookZ) || 1
		data.set([clock, rate, rain, flash], 0)
		data.set([wind.x, wind.z, wet?.level ?? -1e3, wet?.pools ?? 0], 4)
		data.set([wet?.middle.x ?? 0, wet?.middle.z ?? 0, wet?.reach ?? 0, 0], 8)
		data.set(bolt ? [bolt.x, bolt.z, bolt.high, bolt.wide, bolt.bright, bolt.seed, this.landAt(bolt.x, bolt.z), 0] : [0, 0, 0, 0, 0, 0, 0, 0], 12)
		data.set([lookX / long, lookZ / long, 0, 0], 20)
		this.numbers.write()
		this.shows(this.bolt, bolt && bolt.bright > 0 ? 1 : 0)
		this.shows(this.bank, wet ? PIECES : 0)
		this.shows(this.drops, wet && rain > 0 ? NEAR + OFF : 0)
		this.shows(this.splashes, wet && rain > 0 ? CROWNS : 0)
		this.ground?.frame(wet)
		this.mirror.frame()
	}

	private shows(batch: Batch | undefined, count: number): void {
		if (batch && batch.count !== count) batch.touch(count)
	}

	private landAt(x: number, z: number): number {
		const { vertsX, vertsZ, heights } = this.terrain
		return heights[Math.min(Math.max(Math.round(z), 0), vertsZ - 1) * vertsX + Math.min(Math.max(Math.round(x), 0), vertsX - 1)]
	}

	dispose(): void {
		this.disposed = true
		for (const each of [this.drops, this.splashes, this.bolt, this.bank, this.ground, this.mirror, this.quad, this.lands, this.ripples])
			each?.dispose()
		this.numbers.dispose()
	}
}
