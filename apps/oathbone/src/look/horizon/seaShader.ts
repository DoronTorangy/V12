/**
 * The water, drawn: the map's own and the sea to the horizon, one surface. Its swell moves it (`Swell`), breakers roll in
 * to its shores, wash up them and draw back, small waves are read from a picture (`ripplePicture`), foam is born where a
 * crest is drawn together, where a breaker falls and round whatever stands in it. A flood runs over it (`flood.ts`), and
 * where the land dies it turns black and slow
 */
import { RIPPLES_WGSL, swellWgsl } from '@v12-engine/client'
import { LAYER_VELOCITY, textureBinding } from '@v12-engine/render'
import { CREST } from './flood'
import { AIR, FAR_BINDINGS, FAR_NUMBERS, FARTHER } from './shading'

/** What a flood is above the ground's brown: the sea it came from, dark and cold */
export const GREEN = 'vec3f(0.098, 0.128, 0.115)'

export const SEA_BINDINGS = [
	...FAR_BINDINGS,
	textureBinding('ripples', 2),
	textureBinding('seaField', 3, { sampleType: 'unfilterable-float' }),
	textureBinding('seaFlow', 4)
]
/** What stands behind the water, for each pixel: not at low quality */
export const SEEING_BINDINGS = [...SEA_BINDINGS, textureBinding('behind', 5, { sampleType: 'unfilterable-float' })]

/** How much lower dry ground is told that lies lower than the water by it: no ground is so low */
export const UNDER = 1000

