/**
 * The passes after the view's, in WGSL of our own: one triangle over the target each. Ported from the client's
 * (`taaShader.ts`, `occlusion.ts`) and from the passes of Babylon's it ran (the bloom's, the image processing, the
 * sharpening, FXAA), with their constants; what differs is said where it does.
 *
 * Here uv runs down the screen as pixels do (Babylon's targets ran up), and every read at a pixel is a `textureLoad`.
 */
import { NO_VELOCITY } from '../layerShaders'
import { FXAA_BODY } from './fxaa'

/** How many floats the passes' block of uniforms is */
export const POST_FLOATS = 32 + 4 * 11 + 16 * 4

/** The block of uniforms every pass reads, and the triangle they all draw */
const COMMON = /* wgsl */ `
struct Post {
	// from a point of this frame's clip space (drawn jittered) to where it was in the last frame's (not jittered)
	reproject: mat4x4f,
	// the camera's projection, not jittered
	projection: mat4x4f,
	// the picture's width and height in pixels, and 1 / them
	size: vec4f,
	// the camera's near and far, and the tangents of half its view across and up
	camera: vec4f,
	// the jitter of this frame in clip units (x, y), how much of this frame the temporal blend takes
	taa: vec4f,
	// the occlusion: its strength, its radius in cells, how many pixels a texel of its mask is across, its samples
	occlusion: vec4f,
	// the bloom: the brightness it begins at, how much of it is added; what the glow is multiplied by; 1 where the
	// colour's alpha is kept through the passes (a view cleared see-through), 0 where every pass writes 1
	bloom: vec4f,
	// the tone mapping (0 none, 1 standard, 2 ACES, 3 neutral), the exposure, the contrast, 1 to show the occlusion's mask alone
	tone: vec4f,
	// the vignette's colour and its weight (0: none)
	vignette: vec4f,
	// the colour curve: what every colour is multiplied by, and the saturation
	curve: vec4f,
	// how much the sharpening adds, 1 where the picture is processed (linear in, gamma out), the vignette's reach across and up
	finish: vec4f,
	// a cinematic's lens: where it focuses (in millimetres, as Babylon's), its circle of confusion's constant (Babylon's
	// \`cocPrecalculation\`: the aperture times the focal length over the focus less it), the grain's intensity, its seed
	lens: vec4f,
	// the colours split: how far, in pixels at 1, and the way they split (Babylon's default: down and across)
	film: vec4f,
	// the occlusion's samples: directions in the hemisphere over a pixel
	sphere: array<vec4f, 16>,
}
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> Out {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	var out: Out;
	out.clip = vec4f(at * 2.0 - 1.0, 0.0, 1.0);
	out.uv = vec2f(at.x, 1.0 - at.y);
	return out;
}
`

/**
 * What a pass binds, in its order: `u` the passes' uniforms, `g` a game's pass's own (`GamePass`), `t` a texture, `f` a
 * texture of 32-bit floats (read by `textureLoad` alone), `i` a texture of unsigned integers, `d` the view's depth, `s` a sampler
 */
export type Slot = readonly [name: string, kind: 'u' | 'g' | 't' | 'f' | 'i' | 'd' | 's']

const DECLARED = {
	u: 'var<uniform> $: Post',
	g: 'var<uniform> $: GamePass',
	t: 'var $: texture_2d<f32>',
	f: 'var $: texture_2d<f32>',
	i: 'var $: texture_2d<u32>',
	d: 'var $: texture_depth_2d',
	s: 'var $: sampler'
} as const

/** A pass's whole source: the common part, its bindings declared from its slots, its own functions and fragment */
export const passSource = (slots: readonly Slot[], body: string): string =>
	`${COMMON}\n${slots.map(([name, kind], at) => `@group(0) @binding(${at}) ${DECLARED[kind].replace('$', name)};`).join('\n')}\n${body}`

/** The view's depth as a distance along the view, in cells, of a pixel (`depth` bound) */
const DEPTH = /* wgsl */ `
fn viewDepth(stored: f32) -> f32 {
	return post.camera.x * post.camera.y / (post.camera.y - stored * (post.camera.y - post.camera.x));
}
fn depthAt(pixel: vec2i) -> f32 {
	return viewDepth(textureLoad(depth, clamp(pixel, vec2i(0), vec2i(textureDimensions(depth)) - 1), 0));
}
`

