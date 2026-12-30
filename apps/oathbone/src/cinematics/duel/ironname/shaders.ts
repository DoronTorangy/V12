/**
 * What the iron name is drawn with, in WGSL of its own: black iron and the blood on it, blood in the air, streaks of light (sparks, rain,
 * embers), the dark behind it with its fog, and the light that comes past it. All lit by one studio said in numbers (`STUDIO`): a cold light
 * from behind on the left, embers from below, and hardly anything from the front, so that the iron is its edges
 */
import { FRAME, type MaterialKind } from '@v12-engine/client/lite'
import { LAYER_VELOCITY } from '@v12-engine/render'
import made from '../ironname.json'
import { IRON_STREAMS } from './load'

/** What all of them read, 5 vectors: see `Title` */
export const TITLE_FLOATS = 20

const TITLE = /* wgsl */ `
struct Title {
	// the seconds it has gone on, the seconds since the blood came (below 0: not yet), how much light there is, how hard the ember glow breathes
	when: vec4f,
	// where the word hangs in the world
	place: vec4f,
	// a spark's light: where, and how strong
	spark: vec4f,
	// where the cold light comes from, as seen from the word
	cold: vec4f,
	// how thick the air is, spare
	air: vec4f,
}
@group(1) @binding(0) var<uniform> title: Title;
`

const STUDIO = /* wgsl */ `
fn lobe(d: vec3f, way: vec3f, sharp: f32, dull: f32) -> f32 {
	let k = sharp / (1.0 + sharp * dull * dull * 1.4);
	return exp(k * (dot(d, way) - 1.0)) * (0.25 + 0.75 * k / sharp);
}
// The light that comes from a way, as a surface so dull gathers it
fn studio(d: vec3f, dull: f32) -> vec3f {
	let r = dull * dull;
	var c = vec3f(0.0);
	c += vec3f(0.50, 0.72, 1.0) * 24.0 * lobe(d, normalize(vec3f(-0.62, 0.56, 0.55)), 16.0, r);
	c += vec3f(0.55, 0.74, 1.0) * 5.2 * lobe(d, normalize(vec3f(-0.93, 0.22, -0.28)), 22.0, r);
	c += vec3f(0.62, 0.76, 1.0) * 1.9 * lobe(d, normalize(vec3f(-0.30, 0.86, -0.42)), 12.0, r);
	c += vec3f(0.50, 0.66, 1.0) * 2.2 * lobe(d, normalize(vec3f(0.90, 0.38, 0.22)), 26.0, r);
	c += vec3f(1.0, 0.30, 0.07) * 3.6 * title.when.w * lobe(d, normalize(vec3f(0.12, -0.93, -0.10)), 7.0, r);
	c += vec3f(0.022, 0.028, 0.040);
	return c * title.when.z;
}
// All the light that falls on a surface facing a way
fn fallen(n: vec3f) -> vec3f {
	var c = vec3f(0.50, 0.72, 1.0) * 1.5 * pow(max(dot(n, normalize(vec3f(-0.62, 0.56, 0.55))) * 0.7 + 0.3, 0.0), 1.5);
	c += vec3f(0.60, 0.76, 1.0) * 0.55 * max(dot(n, normalize(vec3f(-0.7, 0.45, -0.55))) * 0.8 + 0.2, 0.0);
	c += vec3f(1.0, 0.30, 0.07) * 0.62 * title.when.w * max(dot(n, vec3f(0.1, -0.95, -0.2)) * 0.7 + 0.3, 0.0);
	return (c + 0.03) * title.when.z;
}
// What the air between leaves of a colour, and what it adds
fn aired(colour: vec3f, at: vec3f) -> vec3f {
	let deep = max(at.z - title.place.z - 0.6, 0.0);
	let left = exp(-deep * title.air.x);
	let off = at - title.place.xyz;
	let glow = vec3f(0.018, 0.028, 0.045) * exp(-length((off.xy - vec2f(-7.0, 3.5)) * vec2f(0.10, 0.16)) * 1.1);
	return colour * left + glow * (1.0 - left) * title.when.z;
}
fn given(colour: vec3f) -> vec4f {
	let c = max(colour, vec3f(0.0));
	return vec4f(select(pow(c, vec3f(1.0 / 2.2)), c, frame.space.x > 0.5), 1.0);
}
fn hash(p: vec2f) -> f32 {
	var q = fract(vec3f(p.xyx) * 0.1031);
	q += dot(q, q.yzx + 33.33);
	return fract((q.x + q.y) * q.z);
}
fn value(p: vec2f) -> f32 {
	let i = floor(p);
	let f = fract(p);
	let u = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2f(1.0, 0.0)), u.x), mix(hash(i + vec2f(0.0, 1.0)), hash(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn clouds(p: vec2f) -> f32 {
	var q = p;
	var sum = 0.0;
	var much = 0.5;
	for (var i = 0; i < 5; i++) {
		sum += much * value(q);
		q = mat2x2f(1.6, 1.2, -1.2, 1.6) * q + 7.3;
		much *= 0.5;
	}
	return sum;
}
`