/** How the water lies at a place: its field, a flood over it, the breakers at its shore */
export const LIE = /* wgsl */ `
const UNDER = ${UNDER}.0;
@group(1) @binding(2) var ripples: texture_2d<f32>;
// a texel a vertex of the map: how high the water stands, how high the ground (UNDER less where that is dry and lies lower
// than the water beside it), how far the shore is (under 0 on land), how far along a flood's way
@group(1) @binding(3) var seaField: texture_2d<f32>;
// which way it flows (128 is still), how open it lies to the sea, how much surf rolls in there
@group(1) @binding(4) var seaFlow: texture_2d<f32>;

struct Lie { level: f32, ground: f32, shore: f32, along: f32, flow: vec2f, open: f32, surf: f32, dry: f32 }

fn lieAt(at: vec2f) -> Lie {
	let size = far.map.zw * 2.0;
	let inside = clamp(at, vec2f(0.0), size);
	let low = min(floor(inside), size - 1.0);
	let part = inside - low;
	let corner = vec2i(low);
	let a = textureLoad(seaField, corner, 0);
	let b = textureLoad(seaField, corner + vec2i(1, 0), 0);
	let c = textureLoad(seaField, corner + vec2i(0, 1), 0);
	let d = textureLoad(seaField, corner + vec2i(1, 1), 0);
	let under = step(vec4f(a.y, b.y, c.y, d.y), vec4f(-0.5 * UNDER));
	let dry = mix(mix(under.x, under.y, part.x), mix(under.z, under.w, part.x), part.y);
	let field = mix(mix(a, b, part.x), mix(c, d, part.x), part.y);
	let how = textureSampleLevel(seaFlow, mapSampler, (inside + 0.5) / (size + 1.0), 0.0);
	var lie = Lie(field.x, field.y + dry * UNDER, field.z, field.w, (how.xy * 255.0 - 128.0) / 127.0, how.z, how.w, dry);
	// past the map's edge the sea goes on, its bed soon out of sight; where there is none, nothing does
	let out = distance(at, inside);
	if (out > 0.0) {
		if (far.shallow.w < -1e5) {
			lie.dry = 1.0;
		} else {
			lie.level = mix(lie.level, far.shallow.w, smoothstep(0.0, 60.0, out));
			lie.ground = mix(lie.ground, min(lie.ground, lie.level - 5.0), smoothstep(0.0, 40.0, out));
			lie.shore += out;
			lie.open = max(lie.open, smoothstep(0.0, 30.0, out));
		}
		lie.along -= out * 2.0;
	}
	return lie;
}

// A flood at a place: how high it stands, how far behind its front that is (under 0: before it), 0 where there is none
struct Flood { level: f32, behind: f32, there: f32 }
${CREST}
// How high its front is: a wall that stands over the ground it runs on, higher where it still pours in
fn wallAt(at: vec2f, lie: Lie) -> f32 {
	let wall = min(lie.ground, far.flood.z) + far.flood.w * (1.0 - far.mud.w) * crestAt(dot(at - far.lip.xy, vec2f(-far.front.y, far.front.x)));
	return max(wall, mix(far.lip.z, far.flood.z, smoothstep(0.0, 26.0, max(lie.along, 0.0))));
}
fn floodAt(at: vec2f, lie: Lie) -> Flood {
	// (none where it comes from: that is the sea's own)
	if (far.flood.x < 0.5 || (lie.along < 0.0 && far.lip.z > -1e3)) { return Flood(-1e4, -1e4, 0.0); }
	let behind = far.flood.y - lie.along;
	let high = far.flood.w * (1.0 - far.mud.w);
	var level = far.flood.z;
	if (high > 0.05) {
		// as high as its front there, and settling behind it. (The front has a mesh of its own: floodFront.ts)
		let settled = smoothstep(4.0, 34.0, behind);
		let pouring = mix(far.lip.z, far.flood.z, smoothstep(0.0, 26.0, max(lie.along, 0.0)));
		let rolling = sin(behind * 0.75 - far.cloudShade.w * 2.6) * smoothstep(4.0, 9.0, behind) * 0.22 * exp(-max(behind, 0.0) / 24.0) * high;
		level = max(mix(wallAt(at, lie), far.flood.z, settled), pouring) + rolling;
		level = mix(min(lie.ground, level) - 0.6, level, smoothstep(2.0, 4.5, behind)) - 0.3 * exp(-max(behind - 4.0, 0.0) / 1.5);
	} else {
		level += min(behind, 0.0) * 0.16;
	}
	return Flood(level, behind, 1.0);
}

// What rolls in to a shore: how high it stands there, how white it is, how high the water washes just now
struct Breaker { lift: f32, foam: f32, wash: f32 }
fn breakerAt(at: vec2f, shore: f32, open: f32) -> Breaker {
	let much = far.deep.w * open;
	if (much <= 0.01 || shore > 16.0) { return Breaker(0.0, 0.0, 0.0); }
	let wander = noiseAt(at * 0.0075, 0.0).r * 1.7 + noiseAt(at * 0.026 + 0.4, 0.0).r * 0.35;
	let count = max(shore, 0.0) / far.surf.x + far.surf.y + wander;
	let come = fract(count);
	// each its own size, and none all along the shore alike
	let size = 0.45 + 0.75 * noiseAt(vec2f(floor(count) * 0.137, 0.7) + at * 0.0052, 0.0).r;
	let near = smoothstep(11.0, 4.0, shore) * smoothstep(-0.4, 1.6, shore);
	// steep before, long behind
	let shape = max(smoothstep(0.8, 1.0, come), exp(-come * 5.5));
	let falls = smoothstep(6.5, 2.2, shore);
	let foam = (max(smoothstep(0.88, 1.0, come), exp(-come * 2.6) * 0.8) * falls) * smoothstep(-1.5, 0.3, shore) * size;
	// a wave has come to the shore as its crest is at it: up quickly, down slowly
	let landed = fract(far.surf.y + wander);
	let wash = select(pow(1.0 - (landed - 0.24) / 0.76, 1.6), smoothstep(0.0, 0.24, landed), landed < 0.24) * size;
	return Breaker(shape * near * size * far.surf.w * much, foam * much, wash * far.surf.z * much * smoothstep(3.5, 0.3, shore));
}

// Where a flood's front is so far across it, and which way it goes: found by going back and forth to where the water ends
fn frontAt(across: f32) -> vec2f {
	let way = far.front.xy;
	let half = far.front.z * 0.5;
	let held = clamp(across, -half, half);
	var at = far.lip.xy + vec2f(-way.y, way.x) * held;
	for (var i = 0; i < 7; i++) { at += way * clamp(far.flood.y - lieAt(at).along, -12.0, 12.0) * 0.85; }
	return at;
}

fn deadAt(at: vec2f) -> f32 {
	return clamp(max(far.crest.w, witherAt(at).r), 0.0, 1.0);
}
`