/** The alpha a pass writes of what it read: 1, or the colour's own where the chain keeps it (`post.bloom.w`: a view
 * cleared see-through, the client's combine keeping `color.a`) */
const ALPHA = /* wgsl */ `
fn alphaOf(a: f32) -> f32 { return select(1.0, a, post.bloom.w > 0.5); }
`

/** The picture as it is, onto the screen: where no pass after the view's is on (opaque, but where the chain keeps the alpha) */
export const SHOW = {
	slots: [
		['post', 'u'],
		['source', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
${ALPHA}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let c = textureSampleLevel(source, linear, in.uv, 0.0);
	return vec4f(c.rgb, alphaOf(c.a));
}
`
}

/**
 * The temporal blend (taaShader.ts's resolve, statement for statement): this frame's colour with the history's, the
 * history read where the pixel was a frame ago (Catmull-Rom in five bilinear taps), held to the colours around the
 * pixel (their mean and one deviation in YCoCg), 5% of this frame taken.
 *
 * Where the pixel was: the client's materials wrote a velocity each; here it is worked out from the pixel's depth and
 * the two frames' cameras, which is the same number for whatever stands still. What moves by itself draws its own
 * into the velocity's target (layers.ts) in the frames it moves in, and `moving` is the blend of such a frame: a
 * pixel something moving was drawn at takes that, every other pixel (the target's cleared number) its own sum.
 */
export const blend = (moving: boolean) => ({
	slots: [
		['post', 'u'],
		['source', 't'],
		['history', 't'],
		['depth', 'd'],
		['linear', 's'],
		...(moving ? ([['velocity', 't']] as const) : [])
	] as readonly Slot[],
	body: /* wgsl */ `
fn toYCoCg(c: vec3f) -> vec3f { return vec3f(dot(c, vec3f(0.25, 0.5, 0.25)), dot(c, vec3f(0.5, 0.0, -0.5)), dot(c, vec3f(-0.25, 0.5, -0.25))); }
fn fromYCoCg(c: vec3f) -> vec3f { return vec3f(c.x + c.y - c.z, c.x + c.z, c.x - c.y - c.z); }
fn nearYCoCg(c: vec3f) -> vec3f { let t = 0.25 * (c.r + c.b); return vec3f(t + 0.5 * c.g, 0.5 * (c.r - c.b), 0.5 * c.g - t); }
fn neighbour(p: vec2i, top: vec2i) -> vec3f { return nearYCoCg(textureLoad(source, clamp(p, vec2i(0), top), 0).rgb); }
fn historyAt(uv: vec2f) -> vec4f {
	let size = vec2f(textureDimensions(history, 0));
	let p = uv * size;
	let t1 = floor(p - 0.5) + 0.5;
	let f = p - t1;
	let w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
	let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
	let w2 = f * (0.5 + f * (2.0 - 1.5 * f));
	let w3 = f * f * (-0.5 + 0.5 * f);
	let w12 = w1 + w2;
	let t12 = (t1 + w2 / w12) / size;
	let t0 = (t1 - 1.0) / size;
	let t3 = (t1 + 2.0) / size;
	let r = textureSampleLevel(history, linear, vec2f(t12.x, t0.y), 0.0) * (w12.x * w0.y)
		+ textureSampleLevel(history, linear, vec2f(t0.x, t12.y), 0.0) * (w0.x * w12.y)
		+ textureSampleLevel(history, linear, t12, 0.0) * (w12.x * w12.y)
		+ textureSampleLevel(history, linear, vec2f(t3.x, t12.y), 0.0) * (w3.x * w12.y)
		+ textureSampleLevel(history, linear, vec2f(t12.x, t3.y), 0.0) * (w12.x * w3.y);
	let w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
	return max(r / w, vec4f(0.0));
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let pos = vec2i(in.clip.xy);
	let top = vec2i(textureDimensions(source, 0)) - 1;
	let c = textureLoad(source, pos, 0);
	let stored = textureLoad(depth, pos, 0);
	// (a panel of the page lies over it: covers.ts)
	if (stored <= 0.0) { return c; }
	// where this pixel's point was on the last frame's screen: the velocity is half the way from here to there in
	// clip space, neither end jittered (this frame's pixels are drawn jittered: the jitter is taken off them)
	let here = vec2f(in.uv.x * 2.0 - 1.0, 1.0 - in.uv.y * 2.0);
	let was = post.reproject * vec4f(here, stored, 1.0);
	var v = 0.5 * (was.xy / was.w - (here - post.taa.xy)) * vec2f(1.0, -1.0);
	var behind = was.w <= 0.0;
	${
		moving
			? `let own = textureLoad(velocity, pos, 0).xy;
	if (own.x < ${NO_VELOCITY / 2}.0) { v = own; behind = false; }`
			: ''
	}
	let uv = in.uv + v;
	let inside = !behind && uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0;
	var h = c;
	if (inside) { h = historyAt(clamp(uv, vec2f(0.0), vec2f(1.0))); }
	// (it was under a panel then: nothing was drawn there)
	if (h.a < 0.5 && post.bloom.w < 0.5) { h = c; }
	var s = neighbour(pos + vec2i(-1, -1), top); var m1 = s; var m2 = s * s;
	s = neighbour(pos + vec2i(-1, 0), top); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(-1, 1), top); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(0, -1), top); m1 += s; m2 += s * s;
	s = nearYCoCg(c.rgb); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(0, 1), top); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(1, -1), top); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(1, 0), top); m1 += s; m2 += s * s;
	s = neighbour(pos + vec2i(1, 1), top); m1 += s; m2 += s * s;
	m1 /= 9.0;
	m2 /= 9.0;
	let spread = 1.0 * sqrt(max(m2 - m1 * m1, vec3f(0.0))) + 0.0001;
	let d = toYCoCg(h.rgb) - m1;
	let a = abs(d / spread);
	let most = max(a.x, max(a.y, a.z));
	if (most > 1.0) { h = vec4f(fromYCoCg(m1 + d / most), h.a); }
	return vec4f(mix(h.rgb, c.rgb, post.taa.z), c.a);
}
`
})

/** How far along its direction each of the occlusion's samples is (occlusion.ts, `SCALES`) */
const SCALES =
	'0.1,0.11406250000000001,0.131640625,0.15625,0.187890625,0.2265625,0.272265625,0.325,0.384765625,0.4515625,0.525390625,0.60625,0.694140625,0.7890625,0.891015625,1.0'

/** How many of a cell the occlusion's depths are kept to (`OCCLUSION_DEPTHS`): 256ths, from the near plane, to 256 cells */
const STEPS = '256.0'

/**
 * The view's depth for the occlusion's samples, a pixel of the picture each: as far along the view as `depthAt` gives
 * it, from the near plane, in 256ths of a cell (16 bits: to 256 cells, the farthest further, where the occlusion is
 * long gone). Read where a sample lands (sixteen a texel of the mask, scattered over a radius of the screen) at half
 * the bytes of the view's depth: the card's caches hold twice the pixels. A sample's depth is so within 1/512 of a
 * cell of the view's, ten times under the least depth that counts (0.02)
 */
export const OCCLUSION_DEPTHS = {
	slots: [
		['post', 'u'],
		['depth', 'd']
	] as const,
	body: /* wgsl */ `