const COPY = (first: number) =>
	/* wgsl */ `@location(${first}) world0: vec4f, @location(${first + 1}) world1: vec4f, @location(${first + 2}) world2: vec4f, @location(${first + 3}) world3: vec4f,`

const [x0, y0, x1, y1] = made.front

const IRON = (flags: string) => /* wgsl */ `
${FRAME}
${TITLE}
${STUDIO}
@group(1) @binding(1) var grain: texture_2d<f32>;
@group(1) @binding(2) var grainSampler: sampler;
@group(1) @binding(3) var face: texture_2d<f32>;
@group(1) @binding(4) var stain: texture_2d<f32>;
@group(1) @binding(5) var faceSampler: sampler;
struct In { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) wear: vec2f, ${COPY(3)} }
struct Out {
	@builtin(position) position: vec4f,
	@location(0) at: vec3f,
	@location(1) own: vec3f,
	@location(2) normal: vec3f,
	@location(3) wear: vec2f,
	@location(4) @interpolate(flat) x: vec3f,
	@location(5) @interpolate(flat) y: vec3f,
	@location(6) @interpolate(flat) z: vec3f,
	@location(7) @interpolate(flat) which: f32,
}
@vertex fn vertexMain(in: In, @builtin(instance_index) index: u32) -> Out {
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0);
	var out: Out;
	out.position = frame.viewProjection * at;
	out.at = at.xyz;
	out.own = in.position;
	out.normal = in.normal;
	out.wear = in.wear;
	out.x = in.world0.xyz;
	out.y = in.world1.xyz;
	out.z = in.world2.xyz;
	out.which = f32(index);
	return out;
}
// The iron from very near, from three sides at once: which way it faces (what it adds to the normal), and how dull
fn near(p: vec3f, n: vec3f) -> vec4f {
	let w0 = pow(abs(n), vec3f(5.0));
	let w = w0 / (w0.x + w0.y + w0.z);
	let a = textureSample(grain, grainSampler, p.zy).xyz;
	let b = textureSample(grain, grainSampler, p.xz + 0.37).xyz;
	let c = textureSample(grain, grainSampler, p.xy + 0.71).xyz;
	let turned = vec3f(0.0, a.yx - 0.5) * w.x + vec3f(b.x - 0.5, 0.0, b.y - 0.5) * w.y + vec3f(c.xy - 0.5, 0.0) * w.z;
	return vec4f(turned * 2.0, dot(vec3f(a.z, b.z, c.z), w));
}
// How thick the blood stands at a place of the word's front now, by its picture: when each place is reached, and how much comes there
fn blood(uv: vec2f) -> f32 {
	let read = textureSampleLevel(stain, faceSampler, uv, 0.0);
	let since = title.when.y - read.x * read.x * ${made.last.toFixed(1)};
	let there = smoothstep(0.0, 0.045, since);
	// (the foot of what runs is thickest, and what it leaves behind thins)
	let foot = exp(-max(since, 0.0) * 5.0) * smoothstep(0.55, 1.0, read.x + 0.55);
	return read.y * there * (1.0 + 0.55 * foot - 0.30 * smoothstep(0.4, 5.0, since));
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let eye = normalize(frame.eye.xyz - in.at);
	var n = normalize(in.normal);
	var hollow = 0.0;
	var wet = 0.0;
	var wetWay = vec3f(0.0);
	// (a picture's rows are on the card from the lowest up)
	let uv = vec2f((in.own.x - ${x0}) / ${(x1 - x0).toFixed(5)}, (in.own.y - ${y0}) / ${(y1 - y0).toFixed(5)});
${
	flags === 'word'
		? /* wgsl */ `
	let read = textureSample(face, faceSampler, uv).xyz;
	let front = smoothstep(0.35, 0.75, -n.z);
	let fine = vec3f(read.xy * 2.0 - 1.0, 0.0);
	n = normalize(mix(n, vec3f(fine.xy, -sqrt(max(1.0 - dot(fine.xy, fine.xy), 0.02))), front * 0.9));
	hollow = read.z * front;
	let step = vec2f(1.0 / 4096.0, 1.0 / 1216.0) * 1.3;
	let h = blood(uv);
	let slope = vec2f(blood(uv + vec2f(step.x, 0.0)) - blood(uv - vec2f(step.x, 0.0)), blood(uv + vec2f(0.0, step.y)) - blood(uv - vec2f(0.0, step.y)));
	let reach = smoothstep(0.45, -0.15, n.z);
	wet = h * reach;
	wetWay = vec3f(-slope * 4.2, 0.0);