const SHEET = /* wgsl */ `
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) at: vec3f,
	// the place in the water that has been moved there, how much of the swell there is, how high it is lifted by it
	@location(1) still: vec4f,
	@location(2) @interpolate(flat) ring: f32,
}
// The surface is rings of squares round the eye, each twice as coarse as the one inside it and all of them bound to places of
// the map, so that nothing swims. Where a ring ends its squares are as those of the next
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	let stride = SPACING * exp2(position.y);
	let middle = floor(frame.eye.xz / (stride * 2.0) + 0.5) * stride * 2.0;
	var local = position.xz;
	let edge = max(abs(local.x), abs(local.y)) / HALF;
	local -= (local - floor(local * 0.5) * 2.0) * smoothstep(0.8, 0.96, edge);
	let place = middle + local * stride;
	let lie = lieAt(place);
	let flood = floodAt(place, lie);
	let own = lie.open * smoothstep(0.5, 11.0, lie.shore) * smoothstep(0.1, 1.4, lie.level - lie.ground) * (1.0 - 0.75 * deadAt(place)) * smoothstep(900.0, 250.0, distance(place, frame.eye.xz));
	let under = flood.there * smoothstep(0.0, 3.0, flood.behind) * step(lie.ground, flood.level);
	let share = mix(own, max(own, 0.06 + 0.4 * (1.0 - far.mud.w)), under);
	let swell = swellAt(place, share);
	let breaker = breakerAt(place, lie.shore, lie.surf);
	var at = vec3f(place.x, lie.level, place.y) + swell.moved;
	at.y += (breaker.lift + breaker.wash) * (1.0 - smoothstep(0.1, 0.6, length(lie.flow)));
	if (flood.there > 0.5) {
		let risen = flood.level + swell.moved.y;
		at.y = select(max(at.y, risen), risen, lie.dry > 0.01 || lie.level < lie.ground);
	}
	// (a film's eye a step over the water is never swallowed by a wave: the nearest of them stay under it)
	if (frame.eye.y > lie.level + 0.2) { at.y = min(at.y, max(frame.eye.y - 0.45 + 0.4 * max(distance(place, frame.eye.xz) - 1.5, 0.0), lie.level)); }
	// (and no trough lays the bed bare: the water stands a little over it, or as high as it lies)
	at.y = max(at.y, min(lie.level, lie.ground + 0.3));
	var out: Out;
	out.clip = frame.viewProjection * vec4f(drawnAt(at), 1.0);
	out.at = at;
	out.still = vec4f(place, share, swell.moved.y);
	out.ring = position.y;
	return out;
}

@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	// the ring inside this one draws here
	if (in.ring > 0.5) {
		let finer = SPACING * exp2(in.ring - 1.0);
		let middle = floor(frame.eye.xz / (finer * 2.0) + 0.5) * finer * 2.0;
		if (all(abs(in.still.xy - middle) < vec2f(HALF * finer))) { discard; }
	}
	let lie = lieAt(in.at.xz);
	// (a flood by where its water comes from: its front hangs over ground it has not reached)
	var flood = Flood(-1e4, -1e4, 0.0);
	if (far.flood.x > 0.5) { flood = floodAt(in.still.xy, lieAt(in.still.xy)); }
	let flooded = flood.there * smoothstep(-0.4, 0.4, flood.behind) * step(lie.ground, flood.level + 0.3);
	let depth = in.at.y - lie.ground;
	let facing = cross(dpdy(in.at), dpdx(in.at));
	if (depth <= 0.0 || (lie.dry > 0.5 && flooded < 0.01)) { discard; }

	// (under the fog of war as a whole nothing of it is seen: not lit there, and it is much of the sea as a mission begins)
	if (unlit(in.at.xz)) { return vec4f(shaded(vec3f(0.0), in.at), 1.0); }
	let ray = in.at - frame.eye.xyz;
	let away = length(ray);
	let way = ray / away;
	let time = far.breeze.z;
	let dead = deadAt(in.at.xz);
	let river = smoothstep(0.15, 0.6, length(lie.flow)) * (1.0 - flooded);
	let shore = max(lie.shore, flood.behind * flooded);

	// ---- how it faces: the swell, and small waves at three sizes, each gone where it is too fine to be seen
	let swell = swellAt(in.still.xy, in.still.z);
	let level = log2(max(away * RIPPLE_TEXELS, 1.0));
	let wind = far.breeze.xy;
	let aslant = vec2f(wind.x * 0.86 - wind.y * 0.51, wind.y * 0.86 + wind.x * 0.51);
	let across = vec2f(wind.x * 0.77 + wind.y * 0.64, wind.y * 0.77 - wind.x * 0.64);
	var small: vec4f;
	// (what is too far off to be told from its mean is not read: half the sea in most views)
	var tiny = vec4f(0.0, 0.0, 0.35, 0.4);
	if (river > 0.01) {
		// carried down a river, twice in turns, so that it never jumps
		let turn = fract(time * 0.31);
		let pull = lie.flow * 3.4;
		let one = ripplesAt(ripples, in.at.xz - pull * (turn - 0.5), 5.2, vec2f(0.8, 0.6), level - log2(5.2));
		let two = ripplesAt(ripples, in.at.xz - pull * (fract(turn + 0.5) - 0.5) + 3.7, 5.2, vec2f(0.6, -0.8), level - log2(5.2));
		small = mix(one, two, abs(2.0 * turn - 1.0));
		tiny = small;
	} else {
		small = ripplesAt(ripples, in.still.xy - wind * time * 0.9, 9.7, aslant, level - log2(9.7));
		if (away < 90.0) { tiny = ripplesAt(ripples, in.still.xy - across * time * 0.6, 3.3, across, level - log2(3.3)); }
	}
	// (from close by, finer still)
	let close = smoothstep(16.0, 3.0, away);
	var fine = vec4f(0.0, 0.0, 0.35, 0.4);
	if (close > 0.0) { fine = ripplesAt(ripples, in.still.xy - aslant * time * 0.33, 1.13, wind, level - log2(1.13)); }
	let broad = ripplesAt(ripples, in.still.xy - wind * time * 1.7, 31.0, wind, level - log2(31.0));
	// gusts darken it here and leave it smooth there
	let gust = noiseAt(in.at.xz * 0.0043 - wind * time * 0.011, 0.0).r;
	// (no wind to speak of reaches a pool or a ditch)
	let still = (1.0 - smoothstep(0.05, 0.45, lie.open)) * (1.0 - flooded) * (1.0 - river);
	// (and a lake is calm that goes on past the map, where the sea of this place is low)
	let calm = max(still * (1.0 - far.still.w), smoothstep(0.3, 0.14, far.sea.x) * (1.0 - river) * (1.0 - flooded)) * (1.0 - dead);
	// a breath of wind on a lake: paws of it run over what else is a mirror
	var paws = 0.0;
	if (calm > 0.0) { paws = calm * smoothstep(0.4, 0.72, noiseAt(in.at.xz * 0.0061 - wind * time * 0.006, 0.0).r * 0.55 + noiseAt(vec2f(dot(in.at.xz, wind) * 0.012, dot(in.at.xz, across) * 0.031) - vec2f(time * 0.012, 0.0), 0.0).r * 0.45 + small.z * 0.06); }
	let rough = (mix(far.sea.z, min(far.sea.z, 0.16), max(still, calm)) + paws * 0.5) * (0.55 + 0.9 * gust) * (1.0 - 0.85 * dead) * mix(1.0, 0.75, river);
	var slope = swell.slope + (small.xy * 0.42 + tiny.xy * 0.34 * smoothstep(90.0, 15.0, away) + fine.xy * 0.3 * close + broad.xy * 0.34 * (1.0 - river)) * rough;
	// (and small rings that lap at its shores)
	let lapping = calm * smoothstep(4.0, 0.4, lie.shore) * smoothstep(60.0, 20.0, away);
	slope += normalize(small.xy + tiny.xy + vec2f(0.001)) * sin(lie.shore * 7.0 + time * 1.6 + broad.x * 5.0) * 0.12 * lapping;
	let lying = normalize(select(-facing, facing, facing.y > 0.0));
	let breaker = breakerAt(in.at.xz, lie.shore, lie.surf);
	// (breakers and a flood are the surface's own shape)
	let shaped = clamp(max(breaker.lift * 6.0, flooded * smoothstep(40.0, 4.0, flood.behind)), 0.0, 1.0) * smoothstep(90.0, 40.0, away);
	slope += clamp(-lying.xz / max(lying.y, 0.3), vec2f(-1.6), vec2f(1.6)) * shaped * (1.0 - in.still.z * 0.7);
	if (dead > 0.0) {
		// thick folds that crawl
		let folds = noiseAt(in.at.xz * 0.021 + vec2f(sin(in.at.z * 0.19 + time * 0.09), cos(in.at.x * 0.17 - time * 0.07)) * 0.02 + time * 0.0012, 0.0);
		slope = mix(slope, slope * 0.5 + (folds - 0.5) * 0.7, dead);
	}
	// (what is too far for each wave to be seen is level on the whole, and only duller)
	slope *= smoothstep(1400.0, 60.0, away) * 0.75 + 0.25;
	var normal = normalize(vec3f(-slope.x, 1.0, -slope.y));

	// ---- how much water one looks through
	THROUGH
	let light = min(frame.sunColour.rgb * 0.5 + frame.skyColour.rgb, vec3f(1.0));
	let toSun = -frame.sunWay.xyz;

	// ---- its colour: the bed near the shore, then green, then the deep's; light through the tops of the waves
	// (a lake's bed shelves, however steep its bank was dug)
	let seen = mix(through, min(through, 0.04 + max(shore, 0.0) * 0.42), calm);
	let sinks = 1.0 - exp(-seen * mix(0.75, 0.3, far.sea.w));
	let bodied = max(smoothstep(0.15, 0.95, sinks), smoothstep(2.0, 12.0, shore));
	var body = mix(far.shallow.rgb, far.deep.rgb, bodied);
	body = mix(body, far.still.rgb * (0.7 + 0.6 * bodied), far.still.w * still);
	let tops = clamp(in.still.w / max(far.sea.x, 0.05) * 1.5 + 0.35, 0.0, 1.0);
	let against = pow(max(dot(normalize(way.xz + vec2f(0.0001)), normalize(toSun.xz + vec2f(0.0001))), 0.0), 2.0);
	let thin = clamp(length(swell.slope) * 1.6, 0.0, 1.0) * tops * tops + clamp(breaker.lift * 1.3, 0.0, 0.7);
	body = mix(body, far.crest.rgb, clamp(thin * (0.42 + 0.45 * against), 0.0, 0.85));
	// (a wave's side towards the sky's light is lighter than its lee)
	body *= 1.0 + clamp(dot(normal.xz, normalize(toSun.xz + vec2f(0.0001))), -0.6, 0.6) * 0.75;
	let brown = noiseAt(in.at.xz * 0.02 - lie.flow * time * 0.01, 0.0);
	let muddy = flooded * far.lip.w;
	// (the sea's dark green near its front, all the fields' brown where it has settled; thin at its crest, where light comes through)
	let taken = mix(far.mud.rgb, ${GREEN}, clamp(smoothstep(60.0, 5.0, flood.behind) * 1.05 - brown.r * 0.25, 0.0, 1.0) * (1.0 - far.mud.w));
	body = mix(body, taken * (0.62 + 0.7 * brown.r) * (1.0 + 0.5 * smoothstep(0.35, 1.0, depth / max(far.flood.w, 1.0)) * (1.0 - far.mud.w)), muddy * 0.94);
	body *= (1.0 + paws * (0.16 + clamp(small.x + tiny.x, -1.0, 1.0) * 0.5)) * light;

	// ---- what it mirrors, by how flat one looks over it: less of it where the sea is rough and far
	// (a wave's far side is not seen: no hard edge where it would turn away)
	let turned = dot(-way, normal);
	let facingEye = clamp(0.5 * (turned + sqrt(turned * turned + 0.03)), 0.0, 1.0);
	let dull = clamp(rough * 0.55 + far.sea.x * 0.22, 0.0, 1.0) * smoothstep(4.0, 90.0, away);
	// (a pool holds the sky even from above: it is dark, never a hole in the ground)
	let holds = max(0.13 * calm, 0.2 * far.still.w * still);
	var glance = 0.045 + holds * (1.0 - paws * 0.3) + 0.95 * pow(1.0 - facingEye, 5.0 - 1.2 * dull) / (1.0 + 2.4 * dull);
	var mirror = reflect(way, normal);
	mirror = normalize(vec3f(mirror.x, abs(mirror.y) + 0.02 + 0.1 * dull, mirror.z));
	var mirrored = airColour(mirror);
	let cloud = noiseAt(mirror.xz / (mirror.y + 0.18) * 0.09 + in.at.xz * 0.006 * calm + far.wind.xy * 0.09, 1.0 + 3.0 * dull).r;
	mirrored = mix(mirrored, mix(far.cloudShade.rgb, far.cloudLit.rgb, smoothstep(0.35, 0.75, cloud)), far.cloudLit.w * 0.75 * smoothstep(0.02, 0.3, mirror.y));
	mirrored = min(mirrored, vec3f(0.92)) * mix(1.0, 0.9, muddy);
	// (brown as it is, a flood that has come to rest shines)
	glance = max(glance, muddy * smoothstep(12.0, 40.0, flood.behind) * (0.1 + 0.8 * pow(1.0 - facingEye, 2.6)));
	var colour = mix(body, mirrored, glance);

	// the sun's road, broken by the small waves
	let half = normalize(toSun - way);
	let power = mix(520.0, 70.0, dull);
	let shine = pow(max(dot(normal, half), 0.0), power) * (power + 8.0) / 90.0;
	// (never a flat blot of it: its brightest is drawn in)
	colour += frame.sunColour.rgb * shine / (0.45 + shine) * mix(1.0, 0.24, max(river, still)) * (1.0 - 0.6 * flooded) * (1.0 - dead);

	// ---- foam: how much of it there is, then a lace that dissolves by that
	let blown = dot(in.still.xy, wind);
	let drawn = vec2f(blown * 0.34, dot(in.still.xy, vec2f(-wind.y, wind.x)));
	let lace = ripplesAt(ripples, in.at.xz - wind * time * 0.25, 7.3, across, level - log2(7.3));
	var lace2 = vec4f(0.0, 0.0, 0.35, 0.4);
	if (away < 160.0) { lace2 = ripplesAt(ripples, in.at.xz + across * time * 0.12, 2.6, aslant, level - log2(2.6)); }
	let threads = noiseAt(drawn * 0.085 - vec2f(time * 0.02, 0.0), max(level - 7.5, 0.0));
	let web = smoothstep(0.08, 0.72, lace.z * 0.6 + lace2.z * 0.3 + lace2.w * 0.14 + (threads.g - 0.5) * 0.2 + (fine.z * 0.6 + fine.w * 0.4 - 0.36) * 0.4 * close);
	// (seen from afar the lace is one grey: what is there of it, without its holes)
	let far_off = smoothstep(4.0, 7.0, level);
	let windy = far.sea.y * (1.0 - dead);
	let crest = smoothstep(0.16, 0.56, swell.press + (broad.w - 0.4) * 0.16 + (gust - 0.5) * 0.24) * windy;
	// (what a wall throws back lies white before it)
	let backwash = smoothstep(0.3, 0.75, threads.g * 0.55 + lace.z * 0.45 + swell.press * 0.25) * smoothstep(7.0, 0.8, abs(lie.shore - 9.0) - 1.0) * smoothstep(0.35, 0.9, far.sea.x) * smoothstep(0.3, 0.0, lie.surf) * lie.open * (1.0 - river) * (1.0 - dead);
	let streaks = smoothstep(0.5, 0.9, threads.g * 0.6 + threads.r * 0.4 + swell.press * 0.3) * windy * 0.5;
	var foam = max(crest, streaks) * in.still.z;
	foam = max(foam, max(breaker.foam * (1.0 - river), backwash * 0.8));
	// where it washes up: white at its edge, thin lace left behind as it draws back
	// (a lake hardly does: no white cord round it)
	let sandy = smoothstep(2.5, 0.0, lie.shore) * (1.0 - river) * far.deep.w * lie.open * (1.0 - 0.8 * calm);
	foam = max(foam, sandy * (smoothstep(0.16, 0.02, depth) * 0.95 + 0.42 * smoothstep(0.5, 0.0, depth)));
	foam = max(foam, calm * 0.5 * smoothstep(1.3, 0.1, lie.shore) * smoothstep(0.38, 0.66, threads.g) * (0.55 + 0.45 * sin(time * 0.9 + broad.x * 9.0)));
	// round whatever stands in it, coming and going with the waves
	let laps = 0.55 + 0.45 * sin(time * 1.7 + in.at.x * 0.6 + in.at.z * 0.47) * (1.0 - river);
	let restless = clamp(far.sea.x * 0.9 + far.deep.w * 0.35 + length(lie.flow) * 0.4 + flooded * mix(1.2, 0.3, far.mud.w), 0.08, 1.0) * (1.0 - 0.9 * still);
	// (a lace of it, never a white slab over what lies just under the surface)
	foam = max(foam, min(touching * (0.35 + 0.65 * laps), 0.22 + 0.5 * smoothstep(0.35, 0.65, lace2.z * 0.6 + threads.g * 0.5)) * restless * (1.0 - dead * 0.6));
	if (river > 0.0) {
		let rapid = smoothstep(0.4, 0.08, depth) * 0.34 * smoothstep(0.35, 0.7, threads.g + small.z * 0.3) + smoothstep(0.7, 1.0, small.z + threads.g * 0.3) * 0.3;
		foam = max(foam, rapid * smoothstep(0.45, 0.95, length(lie.flow)) * (1.0 - flooded) * smoothstep(0.0, 0.05, depth) * (1.0 - far.still.w));
	}
	// a flood's front is white and brown all through, with rafts of scum behind it
	if (flooded > 0.0) {
		let front = smoothstep(13.0, 3.0, flood.behind) * (0.1 + 0.5 * smoothstep(0.3, 0.7, brown.g));
		let rafts = 0.5 * smoothstep(75.0, 10.0, flood.behind) * smoothstep(0.5, 0.8, brown.g);
		// (a tide has an edge where it comes over the land, and none out at sea)
		let creeping = smoothstep(2.6, 0.1, flood.behind) * 0.75 * max(lie.dry, smoothstep(0.9, 0.1, lie.level - lie.ground));
		foam = max(foam, flooded * mix(max(front, rafts), 0.12 * smoothstep(0.55, 0.8, brown.g), far.mud.w) * step(0.05, far.flood.w));
		foam = max(foam, flooded * creeping * step(far.flood.w, 0.05));
	}
	foam = clamp(foam, 0.0, 1.0);
	// (thin at its edges and by its holes, thick where there is much of it)
	let holes = smoothstep(1.0 - foam, 1.42 - foam * 0.95, web);
	let white = clamp(mix(holes, foam * 0.5, far_off) * smoothstep(0.0, 0.08, foam), 0.0, 1.0);
	let raised = 0.52 + 0.48 * clamp(dot(normal, toSun) * 0.9 + (lace2.w - 0.45) * 0.7 + (fine.w - 0.4) * 0.8 * close + (web - 0.6) * 0.5, 0.0, 1.0);
	let foamColour = mix(vec3f(0.84, 0.86, 0.85), mix(far.mud.rgb * 1.8, vec3f(0.7, 0.71, 0.66), 0.45 + 0.5 * web), muddy) * light * raised;
	colour = mix(colour, foamColour, white * 0.94);
	// (thin foam under the surface: a paler green round the white)
	colour = mix(colour, mix(body, foamColour, 0.35), clamp(foam - white, 0.0, 1.0) * 0.4 * (1.0 - far_off));

	// ---- dead water: black, thick, with a film on it and no sky in it
	if (dead > 0.0) {
		// dragged slowly through itself, as oil is: threads and tongues of it
		let drag = noiseAt(in.at.xz * 0.0071 + time * 0.0007, 0.0).rg - 0.5;
		let film = noiseAt(in.at.xz * 0.019 + drag * 0.9 + slope * 0.03 - time * 0.0009, max(level - 6.0, 0.0));
		let sheen = pow(1.0 - facingEye, 2.0);
		let grey = dot(mirrored, vec3f(0.3, 0.59, 0.11));
		let threadsOf = 1.0 - abs(fract(film.r * 6.0 + film.g * 1.3) - 0.5) * 2.0;
		let oily = smoothstep(0.55, 1.0, threadsOf) * (1.0 - far_off * 0.6);
		// (a bruise's colours, no rainbow's)
		let bruised = mix(vec3f(0.98, 0.9, 1.06), vec3f(0.92, 1.0, 0.86), smoothstep(0.35, 0.65, film.g));
		var tar = vec3f(0.066, 0.058, 0.07) * (0.4 + 1.6 * smoothstep(0.3, 0.7, film.g));
		tar += bruised * grey * (oily * 0.12 + sheen * (0.16 + 0.3 * oily));
		// thick folds: each has a lit side and a wet shine along it, wherever the sun stands
		let above = normalize(vec3f(toSun.x, 1.1, toSun.z));
		tar += clamp(dot(normal.xz, above.xz) * 2.2, -0.5, 1.0) * vec3f(0.05, 0.046, 0.05) * light;
		tar += pow(max(dot(normal, normalize(above - way)), 0.0), 60.0) * vec3f(0.24, 0.22, 0.23) * light;
		// a skin of ash and scum, torn open
		let skin = smoothstep(0.52, 0.74, noiseAt(in.at.xz * 0.023 + drag * 0.5 + time * 0.0006, 0.0).g) * smoothstep(0.25, 0.7, web);
		tar = mix(tar, vec3f(0.33, 0.29, 0.3) * light * raised, clamp(skin * 0.7 + white * 0.6, 0.0, 0.85));
		colour = mix(colour, tar, smoothstep(0.0, 0.8, dead));
	}

	// ---- over what is under it: clear at its edge
	let murk = mix(mix(1.6, 0.55, far.sea.w), 3.0, far.still.w * still);
	var cover = max(1.0 - exp(-seen * murk), smoothstep(6.0, 13.0, shore));
	cover = max(cover, flooded * smoothstep(0.0, 0.35, depth) * 0.97);
	cover = max(cover, dead * smoothstep(0.0, 0.25, depth) * 0.98);
	cover = max(cover, glance * smoothstep(0.0, 0.12, depth));
	cover = max(cover, white) * smoothstep(0.0, 0.05, depth);
	return vec4f(shaded(worldMist(worldSpace(intoAir(colour, in.at)), in.at), in.at), cover);
}
`

