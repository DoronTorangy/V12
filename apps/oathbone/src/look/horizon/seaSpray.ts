/**
 * What water throws up: spray where the swell strikes a cliff, a quay or a rock in the sea, and off the front of a flood. Each
 * is a few flat clouds of drops that fly, fall and thin out, worked out on the card from the time alone: nothing is kept
 */
import type { Batch, Geometry, Material, MaterialKind, Renderer } from '@v12-engine/render'
import { alongPath, flood, pathPoint } from './flood'
import { LIE, SEEING_BINDINGS } from './seaShader'
import { AIR } from './shading'

/** A place the sea strikes: where, how high the water stands there, and which way it is thrown back */
export interface Struck {
	x: number
	y: number
	z: number
	wayX: number
	wayZ: number
	/** How far across it is struck, in cells */
	size: number
}

/** How many clouds of drops a blow throws up, how many places are struck at most, and how many clouds a flood's front has */
const EACH = 10
const MOST = 700
const FRONT = 760
/** How many clouds each thing in a flood's way throws up, and the gap it shoots out of */
const [STRIKE, JET] = [26, 220]

/** Which of the places are struck: not all, where there are too many */
export function chosen(places: readonly Struck[]): Struck[] {
	const step = Math.max(places.length / MOST, 1)
	return Array.from({ length: Math.min(places.length, MOST) }, (_, i) => places[Math.floor(i * step)])
}

/** Chance by two numbers, and when and how hard the sea strikes at a place by its number: the spray and what comes over agree */
export const BLOWS = /* wgsl */ `
fn chance(n: vec2f) -> vec4f {
	let p = fract(vec4f(n.xyxy) * vec4f(0.1031, 0.1030, 0.0973, 0.1099));
	let q = p + dot(p, p.wzxy + 33.33);
	return fract((q.xxyz + q.yzzw) * q.zywx);
}
// how long ago it was in seconds, how hard (0 to 1.5), which of its blows this is
fn blowAt(number: f32, at: vec2f) -> vec3f {
	let every = 5.2 + 2.6 * chance(vec2f(number, 3.0)).x;
	let count = far.breeze.z / every + chance(vec2f(number, 7.0)).y;
	let sea = clamp(far.sea.x * 1.1, 0.0, 1.5) * (1.0 - deadAt(at));
	return vec3f(fract(count) * every, smoothstep(0.45, 1.0, chance(vec2f(number, floor(count))).x) * sea, floor(count));
}
`

