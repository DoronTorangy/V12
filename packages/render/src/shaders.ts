/**
 * The world's shaders, in WGSL of our own. One library for the view's pass and one for a cascade of the sun's
 * shadows; a variant of each where a pixel may be left out (`discard`), kept apart because on Apple's cards a shader
 * that can discard loses the hidden-surface removal for its draws.
 */

import { type LayerName, standardLayer } from './layerShaders'
import { MIST_AREAS, MIST_FLOATS } from './mist'
import { WITHER_FLOATS, WITHER_WGSL } from './wither'

/**
 * How many parts the sun's shadows are in
 *
 * @beta
 */
export const CASCADES = 3

/** The lamps' bins: tiles across and down the screen, words of 32 lamps a tile, slices along the view */
export const LAMP_TILES = 64
export const LAMP_WORDS = 8
export const LAMP_SLICES = 16

/** What a frame gives every draw of the view: 96 floats, then the picture's space and the lamps' slices */
export const FRAME_FLOATS = 16 + 16 * CASCADES + 4 * 8 + 4 + LAMP_SLICES * 2

/** What the world gives every draw of the view beside the frame: 40 floats, the mist's and the withering's */
export const WORLD_FLOATS = 4 * 10 + MIST_FLOATS + WITHER_FLOATS

/**
 * What every kind's shader of the view's pass begins with: the frame's group (0) and what is read from it. The sun
 * through its cascades (`sunlit`), the lamps (`lamps`), and the world's terms a kind applies in this order after its
 * own light: `worldHazeShare` and the scene's fog, `worldSpace`, `worldCloud`, `worldMist`, `worldFogOfWar`.
 *
 * **The light** of a kind, as Babylon's standard material had it: the sky's and the sun's clamped to 1, the lamps'
 * added after the clamp, all of it times the base colour: `(clamp(hemi + sun) + lamps(at, normal)) * base`.
 *
 * **Colour spaces** (the client's, spec-post-lights.md A.4). A kind lights with its colours as they are stored
 * (gamma) and applies the scene's fog so. Then `worldSpace` turns the colour into the space the picture's passes work
 * in: linear (`pow 2.2`) where the look processes the picture (tone mapping, exposure, contrast, a vignette: the
 * finish turns it back), unchanged where it does not, as Babylon's materials did with and without its image
 * processing. The clouds' shadows, the mist, the fog of war and whatever else a kind lays over (the ground's rings,
 * the sky in the water) come after `worldSpace`, in the picture's space, their colours taken as that space's.
 * `worldOver(colour, at)` is all of it in order for a kind with nothing of its own between.
 *
 * @beta
 */
