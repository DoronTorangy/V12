/**
 * The units' kinds of material for `@v12-engine/render`.
 *
 * **`UNIT_PARTS`**: a part of a unit made of plain solids (`ShapeDef`): a copy of a solid, in a colour of its own.
 * Lit as the client's part material is (`kit.material`): the sky's light and the sun's through its shadows times the
 * colour, a little of the colour added whatever the light (`emissive = 0.12 c`), the sum clamped, the lamps' light
 * after the clamp; then the world's terms (`worldOver`). A copy carries eight floats beside its matrix: its colour
 * (its owner's where the part is `team`) with how much of it is there, and a colour laid over it with how much.
 *
 * **`UNIT_MODEL`**: a model moved by a skeleton. Each vertex is bound to four joints; a joint's matrix is four texels
 * of a row of a texture of floats (`pose.ts`), read with `textureLoad`. A copy says which row: its own, written
 * every frame, of the texture of the poses of every unit with a skeleton; or, in the variant `baked`, the rows of a
 * clip baked into its model's own texture, two frames blended and the clip it is leaving blended in (the client's
 * `crowdBlend`). The same skinning in a cascade's pass. Lit as the client's standard material of a model.
 *
 * Variants (flags), each a shader of its own so that what is whole and solid is drawn by one that cannot `discard`
 * (on Apple's cards a shader that can loses the hidden-surface removal for its draws):
 * - `dither`: a copy that is not all there (seen through, unseen by its enemies, fading away) leaves out the pixels
 *   of a 4 by 4 pattern its share does not reach (the client's see-through pattern);
 * - `hole` (with `dither`): a thing in front of a unit the see-through cuts round (`cutout`) leaves out, besides, the
 *   pattern's pixels inside the holes (`seeThrough.ts` `holeShare`), the world's block of them bound at
 *   `PART_HOLES_AT` or `MODEL_HOLES_AT`. Not in the layers: a hole's pixels keep the thing's velocity;
 * - `reveal`: a building going up is cut off above a height, a glowing band under the cut (`revealPlugin`): its
 *   copies carry eight floats more, the cut's height and the band's, and the band's colour;
 * - `unlit` (parts): its colour as it is, no light and no shadow on it (a ring, a glowing ball);
 * - `cutout` (models): the picture's alpha under 0.4 leaves a pixel out;
 * - `baked` (models): the rows of a baked clip (above);
 * - `team` (models): the cells of its picture that take the owner's colour (`ModelDef.team`, `team.ts`): its copies
 *   carry four floats more, the owner's colour, and its material's block the mean lightness of each such cell.
 *
 * Colours are lit as stored (gamma); `worldOver` turns them into the picture's space and lays the world over them.
 *
 * **The layers** (`MaterialKind.layer`, the renderer's layers.ts), each the view's vertex stage with what it reads
 * of a vertex and a copy and no more (a pipeline takes 16 attributes, and a model's view reads up to 15):
 * - velocity, for what moves by itself: where a vertex is and where it was, by the copy's matrix of the frame
 *   before and, for a model, **its pose of the frame before**: the second half of its row of the poses' texture
 *   (`pose.ts`), or, baked, the row its copy showed then (the copy's `pose.y`). Not for `reveal` (what goes up
 *   stands). A variant that leaves pixels out leaves the same ones out here;
 * - outline: the copy's mark into the mask, the thing whole (a copy not all there is outlined whole; one cut off
 *   by `reveal` or `cutout` as it is cut);
 * - glow (models): what the material shines with (`Batch.glow`), times its emissive picture where it has one
 *   (`shine`: added to the emissive colour in the view, as Babylon's standard material adds it; times the glow's
 *   colour in the layer, as its glow layer has it). The parts have none: the client's glow takes the meshes of a
 *   model whose material shines alone (not a part, not the reveal's band, not a buff's ball, not an effect).
 *
 * TODO(ink): the hull of `kit.ink` (Babylon's `OutlineRenderer`, spec-units 5.2).
 */
import {
	type Binding,
	FRAME,
	LAYER_GLOW,
	LAYER_OUTLINE,
	LAYER_VELOCITY,
	type LayerName,
	type MaterialKind,
	samplerBinding,
	textureBinding,
	uniformBinding
} from '@v12-engine/render'
import { SEE_HOLES } from './seeThrough'