${DEPTH}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4u {
	return vec4u(u32(clamp(round((depthAt(vec2i(in.clip.xy)) - post.camera.x) * ${STEPS}), 0.0, 65535.0)), 0u, 0u, 1u);
}
`
}

/**
 * The view's depth at each texel of the occlusion's mask (at the first pixel of its block, as the mask's texel stands
 * for it): what the blurs and the mask's way up to the screen weigh each texel by, read there a texel at a time
 * (32-bit floats, the same number as `depthAt` gives) rather than a pixel in two or four across the view's depth
 */
export const OCCLUSION_BLOCK = {
	slots: [
		['post', 'u'],
		['depth', 'd']
	] as const,
	body: /* wgsl */ `
${DEPTH}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return vec4f(depthAt(vec2i(in.clip.xy) * i32(post.occlusion.z)), 0.0, 0.0, 1.0);
}
`
}

/** The depth at a texel of the occlusion's mask (`OCCLUSION_BLOCK`, `blockDepth` bound) */
const BLOCK_DEPTH = /* wgsl */ `
fn blockAt(texel: vec2i) -> f32 { return textureLoad(blockDepth, texel, 0).r; }
`

/**
 * The occlusion's mask (occlusion.ts): at a texel of the mask, the pixel it stands for (the first of its block), its
 * place in view space, and how many of the samples in the hemisphere over it are behind what the view drew there.
 *
 * The client read the pixel's normal from a target every material wrote (the mesh's own, tilted by the ground's
 * relief). There is none here: the normal is the face's, from the depths of the pixel and of its neighbours (to each
 * side the nearer of the two in depth, so an edge does not tilt it). The samples' depths are `OCCLUSION_DEPTHS`'s.
 */
export const OCCLUSION = {
	slots: [
		['post', 'u'],
		['depth', 'd'],
		['sampleDepths', 'i'],
		['noise', 't'],
		['repeating', 's']
	] as const,
	body: /* wgsl */ `