export const FRAME = /* wgsl */ `
struct Frame {
	viewProjection: mat4x4f,
	cascades: array<mat4x4f, ${CASCADES}>,
	eye: vec4f,
	sunWay: vec4f,
	sunColour: vec4f,
	// w: how far the ordered patterns are turned this frame (frameTurn)
	skyWay: vec4f,
	skyColour: vec4f,
	groundColour: vec4f,
	// the far end of each cascade along the view
	splits: vec4f,
	// 1 / a cascade's size in texels, a depth bias besides the cascades' own (0: theirs is in their matrices:
	// cascadeBias), 1 with shadows, a debug view
	shadow: vec4f,
	// 1 where a colour leaves a material linear (worldSpace), how many lamps are lit, and their slices along the
	// view: slice = log(depth) * z + w
	space: vec4f,
	// the first and the last lamp that reaches into each slice, two slices a vector (none: first > last)
	lampSlices: array<vec4u, ${LAMP_SLICES / 2}>,
}
struct MistArea {
	// its middle (x, z), its radius twice or its half width and half depth
	area: vec4f,
	// base, top, how thick a cell of it is, over how far it fades
	heights: vec4f,
	colour: vec4f,
	// how far its wisps drifted (x, z), 1 in wisps, 1 a circle
	drift: vec4f,
}
// A lamp: its place and reach, its colour as bright as it is and a spot's power, a spot's way and the cosine of half
// its angle (-1: a point's), the colour of its highlights
struct Lamp {
	at: vec4f,
	colour: vec4f,
	cone: vec4f,
	shine: vec4f,
}
// The land that dies (wither.ts): what its kinds and its mist read beside the field
struct Wither {
	// 1 where there is one, the seconds it has gone on, the height of the field's lowest ground and how far up it reaches
	on: vec4f,
	// how high its mist lies over the ground, how thick a cell of it is, the cells of a wisp, how dead the land about the eye is
	mist: vec4f,
	mistColour: vec4f,
	// how far its wisps drifted, two ways at once
	drift: vec4f,
	// the light left on what is dead, and how much of its colour is gone
	drain: vec4f,
	// the colour leaves and grass turn as they die
	leaf: vec4f,
	// what glows in the veins of its front, and how strongly
	edge: vec4f,
	// the layers of the ground's pictures: dead ground, the ash of a scar (each below 0: none)
	ground: vec4f,
}
struct World {
	// the map's width and depth in cells, 1 where the fog of war is on, how bright it has to be for what stands there (0: whatever it is)
	fog: vec4f,
	// beyond the map's playable bounds: the bounds (x0, z0, x1, z1), the colour (a: 1 where there are bounds),
	// the margins on each side, the cells over which it fades (0: the whole margin); y: how much of its colours ground seen once has lost, z: how bright it is,
	// w: how bright the murk over ground never seen is (0: none)
	beyondBounds: vec4f,
	beyondColour: vec4f,
	beyondMargins: vec4f,
	beyondFade: vec4f,
	// where along the view shadows end, and over how far they fade out before it; z: the seconds the murk has moved for
	shadowFade: vec4f,
	// the scene's fog: start, end, 1 where on
	haze: vec4f,
	hazeColour: vec4f,
	// the clouds' shadows: drift x and z, cells a repeat, strength (0: none)
	cloud: vec4f,
	// 1 where the clouds are masked by the map's patches
	cloudMap: vec4f,
	// the mist on the ground: base, top, how thick a cell of it is at its base, 1 where there is one
	mistGround: vec4f,
	// its colour, and how many areas of mist there are
	mistGroundColour: vec4f,
	mistAreas: array<MistArea, ${MIST_AREAS}>,
	// the land that dies (wither.ts)
	wither: Wither,
}
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var shadow0: texture_depth_2d;
@group(0) @binding(2) var shadow1: texture_depth_2d;
@group(0) @binding(3) var shadow2: texture_depth_2d;
@group(0) @binding(4) var shadowSampler: sampler_comparison;
@group(0) @binding(5) var<uniform> world: World;
@group(0) @binding(6) var fogOfWar: texture_2d<f32>;
@group(0) @binding(7) var mapSampler: sampler;
@group(0) @binding(8) var cloudPicture: texture_2d<f32>;
@group(0) @binding(9) var cloudMask: texture_2d<f32>;
@group(0) @binding(10) var repeatSampler: sampler;
// the lamps lit, in their order along the view, and a bit a lamp for each tile of the screen it covers
@group(0) @binding(11) var<storage, read> lampList: array<Lamp>;
@group(0) @binding(12) var<storage, read> lampTiles: array<u32>;
// a texel a cell: how dead the land is, how much of that is fed still (the rest a scar), how high its ground lies
@group(0) @binding(13) var witherField: texture_2d<f32>;

// Four of the sun's depths about a place of a cascade, each 1 where the place is nearer the sun than it (the
// comparison sampler's, a texel each): the 2 by 2 texels whose corner is at \`at\`, in the gather's order (x0 y1,
// x1 y1, x1 y0, x0 y0)
fn shadowGather(layer: i32, at: vec2f, depth: f32) -> vec4f {
	if (layer == 0) { return textureGatherCompare(shadow0, shadowSampler, at, depth); }
	if (layer == 1) { return textureGatherCompare(shadow1, shadowSampler, at, depth); }
	return textureGatherCompare(shadow2, shadowSampler, at, depth);
}
// How much of the sun reaches a point: nine taps of the comparison sampler a texel apart, each four texels blended,
// as the 4 by 4 texels under them read in four gathers and weighed as the nine taps weigh them (a texel of the middle
// two rows and columns is in three taps across or down with a whole weight in all, an outer one in one, by its share
// of it); fading to all of it over the last of the shadows' reach
fn sunlit(at: vec3f, viewDepth: f32) -> f32 {
	if (frame.shadow.z < 0.5 || viewDepth > frame.splits.z) { return 1.0; }
	var layer = 2;
	if (viewDepth < frame.splits.x) { layer = 0; } else if (viewDepth < frame.splits.y) { layer = 1; }
	let place = frame.cascades[layer] * vec4f(at, 1.0);
	let uv = vec2f(place.x * 0.5 + 0.5, 0.5 - place.y * 0.5);
	let depth = place.z - frame.shadow.y * f32(layer + 1);
	// the middle tap's first texel (in texels, from 0) and how far past it the tap is
	let texels = uv / frame.shadow.x - 0.5;
	let first = floor(texels);
	let f = texels - first;
	// the weights of the four columns (and rows), from the one before the middle tap's first
	let low = 1.0 - f;
	let a = shadowGather(layer, (first + vec2f(0.0, 0.0)) * frame.shadow.x, depth);
	let b = shadowGather(layer, (first + vec2f(2.0, 0.0)) * frame.shadow.x, depth);
	let c = shadowGather(layer, (first + vec2f(0.0, 2.0)) * frame.shadow.x, depth);
	let d = shadowGather(layer, (first + vec2f(2.0, 2.0)) * frame.shadow.x, depth);
	// rows: a and b the first two (y0 = the one before, y1 = the first), c and d the last two (y0, y1 = the one after)
	var lit = (a.w * low.x + a.z) * low.y + (a.x * low.x + a.y) + (b.w + b.z * f.x) * low.y + (b.x + b.y * f.x);
	lit += (c.w * low.x + c.z) + (c.x * low.x + c.y) * f.y + (d.w + d.z * f.x) + (d.x + d.y * f.x) * f.y;
	lit = lit / 9.0;
	let fade = smoothstep(0.0, 1.0, clamp((world.shadowFade.x - viewDepth) / max(world.shadowFade.y, 0.0001), 0.0, 1.0));
	return mix(1.0, lit, fade);
}
// A debug view of the frame's (Renderer.debug, the frame's shadow.w), what every kind draws in its place: 1 how
// much of the sun reaches each pixel; 2 which of the shadows' cascades each pixel reads (the nearest red, then green,
// then blue; past the last grey), shaded by how much of the sun reaches it (lit: the kind's own read of it); 3 the
// wireframe's lines, shaded so; 4 what a draw adds to a pixel in the overdraw, red first, then green, then blue
// (debugDraws.ts: the pipelines drawing a kind's sides, and adding)
fn debugView(lit: f32, viewDepth: f32) -> vec4f {
	if (frame.shadow.w > 3.5) { return vec4f(1.0 / 3.0, 1.0 / 6.0, 1.0 / 12.0, 1.0); }
	if (frame.shadow.w > 2.5) { return vec4f(vec3f(0.45 + 0.55 * lit), 1.0); }
	if (frame.shadow.w < 1.5) { return vec4f(vec3f(lit), 1.0); }
	var colour = vec3f(0.5);
	if (frame.shadow.z > 0.5) {
		if (viewDepth < frame.splits.x) { colour = vec3f(1.0, 0.3, 0.3); }
		else if (viewDepth < frame.splits.y) { colour = vec3f(0.3, 1.0, 0.3); }
		else if (viewDepth <= frame.splits.z) { colour = vec3f(0.3, 0.3, 1.0); }
	}
	return vec4f(colour * (0.35 + 0.65 * lit), 1.0);
}
// How far a pattern of pixels drawn or left out (a fade's) is turned this frame, 0 to 1: an eighth more each frame, in
// an order that keeps each far from the last, while the frames are blended (the temporal blend: each pixel on its share
// of eight frames); 0 where they are not, the pattern standing still (patternTurn)
fn frameTurn() -> f32 {
	return frame.skyWay.w;
}
// How much of a colour is left by the scene's fog at a distance from the eye (1: all of it)
fn worldHazeShare(distance: f32) -> f32 {
	if (world.haze.z < 0.5) { return 1.0; }
	return clamp((world.haze.y - distance) / max(world.haze.y - world.haze.x, 0.0001), 0.0, 1.0);
}
fn worldHaze(colour: vec3f, share: f32) -> vec3f {
	return mix(world.hazeColour.rgb, colour, share);
}
// The clouds' shadows over a place of the map (their picture's alpha, drifting), less in the scene's fog
fn worldCloud(colour: vec3f, place: vec2f, hazeShare: f32) -> vec3f {
	if (world.cloud.w <= 0.0) { return colour; }
	var shade = textureSampleLevel(cloudPicture, repeatSampler, (place - world.cloud.xy) / world.cloud.z, 0.0).a;
	if (world.cloudMap.x > 0.5) { shade *= textureSampleLevel(cloudMask, mapSampler, place / world.fog.xy, 0.0).a; }
	return colour * (1.0 - shade * hazeShare * world.cloud.w);
}
// How far up a thing whose foot is at a place stands, by the fog of war there: 0 not at all, where the land was never seen
fn fogRisen(foot: vec2f) -> f32 {
	if (world.fog.w <= 0.0) { return 1.0; }
	return smoothstep(world.fog.w, world.fog.w * 2.4, textureSampleLevel(fogOfWar, mapSampler, foot / world.fog.xy, 0.0).r);
}
// The fog of war over a place of the map, and the colour beyond the map's bounds
fn worldFogOfWar(colour: vec3f, place: vec2f) -> vec3f { return fogLaid(colour, place, world.beyondFade.w); }
// Whether the fog of war leaves nothing of a colour there: what is drawn then is \`worldFogOfWar(vec3f(0.0), place)\`, however
// it is lit, so a kind that costs much to light asks first
fn worldUnseen(place: vec2f) -> bool {
	return world.fog.z > 0.5 && textureSampleLevel(fogOfWar, mapSampler, place / world.fog.xy, 0.0).r <= 0.0;
}
// The same for what glows, which is added to what is behind it: without the murk, or it would shine in the dark
fn worldFogOfGlow(colour: vec3f, place: vec2f) -> vec3f { return fogLaid(colour, place, 0.0); }
fn fogLaid(colour: vec3f, place: vec2f, murk: f32) -> vec3f {
	if (world.fog.z < 0.5) { return colour; }
	let seen = textureSampleLevel(fogOfWar, mapSampler, place / world.fog.xy, 0.0).r;
	var out = colour * seen;
	// (seen once, not now: drained of its colours, a little cold)
	if (world.beyondFade.y > 0.0) {
		let grey = dot(out, vec3f(0.2126, 0.7152, 0.0722)) * vec3f(0.94, 0.98, 1.1);
		out = mix(out, grey, world.beyondFade.y * (1.0 - smoothstep(world.beyondFade.z, 1.0, seen)));
	}
	if (world.beyondColour.a > 0.5) {
		let low = world.beyondBounds.xy - place;
		let high = place - world.beyondBounds.zw;
		let outside = max(max(low, high), vec2f(0.0));
		let margin = select(world.beyondMargins.zw, world.beyondMargins.xy, low > vec2f(0.0));
		let span = select(margin, min(vec2f(world.beyondFade.x), margin), world.beyondFade.x > 0.0);
		let by = clamp((outside - margin + span) / max(span, vec2f(0.001)), vec2f(0.0), vec2f(1.0));
		let t = smoothstep(0.0, 1.0, 1.0 - (1.0 - by.x) * (1.0 - by.y));
		out = mix(out, world.beyondColour.rgb, t);
	}
	let dark = 1.0 - smoothstep(0.0, 0.4, seen);
	if (murk > 0.0 && dark > 0.0) { out += worldMurk(place, murk) * dark; }
	return out;
}
// The murk over ground never seen, at a place of the map: two sheets of it, one across the other, and never quite nothing
fn worldMurk(place: vec2f, bright: f32) -> vec3f {
	let time = world.shadowFade.z;
	let one = mistNoise(place * 0.075 + vec2f(time * 0.021, time * 0.008)) * 0.65 + mistNoise(place * 0.21 - vec2f(time * 0.017, time * -0.026)) * 0.35;
	let two = mistNoise(place * 0.12 + vec2f(time * -0.013, time * 0.019) + 31.0);
	return worldSpace(vec3f(0.78, 0.92, 1.0) * bright * (0.3 + 0.7 * smoothstep(0.2, 0.85, one * 0.7 + two * 0.3)));
}
// A lit colour (gamma) into the space the picture's passes work in: linear where the picture is processed
fn worldSpace(colour: vec3f) -> vec3f {
	if (frame.space.x < 0.5) { return colour; }
	return pow(max(colour, vec3f(0.0)), vec3f(2.2));
}
// The lamps' light on a point: what each lamp of the pixel's tile and slice gives by how far it is and how the
// point faces it, a spot's only within its cone. With a power, their highlights too (Blinn-Phong)
struct LampLight { diffuse: vec3f, shine: vec3f }
fn lampsLit(at: vec3f, normal: vec3f, toEye: vec3f, power: f32) -> LampLight {
	var lit = LampLight(vec3f(0.0), vec3f(0.0));
	if (frame.space.y < 0.5) { return lit; }
	let clip = frame.viewProjection * vec4f(at, 1.0);
	if (clip.w <= 0.0) { return lit; }
	let uv = clamp(clip.xy / clip.w * vec2f(0.5, -0.5) + 0.5, vec2f(0.0), vec2f(0.9999));
	let tile = (u32(uv.y * ${LAMP_TILES}.0) * ${LAMP_TILES}u + u32(uv.x * ${LAMP_TILES}.0)) * ${LAMP_WORDS}u;
	let slice = u32(clamp(i32(floor(log(clip.w) * frame.space.z + frame.space.w)), 0, ${LAMP_SLICES - 1}));
	let pair = frame.lampSlices[slice / 2u];
	let range = select(pair.xy, pair.zw, (slice & 1u) == 1u);
	if (range.x > range.y) { return lit; }
	for (var word = range.x / 32u; word <= range.y / 32u; word++) {
		let low = max(range.x, word * 32u) - word * 32u;
		let high = min(range.y - word * 32u, 31u);
		var mask = lampTiles[tile + word] & (0xffffffffu >> (31u - high)) & (0xffffffffu << low);
		while (mask != 0u) {
			let bit = firstTrailingBit(mask);
			mask &= mask - 1u;
			let lamp = lampList[word * 32u + bit];
			let to = lamp.at.xyz - at;
			let far = length(to);
			var reach = max(0.0, 1.0 - far / lamp.at.w);
			let way = to / max(far, 0.0001);
			if (lamp.cone.w >= 0.0) {
				let within = max(0.0, dot(lamp.cone.xyz, -way));
				reach *= select(0.0, pow(within, lamp.colour.w), within >= lamp.cone.w);
			}
			lit.diffuse += max(dot(normal, way), 0.0) * lamp.colour.rgb * reach;
			if (power > 0.0) {
				lit.shine += pow(max(dot(normal, normalize(toEye + way)), 0.0), power) * lamp.shine.rgb * reach;
			}
		}
	}
	return lit;
}
// The lamps' light alone: what a kind adds to its own after the clamp
fn lamps(at: vec3f, normal: vec3f) -> vec3f {
	return lampsLit(at, normal, vec3f(0.0), 0.0).diffuse;
}
// The mist (mist.ts of the client, its WGSL as it is): how much of each mist the line from the eye to a point passes
// through, and the colour laid over by it
fn mistHash(p: vec2f) -> f32 {
	let q = bitcast<vec2u>(vec2i(floor(p))) * vec2u(1597334673u, 3812015801u);
	var n = (q.x ^ q.y) * 1597334673u;
	n = (n >> 13u) ^ n;
	n = n * (n * n * 15731u + 789221u) + 1376312589u;
	return f32(n) * (1.0 / 4294967296.0);
}
fn mistNoise(p: vec2f) -> f32 {
	let i = floor(p);
	var f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mistHash(i), mistHash(i + vec2f(1.0, 0.0)), f.x), mix(mistHash(i + vec2f(0.0, 1.0)), mistHash(i + vec2f(1.0, 1.0)), f.x), f.y);
}
fn mistWisps(p: vec2f) -> f32 {
	return (mistNoise(p) * 0.65 + mistNoise(p * 2.3 + 17.0) * 0.35) * 2.0;
}
fn mistGroundF(y: f32, base: f32, h: f32) -> f32 {
	let u = clamp(y - base, 0.0, h);
	return (min(y, base + h) - base) - (u * u) / (2.0 * h);
}
fn mistGroundDepth(eye: vec3f, to: vec3f, len: f32, ground: vec4f) -> f32 {
	let h = max(ground.y - ground.x, 1e-3);
	let dy = to.y - eye.y;
	var average = clamp((ground.y - eye.y) / h, 0.0, 1.0);
	if (abs(dy) > 1e-4) {
		average = (mistGroundF(to.y, ground.x, h) - mistGroundF(eye.y, ground.x, h)) / dy;
	}
	return average * len * ground.z;
}
fn mistAreaDepth(eye: vec3f, dir: vec3f, len: f32, area: vec4f, heights: vec4f, drift: vec4f) -> f32 {
	let soft = max(heights.w, 1e-3);
	var t0 = 0.0;
	var t1 = len;
	if (abs(dir.y) > 1e-5) {
		let ta = (heights.x - eye.y) / dir.y;
		let tb = (heights.y - eye.y) / dir.y;
		t0 = max(t0, min(ta, tb));
		t1 = min(t1, max(ta, tb));
	} else if (eye.y < heights.x || eye.y > heights.y) {
		return 0.0;
	}
	if (drift.w > 0.5) {
		let o = eye.xz - area.xy;
		let d = dir.xz;
		let r = area.z + soft;
		let a = dot(d, d);
		let b = dot(o, d);
		let c = dot(o, o) - r * r;
		if (a < 1e-8) {
			if (c > 0.0) {
				return 0.0;
			}
		} else {
			let disc = b * b - a * c;
			if (disc < 0.0) {
				return 0.0;
			}
			let s = sqrt(disc);
			t0 = max(t0, (-b - s) / a);
			t1 = min(t1, (-b + s) / a);
		}
	} else {
		if (abs(dir.x) > 1e-5) {
			let ta = (area.x - area.z - soft - eye.x) / dir.x;
			let tb = (area.x + area.z + soft - eye.x) / dir.x;
			t0 = max(t0, min(ta, tb));
			t1 = min(t1, max(ta, tb));
		} else if (abs(eye.x - area.x) > area.z + soft) {
			return 0.0;
		}
		if (abs(dir.z) > 1e-5) {
			let ta = (area.y - area.w - soft - eye.z) / dir.z;
			let tb = (area.y + area.w + soft - eye.z) / dir.z;
			t0 = max(t0, min(ta, tb));
			t1 = min(t1, max(ta, tb));
		} else if (abs(eye.z - area.y) > area.w + soft) {
			return 0.0;
		}
	}
	if (t1 <= t0) {
		return 0.0;
	}
	let step = (t1 - t0) / 4.0;
	var sum = 0.0;
	for (var i = 0; i < 4; i++) {
		let p = eye + dir * (t0 + step * (f32(i) + 0.5));
		let edge = select(min(area.z - abs(p.x - area.x), area.w - abs(p.z - area.y)), area.z - length(p.xz - area.xy), drift.w > 0.5);
		var w = clamp((edge + soft * 0.5) / soft, 0.0, 1.0) * clamp((heights.y - p.y) / soft, 0.0, 1.0);
		w = w * w * (3.0 - 2.0 * w);
		// (no wisps looked for where there is none of it)
		if (drift.z > 0.5 && w > 0.0) {
			w *= mistWisps((p.xz - drift.xy) / 6.0);
		}
		sum += w;
	}
	return sum * step * heights.z;
}
${WITHER_WGSL}
fn worldMist(lit: vec3f, at: vec3f) -> vec3f {
	let colour = witherMood(lit);
	let areas = i32(world.mistGroundColour.w);
	if (world.mistGround.w < 0.5 && areas == 0 && world.wither.on.x < 0.5) { return colour; }
	let mistFrom = frame.eye.xyz;
	let mistRay = at - mistFrom;
	let mistLen = length(mistRay);
	let mistDir = mistRay / max(mistLen, 1e-4);
	var mistDepth = 0.0;
	var mistTint = vec3f(0.0);
	if (world.mistGround.w > 0.5) {
		let d = mistGroundDepth(mistFrom, at, mistLen, world.mistGround);
		mistDepth += d;
		mistTint += world.mistGroundColour.rgb * d;
	}
	for (var i = 0; i < areas; i++) {
		let d = mistAreaDepth(mistFrom, mistDir, mistLen, world.mistAreas[i].area, world.mistAreas[i].heights, world.mistAreas[i].drift);
		mistDepth += d;
		mistTint += world.mistAreas[i].colour.rgb * d;
	}
	if (world.wither.on.x > 0.5) {
		let d = witherMistDepth(at, mistDir, mistLen);
		mistDepth += d;
		mistTint += world.wither.mistColour.rgb * d;
	}
	if (mistDepth > 1e-5) {
		return mix(colour, mistTint / mistDepth, 1.0 - exp(-mistDepth));
	}
	return colour;
}
// Every term of the world over a lit colour, in their order
fn worldOver(colour: vec3f, at: vec3f) -> vec3f { return worldOverFrom(colour, at, at.xz); }
// The same for a thing the fog of war takes as one, by where it stands: a crown is not half in the dark because it hangs over it
fn worldOverFrom(colour: vec3f, at: vec3f, foot: vec2f) -> vec3f {
	let share = worldHazeShare(distance(at, frame.eye.xyz));
	return worldFogOfWar(worldMist(worldCloud(worldSpace(worldHaze(colour, share)), at.xz, share), at), foot);
}
`