`
		: ''
}
	let close = near(in.own * ${flags === 'word' ? '0.52' : '1.1'} + in.which * 0.317, n);
	let edge = clamp((in.wear.y - 0.5) * 2.4, 0.0, 1.0);
	let open = in.wear.x;
	let rust = smoothstep(0.30, 0.85, hollow * 0.9 + (0.75 - open) * 0.7 + (close.w - 0.5) * ${flags === 'word' ? '1.5' : '2.1'} - edge * 0.6);
	let bare = normalize(n + close.xyz * mix(0.85, 1.25, rust));
	let worn = edge * smoothstep(0.15, 0.6, close.w + 0.15);
	let dull = clamp(mix(0.44, 0.30, worn) + (close.w - 0.5) * 0.30 + rust * 0.36, 0.2, 0.95);

	let turn = mat3x3f(normalize(in.x), normalize(in.y), normalize(in.z));
	let facing = normalize(turn * bare);
	let shade = open * open;
	let seen = max(dot(facing, eye), 0.0);
	let shine0 = mix(vec3f(0.185, 0.198, 0.222), vec3f(0.85, 0.87, 0.90), worn);
	let glance = pow(1.0 - seen, 5.0);
	let gather = (shine0 + (1.0 - shine0) * glance * (1.0 - dull) * 0.8) * mix(1.0, 0.13, rust);
	var colour = studio(reflect(-eye, facing), dull) * gather * mix(shade, 1.0, 0.25);
	colour += fallen(facing) * mix(vec3f(0.012, 0.013, 0.015), vec3f(0.095, 0.030, 0.010), rust) * shade;

	// water on it: a thin clear skin, broken by what it lies on
	let skin = normalize(turn * normalize(n + close.xyz * 0.22));
	colour += studio(reflect(-eye, skin), 0.13) * (0.03 + 0.55 * pow(1.0 - max(dot(skin, eye), 0.0), 5.0)) * open * 0.8;

	// a spark's light near by
	let toSpark = title.spark.xyz - in.at;
	let far = dot(toSpark, toSpark);
	let sparked = title.spark.w / (0.35 + far);
	let mid = normalize(normalize(toSpark) + eye);
	colour += vec3f(1.0, 0.52, 0.16) * sparked * (pow(max(dot(facing, mid), 0.0), 24.0) * 1.6 + 0.06 * max(dot(facing, normalize(toSpark)), 0.0)) * open;

	// (it does not stay on what stands out: there the iron comes through it)
	wet *= 1.0 - 0.8 * smoothstep(0.25, 0.8, edge + (close.w - 0.5) * 0.5);
	if (wet > 0.01) {
		let thick = smoothstep(0.02, 0.20, wet);
		let top = normalize(turn * normalize(mix(n, normalize(n + close.xyz * 0.25), 0.4) + wetWay));
		let hides = 1.0 - exp(-wet * 5.0);
		// (a little light of its own from before it, or it is black, not red, on every side turned from the light)
		let even = vec3f(0.62, 0.55, 0.60) * 0.24 * (0.45 + 0.55 * dot(top, normalize(vec3f(0.25, 0.55, -0.8)))) * title.when.z;
		// (thin it is a bright red, thick nearly black)
		let red = mix(vec3f(0.30, 0.0050, 0.0040), vec3f(0.052, 0.0007, 0.0009), smoothstep(0.10, 0.80, wet));
		var layer = colour * vec3f(0.55, 0.03, 0.025) * (1.0 - hides) + (fallen(top) * 0.9 + even) * red * mix(shade, 1.0, 0.3) * hides * 1.25;
		let up = 1.0 - max(dot(top, eye), 0.0);
		layer += studio(reflect(-eye, top), 0.15) * (0.095 + 0.60 * pow(up, 5.0)) * mix(open, 1.0, 0.3);
		layer += vec3f(1.0, 0.45, 0.2) * sparked * pow(max(dot(top, mid), 0.0), 60.0);
		colour = mix(colour, layer, thick);
	}
	return given(aired(colour, in.at));
}
`