${DEPTH}
const scales: array<f32, 16> = array<f32, 16>(${SCALES});
fn placeAt(pixel: vec2i, full: vec2f) -> vec3f {
	let uv = (vec2f(pixel) + 0.5) / full;
	return vec3f((uv.x * 2.0 - 1.0) * post.camera.z, (1.0 - uv.y * 2.0) * post.camera.w, 1.0) * depthAt(pixel);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let full = vec2f(textureDimensions(depth));
	let block = i32(post.occlusion.z);
	let samples = i32(post.occlusion.w);
	let pixel = min(vec2i(in.clip.xy) * block, vec2i(full) - 1);
	if (textureLoad(depth, pixel, 0) <= 0.0) { return vec4f(1.0); }
	let uv = (vec2f(pixel) + 0.5) / full;
	let random = textureSampleLevel(noise, repeating, uv * 32.0, 0.0).rgb;
	let origin = placeAt(pixel, full);
	let depth = origin.z;
	// the face's normal, towards the eye
	let left = origin - placeAt(pixel + vec2i(-1, 0), full);
	let right = placeAt(pixel + vec2i(1, 0), full) - origin;
	let up = origin - placeAt(pixel + vec2i(0, -1), full);
	let down = placeAt(pixel + vec2i(0, 1), full) - origin;
	let across = select(right, left, abs(left.z) < abs(right.z));
	let along = select(down, up, abs(up.z) < abs(down.z));
	let normal = normalize(cross(across, along));
	var occlusion = 0.0;
	let correctedRadius = min(post.occlusion.y, 0.5 * depth / post.camera.x);
	var rvec = random * 2.0 - 1.0;
	rvec.z = 0.0;
	let dotProduct = dot(rvec, normal);
	rvec = select(vec3f(-rvec.y, 0.0, rvec.x), rvec, 1.0 - abs(dotProduct) > 1e-2);
	let tangent = normalize(rvec - normal * dot(rvec, normal));
	let bitangent = cross(normal, tangent);
	let tbn = mat3x3f(tangent, bitangent, normal);
	for (var i = 0; i < samples; i++) {
		// (both counts are powers of two, and the numbers never under 0: a mask for the remainder, no division)
		var samplePosition = scales[(i + i32(random.x * 16.0)) & 15] * tbn * post.sphere[(i + i32(random.y * 16.0)) & (samples - 1)].xyz;
		samplePosition = samplePosition * correctedRadius + origin;
		let clip = post.projection * vec4f(samplePosition, 1.0);
		let at = vec2f(clip.x / clip.w * 0.5 + 0.5, 0.5 - clip.y / clip.w * 0.5);
		if (at.x < 0.0 || at.y < 0.0 || at.x > 1.0 || at.y > 1.0) { continue; }
		let sampleDepth = f32(textureLoad(sampleDepths, min(vec2i(at * full), vec2i(full) - 1), 0).r) * (1.0 / ${STEPS}) + post.camera.x;
		let difference = samplePosition.z - sampleDepth;
		let rangeCheck = 1.0 - smoothstep(correctedRadius * 0.5, correctedRadius, difference);
		occlusion += step(0.02, difference) * rangeCheck;
	}
	occlusion = occlusion * (1.0 - smoothstep(250.0 * 0.75, 250.0, depth));
	let ao = 1.0 - post.occlusion.x * occlusion / f32(samples);
	return vec4f(vec3f(clamp(ao, 0.0, 1.0)), 1.0);
}
`
}

/** A blur of the occlusion's mask along one way: 16 pixels of the screen each way, a tap the less the farther its
 * depth (`OCCLUSION_BLOCK`) is from the pixel's */
export const occlusionBlur = (horizontal: boolean) => ({
	slots: [
		['post', 'u'],
		['mask', 't'],
		['blockDepth', 'f']
	] as const,
	body: /* wgsl */ `