const STRUCTS = /* wgsl */ `
struct Material {
	colour: vec4f,
	// the alpha under which a pixel is left out, 1 where lighting is off, 1 where it receives shadows, 1 with a picture
	params: vec4f,
}
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
}
`
/** The vertex input with what a copy carries beside its matrix: a tint (rgb) and how much of it is there (a) */
const TINT_IN = /* wgsl */ `
struct Copy {
	@location(7) tint: vec4f,
}
`

/** The view's pass: the sun through its cascades, the sky's light, the material's colour and picture */
export const viewSource = (cutout: boolean, tinted = false): string => /* wgsl */ `
${FRAME}
${STRUCTS}
${tinted ? TINT_IN : ''}
@group(1) @binding(0) var<uniform> material: Material;
@group(1) @binding(1) var picture: texture_2d<f32>;
@group(1) @binding(2) var pictureSampler: sampler;
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) depth: f32,
	@location(4) tint: vec4f,
}
@vertex fn vertexMain(in: In${tinted ? ', copy: Copy' : ''}) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.tint = ${tinted ? 'copy.tint' : 'vec4f(1.0)'};
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.uv = in.uv;
	out.depth = out.clip.w;
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	var base = material.colour;
	if (material.params.w > 0.5) {
		let texel = textureSample(picture, pictureSampler, in.uv);
		${cutout ? 'if (texel.a < material.params.x) { discard; }' : ''}
		base = vec4f(base.rgb * texel.rgb, base.a);
	}
	base = vec4f(base.rgb * in.tint.rgb, base.a);
	if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }
	if (material.params.y > 0.5) { return vec4f(worldFogOfWar(worldSpace(base.rgb), in.world.xz), base.a); }
	// (a mesh with no normals is lit as if flat on the ground)
	var normal = vec3f(0.0, 1.0, 0.0);
	if (dot(in.normal, in.normal) > 0.000001) { normal = normalize(in.normal); }
	var sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
	if (material.params.z > 0.5 && sun > 0.0) { sun *= sunlit(in.world, in.depth); }
	let sky = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	// (the lamps after the clamp: a torch lights what the day already lit to white)
	return vec4f(worldOver(base.rgb * (min(frame.sunColour.rgb * sun + sky, vec3f(1.0)) + lamps(in.world, normal)), in.world), base.a);
}
`

