/**
 * The scenery's kinds of material for `@v12-engine/render`: a model's triangles lit as the client's standard
 * materials light them (`ModelLibrary.ownMaterial`: no highlight, both sides lit where both are drawn, what glows
 * added), and a picture of a model on a card (`impostors.ts`, `ImpostorViewPlugin`).
 *
 * The light, as Babylon's standard material has it: the sky's by how a point faces, the sun's through its shadows,
 * times the material's own colour, what it glows with added, the sum clamped; then times the picture and the copy's
 * tint, which are outside the clamp. Then the world's terms (`worldOver`).
 *
 * A pixel is left out (`discard`) in the variants that need it alone: `cutout` (a picture's alpha under the cut) and
 * `fade` (a copy between two levels of detail, dithered). On Apple's cards a shader that can discard loses the
 * hidden-surface removal for its draws, so what is whole and solid is drawn by a shader with none.
 *
 * A copy carries four floats beside its matrix: its tint (rgb) and how much of it is there (a: `levels.ts`,
 * `fadeIn`/`fadeOut`), read by the `fade` variant alone.
 *
 * Colours are lit as stored (gamma space); `worldOver` turns them into the space the picture's passes work in and
 * lays the world's terms over them, as the ground's kinds do term by term.
 * **What shines.** A material's emissive colour is in its block; where its file gives a picture of where it shines
 * (`shine`: one binding more, `shinePicture`), the picture is added to it, as Babylon's standard material adds its
 * emissive texture. In the renderer's glow layer (`layer(flags, 'glow')`) a batch is drawn in the colour it was
 * given (`Batch.glow`: `glow.ts`), times that picture where there is one, cut out as the view cuts it.
 *
 * TODO(wind): the sway of what the wind blows (FoliagePlugin's model variant) is the foliage's task.
 */
import { type Binding, FRAME, LAYER_GLOW, type LayerName, type MaterialKind, samplerBinding, textureBinding, uniformBinding } from '@v12-engine/render'
import { SEE_HOLES } from '../units/seeThrough'

/** Floats of a scenery material's block of uniforms */
export const SCENERY_FLOATS = 8
/** Floats of the pictures' block of uniforms, one for all of them */
export const IMPOSTOR_FLOATS = 4

export const TEXTURED_BINDINGS: readonly Binding[] = [uniformBinding('scenery', 0), textureBinding('picture', 1), samplerBinding('pictureSampler', 2)]
export const PLAIN_BINDINGS: readonly Binding[] = [uniformBinding('scenery', 0)]
/** Where a fading material's `hole` variant binds the see-through's holes (`lite/units/seeThrough.ts`, `SEE_HOLES`) */
export const SCENERY_HOLES_AT = 4
/** Those of a painted material with a picture of where it shines (`shine`) */
export const TEXTURED_SHINE_BINDINGS: readonly Binding[] = [...TEXTURED_BINDINGS, textureBinding('shinePicture', 3)]
export const IMPOSTOR_BINDINGS: readonly Binding[] = [
	uniformBinding('impostor', 0),
	textureBinding('atlas', 1),
	textureBinding('lightUp', 2),
	textureBinding('lightDown', 3),
	samplerBinding('atlasSampler', 4)
]

/**
 * A pixel's place in an 8 by 8 ordered pattern, 0 to 1 (the client's `levelFadeAt`), and whether a copy carrying
 * `share` is left out there. The pattern turned an eighth a frame while the frames are blended (the frame's
 * `frameTurn()`, `patternTurn`: the client's `levelFadeTurn`, `temporalLevelFades`), every material the same turn, so
 * the level left and the one come stay on pixels of their own
 */
const FADE = /* wgsl */ `
fn levelFadeAt(at: vec2f) -> f32 {
	let p = vec2i(floor(at)) & vec2i(7);
	let e = p.x ^ p.y;
	let v = ((e & 1) << 5u) | ((p.y & 1) << 4u) | ((e & 2) << 2u) | ((p.y & 2) << 1u) | ((e & 4) >> 1u) | ((p.y & 4) >> 2u);
	return fract((f32(v) + 0.5) / 64.0 + frameTurn());
}
fn levelFadeOut(share: f32, at: vec2f) -> bool {
	let here = levelFadeAt(at);
	return (share <= 1.0 && here >= share) || (share > 1.0 && here < share - 1.0);
}
`