${BLOCK_DEPTH}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let top = vec2i(textureDimensions(mask)) - 1;
	let block = i32(post.occlusion.z);
	let reach = 16 / block;
	let pos = vec2i(in.clip.xy);
	let compareDepth = blockAt(pos);
	// (under a panel: as near as can be)
	if (compareDepth <= post.camera.x) { return vec4f(1.0); }
	var result = 0.0;
	var weightSum = 0.0;
	for (var i = -reach; i < reach; i++) {
		let at = clamp(pos + vec2i(${horizontal ? 'i, 0' : '0, i'}), vec2i(0), top);
		let weight = 1.0 / (0.003 + abs(compareDepth - blockAt(at)));
		result += textureLoad(mask, at, 0).r * weight;
		weightSum += weight;
	}
	result /= weightSum;
	return vec4f(result, result, result, 1.0);
}
`
})

/** The mask brought up to a pixel of the screen (occlusion.ts's combine): its four texels around, each by how near it
 * is and how like the pixel's its depth (`OCCLUSION_BLOCK`'s) */
const OCCLUSION_AT = /* wgsl */ `
${BLOCK_DEPTH}
fn occlusionAt(uv: vec2f, own: f32) -> f32 {
	let size = vec2f(textureDimensions(mask));
	let x = uv * size - 0.5;
	let q0 = floor(x);
	let f = x - q0;
	var result = 0.0;
	var weightSum = 0.0;
	for (var j = 0; j < 2; j++) {
		for (var i = 0; i < 2; i++) {
			let at = clamp(vec2i(q0) + vec2i(i, j), vec2i(0), vec2i(size) - 1);
			let near = select(f.x, 1.0 - f.x, i == 0) * select(f.y, 1.0 - f.y, j == 0);
			let weight = (near + 1e-3) / (0.003 + abs(own - blockAt(at)));
			result += textureLoad(mask, at, 0).r * weight;
			weightSum += weight;
		}
	}
	return result / weightSum;
}
`

/**
 * What the bloom is made of: the picture at half its size (the occlusion on it, where it is on: the client's combine
 * came before its bloom), nothing of it under the threshold (Babylon's `highlights`: a hard step on the luminance)
 */
export const bloomExtract = (occluded: boolean) => ({
	slots: [
		['post', 'u'],
		['source', 't'],
		['linear', 's'],
		...(occluded
			? ([
					['mask', 't'],
					['depth', 'd'],
					['blockDepth', 'f']
				] as const)
			: [])
	] as readonly Slot[],
	body: /* wgsl */ `
${occluded ? DEPTH + OCCLUSION_AT : ''}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	var c = textureSampleLevel(source, linear, in.uv, 0.0).rgb;
	${occluded ? 'c *= occlusionAt(in.uv, depthAt(vec2i(in.uv * post.size.xy)));' : ''}
	let luma = dot(vec3f(0.2126, 0.7152, 0.0722), c);
	return vec4f(step(post.bloom.x, luma) * c, 1.0);
}
`
})

/** Babylon's kernel for a blur of `ideal` taps (`thinBlurPostProcess.js`): the nearest it takes, a Gaussian over it
 * of a third of its half as deviation, pairs of taps made one between them by the sampler's blend */
export function blurKernel(ideal: number): { offset: number; weight: number }[] {
	const rounded = Math.round(ideal)
	let n = Math.max(rounded, 3)
	for (const k of [rounded, rounded - 1, rounded + 1, rounded - 2, rounded + 2])
		if (k % 2 !== 0 && Math.floor(k / 2) % 2 === 0 && k > 0) {
			n = Math.max(k, 3)
			break
		}
	const centre = (n - 1) / 2
	const sigma = 1 / 3
	const weights: number[] = []
	let total = 0
	for (let i = 0; i < n; i++) {
		const x = (i / (n - 1)) * 2 - 1
		weights.push(Math.exp(-(x * x) / (2 * sigma * sigma)) / (Math.sqrt(2 * Math.PI) * sigma))
		total += weights[i]
	}
	const taps: { offset: number; weight: number }[] = []
	for (let i = 0; i <= centre; i += 2) {
		const j = Math.min(i + 1, Math.floor(centre))
		if (i === j) {
			taps.push({ offset: i - centre, weight: weights[i] / total })
			continue
		}
		const weight = (weights[i] + weights[j] * (j === centre ? 0.5 : 1)) / total
		const offset = i - centre + 1 / (1 + weights[i] / weights[j])
		if (offset === 0) taps.push({ offset: i - centre, weight: weights[i] / total }, { offset: i + 1 - centre, weight: weights[i + 1] / total })
		else taps.push({ offset, weight }, { offset: -offset, weight })
	}
	return taps
}

/** A blur of the bloom along one way, by a kernel's taps */
export const bloomBlur = (horizontal: boolean, taps: readonly { offset: number; weight: number }[]) => ({
	slots: [
		['source', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let size = vec2f(textureDimensions(source));
	let delta = ${horizontal ? 'vec2f(1.0 / size.x, 0.0)' : 'vec2f(0.0, 1.0 / size.y)'};
	var blend = vec4f(0.0);
	${taps.map(({ offset, weight }) => `blend += textureSampleLevel(source, linear, in.uv + delta * ${offset.toFixed(6)}, 0.0) * ${weight.toFixed(8)};`).join('\n\t')}
	return blend;
}
`
})

