/**
 * The WGSL of the layers (layers.ts): what a kind's shader of each begins with, and the standard kind's own.
 *
 * @beta
 */

export type LayerName = 'velocity' | 'outline' | 'glow'

/** What the velocity's target is cleared to: the blend takes a pixel under half of it as a velocity */
export const NO_VELOCITY = 100

/** How many floats the layers' block of uniforms is */
export const LAYER_FLOATS = 16 * 3 + 4

/**
 * What every kind's shader of a layer begins with: the layers' group (0). A kind's own group (1) is its material's,
 * as in the view's pass. A layer's vertex stage places a vertex as the view's does, by `layer.viewProjection`.
 *
 * @beta
 */
export const LAYER = /* wgsl */ `
struct Layer {
	// the view and projection the frame is drawn with (jittered, as the view's pass has it)
	viewProjection: mat4x4f,
	// the same without the jitter, this frame's and the frame's before
	plain: mat4x4f,
	last: mat4x4f,
	// the picture's width and height in pixels, and 1 / them
	size: vec4f,
}
@group(0) @binding(0) var<uniform> layer: Layer;
`

/**
 * The velocity's: after a copy's own record its matrix of the frame before comes in four more locations. The vertex
 * stage gives the place now and the place then, both without the jitter (`layer.plain * now`, `layer.last * then`),
 * and the fragment returns `velocityOut(position, now, was)`.
 *
 * @beta
 */
export const LAYER_VELOCITY = /* wgsl */ `
${LAYER}
@group(0) @binding(1) var sceneDepth: texture_depth_2d;
// Half the way from where the point is to where it was, in clip space with y down the screen (what the blend adds to
// a pixel's uv); nothing where the view drew something nearer
fn velocityOut(position: vec4f, now: vec4f, was: vec4f) -> vec4f {
	if (position.z > textureLoad(sceneDepth, vec2i(position.xy), 0) + 0.000002) { discard; }
	let v = 0.5 * (was.xy / was.w - now.xy / now.w) * vec2f(1.0, -1.0);
	return vec4f(clamp(v, vec2f(-4.0), vec2f(4.0)), 0.0, 1.0);
}
`

/**
 * The outline's: after a copy's own record its mark comes in one more location (a `vec4f`), which the fragment returns through `outlineOut`
 *
 * @beta
 */
export const LAYER_OUTLINE = /* wgsl */ `
${LAYER}
// A thing's number and its style, as the mask keeps them
fn outlineOut(mark: vec4f) -> vec4f {
	return vec4f(mark.xy, 0.0, 1.0);
}
`

/**
 * The glow's: the batch's colour (`Batch.glow`), which the fragment returns, times whatever of its own says where it shines
 *
 * @beta
 */
export const LAYER_GLOW = /* wgsl */ `
${LAYER}
struct Glow { colour: vec4f }
@group(0) @binding(1) var<uniform> glow: Glow;
`

/** The standard kind's shaders of the layers (`STANDARD.layer`): its view's vertex stage, and each layer's fragment */
export const standardLayer = (layer: LayerName, cutout: boolean, tinted: boolean): string => {
	const next = tinted ? 8 : 7
	const more =
		layer === 'velocity'
			? `@location(${next}) last0: vec4f, @location(${next + 1}) last1: vec4f, @location(${next + 2}) last2: vec4f, @location(${next + 3}) last3: vec4f,`
			: layer === 'outline'
				? `@location(${next}) mark: vec4f,`
				: ''
	return /* wgsl */ `
${layer === 'velocity' ? LAYER_VELOCITY : layer === 'outline' ? LAYER_OUTLINE : LAYER_GLOW}
struct Material {
	colour: vec4f,
	params: vec4f,
}
@group(1) @binding(0) var<uniform> material: Material;
@group(1) @binding(1) var picture: texture_2d<f32>;
@group(1) @binding(2) var pictureSampler: sampler;
struct In {
	@location(0) position: vec3f,
	@location(2) uv: vec2f,
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
	${more}
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) now: vec4f,
	@location(2) was: vec4f,
	@location(3) @interpolate(flat) mark: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = layer.viewProjection * at;
	out.uv = in.uv;
	out.now = layer.plain * at;
	out.was = ${layer === 'velocity' ? 'layer.last * (mat4x4f(in.last0, in.last1, in.last2, in.last3) * vec4f(in.position, 1.0))' : 'out.now'};
	out.mark = ${layer === 'outline' ? 'in.mark' : 'vec4f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a * material.colour.a < material.params.x) { discard; }' : ''}
	${layer === 'velocity' ? 'return velocityOut(in.clip, in.now, in.was);' : layer === 'outline' ? 'return outlineOut(in.mark);' : 'return vec4f(glow.colour.rgb, 1.0);'}
}
`
}