const SCENERY_UNIFORMS = /* wgsl */ `
struct Scenery {
	// the material's own colour (inside the light's clamp); a: the alpha under which a pixel is left out
	colour: vec4f,
	// what it glows with; a: 1 where both sides are lit
	emissive: vec4f,
}
@group(1) @binding(0) var<uniform> scenery: Scenery;
`

const sceneryIn = (plain: boolean): string => /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	${plain ? '@location(2) colour: vec3f,' : '@location(2) uv: vec2f,'}
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
	@location(7) tint: vec4f,
}
`

/**
 * A model's view. `plain`: its colours in its vertices and no picture. Flags: `cutout`, `fade`, `hole` (with `fade`:
 * the pattern's pixels inside the see-through's holes left out too, `holeShare`)
 */
const sceneryView = (plain: boolean, flags: string): string => {
	const cutout = !plain && flags.includes('cutout')
	const fade = flags.includes('fade')
	const hole = fade && flags.includes('hole')
	const shine = !plain && flags.includes('shine')
	return /* wgsl */ `
${FRAME}
${SCENERY_UNIFORMS}
${plain ? '' : '@group(1) @binding(1) var picture: texture_2d<f32>;\n@group(1) @binding(2) var pictureSampler: sampler;'}
${shine ? '@group(1) @binding(3) var shinePicture: texture_2d<f32>;' : ''}
${fade ? FADE : ''}
${hole ? SEE_HOLES(SCENERY_HOLES_AT) : ''}
${sceneryIn(plain)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) paint: vec3f,
	@location(3) depth: f32,
	@location(4) @interpolate(flat) tint: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.paint = ${plain ? 'in.colour' : 'vec3f(in.uv, 0.0)'};
	out.depth = out.clip.w;
	out.tint = in.tint;
	return out;
}
@fragment fn fragmentMain(in: Out, @builtin(front_facing) front: bool) -> @location(0) vec4f {
	${plain ? 'let texel = vec4f(1.0);' : 'let texel = textureSample(picture, pictureSampler, in.paint.xy);'}
	${cutout ? 'if (texel.a < scenery.colour.a) { discard; }' : ''}
	${fade ? `if (levelFadeOut(in.tint.a, in.clip.xy)${hole ? ' || levelFadeAt(in.clip.xy) >= holeShare(in.world)' : ''}) { discard; }` : ''}
	if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }
	var normal = normalize(in.normal);
	if (scenery.emissive.a > 0.5 && !front) { normal = -normal; }
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) { sun *= sunlit(in.world, in.depth); }
	let own = scenery.colour.rgb${plain ? ' * in.paint' : ''};
	// (the lamps' light after the clamp, as the client's lampLight.ts adds it)
	let lit = (clamp((hemi + frame.sunColour.rgb * sun) * own + scenery.emissive.rgb${shine ? ' + textureSample(shinePicture, pictureSampler, in.paint.xy).rgb' : ''}, vec3f(0.0), vec3f(1.0)) + lamps(in.world, normal) * own) * texel.rgb * in.tint.rgb;
	return vec4f(worldOver(lit, in.world), 1.0);
}
`
}

/** A model in a cascade of the sun's shadows: depth alone, its picture read only where it cuts. A fade is not
 * drawn into the shadows (the client's shadow shader has none): what casts changes at the fade's middle */
const sceneryCascade = (plain: boolean, flags: string): string => {
	const cutout = !plain && flags.includes('cutout')
	return /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${SCENERY_UNIFORMS}
${plain ? '' : '@group(1) @binding(1) var picture: texture_2d<f32>;\n@group(1) @binding(2) var pictureSampler: sampler;'}
${sceneryIn(plain)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	var out: Out;
	out.clip = cascade.viewProjection * (world * vec4f(in.position, 1.0));
	out.uv = ${plain ? 'vec2f(0.0)' : 'in.uv'};
	return out;
}
@fragment fn fragmentMain(in: Out) {
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a < scenery.colour.a) { discard; }' : ''}
}
`
}