export const SPRAY = /* wgsl */ `
${AIR}
${LIE}
@group(1) @binding(5) var behind: texture_2d<f32>;
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) uv: vec2f,
	// how old it is (0 to 1), how much of it there is, its own number, how brown it is
	@location(2) how: vec4f,
}
${BLOWS}
@vertex fn vertexMain(
	@location(0) corner: vec3f,
	@location(1) world0: vec4f,
	@location(2) world1: vec4f,
	@location(3) world2: vec4f,
	@location(4) world3: vec4f,
	// which way it is thrown, how large, which cloud of its place it is (-1: a flood's front, -2: what is in its way, -3: the gap it shoots out of)
	@location(5) copy: vec4f,
) -> Out {
	var out: Out;
	out.clip = vec4f(0.0, 0.0, -2.0, 1.0);
	let place = world3.xyz;
	let number = world0.w;
	let time = far.breeze.z;
	var begun = place;
	var speed = vec3f(0.0);
	var much = 0.0;
	var life = 0.0;
	var size = 1.0;
	var brown = 0.0;
	var luck = vec4f(0.0);
	if (copy.w >= 0.0) {
		// ---- a wave strikes here every few seconds: harder, softer, or hardly at all
		let blow = blowAt(number, place.xz);
		luck = chance(vec2f(number * 7.0 + copy.w, blow.z + 17.0));
		let hard = blow.y;
		life = blow.x / (1.1 + 0.7 * luck.x) - luck.w * 0.12;
		if (hard < 0.05 || life < 0.0 || life > 1.0) { return out; }
		let aside = vec2f(-copy.y, copy.x);
		begun = place + vec3f(aside.x, 0.0, aside.y) * (luck.y - 0.5) * copy.z * 3.4;
		speed = vec3f(copy.x, 0.0, copy.y) * (0.4 + 1.6 * luck.z) * hard + vec3f(0.0, (3.2 + 4.2 * luck.x) * (0.4 + 0.6 * hard) * (0.72 + 0.3 * far.sea.x), 0.0);
		much = hard * (0.5 + 0.5 * luck.w);
		size = (0.5 + 0.95 * luck.y) * (0.45 + 0.6 * hard);
	} else if (copy.w < -1.5) {
		let clock = far.cloudShade.w;
		let every = 0.75 + 0.6 * chance(vec2f(number, 3.0)).x;
		let count = clock / every + chance(vec2f(number, 7.0)).y;
		luck = chance(vec2f(number, floor(count)));
		life = fract(count);
		let age = life * every;
		let high = far.flood.w * (1.0 - far.mud.w);
		if (far.flood.x < 0.5 || high < 0.3) { return out; }
		let way = copy.xy;
		let aside = vec2f(-way.y, way.x);
		if (copy.w < -2.5) {
			// ---- it shoots out of a gap: flat and hard, torn as it falls, until there is water enough before it
			let gone = far.flood.y - age * far.front.w;
			if (gone < 0.0) { return out; }
			much = 0.62 * smoothstep(17.0, 6.0, gone);
			if (much < 0.02) { return out; }
			let up = luck.z * luck.z;
			let across = (luck.x - 0.5) * copy.z;
			begun = place + vec3f(aside.x, 0.0, aside.y) * across + vec3f(0.0, up * world1.w, 0.0);
			let hard = (7.0 + 7.0 * luck.w) * (1.0 - 0.35 * up) * smoothstep(0.0, 2.0, gone + 0.6);
			speed = vec3f(way.x, 0.0, way.y) * hard + vec3f(aside.x, 0.0, aside.y) * across * 0.35 + vec3f(0.0, 0.6 + 2.2 * luck.y, 0.0);
			size = 0.5 + 1.2 * luck.y * luck.y;
			brown = 0.3 * far.lip.w;
		} else {
			// ---- it bursts on a house or a pier: up its wall, back and to both sides, hardest as it comes to it
			let past = far.flood.y - age * far.front.w - lieAt(place.xz).along + copy.z;
			if (past < 0.0 || past > 20.0) { return out; }
			let hard = smoothstep(0.0, 0.8, past) * smoothstep(20.0, 2.5, past);
			let side = (luck.x - 0.5) * 2.0;
			let face = place.xz - way * copy.z * (1.06 - 0.5 * side * side) + aside * side * copy.z * 1.05;
			let lie = lieAt(face);
			begun = vec3f(face.x, mix(lie.ground, wallAt(face, lie), 0.35 + 0.6 * luck.y), face.y);
			speed = vec3f(aside.x, 0.0, aside.y) * side * 3.0 - vec3f(way.x, 0.0, way.y) * (0.3 + 1.6 * luck.w) + vec3f(0.0, (3.6 + 6.4 * luck.z) * (0.35 + 0.65 * hard), 0.0);
			much = hard * 0.85;
			size = (0.55 + 1.0 * luck.y) * (0.6 + 0.16 * high);
			brown = 0.35 * far.lip.w;
		}
		life = age / every;
	} else {
		// ---- a flood's: all along its front, thrown forward and up, left behind as it falls
		let every = 1.0 + 0.6 * chance(vec2f(number, 3.0)).x;
		let count = far.cloudShade.w / every + chance(vec2f(number, 7.0)).y;
		luck = chance(vec2f(number, floor(count)));
		life = fract(count);
		let high = far.flood.w * (1.0 - far.mud.w);
		if (far.flood.x < 0.5 || high < 0.3) { return out; }
		let way = far.front.xy;
		let age = life * every;
		// (off its crest, or from its foot where it falls on the ground)
		let line = frontAt((luck.x - 0.5) * far.front.z * 0.97);
		let lie = lieAt(line);
		if (lie.ground > far.flood.z + 0.2) { return out; }
		let crest = step(0.38, luck.w);
		let front = line - way * (mix(-2.4, -0.9, crest) + luck.y * 1.5 + age * far.front.w * 0.35);
		begun = vec3f(front.x, mix(lie.ground + 0.2, wallAt(line, lie) + 0.1, crest), front.y);
		// (the wind tears it off its crest)
		let torn = far.breeze.xy * (2.0 + 5.5 * far.breeze.w) * crest;
		speed = vec3f(way.x, 0.0, way.y) * (0.5 + 2.0 * luck.w) + vec3f(torn.x, 1.2 + 3.4 * luck.z, torn.y);
		life = age / every;
		much = mix(0.55, 0.6, crest);
		size = (0.3 + 0.9 * luck.y * luck.y) * (0.45 + 0.2 * high) * mix(1.1, 0.8, crest);
		brown = 0.5 * far.lip.w;
	}
	let age = life * 1.25;
	let wind = far.breeze.xy * far.breeze.w * 2.2;
	begun += speed * age + vec3f(wind.x, 0.0, wind.y) * age * age * 0.6 + vec3f(0.0, -4.4 * age * age, 0.0);
	size *= 0.55 + 1.3 * sqrt(life);
	let now = speed + vec3f(wind.x, 0.0, wind.y) * age * 1.2 + vec3f(0.0, -8.8 * age, 0.0);
	let ray = normalize(begun - frame.eye.xyz);
	// (drawn out the way it flies)
	let flies = now - ray * dot(now, ray) + vec3f(0.0, 0.4, 0.0);
	let up = normalize(flies);
	let side = normalize(cross(up, ray));
	let at = begun + side * corner.x * size * 0.85 + up * corner.y * size * (1.0 + min(length(flies), 6.0) * 0.17);
	out.clip = frame.viewProjection * vec4f(at, 1.0);
	out.at = at;
	out.uv = corner.xy;
	out.uv.x *= select(1.0, -1.0, luck.z > 0.5);
	out.how = vec4f(life, much, luck.x * 13.0 + luck.w * 5.0, brown);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let edge = 1.0 - length(in.uv);
	if (edge <= 0.0) { discard; }
	let cloud = noiseAt(in.uv * 0.075 + in.how.z * 0.37, 0.0);
	// jets, along the way it flies, and the drops they are torn into
	let jet = noiseAt(vec2f(in.uv.x * 0.19, in.uv.y * 0.035) + in.how.z * 0.23, 0.0).g;
	let drops = textureSampleLevel(ripples, repeatSampler, vec2f(in.uv.x * 0.5, in.uv.y * 0.24) + in.how.z * 0.61, 0.0);
	let fine = textureSampleLevel(ripples, repeatSampler, in.uv * 0.9 + in.how.z * 0.23, 0.0);
	let shape = cloud.g * 0.6 + jet * 0.8 + drops.a * 0.55 + fine.b * 0.4 + edge * 0.42 - 1.0;
	let there = smoothstep(0.05 + in.how.x * 0.45, 0.55 + in.how.x * 0.5, shape) * smoothstep(0.0, 0.45, edge);
	let light = min(frame.sunColour.rgb * 0.5 + frame.skyColour.rgb, vec3f(1.0));
	let colour = mix(vec3f(0.86, 0.89, 0.9), far.mud.rgb * 1.9 + 0.1, in.how.w) * light * (0.72 + 0.35 * cloud.r);
	// (it melts into what stands behind it, with no edge where the two meet)
	let melts = smoothstep(0.0, 0.9, textureLoad(behind, vec2i(in.clip.xy), 0).r - 1.0 / in.clip.w);
	let alpha = there * in.how.y * (1.0 - in.how.x) * 0.76 * melts;
	if (alpha < 0.01) { discard; }
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), alpha);
}
`
const KIND: MaterialKind = {
	name: 'oathbone spray',
	streams: [],
	copyFloats: () => 4,
	view: () => SPRAY,
	cascade: () => undefined
}