/** Of a batch that moves: where each point is, and where it was a frame ago, for the picture's blend over time */
const IRON_MOVES = /* wgsl */ `
${LAYER_VELOCITY}
struct In { @location(0) position: vec3f, ${COPY(3)} @location(7) last0: vec4f, @location(8) last1: vec4f, @location(9) last2: vec4f, @location(10) last3: vec4f }
struct Out { @builtin(position) position: vec4f, @location(0) now: vec4f, @location(1) was: vec4f }
@vertex fn vertexMain(in: In) -> Out {
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0);
	var out: Out;
	out.position = layer.viewProjection * at;
	out.now = layer.plain * at;
	out.was = layer.last * (mat4x4f(in.last0, in.last1, in.last2, in.last3) * vec4f(in.position, 1.0));
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f { return velocityOut(in.position, in.now, in.was); }
`

/** Iron: `word` with its front's pictures and the blood on it, `link` without */
export const ironKind: MaterialKind = {
	name: 'title iron',
	streams: IRON_STREAMS,
	copyFloats: () => 0,
	view: IRON,
	cascade: () => undefined,
	layer: (_, layer) => (layer === 'velocity' ? IRON_MOVES : undefined)
}

/** Blood in the air: each copy a string bent through three points (head, middle, tail), as thick as it says, drawn in to beads */
export const airKind: MaterialKind = {
	name: 'title blood',
	streams: [],
	copyFloats: () => 12,
	cascade: () => undefined,
	view: () => /* wgsl */ `
${FRAME}
${TITLE}
${STUDIO}
struct In { @location(0) position: vec3f, ${COPY(1)} @location(5) head: vec4f, @location(6) middle: vec4f, @location(7) tail: vec4f }
struct Out { @builtin(position) position: vec4f, @location(0) at: vec3f, @location(1) normal: vec3f, @location(2) thick: f32 }
@vertex fn vertexMain(in: In) -> Out {
	let a = in.position.x;
	let b = 1.0 - a;
	let bow = in.head.xyz * b * b + in.middle.xyz * 2.0 * a * b + in.tail.xyz * a * a;
	let way = (in.middle.xyz - in.head.xyz) * b + (in.tail.xyz - in.middle.xyz) * a;
	let long = max(length(way), 0.00001);
	let along = way / long;
	let eye = normalize(frame.eye.xyz - bow);
	let side = normalize(cross(along, eye) + vec3f(0.00001, 0.0, 0.0));
	let up = cross(side, along);
	let c = -cos(a * 3.14159265);
	let s = sqrt(max(1.0 - c * c, 0.0));
	// drawn in between its beads, and thinner to its tail
	let seed = in.tail.w;
	let beads = 0.5 + 0.5 * sin(a * (9.0 + 10.0 * fract(seed * 7.7)) + seed * 40.0) * sin(a * 7.0 + seed * 91.0);
	let round = in.head.w * mix(1.0, 0.30, a * min(long / (in.head.w * 5.0), 1.0)) * mix(1.0, 0.10 + 0.95 * beads, in.middle.w);
	let out_ = side * in.position.y + up * in.position.z;
	var out: Out;
	let at = bow + along * c * in.head.w * 0.9 + out_ * round * pow(s, 0.7);
	out.position = frame.viewProjection * vec4f(at, 1.0);
	out.at = at;
	out.normal = out_ * s + along * c;
	out.thick = round;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let eye = normalize(frame.eye.xyz - in.at);
	let n = normalize(in.normal);
	let seen = abs(dot(n, eye));
	// what comes through it from behind, red by how much of it the light has passed
	let deep = in.thick * 2.0 * seen;
	let through = studio(normalize(-eye + n * -0.35), 0.5) * exp(-deep * vec3f(9.0, 150.0, 170.0)) * vec3f(0.42, 0.05, 0.04);
	var colour = through + fallen(n) * vec3f(0.15, 0.0016, 0.0014);
	colour += studio(reflect(-eye, n), 0.10) * (0.060 + 0.20 * pow(1.0 - seen, 5.0));
	return given(aired(colour, in.at));
}
`
}