/**
 * The finish, one pass for three of the client's: the occlusion over the colour (its combine), the bloom added (its
 * merge), the glow added (the glow layer's merge: its two blurs summed, which the client laid over the scene before
 * its passes and so under the bloom's threshold too), and Babylon's image processing in its order: exposure, vignette, tone mapping, to gamma, contrast, the
 * colour curve. A picture that is not processed (a look that asks for none of these) stays in the space it came in.
 * In the main view (whose alpha is not kept) the alpha is the share of a pixel to tone: what a stream blended
 * `untoned` drew (the words in the world) took the rest of it, which is turned back to gamma alone, as drawn.
 * TODO(grade): the look-up table (a look's `grade`) comes between the contrast and the curve.
 */
export const finish = (occluded: boolean, bloomed: boolean, glowing = false) => ({
	slots: [
		['post', 'u'],
		['source', 't'],
		...(occluded
			? ([
					['mask', 't'],
					['depth', 'd'],
					['blockDepth', 'f']
				] as const)
			: []),
		...(bloomed ? ([['bloom', 't']] as const) : []),
		...(glowing
			? ([
					['glow', 't'],
					['glowSmall', 't']
				] as const)
			: []),
		...(bloomed || glowing ? ([['linear', 's']] as const) : [])
	] as readonly Slot[],
	body: /* wgsl */ `
${occluded ? DEPTH + OCCLUSION_AT : ''}
${ALPHA}
fn aces(colour: vec3f) -> vec3f {
	let fitted = mat3x3f(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * colour;
	let a = fitted * (fitted + 0.0245786) - 0.000090537;
	let b = fitted * (0.983729 * fitted + 0.4329510) + 0.238081;
	return clamp(mat3x3f(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * (a / b), vec3f(0.0), vec3f(1.0));
}
fn neutral(colour: vec3f) -> vec3f {
	let start = 0.8 - 0.04;
	let x = min(colour.r, min(colour.g, colour.b));
	let offset = select(0.04, x - 6.25 * x * x, x < 0.08);
	var result = colour - offset;
	let peak = max(result.r, max(result.g, result.b));
	if (peak < start) { return result; }
	let d = 1.0 - start;
	let newPeak = 1.0 - d * d / (peak + d - start);
	result *= newPeak / peak;
	let g = 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0);
	return mix(result, newPeak * vec3f(1.0), g);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let pos = vec2i(in.clip.xy);
	let texel = textureLoad(source, pos, 0);
	var rgb = texel.rgb;
	let alpha = alphaOf(texel.a);
	${occluded ? 'let open = occlusionAt(in.uv, depthAt(pos));\n\tif (post.tone.w > 0.5) { return vec4f(vec3f(open), 1.0); }\n\trgb *= open;' : ''}
	${bloomed ? 'rgb += textureSampleLevel(bloom, linear, in.uv, 0.0).rgb * post.bloom.y;' : ''}
	${glowing ? 'rgb += (textureSampleLevel(glow, linear, in.uv, 0.0).rgb + textureSampleLevel(glowSmall, linear, in.uv, 0.0).rgb) * post.bloom.z;' : ''}
	if (post.finish.y < 0.5) { return vec4f(rgb, alpha); }
	// (the share of it not to tone, where the main view's alpha says: what is drawn untoned, as it was drawn)
	let toned = select(clamp(texel.a, 0.0, 1.0), 1.0, post.bloom.w > 0.5);
	let plain = clamp(pow(max(rgb, vec3f(0.0)), vec3f(1.0 / 2.2)), vec3f(0.0), vec3f(1.0));
	rgb = max(rgb, vec3f(0.0)) * post.tone.y;
	if (post.vignette.w > 0.0) {
		let reach = vec3f((in.uv * 2.0 - 1.0) * post.finish.zw, 1.0);
		rgb *= mix(post.vignette.rgb, vec3f(1.0), pow(dot(reach, reach), -2.0 * post.vignette.w));
	}
	if (post.tone.x > 2.5) { rgb = neutral(rgb); }
	else if (post.tone.x > 1.5) { rgb = aces(rgb); }
	else if (post.tone.x > 0.5) { rgb = 1.0 - exp2(-1.590579 * rgb); }
	rgb = clamp(pow(rgb, vec3f(1.0 / 2.2)), vec3f(0.0), vec3f(1.0));
	let contrast = post.tone.z;
	if (contrast < 1.0) { rgb = mix(vec3f(0.5), rgb, contrast); }
	else if (contrast > 1.0) { rgb = mix(rgb, rgb * rgb * (3.0 - 2.0 * rgb), contrast - 1.0); }
	rgb = max(rgb, vec3f(0.0));
	let luma = clamp(dot(vec3f(0.2126, 0.7152, 0.0722), rgb), 0.0, 1.0);
	rgb = mix(vec3f(luma), rgb * post.curve.rgb, post.curve.a);
	return vec4f(mix(plain, rgb, toned), alpha);
}
`
})