/** Floats a copy of a part carries: colour and share, the colour over it and how much */
export const PART_FLOATS = 8
/** Floats more a copy of the `reveal` variants carries: the height of its cut and of the band under it, the band's colour */
export const REVEAL_FLOATS = 8
/** Floats a copy of a model carries: its pose, its tint and share, the colour over it and how much */
export const MODEL_FLOATS = 12
/** Floats more a copy of the `team` variants carries: its owner's colour */
export const TEAM_FLOATS = 4
/**
 * Floats of a model's material's block of uniforms: its colour and cut, what it shines with and its sides, its
 * highlights (colour, power) and its surface (how metal, how strong a metal's highlights, how opaque, how strong its
 * normal map)
 */
export const MODEL_MATERIAL_FLOATS = 16
/** Where its highlights and its surface are in a model's material's block */
export const MODEL_HIGHLIGHT_AT = 8
export const MODEL_SURFACE_AT = 12
/** The cells of a picture that may take the owner's colour: 8 across, 4 down (`team.ts`) */
export const TEAM_CELLS = 32
/** Floats of the block of a model whose picture has such cells: each cell's mean lightness after the rest */
export const TEAM_MATERIAL_FLOATS = MODEL_MATERIAL_FLOATS + TEAM_CELLS

/**
 * What a material of `UNIT_PARTS` binds of its own: nothing, a copy carrying its colour
 *
 * @beta
 */
export const PART_BINDINGS: readonly Binding[] = []
/**
 * What a material of `UNIT_MODEL` binds: its block of uniforms (`look`), the poses' texture, its picture and the
 * picture's sampler
 *
 * @beta
 */
export const MODEL_BINDINGS: readonly Binding[] = [
	uniformBinding('look', 0),
	textureBinding('poses', 1, { sampleType: 'unfilterable-float' }),
	textureBinding('picture', 2),
	samplerBinding('pictureSampler', 3)
]
/** Those of a model whose material has an emissive picture (`shine`) */
export const MODEL_SHINE_BINDINGS: readonly Binding[] = [...MODEL_BINDINGS, textureBinding('shinePicture', 4)]
/** The binding of a model's normal map (`normal`), after those it has */
export const MODEL_NORMAL_BINDING: Binding = textureBinding('normalPicture', 5)
/** Where a part's and a model's `hole` variant binds the see-through's holes (`seeThrough.ts`, `SEE_HOLES`) */
export const PART_HOLES_AT = 0
export const MODEL_HOLES_AT = 6

/** A pixel's place in the 4 by 4 pattern (the client's `seeThrough`), and whether a copy of that share is left out there */
const DITHER = /* wgsl */ `
fn ditheredOut(share: f32, at: vec2f) -> bool {
	let cell = vec2u(at) % vec2u(4u, 4u);
	var order = array<f32, 16>(0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);
	return 1.0 - share > (order[cell.y * 4u + cell.x] + 0.5) / 16.0;
}
`

/** The lit colour of a point of a unit: the client's standard material's sum, the lamps after the clamp */
const LIGHT = /* wgsl */ `
fn unitLit(own: vec3f, glow: vec3f, at: vec3f, normal: vec3f, depth: f32) -> vec3f {
	let hemi = mix(frame.groundColour.rgb, frame.skyColour.rgb, dot(normal, frame.skyWay.xyz) * 0.5 + 0.5);
	var sun = max(dot(normal, -frame.sunWay.xyz), 0.0);
	if (sun > 0.0) { sun *= sunlit(at, depth); }
	return clamp((hemi + frame.sunColour.rgb * sun) * own + glow, vec3f(0.0), vec3f(1.0)) + lamps(at, normal) * own;
}
// The highlights of the sun (through its shadows) and the sky, Blinn-Phong to the power \`power\`: the client's
// standard material's specular, each light's own white times how strong it is
fn unitHighlights(at: vec3f, normal: vec3f, depth: f32, power: f32) -> vec3f {
	let toEye = normalize(frame.eye.xyz - at);
	var sun = pow(max(dot(normal, normalize(toEye - frame.sunWay.xyz)), 0.0), power);
	if (sun > 0.0 && dot(normal, -frame.sunWay.xyz) > 0.0) { sun *= sunlit(at, depth); } else { sun = 0.0; }
	let sky = pow(max(dot(normal, normalize(toEye + frame.skyWay.xyz)), 0.0), power);
	return frame.sunColour.rgb * sun + frame.skyColour.rgb * sky;
}
// The colour laid over a unit (a tint, a flash), over all the world laid on it: the client draws it after
fn unitOver(colour: vec3f, over: vec4f) -> vec3f {
	return mix(colour, worldSpace(over.rgb), over.a);
}
`

