/**
 * The front of a flood: a ribbon along the line it has come to, shaped as a wave that breaks — a long back, a crest, a lip that
 * hangs over a hollow face, a foot that churns. By itself because the sheet of the water is a height at each place, which has
 * no overhang, and is coarse far from the eye; it lies over the sheet's own edge
 */
import type { Batch, Geometry, MaterialKind, Renderer } from '@v12-engine/render'
import { flood } from './flood'
import { GREEN, LIE, SEA_BINDINGS } from './seaShader'
import { AIR, IDENTITY } from './shading'

/** How many pieces it is cut in along its line, and from its back to its foot */
const [ALONG, OVER] = [300, 34]
/** Its shape from behind to its foot: how far forward (for a front one cell high), how high (1 is its crest), broken and curling */
const SHAPE: [curl: [number, number], broken: [number, number]][] = [
	[
		[-2.7, 0.9],
		[-2.7, 0.9]
	],
	[
		[-2.1, 0.94],
		[-2.1, 0.94]
	],
	[
		[-1.3, 0.98],
		[-1.4, 0.97]
	],
	[
		[-0.6, 1.04],
		[-0.8, 0.98]
	],
	[
		[-0.1, 1.07],
		[-0.4, 0.93]
	],
	[
		[0.26, 1.0],
		[-0.12, 0.82]
	],
	[
		[0.42, 0.85],
		[0.06, 0.68]
	],
	[
		[0.36, 0.74],
		[0.17, 0.54]
	],
	[
		[0.2, 0.64],
		[0.27, 0.42]
	],
	[
		[0.12, 0.46],
		[0.36, 0.3]
	],
	[
		[0.17, 0.27],
		[0.46, 0.18]
	],
	[
		[0.36, 0.1],
		[0.58, 0.07]
	],
	[
		[0.6, -0.06],
		[0.74, -0.06]
	]
]