/** The sharpening (Babylon's): the pixel less what its four neighbours differ from it by, as much as the look says */
export const SHARPEN = {
	slots: [
		['post', 'u'],
		['source', 't']
	] as const,
	body: /* wgsl */ `
${ALPHA}
fn at(pixel: vec2i) -> vec3f { return textureLoad(source, clamp(pixel, vec2i(0), vec2i(textureDimensions(source)) - 1), 0).rgb; }
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let pos = vec2i(in.clip.xy);
	let colour = at(pos);
	let edge = at(pos + vec2i(0, -1)) + at(pos + vec2i(-1, 0)) + at(pos + vec2i(1, 0)) + at(pos + vec2i(0, 1)) - colour * 4.0;
	return vec4f(max(colour - edge * post.finish.x, vec3f(0.0)), alphaOf(textureLoad(source, pos, 0).a));
}
`
}

/** FXAA (fxaa.ts): the last of the chain, on gamma values; the pixel's own alpha where the chain keeps it */
export const FXAA = {
	slots: [
		['post', 'u'],
		['source', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
const fxaaQualitySubpix: f32 = 1.0;
const fxaaQualityEdgeThreshold: f32 = 0.166;
const fxaaQualityEdgeThresholdMin: f32 = 0.0833;
fn FxaaLuma(rgba: vec4f) -> f32 { return dot(rgba.rgb, vec3f(0.2126, 0.7152, 0.0722)); }
${ALPHA}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	return vec4f(fxaa(in.uv).rgb, alphaOf(textureSampleLevel(source, linear, in.uv, 0.0).a));
}
fn fxaa(vUV: vec2f) -> vec4f {
	let texelSize = post.size.zw;
	let sampleCoordS = vUV + vec2f(0.0, 1.0) * texelSize;
	let sampleCoordE = vUV + vec2f(1.0, 0.0) * texelSize;
	let sampleCoordN = vUV + vec2f(0.0, -1.0) * texelSize;
	let sampleCoordW = vUV + vec2f(-1.0, 0.0) * texelSize;
	let sampleCoordNW = vUV + vec2f(-1.0, -1.0) * texelSize;
	let sampleCoordSE = vUV + vec2f(1.0, 1.0) * texelSize;
	let sampleCoordNE = vUV + vec2f(1.0, -1.0) * texelSize;
	let sampleCoordSW = vUV + vec2f(-1.0, 1.0) * texelSize;
	${FXAA_BODY}
}
`
}

/**
 * A cinematic's depth of field (Babylon's `DepthOfFieldEffect` at its High level, the client's: `WorldPicture` set it so
 * a far wood is blurred too), in its steps: how blurred each pixel is (`circleOfConfusion`), three blurs across and
 * down at a smaller size each (a tap the more the more blurred it is, Babylon's kernel of 51 over three steps), and
 * the merge: the sharp picture up to a third, then the least blurred, the more, the most, by how blurred it is.
 */
export const DOF_COC = {
	slots: [
		['post', 'u'],
		['depth', 'd']
	] as const,
	body: /* wgsl */ `
${DEPTH}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let pixelDistance = depthAt(vec2i(in.clip.xy)) * 1000.0;
	let coc = clamp(abs(post.lens.y * ((post.lens.x - pixelDistance) / pixelDistance)), 0.0, 1.0);
	return vec4f(coc, coc, coc, 1.0);
}
`
}

/** A step of the depth of field's blur along one way: Babylon's kernel blur with each tap weighted by how blurred it is there */
export const dofBlur = (horizontal: boolean, taps: readonly { offset: number; weight: number }[]) => ({
	slots: [
		['source', 't'],
		['coc', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let size = vec2f(textureDimensions(source));
	let delta = ${horizontal ? 'vec2f(1.0 / size.x, 0.0)' : 'vec2f(0.0, 1.0 / size.y)'};
	var blend = vec4f(0.0);
	var sum = 0.0;
	var at = vec2f(0.0);
	var w = 0.0;
	${taps
		.map(
			({ offset, weight }) =>
				`at = in.uv + delta * ${offset.toFixed(6)}; w = ${weight.toFixed(8)} * textureSampleLevel(coc, linear, at, 0.0).r; sum += w; blend += textureSampleLevel(source, linear, at, 0.0) * w;`
		)
		.join('\n\t')}
	// (where nothing round it is blurred, the pixel as it is)
	if (sum < 1e-5) { return textureSampleLevel(source, linear, in.uv, 0.0); }
	return blend / sum;
}
`
})