const PRELUDE: Record<LayerName, string> = { velocity: LAYER_VELOCITY, outline: LAYER_OUTLINE, glow: LAYER_GLOW }
/** What a layer reads of a copy after its own record: its matrix of the frame before, or its mark */
const layerIn = (layer: LayerName, at: number): string =>
	layer === 'velocity'
		? `@location(${at}) last0: vec4f, @location(${at + 1}) last1: vec4f, @location(${at + 2}) last2: vec4f, @location(${at + 3}) last3: vec4f,`
		: layer === 'outline'
			? `@location(${at}) mark: vec4f,`
			: ''

const flagsOf = (flags: string) => ({
	dither: flags.includes('dither'),
	reveal: flags.includes('reveal'),
	unlit: flags.includes('unlit'),
	cutout: flags.includes('cutout'),
	baked: flags.includes('baked'),
	team: flags.includes('team'),
	shine: flags.includes('shine'),
	blend: flags.includes('blend'),
	normal: flags.includes('normal'),
	hole: flags.includes('hole')
})

const partIn = (reveal: boolean): string => /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
	// its colour, and how much of it is there
	@location(6) colour: vec4f,
	// the colour laid over it, and how much
	@location(7) over: vec4f,
	${reveal ? '// the height it is cut off above and how high the band under the cut is; the band\'s colour\n\t@location(8) reveal: vec4f,\n\t@location(9) revealColour: vec4f,' : ''}
}
`

const partView = (flags: string): string => {
	const { dither, reveal, unlit, hole } = flagsOf(flags)
	return /* wgsl */ `
${FRAME}
${hole ? SEE_HOLES(PART_HOLES_AT) : ''}
${LIGHT}
${dither ? DITHER : ''}
${partIn(reveal)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) depth: f32,
	@location(3) @interpolate(flat) colour: vec4f,
	@location(4) @interpolate(flat) over: vec4f,
	@location(5) @interpolate(flat) cut: vec2f,
	@location(6) @interpolate(flat) band: vec3f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	// (by the copy's matrix as it is, sized unevenly or not: as the client's copies of a solid are lit)
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.depth = out.clip.w;
	out.colour = in.colour;
	out.over = in.over;
	out.cut = ${reveal ? 'in.reveal.xy' : 'vec2f(0.0)'};
	out.band = ${reveal ? 'in.revealColour.rgb' : 'vec3f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	${reveal ? 'if (in.world.y > in.cut.x) { discard; }' : ''}
	${dither ? `if (ditheredOut(in.colour.a${hole ? ' * holeShare(in.world)' : ''}, in.clip.xy)) { discard; }` : ''}
	if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }
	let own = in.colour.rgb;
	${
		unlit
			? 'let share = worldHazeShare(distance(in.world, frame.eye.xyz));\n\tvar colour = worldMist(worldSpace(worldHaze(own, share)), in.world);'
			: `var lit = unitLit(own, own * 0.12, in.world, normalize(in.normal), in.depth);
	${reveal ? 'lit += in.band * clamp(1.0 - (in.cut.x - in.world.y) / max(in.cut.y, 0.0001), 0.0, 1.0);' : ''}
	var colour = worldOver(lit, in.world);`
	}
	return vec4f(unitOver(colour, in.over), 1.0);
}
`
}

const partCascade = (flags: string): string => {
	const { reveal } = flagsOf(flags)
	return /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${partIn(reveal)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) height: f32,
	@location(1) @interpolate(flat) cut: f32,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3);
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = cascade.viewProjection * at;
	out.height = at.y;
	out.cut = ${reveal ? 'in.reveal.x' : '0.0'};
	return out;
}
@fragment fn fragmentMain(in: Out) {
	${reveal ? 'if (in.height > in.cut) { discard; }' : ''}
}
`
}