export const FLOOD_FRONT = /* wgsl */ `
${AIR}
${LIE}
const SHAPE = array<vec4f, ${SHAPE.length}>(${SHAPE.map(([curl, broken]) => `vec4f(${[...curl, ...broken].join(', ')})`).join(', ')});
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	@location(1) normal: vec3f,
	// how far across, how far over it (0 its back, 1 its foot), how high (1 its crest), how much it curls
	@location(2) how: vec4f,
	// how long the way over it is here, how high it is in cells
	@location(3) size: vec2f,
}
// (through all its points, smoothly)
fn shapeAt(over: f32) -> vec4f {
	let on = clamp(over, 0.0, 0.9999) * ${SHAPE.length - 1}.0;
	let i = i32(on);
	let t = on - f32(i);
	let a = SHAPE[max(i - 1, 0)];
	let b = SHAPE[i];
	let c = SHAPE[i + 1];
	let d = SHAPE[min(i + 2, ${SHAPE.length - 1})];
	return 0.5 * (2.0 * b + (c - a) * t + (2.0 * a - 5.0 * b + 4.0 * c - d) * t * t + (3.0 * b - a - 3.0 * c + d) * t * t * t);
}
struct Line { at: vec2f, ground: f32, high: f32, curl: f32 }
fn lineAt(across: f32) -> Line {
	let at = frontAt(across);
	let lie = lieAt(at);
	let ground = min(lie.ground, far.flood.z);
	// it runs out at its sides, and does not climb what is higher than it
	let ends = smoothstep(0.5, 0.42, abs(across) / max(far.front.z, 1.0));
	let climbs = smoothstep(far.flood.z + 1.2, far.flood.z, lie.ground);
	let time = far.cloudShade.w;
	// (it curls here and has fallen there, and both wander along it)
	let curl = smoothstep(0.4, 0.62, noiseAt(vec2f(across * 0.017 + time * 0.012, time * 0.021), 0.0).r);
	// (and its crest heaves, past what crest says of it: up where it is about to fall, down where it has)
	let heave = mix(0.88, 1.12, noiseAt(vec2f(across * 0.034, time * 0.08 + 0.7), 0.0).g);
	return Line(at, ground, max(wallAt(at, lie) - ground, 0.0) * ends * climbs * heave * mix(0.86, 1.06, curl), curl);
}
fn placeAt(line: Line, across: f32, over: f32) -> vec4f {
	let shape = shapeAt(over);
	let part = mix(shape.zw, shape.xy, line.curl);
	let way = far.front.xy;
	let wide = pow(max(line.high, 0.01), 0.75) * 1.45;
	// lumps that roll over it, most where it churns
	let time = far.cloudShade.w;
	let lump = noiseAt(vec2f(across * 0.034, over * 0.31 - time * 0.17), 0.0).g - 0.5;
	let lump2 = noiseAt(vec2f(across * 0.075, over * 0.6 - time * 0.33), 0.0).g - 0.5;
	let wild = smoothstep(0.08, 0.36, over) * (0.62 + 0.6 * max(1.0 - line.curl, smoothstep(0.7, 1.0, over)));
	let out = (lump * 0.62 + lump2 * 0.26) * wild * min(line.high, 3.0) * mix(0.62, 0.3, line.curl);
	let flat = line.at + way * (part.x * wide + out);
	var high = mix(line.ground, line.ground + line.high, part.y) + out * 0.55 * part.y;
	// its back goes over into the water behind it, and just under that
	let lie = lieAt(flat);
	let sheet = floodAt(flat, lie);
	high = mix(high, sheet.level - 0.12, smoothstep(0.24, 0.03, over) * step(3.0, sheet.behind));
	// its foot follows the ground
	let foot = smoothstep(0.3, 0.0, part.y);
	high = mix(high, min(lie.ground, line.ground + 1.0) + part.y * line.high, foot);
	// (well into it: nothing is seen under it)
	high -= smoothstep(0.86, 1.0, over) * 0.6;
	return vec4f(flat.x, high, flat.y, part.y);
}
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	var out: Out;
	out.clip = vec4f(0.0, 0.0, -2.0, 1.0);
	let across = position.x * far.front.z;
	let line = lineAt(across);
	if (far.flood.x < 0.5) { return out; }
	let place = placeAt(line, across, position.z);
	let step = 0.012;
	let next = select(1.0, -1.0, position.z > 0.98);
	let over = (placeAt(line, across, position.z + step * next).xyz - place.xyz) * next;
	let beside = placeAt(lineAt(across + 0.35), across + 0.35, position.z).xyz - place.xyz;
	out.at = place.xyz;
	out.normal = normalize(cross(over, beside) + vec3f(0.0, 0.00001, 0.0));
	out.how = vec4f(across, position.z, place.w, line.curl);
	out.size = vec2f(length(over) / step, line.high);
	out.clip = frame.viewProjection * vec4f(place.xyz, 1.0);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	if (in.size.y < 0.12) { discard; }
	let ray = in.at - frame.eye.xyz;
	let away = length(ray);
	let way = ray / away;
	let time = far.cloudShade.w;
	let over = in.how.y;
	let high = in.how.z;
	// ---- water drawn up its face and over where it curls, pouring down it where it has broken: long streaks, running
	let long = over * min(in.size.x, 14.0);
	let level = log2(max(away * 0.16, 1.0));
	let up = vec2f(in.how.x, long + time * 2.6);
	let down = vec2f(in.how.x + 41.0, long - time * 4.2);
	let curl = in.how.w;
	let streak = mix(noiseAt(vec2f(down.x * 0.075, down.y * 0.011), 0.0), noiseAt(vec2f(up.x * 0.075, up.y * 0.011), 0.0), curl);
	let thread = mix(noiseAt(vec2f(down.x * 0.31, down.y * 0.032) + 0.37, max(level - 4.0, 0.0)), noiseAt(vec2f(up.x * 0.31, up.y * 0.032) + 0.37, max(level - 4.0, 0.0)), curl);
	let lace = mix(textureSampleLevel(ripples, repeatSampler, down / vec2f(2.3, 6.4), max(level - 1.5, 0.0)), textureSampleLevel(ripples, repeatSampler, up / vec2f(2.3, 6.4), max(level - 1.5, 0.0)), curl);
	let lace2 = textureSampleLevel(ripples, repeatSampler, vec2f(in.how.x, long - time * mix(2.6, -1.4, curl)) / vec2f(1.1, 2.0) + 0.4, max(level - 0.4, 0.0));
	let flatLace = textureSampleLevel(ripples, repeatSampler, in.at.xz / 7.3, max(level - 2.9, 0.0));
	// (from close by, finer still: what breaks the light on its shoulder)
	let near = smoothstep(60.0, 18.0, away);
	let fine = textureSampleLevel(ripples, repeatSampler, (in.at.xz + vec2f(0.0, in.at.y * 0.7)) / 3.7 + vec2f(time * 0.05, -time * 0.035), max(level - 1.9, 0.0));
	let finer = textureSampleLevel(ripples, repeatSampler, (in.at.zx + vec2f(in.at.y * 0.8, 0.0)) / 1.7 - vec2f(time * 0.09, time * 0.04), max(level + 0.6, 0.0));
	let even = normalize(in.normal);
	// (small waves on its back, as on the water behind it)
	let lying = smoothstep(0.5, 0.14, over);
	let choppy = (flatLace.xy - 0.5) * 1.5 * smoothstep(0.55, 0.3, over);
	let beside = normalize(vec3f(-far.front.y, 0.0, far.front.x));
	let normal = normalize(even + beside * ((thread.r - 0.5) * 0.55 + (streak.g - 0.5) * 0.4 + (lace.x - 0.5) * 0.8 + (lace2.x - 0.5) * 0.5) + vec3f(0.0, (lace.y + lace2.y - 1.0) * 0.55, 0.0) - vec3f(choppy.x, 0.0, choppy.y) - vec3f(fine.x + finer.x * 0.5 - 0.75, 0.0, fine.y + finer.y * 0.5 - 0.75) * near * mix(0.5, 1.1, smoothstep(0.6, 0.34, over)));
	let turned = dot(-way, normal);
	let toSun = -frame.sunWay.xyz;
	let light = min(frame.sunColour.rgb * 0.5 + frame.skyColour.rgb, vec3f(1.0));

	// ---- its body: dark glass, green, the sky on it where it turns up; brown at its foot, drawn up its face in tongues
	let hollow = smoothstep(0.52, 0.72, over) * smoothstep(1.0, 0.82, over) * curl;
	let brown = noiseAt(in.at.xz * 0.02, 0.0);
	let taken = mix(mix(far.mud.rgb, ${GREEN}, 0.4), ${GREEN}, smoothstep(0.02, 0.5, high + (streak.r - 0.5) * 0.9));
	let earth = mix(far.deep.rgb, taken, far.lip.w);
	var body = earth * mix(1.5 + 0.9 * streak.r, 1.4 + 0.5 * brown.r, lying) * (0.8 + 0.35 * normal.y);
	// (light comes through where its lip is thin)
	let lip = smoothstep(0.26, 0.42, over) * smoothstep(0.62, 0.5, over);
	body = mix(body, max(far.crest.rgb, earth * 2.4) * 0.8, lip * (0.08 + 0.42 * curl) * (0.4 + 0.6 * streak.g));
	body *= light * (1.0 - 0.3 * hollow);
	let glance = 0.05 + 0.7 * pow(1.0 - clamp(abs(turned), 0.0, 1.0), 3.0);
	var mirror = reflect(way, normal);
	mirror.y = abs(mirror.y);
	body = mix(body, min(airColour(normalize(mirror)), vec3f(0.8)), glance * (1.0 - 0.6 * hollow));
	let shine = pow(max(dot(normal, normalize(toSun - way)), 0.0), 90.0);
	body += frame.sunColour.rgb * shine / (0.5 + shine) * 0.5;

	// ---- foam: thick on its crest, torn into cords down its face with the dark water between them, boiling at its foot
	let torn = smoothstep(0.16, 0.32, over) * smoothstep(0.6, 0.46, over);
	let boil = smoothstep(0.8, 0.97, over);
	let face = smoothstep(0.3, 0.5, over) * mix(0.5, 0.2, curl);
	let much = clamp(max(max(torn * 0.66, boil * 0.95), face) + (streak.g - 0.5) * 0.7 * smoothstep(0.34, 0.52, over), 0.0, 1.0);
	let web = clamp(lace.z * 0.55 + lace2.z * 0.35 + lace2.w * 0.2, 0.0, 1.0);
	let cords = clamp((thread.g - 0.5) * 1.5 + 0.5, 0.0, 1.0) * 0.6 + web * 0.5;
	// (on its crest no cords yet: a lace, torn all ways)
	let laced = smoothstep(0.08, 0.72, flatLace.z * 0.6 + lace2.z * 0.4) * 0.62 + (fine.z * 0.75 + finer.z * 0.25 - 0.25) * 0.6 * near + (brown.g - 0.5) * 0.7 + (thread.r - 0.5) * 0.3;
	let holds = mix(cords, clamp(laced, 0.0, 1.0), smoothstep(0.52, 0.34, over));
	let white = smoothstep(1.0 - much, 1.28 - much * 0.85, holds) * smoothstep(0.02, 0.2, much);
	// (behind its crest, rafts of scum, as on the water there)
	let rafts = lying * clamp(0.2 + 0.45 * smoothstep(0.42, 0.72, brown.g) + 0.32 * smoothstep(0.05, 0.3, over), 0.0, 0.85);
	let white2 = smoothstep(1.0 - rafts, 1.42 - rafts * 0.95, smoothstep(0.08, 0.72, flatLace.z * 0.6 + mix(lace2.z, fine.z, near) * 0.4)) * lying;
	// (foam has a grain: lit where it stands up, dark in its holes)
	let grain = (fine.w * 1.4 + finer.w * 0.6 - 0.8) * 0.45 * near + dot(normal - even, toSun) * 0.8;
	let lit = 0.74 + 0.55 * clamp(dot(even, toSun) * 0.5 + 0.45 * even.y + (cords - 0.5) * 0.9 + grain, -0.8, 1.0);
	let pale = mix(vec3f(0.84, 0.86, 0.85), mix(far.mud.rgb * 1.8, vec3f(0.77, 0.79, 0.76), 0.55 + 0.45 * smoothstep(0.0, 0.5, high)), far.lip.w);
	let colour = mix(body, pale * light * lit * (1.0 - 0.2 * hollow), max(white, white2) * 0.95);
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), 1.0);
}
`
const KIND: MaterialKind = {
	name: 'oathbone flood front',
	streams: [],
	copyFloats: () => 0,
	view: () => FLOOD_FRONT,
	cascade: () => undefined
}