/** A cascade's pass: depth alone; the picture read only where it cuts */
export const cascadeSource = (cutout: boolean): string => /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
${STRUCTS}
@group(0) @binding(0) var<uniform> cascade: Cascade;
@group(1) @binding(0) var<uniform> material: Material;
@group(1) @binding(1) var picture: texture_2d<f32>;
@group(1) @binding(2) var pictureSampler: sampler;
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	var out: Out;
	out.clip = cascade.viewProjection * (world * vec4f(in.position, 1.0));
	out.uv = in.uv;
	return out;
}
@fragment fn fragmentMain(in: Out) {
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a * material.colour.a < material.params.x) { discard; }' : ''}
}
`

/** A stream of a geometry's vertices beside their positions: its name in the geometry and its format. Four bytes or
 * four shorts a vertex for what needs no more (`uint8x4`: a skin's joints, `vec4u` in a shader; `unorm8x4`: its
 * weights, `vec4f` from 0 to 1; `uint16x4`: joints past 255): the geometry is then given a `Uint8Array` or a
 * `Uint16Array` for the stream
 *
 * @beta
 */
export interface VertexStream {
	/** What it is called: the geometry's stream of this name (`normal`, `uv` or its own) */
	name: string
	/** What a vertex of it is, as the card reads it */
	format: 'float32x2' | 'float32x3' | 'float32x4' | 'uint8x4' | 'unorm8x4' | 'uint16x4'
}
const BYTES = { float32x2: 8, float32x3: 12, float32x4: 16, uint8x4: 4, unorm8x4: 4, uint16x4: 8 } as const

/** A draw's vertex buffers: positions at location 0, each stream at the next, then a copy's matrix in four
 * locations with `copyFloats` more floats after it (a multiple of 4, a location each four) */
export const vertexBuffers = (streams: readonly VertexStream[], copyFloats: number): GPUVertexBufferLayout[] => [
	{ arrayStride: 12, attributes: [{ shaderLocation: 0, offset: 0, format: 'float32x3' }] },
	...streams.map((stream, at) => ({ arrayStride: BYTES[stream.format], attributes: [{ shaderLocation: 1 + at, offset: 0, format: stream.format }] })),
	{
		arrayStride: 64 + copyFloats * 4,
		stepMode: 'instance' as const,
		attributes: Array.from({ length: 4 + copyFloats / 4 }, (_, row) => ({
			shaderLocation: 1 + streams.length + row,
			offset: row * 16,
			format: 'float32x4' as const
		}))
	}
]

/** How many bytes a vertex of a stream takes */
export const streamBytes = (stream: VertexStream): number => BYTES[stream.format]

/**
 * A kind of material: the WGSL its draws run, what of a geometry's vertices and of a copy they read, and what its
 * group of bindings holds. The renderer gives every kind the frame's group (0: \`Frame\`, the three cascades and their
 * sampler in the view's pass; \`Cascade\` alone in a cascade's) and asks the kind for group 1.
 * \`flags\` is a material's variant of the kind, a string the kind reads (\`cutout\`, \`tinted\`): a shader is made
 * once for each that is used.
 *
 * @beta
 */
export interface MaterialKind {
	/** What it is called, in its shaders' and pipelines' labels */
	name: string
	/** The streams of a vertex it reads after the position, at the locations from 1 on in their order */
	streams: readonly VertexStream[]
	/** Floats a copy carries after its matrix, a multiple of 4 */
	copyFloats(flags: string): number
	/** The view's pass: \`vertexMain\`, \`fragmentMain\` */
	view(flags: string): string
	/** A cascade's pass, depth alone; nothing where the kind never casts */
	cascade(flags: string): string | undefined
	/**
	 * A layer's pass (layers.ts), where the kind's batches can be in it: its WGSL beginning with `LAYER_VELOCITY`,
	 * `LAYER_OUTLINE` or `LAYER_GLOW`, its vertex stage placing a vertex as the view's does (by
	 * `layer.viewProjection`). The velocity's reads a copy's matrix of the frame before in the four locations after
	 * the copy's own record and gives both places to `velocityOut`; the outline's reads a copy's mark in the one
	 * location after its record and returns `outlineOut(mark)`; the glow's returns `glow.colour` where it shines.
	 * Nothing for a layer the kind is never in. With `reads`, the locations of the view's vertex input the layer's
	 * shader reads (a kind with many: a pipeline takes 16 attributes, the velocity's four among them), and with `at`
	 * the first location of what the layer adds, among those it does not read (a location is under 16: a copy's
	 * record that reaches the 13th leaves the velocity's four no room after it)
	 */
	layer?(flags: string, layer: LayerName): string | { source: string; reads: readonly number[]; at?: number } | undefined
}

/**
 * The kind most things are: a colour, a picture, the sun and the sky. Flags: \`cutout\`, \`tinted\`
 *
 * @beta
 */
export const STANDARD: MaterialKind = {
	name: 'standard',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' }
	],
	copyFloats: (flags) => (flags.includes('tinted') ? 4 : 0),
	view: (flags) => viewSource(flags.includes('cutout'), flags.includes('tinted')),
	cascade: (flags) => cascadeSource(flags.includes('cutout')),
	// (its layers read a vertex's place and uv and a copy's matrix: neither its normal nor its tint)
	layer: (flags, layer) => ({ source: standardLayer(layer, flags.includes('cutout'), flags.includes('tinted')), reads: [0, 2, 3, 4, 5, 6] })
}

/** A cascade's still layer put back as its depth, before what moves is drawn over it: one triangle writing depth */
export const restoreSource = /* wgsl */ `
@group(0) @binding(0) var still: texture_depth_2d;
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	return vec4f(at * 2.0 - 1.0, 0.0, 1.0);
}
@fragment fn fragmentMain(@builtin(position) at: vec4f) -> @builtin(frag_depth) f32 {
	return textureLoad(still, vec2i(at.xy), 0);
}
`