/** A part in the velocity's layer or the outline's (it has no glow): its place now and then, or its mark */
const partLayer = (flags: string, layer: LayerName): { source: string; reads: number[] } | undefined => {
	const { dither, reveal } = flagsOf(flags)
	if (layer === 'glow' || (layer === 'velocity' && reveal)) return undefined
	const velocity = layer === 'velocity'
	const dithered = velocity && dither
	const source = /* wgsl */ `
${PRELUDE[layer]}
${dithered ? DITHER : ''}
struct In {
	@location(0) position: vec3f,
	@location(2) world0: vec4f,
	@location(3) world1: vec4f,
	@location(4) world2: vec4f,
	@location(5) world3: vec4f,
	${dithered ? '@location(6) colour: vec4f,' : ''}
	${reveal ? '@location(8) reveal: vec4f,' : ''}
	${layerIn(layer, reveal ? 10 : 8)}
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) now: vec4f,
	@location(1) was: vec4f,
	@location(2) height: f32,
	@location(3) @interpolate(flat) share: f32,
	@location(4) @interpolate(flat) cut: f32,
	@location(5) @interpolate(flat) mark: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = layer.viewProjection * at;
	out.now = layer.plain * at;
	out.was = ${velocity ? 'layer.last * (mat4x4f(in.last0, in.last1, in.last2, in.last3) * vec4f(in.position, 1.0))' : 'out.now'};
	out.height = at.y;
	out.share = ${dithered ? 'in.colour.a' : '1.0'};
	out.cut = ${reveal ? 'in.reveal.x' : '0.0'};
	out.mark = ${layer === 'outline' ? 'in.mark' : 'vec4f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	${reveal ? 'if (in.height > in.cut) { discard; }' : ''}
	${dithered ? 'if (ditheredOut(in.share, in.clip.xy)) { discard; }' : ''}
	${velocity ? 'return velocityOut(in.clip, in.now, in.was);' : 'return outlineOut(in.mark);'}
}
`
	return { source, reads: [0, 2, 3, 4, 5, ...(dithered ? [6] : []), ...(reveal ? [8] : [])] }
}

/**
 * A part of a unit: a solid in a colour of its copy's. Stream: `normal`. Flags: `dither`, `reveal`, `unlit`.
 * A copy that is not all there casts its whole shadow (the client's see-through leaves the shadows be)
 *
 * @beta
 */
export const UNIT_PARTS: MaterialKind = {
	name: 'unit parts',
	streams: [{ name: 'normal', format: 'float32x3' }],
	copyFloats: (flags) => PART_FLOATS + (flags.includes('reveal') ? REVEAL_FLOATS : 0),
	view: partView,
	cascade: (flags) => (flags.includes('unlit') ? undefined : partCascade(flags)),
	layer: partLayer
}

const modelDeclarations = (team: boolean, shine = false, normal = false): string => /* wgsl */ `
struct Look {
	// the model's own colour (inside the light's clamp; white under a picture); a: the alpha under which a pixel is left out
	colour: vec4f,
	// what it glows with; a: 1 where both sides are lit
	emissive: vec4f,
	// its highlights' colour (black: none), and their power
	highlight: vec4f,
	// how metal it is (its highlights its own colour, its colour lit the less), how strong a metal's highlights are,
	// how opaque it is (\`blend\`), how strong its normal map is (\`normal\`)
	surface: vec4f,
	${team ? '// the mean lightness of each cell of the picture that takes the owner\'s colour, row by row from the top, four a vector: 0 for a cell that keeps its own\n\tcells: array<vec4f, 8>,' : ''}
}
@group(1) @binding(0) var<uniform> look: Look;
@group(1) @binding(1) var poses: texture_2d<f32>;
@group(1) @binding(2) var picture: texture_2d<f32>;
@group(1) @binding(3) var pictureSampler: sampler;
${shine ? '@group(1) @binding(4) var shinePicture: texture_2d<f32>;' : ''}
${normal ? '@group(1) @binding(5) var normalPicture: texture_2d<f32>;' : ''}
`