export class FloodFront {
	private readonly geometry: Geometry
	private readonly batch: Batch

	constructor(renderer: Renderer, resources: Record<string, unknown>) {
		const positions = new Float32Array((ALONG + 1) * (OVER + 1) * 3)
		const indices = new Uint32Array(ALONG * OVER * 6)
		for (let x = 0; x <= ALONG; x++) {
			for (let y = 0; y <= OVER; y++) positions.set([x / ALONG - 0.5, 0, y / OVER], (x * (OVER + 1) + y) * 3)
		}
		for (let x = 0, at = 0; x < ALONG; x++) {
			for (let y = 0; y < OVER; y++, at += 6) {
				const i = x * (OVER + 1) + y
				indices.set([i, i + 1, i + OVER + 1, i + 1, i + OVER + 2, i + OVER + 1], at)
			}
		}
		this.geometry = renderer.geometry({ positions, indices })
		// (its shader puts it where it is)
		this.geometry.bounds([0, 0, 0], 1e9)
		const material = renderer.kindMaterial(KIND, { bindings: SEA_BINDINGS, resources, backFaceCulling: false })
		this.batch = renderer.batch(this.geometry, material, new Float32Array(IDENTITY), 1, { castsShadows: false })
		this.batch.touch(0)
	}

	frame(): void {
		const count = flood.look && flood.look.front * (1 - flood.rest) > 0.12 ? 1 : 0
		if (count !== this.batch.count) this.batch.touch(count)
	}

	dispose(): void {
		this.batch.dispose()
		this.geometry.dispose()
	}
}