/** A streak of light between two points, blended: a spark, a drop of rain, an ember; between a point and itself, a round glow */
export const streakKind: MaterialKind = {
	name: 'title streaks',
	streams: [],
	copyFloats: () => 12,
	cascade: () => undefined,
	view: () => /* wgsl */ `
${FRAME}
${TITLE}
${STUDIO}
struct In { @location(0) position: vec3f, ${COPY(1)} @location(5) a: vec4f, @location(6) b: vec4f, @location(7) colour: vec4f }
struct Out { @builtin(position) position: vec4f, @location(0) uv: vec2f, @location(1) colour: vec4f, @location(2) round: f32 }
@vertex fn vertexMain(in: In) -> Out {
	let way = in.b.xyz - in.a.xyz;
	let long = length(way);
	let middle = (in.a.xyz + in.b.xyz) * 0.5;
	let eye = normalize(frame.eye.xyz - middle);
	let along = select(normalize(cross(eye, vec3f(1.0, 0.0, 0.0))), way / max(long, 0.00001), long > 0.0001);
	let side = normalize(cross(along, eye));
	let v = in.position.y - 0.5;
	var out: Out;
	out.position = frame.viewProjection * vec4f(middle + along * v * (long + in.a.w) + side * in.position.x * in.a.w, 1.0);
	out.uv = vec2f(in.position.x, v) * 2.0;
	out.colour = vec4f(in.colour.rgb, in.b.w);
	out.round = select(0.0, 1.0, long <= 0.0001);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let across = 1.0 - in.uv.x * in.uv.x;
	let line = across * across * smoothstep(1.0, 0.55, abs(in.uv.y));
	let far = dot(in.uv, in.uv);
	let glow = pow(max(1.0 - far, 0.0), 2.0) * (0.25 + 0.75 / (1.0 + 26.0 * far));
	return vec4f(given(in.colour.rgb).rgb, in.colour.a * mix(line, glow, in.round));
}
`
}