const modelIn = (reveal: boolean, team = false): string => /* wgsl */ `
struct In {
	@location(0) position: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) joints: vec4u,
	@location(4) weights: vec4f,
	@location(5) world0: vec4f,
	@location(6) world1: vec4f,
	@location(7) world2: vec4f,
	@location(8) world3: vec4f,
	// the row of its pose (x). Baked: the row shown with how far to the next (x), the row being left (z) and how
	// much of it is still there (w)
	@location(9) pose: vec4f,
	// its tint, and how much of it is there
	@location(10) tint: vec4f,
	// the colour laid over it, and how much
	@location(11) over: vec4f,
	${team ? '// its owner\'s colour\n\t@location(12) team: vec4f,' : ''}
	${reveal ? `// the height it is cut off above and how high the band under the cut is; the band's colour\n\t@location(${team ? 13 : 12}) reveal: vec4f,\n\t@location(${team ? 14 : 13}) revealColour: vec4f,` : ''}
}
`

/**
 * How a vertex is moved by its joints. A joint's matrix is four texels of its row (the matrix by columns, as the
 * renderer's are). `poseAt`: one row. `poseBlended`: the client's blended sampling of baked rows (`crowdBlend.ts`,
 * BLENDED_WGSL): the row and the next mixed by the fraction, then the row being left mixed in by its weight
 */
const SKIN = /* wgsl */ `
fn jointAt(joint: u32, row: i32) -> mat4x4f {
	let x = i32(joint) * 4;
	return mat4x4f(textureLoad(poses, vec2i(x, row), 0), textureLoad(poses, vec2i(x + 1, row), 0), textureLoad(poses, vec2i(x + 2, row), 0), textureLoad(poses, vec2i(x + 3, row), 0));
}
fn poseAt(joints: vec4u, weights: vec4f, row: i32) -> mat4x4f {
	var m = jointAt(joints.x, row) * weights.x;
	if (weights.y > 0.0) { m += jointAt(joints.y, row) * weights.y; }
	if (weights.z > 0.0) { m += jointAt(joints.z, row) * weights.z; }
	if (weights.w > 0.0) { m += jointAt(joints.w, row) * weights.w; }
	return m;
}
fn poseBetween(joints: vec4u, weights: vec4f, frame: f32) -> mat4x4f {
	let whole = floor(frame);
	let fraction = frame - whole;
	var m = poseAt(joints, weights, i32(whole));
	if (fraction > 0.0) { m = m * (1.0 - fraction) + poseAt(joints, weights, i32(whole) + 1) * fraction; }
	return m;
}
fn poseBlended(joints: vec4u, weights: vec4f, settings: vec4f) -> mat4x4f {
	var m = poseBetween(joints, weights, settings.x);
	if (settings.w > 0.0) { m = m * (1.0 - settings.w) + poseBetween(joints, weights, settings.z) * settings.w; }
	return m;
}
`

const skinned = (baked: boolean): string =>
	baked ? 'poseBlended(in.joints, in.weights, in.pose)' : 'poseAt(in.joints, in.weights, i32(in.pose.x))'

/**
 * How a vertex was moved by its joints a frame ago: the second half of its row (`PoseRows`: the pose of the frame
 * before, as far across again as a pose is wide), or, baked, the row its copy showed then (`pose.y`) with the row it
 * is leaving as it is now
 */
const SKIN_WAS = /* wgsl */ `
fn jointWas(joint: u32, row: i32) -> mat4x4f {
	let x = i32(joint) * 4 + i32(textureDimensions(poses).x) / 2;
	return mat4x4f(textureLoad(poses, vec2i(x, row), 0), textureLoad(poses, vec2i(x + 1, row), 0), textureLoad(poses, vec2i(x + 2, row), 0), textureLoad(poses, vec2i(x + 3, row), 0));
}
fn poseWas(joints: vec4u, weights: vec4f, row: i32) -> mat4x4f {
	var m = jointWas(joints.x, row) * weights.x;
	if (weights.y > 0.0) { m += jointWas(joints.y, row) * weights.y; }
	if (weights.z > 0.0) { m += jointWas(joints.z, row) * weights.z; }
	if (weights.w > 0.0) { m += jointWas(joints.w, row) * weights.w; }
	return m;
}
`
const skinnedWas = (baked: boolean): string =>
	baked ? 'poseBlended(in.joints, in.weights, vec4f(in.pose.y, 0.0, in.pose.z, in.pose.w))' : 'poseWas(in.joints, in.weights, i32(in.pose.x))'

/**
 * A normal map's way at a pixel with no tangents (the file's are not read): the frame of the picture's u and v across
 * the surface from how the place and the uv change between pixels (Babylon's \`cotangent_frame\`, \`perturbNormal\`
 * where a mesh has no tangents). Worked out before any pixel may be left out
 */
const NORMAL_MAP = /* wgsl */ `
fn mappedNormal(normal: vec3f, sampled: vec3f, dp1: vec3f, dp2: vec3f, duv1: vec2f, duv2: vec2f, strength: f32) -> vec3f {
	let texel = sampled * 2.0 - 1.0;
	let dp2perp = cross(dp2, normal);
	let dp1perp = cross(normal, dp1);
	let t = dp2perp * duv1.x + dp1perp * duv2.x;
	let b = dp2perp * duv1.y + dp1perp * duv2.y;
	let scale = inverseSqrt(max(dot(t, t), dot(b, b)));
	if (!(scale < 1e20)) { return normal; }
	let way = normalize(mat3x3f(t * scale, b * scale, normal) * vec3f(texel.xy * strength, texel.z));
	return way;
}
`

const modelView = (flags: string): string => {
	const { dither, reveal, cutout, baked, team, shine, blend, normal: mapped, hole } = flagsOf(flags)
	return /* wgsl */ `