/** A model in the glow's layer: its shape in the colour its batch glows with, times its picture of where it shines */
const sceneryGlow = (plain: boolean, flags: string): { source: string; reads: number[] } => {
	const cutout = !plain && flags.includes('cutout')
	const shine = !plain && flags.includes('shine')
	const pictured = cutout || shine
	const source = /* wgsl */ `
${LAYER_GLOW}
${SCENERY_UNIFORMS}
${plain ? '' : '@group(1) @binding(1) var picture: texture_2d<f32>;\n@group(1) @binding(2) var pictureSampler: sampler;'}
${shine ? '@group(1) @binding(3) var shinePicture: texture_2d<f32>;' : ''}
struct In {
	@location(0) position: vec3f,
	${pictured ? '@location(2) uv: vec2f,' : ''}
	@location(3) world0: vec4f,
	@location(4) world1: vec4f,
	@location(5) world2: vec4f,
	@location(6) world3: vec4f,
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
}
@vertex fn vertexMain(in: In) -> Out {
	var out: Out;
	out.clip = layer.viewProjection * (mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0));
	out.uv = ${pictured ? 'in.uv' : 'vec2f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a < scenery.colour.a) { discard; }' : ''}
	return vec4f(glow.colour.rgb${shine ? ' * textureSample(shinePicture, pictureSampler, in.uv).rgb' : ''}, 1.0);
}
`
	return { source, reads: [0, ...(pictured ? [2] : []), 3, 4, 5, 6] }
}
const glowLayer = (plain: boolean) => (flags: string, layer: LayerName) => (layer === 'glow' ? sceneryGlow(plain, flags) : undefined)

const COPY_FLOATS = 4

/** A model's triangles painted with a picture. Streams: `normal`, `uv`. Flags: `cutout`, `fade`, `shine` */
export const SCENERY_TEXTURED: MaterialKind = {
	name: 'scenery',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' }
	],
	copyFloats: () => COPY_FLOATS,
	view: (flags) => sceneryView(false, flags),
	cascade: (flags) => sceneryCascade(false, flags),
	layer: glowLayer(false)
}

/** A model's triangles in plain colours, a colour a vertex: every plain colour of a model, or of a chunk of many
 * models, in one draw (the client's `PlainColorPlugin`). Streams: `normal`, `colour`. Flag: `fade` */
export const SCENERY_PLAIN: MaterialKind = {
	name: 'scenery plain',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'colour', format: 'float32x3' }
	],
	copyFloats: () => COPY_FLOATS,
	view: (flags) => sceneryView(true, flags),
	cascade: (flags) => sceneryCascade(true, flags),
	layer: glowLayer(true)
}

/** How the atlas of a picture is laid out: 16 views around and one from above, 5 by 4 (`impostorBake.ts`) */
export const IMPOSTOR_AROUND = 16
export const IMPOSTOR_COLUMNS = 5
export const IMPOSTOR_ROWS = 4
/** What a copy's view has added where the camera sees it from above */
export const IMPOSTOR_ABOVE = 64

const IMPOSTOR_DECLARATIONS = /* wgsl */ `
struct Impostor {
	// the camera's way round, how bright the pictures are lit, the alpha under which a pixel is left out
	eye: vec4f,
}
@group(1) @binding(0) var<uniform> impostor: Impostor;
@group(1) @binding(1) var atlas: texture_2d<f32>;
@group(1) @binding(2) var lightUp: texture_2d<f32>;
@group(1) @binding(3) var lightDown: texture_2d<f32>;
@group(1) @binding(4) var atlasSampler: sampler;
struct In {
	@location(0) position: vec3f,
	@location(1) uv: vec2f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
	// the copy's tint and how much of it is there; the way its thing faces (more than 32: seen from above)
	@location(6) tint: vec4f,
	@location(7) view: vec4f,
}
`

/**
 * A picture's view: the two views of the atlas nearest the camera's way round, blended by how near each is, lit by
 * the scene's lights through the two atlases of how its surface takes light from each side (the client's
 * `ImpostorViewPlugin`, with every constant). The atlases of light hold their colours times their cover, so a
 * smaller size of them is the mean of what is there and not of the empty around it: divided here.
 * Flag `plain`: a model of plain colours, its colours inside the light's clamp
 */