/** By the depth of what stands behind each pixel: rocks, piers, hulls and whoever wades in it go under as they should */
const SEEING = /* wgsl */ `
	let own = 1.0 / in.clip.w;
	var through = max(textureLoad(behind, vec2i(in.clip.xy), 0).r - own, 0.0) * away / own;
	if (away > 280.0) { through = depth / max(-way.y, 0.05); }
	// (a thing stands there where the ground itself is much further down)
	let bed = depth / max(-way.y, 0.12);
	// (nor at the map's own rim, where its bed is let rise: a white line far out at sea)
	let size = far.map.zw * 2.0;
	let rimmed = smoothstep(1.5, 4.0, abs(max(max(-in.at.x, in.at.x - size.x), max(-in.at.z, in.at.z - size.y))));
	let touching = smoothstep(0.26 + far.sea.x * 0.2, 0.0, through) * smoothstep(0.5, 1.3, bed - through) * smoothstep(0.1, 0.35, depth) * smoothstep(120.0, 60.0, away) * rimmed;
`
const GUESSING = /* wgsl */ `
	let through = depth / max(-way.y, 0.3);
	let touching = 0.0;
`

/** The sheet's shader: `half` squares from its middle to a ring's edge, the innermost of them `spacing` cells across */
export const seaShader = (half: number, spacing: number, seeing: boolean): string => /* wgsl */ `
${AIR}
${FARTHER}
${RIPPLES_WGSL}
${LIE}
${swellWgsl('far.swell')}
${seeing ? '@group(1) @binding(5) var behind: texture_2d<f32>;' : ''}
const HALF = ${half}.0;
const SPACING = ${spacing};
// how many texels of the ripples' picture a pixel is, for each cell it is away and each repeat a cell
const RIPPLE_TEXELS = 0.16;
${SHEET.replace('THROUGH', seeing ? SEEING : GUESSING)}
`