${FRAME}
${modelDeclarations(team, shine, mapped)}
${hole ? SEE_HOLES(MODEL_HOLES_AT) : ''}
${mapped ? NORMAL_MAP : ''}
${LIGHT}
${SKIN}
${dither ? DITHER : ''}
${modelIn(reveal, team)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) world: vec3f,
	@location(1) normal: vec3f,
	@location(2) uv: vec2f,
	@location(3) depth: f32,
	@location(4) @interpolate(flat) tint: vec4f,
	@location(5) @interpolate(flat) over: vec4f,
	@location(6) @interpolate(flat) cut: vec2f,
	@location(7) @interpolate(flat) band: vec3f,
	@location(8) @interpolate(flat) team: vec3f,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3) * ${skinned(baked)};
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = frame.viewProjection * at;
	out.world = at.xyz;
	out.normal = (world * vec4f(in.normal, 0.0)).xyz;
	out.uv = in.uv;
	out.depth = out.clip.w;
	out.tint = in.tint;
	out.over = in.over;
	out.cut = ${reveal ? 'in.reveal.xy' : 'vec2f(0.0)'};
	out.band = ${reveal ? 'in.revealColour.rgb' : 'vec3f(0.0)'};
	out.team = ${team ? 'in.team.rgb' : 'vec3f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out, @builtin(front_facing) front: bool) -> @location(0) vec4f {
	${mapped ? 'let dp1 = dpdx(in.world);\n\tlet dp2 = dpdy(in.world);\n\tlet duv1 = dpdx(in.uv);\n\tlet duv2 = dpdy(in.uv);\n\tlet mapped = textureSample(normalPicture, pictureSampler, in.uv);' : ''}
	${reveal ? 'if (in.world.y > in.cut.x) { discard; }' : ''}
	let texel = textureSample(picture, pictureSampler, in.uv);
	${cutout ? 'if (texel.a < look.colour.a) { discard; }' : ''}
	${dither && !blend ? `if (ditheredOut(in.tint.a${hole ? ' * holeShare(in.world)' : ''}, in.clip.xy)) { discard; }` : ''}
	if (frame.shadow.w > 0.5) { return debugView(sunlit(in.world, in.depth), in.depth); }
	var normal = normalize(in.normal);
	if (look.emissive.a > 0.5 && !front) { normal = -normal; }
	${mapped ? 'if (mapped.a > 0.0) { normal = mappedNormal(normal, mapped.xyz, dp1, dp2, duv1, duv2, look.surface.w); }' : ''}
	// (the picture and the tint outside the clamp, as the client's standard material has them)
	var painted = texel.rgb * in.tint.rgb;
	${
		team
			? `// a cell of the owner's: their colour, as light as the texel is against its cell's mean (the client's paint)
	let cell = min(vec2u(fract(in.uv) * vec2f(8.0, 4.0)), vec2u(7u, 3u));
	let mean = look.cells[cell.y * 2u + cell.x / 4u][cell.x % 4u];
	if (mean > 0.0) { painted = min(in.team * (dot(painted, vec3f(0.3, 0.59, 0.11)) / mean), vec3f(1.0)); }`
			: ''
	}
	var lit = unitLit(look.colour.rgb, look.emissive.rgb${shine ? ' + textureSample(shinePicture, pictureSampler, in.uv).rgb' : ''}, in.world, normal, in.depth) * painted;
	// its highlights (none where their colour is black and it is no metal): a metal's its own colour, its colour lit the less
	if (look.surface.x > 0.0 || any(look.highlight.rgb > vec3f(0.0))) {
		let metal = look.surface.x;
		let tint = mix(look.highlight.rgb, look.colour.rgb * painted * look.surface.y, metal);
		lit = lit * (1.0 - metal) + unitHighlights(in.world, normal, in.depth, look.highlight.a) * tint;
	}
	${reveal ? 'lit += in.band * clamp(1.0 - (in.cut.x - in.world.y) / max(in.cut.y, 0.0001), 0.0, 1.0);' : ''}
	// (blended, how much of it is there, \`setAlpha\`, is how opaque it is the less, not dithered)
	return vec4f(unitOver(worldOver(lit, in.world), in.over), ${blend ? 'look.surface.z * in.tint.a' : '1.0'});
}
`
}

const modelCascade = (flags: string): string => {
	const { reveal, cutout, baked, team, shine, normal } = flagsOf(flags)
	return /* wgsl */ `