export class SeaSpray {
	private readonly geometry: Geometry
	private readonly material: Material
	private struck?: Batch
	private strikes?: Batch
	private version = -1
	private readonly front: Batch

	constructor(
		private readonly renderer: Renderer,
		private readonly groundAt: (x: number, z: number) => number,
		resources: Record<string, unknown>
	) {
		const corners = [-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]
		this.geometry = renderer.geometry({ positions: new Float32Array(corners), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) })
		this.geometry.bounds([0, 0, 0], 1e9)
		this.material = renderer.kindMaterial(KIND, { bindings: SEEING_BINDINGS, resources, backFaceCulling: false, blend: true, order: 0.7 })
		this.front = this.batch(
			Array.from({ length: FRONT }, () => ({ x: 0, y: 0, z: 0, wayX: 0, wayZ: 0, size: 1 })),
			1,
			true
		)
		this.front.touch(0)
	}

	/** Where the sea strikes, from now on */
	strike(places: readonly Struck[]): void {
		this.struck?.dispose()
		const some = chosen(places)
		this.struck = some.length ? this.batch(some, EACH, false) : undefined
	}

	/** What stands in the flood's way, and the gap it comes out of */
	private inItsWay(): void {
		this.strikes?.dispose()
		this.strikes = undefined
		const { look } = flood
		if (!look) return
		const all: number[][] = []
		for (const { x, z, radius } of look.strikes ?? []) {
			const { wayX, wayZ } = pathPoint(look.path, alongPath(look.path, x, z).along)
			for (let i = 0; i < STRIKE; i++) all.push([x, 0, z, 0, wayX, wayZ, radius, -2])
		}
		if (look.jet) {
			const { x, z, width, height } = look.jet
			const { wayX, wayZ } = pathPoint(look.path, 0)
			for (let i = 0; i < JET; i++) all.push([x, this.groundAt(x, z), z, height, wayX, wayZ, width, -3])
		}
		if (!all.length) return
		const [matrices, extra] = [new Float32Array(all.length * 16), new Float32Array(all.length * 4)]
		all.forEach(([x, y, z, high, ...own], i) => {
			matrices.set([1, 0, 0, i + 1, 0, 1, 0, high, 0, 0, 1, 0, x, y, z, 1], i * 16)
			extra.set(own, i * 4)
		})
		this.strikes = this.renderer.batch(this.geometry, this.material, matrices, all.length, { extra })
	}

	private batch(places: readonly Struck[], each: number, ofFlood: boolean): Batch {
		const count = places.length * each
		const [matrices, extra] = [new Float32Array(count * 16), new Float32Array(count * 4)]
		places.forEach(({ x, y, z, wayX, wayZ, size }, i) => {
			for (let k = 0; k < each; k++) {
				const at = i * each + k
				// (its number where a matrix has nothing: the shader reads the place alone)
				matrices.set([1, 0, 0, i + 1, 0, 1, 0, 0, 0, 0, 1, 0, x, y, z, 1], at * 16)
				extra.set([wayX, wayZ, size, ofFlood ? -1 : k], at * 4)
			}
		})
		return this.renderer.batch(this.geometry, this.material, matrices, count, { extra })
	}

	frame(): void {
		if (this.version !== flood.version) {
			this.version = flood.version
			this.inItsWay()
		}
		const count = flood.look && flood.look.front > 0 && flood.rest < 1 ? FRONT : 0
		if (count !== this.front.count) this.front.touch(count)
	}

	dispose(): void {
		this.struck?.dispose()
		this.strikes?.dispose()
		this.front.dispose()
		this.geometry.dispose()
	}
}