/**
 * Where the water was a frame ago (`MaterialKind.layer`): with it the picture is smoothed along with the waves, and not
 * across them. The same sheet, moved by its swell alone: what rolls in at a shore is white, and hides it
 */
export const seaVelocity = (half: number, spacing: number): string => /* wgsl */ `
${LAYER_VELOCITY}
${FAR_NUMBERS}
@group(1) @binding(3) var seaField: texture_2d<f32>;
@group(1) @binding(4) var seaFlow: texture_2d<f32>;
${swellWgsl('far.swell').replace('fn swellAt(at: vec2f, share: f32)', 'fn swellAt(at: vec2f, share: f32, ago: f32)').replace('let across =', 'let run = sqrt(9.8 * length(a.xy)) * ago; let across =').replaceAll('- a.w)', '- a.w + run)').replace('- b.w)', '- b.w + run / 14.0)')}
struct Out { @builtin(position) clip: vec4f, @location(0) now: vec4f, @location(1) was: vec4f, @location(2) @interpolate(flat) none: f32 }
// where every ray of the picture begins: the one place its x, its y and its w are nothing at
fn eyeOf(m: mat4x4f) -> vec3f {
	let a = vec4f(m[0].x, m[1].x, m[2].x, m[3].x);
	let b = vec4f(m[0].y, m[1].y, m[2].y, m[3].y);
	let c = vec4f(m[0].w, m[1].w, m[2].w, m[3].w);
	let volume = dot(a.xyz, cross(b.xyz, c.xyz));
	return -(a.w * cross(b.xyz, c.xyz) + b.w * cross(c.xyz, a.xyz) + c.w * cross(a.xyz, b.xyz)) / volume;
}
@vertex fn vertexMain(@location(0) position: vec3f) -> Out {
	let eye = eyeOf(layer.plain);
	let step = ${spacing} * exp2(position.y);
	let middle = floor(eye.xz / (step * 2.0) + 0.5) * step * 2.0;
	var local = position.xz;
	let edge = max(abs(local.x), abs(local.y)) / ${half}.0;
	local -= (local - floor(local * 0.5) * 2.0) * smoothstep(0.8, 0.96, edge);
	let place = middle + local * step;
	let size = far.map.zw * 2.0;
	let near = vec2i(clamp(place, vec2f(0.0), size) + 0.5);
	let field = textureLoad(seaField, near, 0);
	let out_ = distance(place, clamp(place, vec2f(0.0), size));
	let open = max(textureLoad(seaFlow, near, 0).z, smoothstep(0.0, 30.0, out_));
	let level = mix(field.x, max(far.shallow.w, -100.0), smoothstep(0.0, 60.0, out_));
	let away = distance(place, eye.xz);
	let share = open * smoothstep(0.5, 11.0, field.z + out_) * smoothstep(0.1, 1.4, level - field.y + out_) * (1.0 - 0.75 * far.crest.w) * smoothstep(900.0, 250.0, away);
	let now = vec3f(place.x, level, place.y) + swellAt(place, share, 0.0).moved;
	let was = vec3f(place.x, level, place.y) + swellAt(place, share, far.wind.w).moved;
	var out: Out;
	out.clip = layer.viewProjection * vec4f(now, 1.0);
	out.now = layer.plain * vec4f(now, 1.0);
	out.was = layer.last * vec4f(was, 1.0);
	// (far off nothing of it is seen to move, dry land has no water, and a flood is all foam)
	out.none = select(0.0, 1.0, away > 200.0 || field.y < -${UNDER / 2}.0 || far.flood.x > 0.5);
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	if (in.none > 0.5) { discard; }
	return velocityOut(in.clip, in.now, in.was);
}
`