struct Cascade { viewProjection: mat4x4f }
@group(0) @binding(0) var<uniform> cascade: Cascade;
${modelDeclarations(team, shine, normal)}
${SKIN}
${modelIn(reveal, team)}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) uv: vec2f,
	@location(1) height: f32,
	@location(2) @interpolate(flat) cut: f32,
}
@vertex fn vertexMain(in: In) -> Out {
	let world = mat4x4f(in.world0, in.world1, in.world2, in.world3) * ${skinned(baked)};
	let at = world * vec4f(in.position, 1.0);
	var out: Out;
	out.clip = cascade.viewProjection * at;
	out.uv = in.uv;
	out.height = at.y;
	out.cut = ${reveal ? 'in.reveal.x' : '0.0'};
	return out;
}
@fragment fn fragmentMain(in: Out) {
	${reveal ? 'if (in.height > in.cut) { discard; }' : ''}
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a < look.colour.a) { discard; }' : ''}
}
`
}

/**
 * A model in a layer: skinned as the view skins it, and for the velocity as the frame before did. The velocity's
 * four locations are 12 to 15 whatever the copy carries: the first the view's own leaves free of what this reads
 */
const modelLayer = (flags: string, layer: LayerName): { source: string; reads: number[]; at?: number } | undefined => {
	const { dither, reveal, cutout, baked, team, shine, blend, normal } = flagsOf(flags)
	// (what blends stays out of the velocity: what is behind it keeps its own, as the renderer keeps a blend's batch out)
	if (layer === 'velocity' && (reveal || blend)) return undefined
	const velocity = layer === 'velocity'
	const dithered = velocity && dither
	const pictured = cutout || (layer === 'glow' && shine)
	const revealAt = team ? 13 : 12
	const source = /* wgsl */ `