/** The depth of field's merge (Babylon's `depthOfFieldMerge`, three steps): `blurStep0` the most blurred */
export const DOF_MERGE = {
	slots: [
		['source', 't'],
		['coc', 't'],
		['blurStep0', 't'],
		['blurStep1', 't'],
		['blurStep2', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let coc = textureSampleLevel(coc, linear, in.uv, 0.0).r;
	let original = textureLoad(source, vec2i(in.clip.xy), 0);
	let blurred0 = textureSampleLevel(blurStep0, linear, in.uv, 0.0);
	let blurred1 = textureSampleLevel(blurStep1, linear, in.uv, 0.0);
	let blurred2 = textureSampleLevel(blurStep2, linear, in.uv, 0.0);
	if (coc < 0.33) { return mix(original, blurred2, coc / 0.33); }
	if (coc < 0.66) { return mix(blurred2, blurred1, (coc - 0.33) / 0.33); }
	return mix(blurred1, blurred0, (coc - 0.66) / 0.34);
}
`
}

/**
 * A cinematic's film over the finished picture (Babylon's `chromaticAberration` then `grain`, as the client set them):
 * red and blue split from green along `post.film.zw` by a share of `post.film.x` pixels, then a grain of the frame's
 * seed, most in the middle tones
 */
export const FILM = {
	slots: [
		['post', 'u'],
		['source', 't'],
		['linear', 's']
	] as const,
	body: /* wgsl */ `
${ALPHA}
fn getRand(seed: vec2f) -> f32 { return fract(sin(dot(seed.xy, vec2f(12.9898, 78.233))) * 43758.5453); }
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let size = vec2f(textureDimensions(source));
	let shift = post.film.x * post.film.zw / size;
	let r = textureSampleLevel(source, linear, vec2f(in.uv.x - 0.3 * shift.x, in.uv.y - 0.3 * shift.y * 0.5), 0.0);
	let g = textureSampleLevel(source, linear, in.uv, 0.0);
	let b = textureSampleLevel(source, linear, vec2f(in.uv.x + 0.3 * shift.x, in.uv.y + 0.3 * shift.y * 0.5), 0.0);
	var rgb = vec3f(r.r, g.g, b.b);
	// (Babylon's uv ran up: its seed is the same pixel's)
	let up = vec2f(in.uv.x, 1.0 - in.uv.y);
	let variance = post.lens.z / 255.0;
	let grain = mix(-variance, variance, getRand(up * post.lens.w));
	let lum = clamp(dot(rgb, vec3f(0.2126, 0.7152, 0.0722)), 0.0, 1.0);
	rgb = max(rgb + grain * (cos(-3.14159265 + lum * 3.14159265 * 2.0) + 1.0) / 2.0, vec3f(0.0));
	return vec4f(rgb, alphaOf(g.a));
}
`
}