const impostorView = (flags: string): string => /* wgsl */ `
${FRAME}
${IMPOSTOR_DECLARATIONS}
${FADE}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) uv: vec2f,
	@location(2) depth: f32,
	// the second view's cell from the first's, how much of the second, the way the copy faces
	@location(3) @interpolate(flat) views: vec4f,
	@location(4) @interpolate(flat) tint: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.depth = out.clip.w;
	out.tint = in.tint;
	let above = in.view.x > ${(IMPOSTOR_ABOVE / 2).toFixed(1)};
	let yaw = in.view.x - select(0.0, ${IMPOSTOR_ABOVE.toFixed(1)}, above);
	let turn = (impostor.eye.x - yaw) / 6.283185307;
	let f = (turn - floor(turn)) * ${IMPOSTOR_AROUND.toFixed(1)};
	let first = select(floor(f), ${IMPOSTOR_AROUND.toFixed(1)}, above);
	let second = select((floor(f) + 1.0) % ${IMPOSTOR_AROUND.toFixed(1)}, ${IMPOSTOR_AROUND.toFixed(1)}, above);
	let cells = vec2f(${IMPOSTOR_COLUMNS.toFixed(1)}, ${IMPOSTOR_ROWS.toFixed(1)});
	let cellFrom = vec2f(first % ${IMPOSTOR_COLUMNS.toFixed(1)}, floor(first / ${IMPOSTOR_COLUMNS.toFixed(1)})) / cells;
	let cellTo = vec2f(second % ${IMPOSTOR_COLUMNS.toFixed(1)}, floor(second / ${IMPOSTOR_COLUMNS.toFixed(1)})) / cells;
	out.uv = in.uv + cellFrom;
	out.views = vec4f(cellTo - cellFrom, select(f - floor(f), 0.0, above), yaw);
	return out;
}
fn lightOf(texel: vec4f) -> vec3f {
	return texel.rgb / max(texel.a, 0.004);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let uv2 = in.uv + in.views.xy;
	let one = textureSample(atlas, atlasSampler, in.uv);
	let other = textureSample(atlas, atlasSampler, uv2);
	let upOne = lightOf(textureSample(lightUp, atlasSampler, in.uv));
	let upOther = lightOf(textureSample(lightUp, atlasSampler, uv2));
	let downOne = lightOf(textureSample(lightDown, atlasSampler, in.uv));
	let downOther = lightOf(textureSample(lightDown, atlasSampler, uv2));
	// the second view blended in by how much, each colour by its cover: an edge is not darkened by the empty around it
	let weights = vec2f(one.a * (1.0 - in.views.z), other.a * in.views.z);
	let cover = max(weights.x + weights.y, 0.0001);
	if (weights.x + weights.y < impostor.eye.z) { discard; }
	if (levelFadeOut(in.tint.a, in.clip.xy)) { discard; }
	if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }
	// (a smaller size of the atlas is its colours times their cover, the empty around a picture being black and clear:
	// the two views' are blended as they are and divided by their cover once, where the client's weighs them by their
	// cover again and so darkens a far picture's edges)
	let colour = (one.rgb * (1.0 - in.views.z) + other.rgb * in.views.z) / cover;
	let up = (upOne * weights.x + upOther * weights.y) / cover;
	let down = (downOne * weights.x + downOther * weights.y) / cover;
	// the mean normal turned with the copy: the sky's light goes by it as it is, not made a unit long
	let c = cos(in.views.w);
	let s = sin(in.views.w);
	let mean = up - down;
	let normal = vec3f(mean.x * c + mean.z * s, mean.y, mean.z * c - mean.x * s);
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	// the sun's: the way to it turned back into the baking's space, each axis lit by its side's atlas
	let toSun = -frame.sunWay.xyz;
	let way = vec3f(toSun.x * c - toSun.z * s, toSun.y, toSun.z * c + toSun.x * s);
	let sun = dot(way * way, select(down, up, way > vec3f(0.0))) * sunlit(in.world, in.depth);
	let own = vec3f(impostor.eye.y)${flags.includes('plain') ? ' * colour' : ''};
	let lit = (clamp((hemi + frame.sunColour.rgb * sun) * own, vec3f(0.0), vec3f(1.0)) + lamps(in.world, normal) * own)${flags.includes('plain') ? '' : ' * colour'} * in.tint.rgb;
	return vec4f(worldOver(lit, in.world), 1.0);
}
`

/** A picture's card in a cascade: turned flat to the sun by its copy's matrix, the first view's outline */
const impostorCascade = /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${IMPOSTOR_DECLARATIONS}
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
	if (textureSample(atlas, atlasSampler, in.uv).a < impostor.eye.z) { discard; }
}
`

/**
 * A picture of a model on a card. Stream: `uv` (the first view's cell). A copy carries eight floats: its tint and
 * how much of it is there, then the way its thing faces (`cardView`). Flag: `plain`
 */
export const IMPOSTOR: MaterialKind = {
	name: 'impostor',
	streams: [{ name: 'uv', format: 'float32x2' }],
	copyFloats: () => 8,
	view: impostorView,
	cascade: () => impostorCascade
}