${PRELUDE[layer]}
${modelDeclarations(team, shine, normal)}
${SKIN}
${velocity ? SKIN_WAS : ''}
${dithered ? DITHER : ''}
struct In {
	@location(0) position: vec3f,
	${pictured ? '@location(2) uv: vec2f,' : ''}
	@location(3) joints: vec4u,
	@location(4) weights: vec4f,
	@location(5) world0: vec4f,
	@location(6) world1: vec4f,
	@location(7) world2: vec4f,
	@location(8) world3: vec4f,
	@location(9) pose: vec4f,
	${dithered ? '@location(10) tint: vec4f,' : ''}
	${reveal ? `@location(${revealAt}) reveal: vec4f,` : ''}
	${layerIn(layer, velocity ? 12 : revealAt + (reveal ? 2 : 0))}
}
struct Out {
	@builtin(position) clip: vec4f,
	@location(0) now: vec4f,
	@location(1) was: vec4f,
	@location(2) uv: vec2f,
	@location(3) height: f32,
	@location(4) @interpolate(flat) share: f32,
	@location(5) @interpolate(flat) cut: f32,
	@location(6) @interpolate(flat) mark: vec4f,
}
@vertex fn vertexMain(in: In) -> Out {
	let place = vec4f(in.position, 1.0);
	let at = mat4x4f(in.world0, in.world1, in.world2, in.world3) * (${skinned(baked)} * place);
	var out: Out;
	out.clip = layer.viewProjection * at;
	out.now = layer.plain * at;
	out.was = ${velocity ? `layer.last * (mat4x4f(in.last0, in.last1, in.last2, in.last3) * (${skinnedWas(baked)} * place))` : 'out.now'};
	out.uv = ${pictured ? 'in.uv' : 'vec2f(0.0)'};
	out.height = at.y;
	out.share = ${dithered ? 'in.tint.a' : '1.0'};
	out.cut = ${reveal ? 'in.reveal.x' : '0.0'};
	out.mark = ${layer === 'outline' ? 'in.mark' : 'vec4f(0.0)'};
	return out;
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	${reveal ? 'if (in.height > in.cut) { discard; }' : ''}
	${cutout ? 'if (textureSample(picture, pictureSampler, in.uv).a < look.colour.a) { discard; }' : ''}
	${dithered ? 'if (ditheredOut(in.share, in.clip.xy)) { discard; }' : ''}
	${
		velocity
			? 'return velocityOut(in.clip, in.now, in.was);'
			: layer === 'outline'
				? 'return outlineOut(in.mark);'
				: `return vec4f(glow.colour.rgb${shine ? ' * textureSample(shinePicture, pictureSampler, in.uv).rgb' : ''}, 1.0);`
	}
}
`
	const reads = [0, ...(pictured ? [2] : []), 3, 4, 5, 6, 7, 8, 9, ...(dithered ? [10] : []), ...(reveal ? [revealAt] : [])]
	return velocity ? { source, reads, at: 12 } : { source, reads }
}

/**
 * A model moved by a skeleton. Streams: `normal`, `uv`, `joints` (four joints a vertex, a byte each) and `weights`
 * (a byte each, the four summing to 255: `quantizedSkin`): 8 bytes a vertex for the two, where floats were 32.
 * Flags: `baked`, `cutout`, `dither`, `reveal`, `team`, `shine` (an emissive picture: one binding more, `shinePicture`),
 * `normal` (a normal map: `normalPicture`, binding 5, its way from the picture's frame across the surface), `blend` (a
 * material less than opaque: blended over what is behind it, how opaque its surface's third times how much of the
 * copy is there, not dithered; out of the velocity)
 *
 * @beta
 */
export const UNIT_MODEL: MaterialKind = {
	name: 'unit model',
	streams: [
		{ name: 'normal', format: 'float32x3' },
		{ name: 'uv', format: 'float32x2' },
		{ name: 'joints', format: 'uint8x4' },
		{ name: 'weights', format: 'unorm8x4' }
	],
	copyFloats: (flags) => MODEL_FLOATS + (flags.includes('team') ? TEAM_FLOATS : 0) + (flags.includes('reveal') ? REVEAL_FLOATS : 0),
	view: modelView,
	cascade: modelCascade,
	layer: modelLayer
}

/**
 * A skin's joints and weights as the kind's streams take them: a byte a joint, a byte a weight, a vertex's four
 * weights summing to 255 exactly (the largest take what the rounding left), so that a vertex is moved by a whole
 * matrix as before and only the shares among its joints are off, by under one part in 500
 */
export function quantizedSkin(joints: ArrayLike<number>, weights: ArrayLike<number>): { joints: Uint8Array; weights: Uint8Array } {
	const count = Math.floor(joints.length / 4)
	const outJoints = new Uint8Array(count * 4)
	const outWeights = new Uint8Array(count * 4)
	for (let vertex = 0; vertex < count; vertex++) {
		const at = vertex * 4
		const sum = weights[at] + weights[at + 1] + weights[at + 2] + weights[at + 3] || 1
		let given = 0
		let most = at
		for (let k = at; k < at + 4; k++) {
			outJoints[k] = joints[k]
			const share = Math.floor((weights[k] / sum) * 255)
			outWeights[k] = share
			given += share
			if (weights[k] > weights[most]) most = k
		}
		// what the rounding left: to each in the order of what it lost, the heaviest first where they lost alike
		for (let left = 255 - given; left > 0; left--) {
			let best = most
			let lost = -1
			for (let k = at; k < at + 4; k++) {
				const missing = (weights[k] / sum) * 255 - outWeights[k]
				if (missing > lost + 1e-9) {
					lost = missing
					best = k
				}
			}
			outWeights[best]++
		}
	}
	return { joints: outJoints, weights: outWeights }
}