/** The dark behind (`back`), and thin fog before what it stands before (`veil`): squares, their middle at the copy's place */
export const darkKind: MaterialKind = {
	name: 'title dark',
	streams: [],
	copyFloats: () => 0,
	cascade: () => undefined,
	view: (flags) => /* wgsl */ `
${FRAME}
${TITLE}
${STUDIO}
struct In { @location(0) position: vec3f, ${COPY(1)} }
struct Out { @builtin(position) position: vec4f, @location(0) at: vec3f }
@vertex fn vertexMain(in: In) -> Out {
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0);
	return Out(frame.viewProjection * at, at.xyz - title.place.xyz);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let t = title.when.x;
	let p = in.at.xy;
${
	flags === 'back'
		? /* wgsl */ `
	let slow = clouds(p * 0.075 + vec2f(t * 0.045, t * 0.02) + clouds(p * 0.05 - t * 0.03) * 1.6);
	let off = p - title.cold.xy * vec2f(1.35, 1.15);
	let far = length(off * vec2f(1.0, 1.25));
	var c = vec3f(0.060, 0.098, 0.165) * (0.09 * exp(-far * 0.13) + 2.5 * exp(-far * far * 0.022)) * (0.10 + 1.7 * slow * slow);
	c += vec3f(0.42, 0.105, 0.022) * 0.16 * title.when.w * exp(-max(p.y + 15.0, 0.0) * 0.20) * exp(-p.x * p.x * 0.0016) * (0.25 + 1.3 * slow);
	c += vec3f(0.0010, 0.0014, 0.0022);
	return given(c * title.when.z);
`
		: /* wgsl */ `
	let slow = clouds(p * 0.16 + vec2f(t * 0.16 + in.at.z, t * 0.03) + clouds(p * 0.11 - t * 0.05 + in.at.z * 3.0) * 1.3);
	let low = smoothstep(1.5, -4.5, p.y);
	let much = smoothstep(0.42, 0.95, slow) * (0.07 + 0.24 * low);
	let c = mix(vec3f(0.006, 0.010, 0.017), vec3f(0.030, 0.008, 0.002) * title.when.w, low * 0.75);
	return vec4f(given(c * title.when.z).rgb, much * title.when.z);
`
}
}
`
}

/**
 * The picture after all is drawn: light that comes past the iron from behind it, in shafts (each point looks along the way to the light how much
 * of it is not hidden), and the rush as the word flies at the lens. `game.values`: where the light is on the screen, how strong it is and its
 * time; the middle of the rush and how much of it
 */
export const PAST_IT = /* wgsl */ `
// 1 where nothing stands before the dark at a point of the picture
fn stands(at: vec2f) -> f32 {
	return select(0.0, 1.0, distance(placeAt(clamp(at, vec2f(0.001), vec2f(0.999))), game.eye.xyz) > 32.0);
}
fn shade(uv: vec2f, colour: vec4f) -> vec4f {
	let light = game.values[0];
	let rush = game.values[1];
	var out = colour.rgb;
	if (rush.z > 0.001) {
		var sum = vec3f(0.0);
		let grain = fract(52.9829189 * fract(dot(uv * game.size.xy, vec2f(0.06711056, 0.00583715))));
		for (var i = 0; i < 14; i++) {
			let back = (f32(i) + grain) / 14.0 * rush.z;
			sum += textureSampleLevel(source, linear, mix(uv, rush.xy, back), 0.0).rgb;
		}
		out = sum / 14.0;
	}
	if (light.z > 0.001) {
		let way = light.xy - uv;
		let grain = fract(52.9829189 * fract(dot(uv * game.size.xy, vec2f(0.06711056, 0.00583715))) + light.w * 7.13);
		var clear = 0.0;
		for (var i = 0; i < 22; i++) {
			let along = (f32(i) + grain) / 22.0;
			clear += stands(uv + way * along * 0.85) * (1.0 - along * 0.55);
		}
		clear /= 22.0 * 0.725;
		let shape = way * vec2f(1.9, 1.0);
		let near = exp(-dot(shape, shape) * 1.5) * 0.85 + 0.15 * exp(-length(shape) * 1.6);
		out += vec3f(0.34, 0.53, 0.86) * light.z * pow(clear, 3.0) * near;
	}
	return vec4f(out, colour.a);
}
`
