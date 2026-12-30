/**
 * The layers' side of the picture's chain (layers.ts draws into them): the targets of the velocity, the outlines'
 * mask and the glow at the picture's size, each made the first time something asks for it, and the passes of the
 * chain's own that read them: the outlines' edge, drawn over the view's colours before the temporal blend (which
 * then smooths the line with the rest, as the client's layers were drawn before its passes), and the glow's four
 * blurs. The blend reads the velocity and the finish adds the glow: picture.ts asks `frame` what there is.
 *
 * **The edge** (Babylon's `SelectionOutlineLayer`, its first method): a pixel is on the line where the thing's number
 * at it differs from the number a line's width to its right, above it or above and to the right; the line is dimmed
 * to a fifth where the view's depth says the thing is hidden at every one of those that is on it, unless its style is
 * seen through walls. The styles are drawn one over the other in their order, each alone a line of its own width. A
 * width that is not whole is the two whole ones around it mixed (a pulse swells evenly).
 *
 * **The glow** (Babylon's `GlowLayer`): the glow's map blurred across and down at its own size, that blurred again
 * at half of it, the two added and multiplied by the intensity.
 * TODO(outline glow): an outline's `glow` style (the client's `HighlightLayer`: the shape in one colour at a half,
 * blurred, laid outside the shape only) is not drawn.
 */
import {
	addRenderDraw,
	type ComputeTextureResource,
	computeSamplerBinding,
	computeTextureBinding,
	computeUniformBufferBinding,
	createComputeSampler,
	createComputeTextureResource,
	createRenderBindingSet,
	createRenderDraw,
	createRenderDrawTask,
	createRenderShader,
	createRenderTargetTexture,
	createUniformBuffer,
	disposeRenderTargetTexture,
	disposeUniformBuffer,
	type EngineContext,
	type RenderDraw,
	type RenderDrawTask,
	type RenderShader,
	type RenderTarget,
	setRenderDrawTaskTarget,
	type Task,
	type Texture2D,
	updateUniformBuffer,
	withSampledDepthTexture
} from '@babylonjs/lite'
import { blurKernel } from './shaders'

/** What the layers drew in a frame, for the chain to read (layers.ts fills it) */
export interface LayerFrame {
	/** Whether the velocity's pass ran: the blend reads it */
	velocity: boolean
	/** Something is outlined: how many styles there are (the first float) and each one's eight (its colour and width, 1 where seen through walls) */
	outlines: Float32Array | undefined
	/** Something glows: what the blurred glow is multiplied by, and its blur's taps at the glow's size */
	glow: { strength: number; kernel: number } | undefined
}

/** A target of the chain: where a pass draws, and what a later pass reads of it */
interface Made {
	rt: RenderTarget
	colour: ComputeTextureResource
}

/** What the velocity's, the outline's mask and the glow's targets are (the layers' pipelines are made for these ahead: `layers.ts`) */
export const VELOCITY_FORMAT: GPUTextureFormat = 'rg16float'
export const MASK_FORMAT: GPUTextureFormat = 'rg8unorm'
export const GLOW_FORMAT: GPUTextureFormat = 'rgba16float'

export interface LayerTargets {
	/** The chain's own passes over the layers, in their order: before the temporal blend */
	readonly tasks: readonly Task[]
	/** The view's depth, as the velocity's pass reads it */
	readonly depth: Texture2D
	/** What each layer's pass draws into: made when first asked for, and there a few frames after */
	velocity(): RenderTarget | undefined
	mask(): RenderTarget | undefined
	glow(ratio: number): RenderTarget | undefined
	/** A frame: the edge and the blurs set for what was drawn; gives what the blend and the finish read (nothing: not drawn) */
	frame(drawn: LayerFrame | undefined, toWorld: Float32Array, fogOfWar: ComputeTextureResource): { velocity?: Made; glow?: readonly [Made, Made] }
	dispose(): void
}

const TRIANGLE = /* wgsl */ `
struct Out { @builtin(position) clip: vec4f, @location(0) uv: vec2f }
@vertex fn vertexMain(@builtin(vertex_index) index: u32) -> Out {
	let at = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
	var out: Out;
	out.clip = vec4f(at * 2.0 - 1.0, 0.0, 1.0);
	out.uv = vec2f(at.x, 1.0 - at.y);
	return out;
}
`

/** How many ways of drawing an outline there are at once (`OUTLINE_STYLES`) @internal */
export const EDGE_STYLES = 12

const EDGE = /* wgsl */ `
${TRIANGLE}
struct Style {
	// its colour, and its width in pixels
	colour: vec4f,
	// x: 1 where it is seen through what hides the thing; y: 1 for a glow out from the silhouette, not a line; z: 1 for
	// the thing's own shape where it is hidden, as strong as its width says
	more: vec4f,
}
// count: how many styles there are; 1 where one of them reaches out of its things (a line, a glow), 0 where none does
struct Edge { count: vec4f, styles: array<Style, ${EDGE_STYLES}> }
@group(0) @binding(0) var<uniform> edge: Edge;
@group(0) @binding(1) var mask: texture_2d<f32>;
@group(0) @binding(2) var maskDepth: texture_depth_2d;
@group(0) @binding(3) var depth: texture_depth_2d;
// The thing's number at a pixel as a style sees it: nothing where the pixel is another style's
fn thingAt(pixel: vec2i, top: vec2i, code: f32) -> f32 {
	let m = textureLoad(mask, clamp(pixel, vec2i(0), top), 0).rg;
	return select(0.0, m.r, abs(m.g - code) < 0.002);
}
// 1 where the thing at a pixel is hidden there by the view (or the pixel is not the thing's)
fn hiddenAt(pixel: vec2i, top: vec2i, thing: f32) -> f32 {
	let at = clamp(pixel, vec2i(0), top);
	if (thing <= 0.0) { return 1.0; }
	return step(0.00001, abs(textureLoad(maskDepth, at, 0) - textureLoad(depth, at, 0)));
}
// How much of a style's line is on a pixel, for a whole width: the pixel against its three neighbours that far away
fn lineAt(pixel: vec2i, top: vec2i, code: f32, own: f32, o: i32, through: f32) -> f32 {
	let right = thingAt(pixel + vec2i(o, 0), top, code);
	let above = thingAt(pixel + vec2i(0, -o), top, code);
	let both = thingAt(pixel + vec2i(o, -o), top, code);
	if (own == right && own == above && own == both) { return 0.0; }
	if (through > 0.5) { return 1.0; }
	let hidden = min(
		min(hiddenAt(pixel, top, own), hiddenAt(pixel + vec2i(o, 0), top, right)),
		min(hiddenAt(pixel + vec2i(0, -o), top, above), hiddenAt(pixel + vec2i(o, -o), top, both))
	);
	return 1.0 - 0.8 * hidden;
}
// How much of a style's glow is on a pixel out of its things, as far as its reach in pixels: by the nearest of them along
// eight ways, at four steps out, fading as the square of how far (Babylon's HighlightLayer, its inner glow off)
fn glowAt(pixel: vec2i, top: vec2i, code: f32, reach: f32) -> f32 {
	var nearest = 5.0;
	for (var step = 1; step <= 4; step++) {
		let o = max(i32(round(reach * f32(step) / 4.0)), step);
		var found = 0.0;
		found = max(found, thingAt(pixel + vec2i(o, 0), top, code));
		found = max(found, thingAt(pixel + vec2i(-o, 0), top, code));
		found = max(found, thingAt(pixel + vec2i(0, o), top, code));
		found = max(found, thingAt(pixel + vec2i(0, -o), top, code));
		found = max(found, thingAt(pixel + vec2i(o, o), top, code));
		found = max(found, thingAt(pixel + vec2i(-o, o), top, code));
		found = max(found, thingAt(pixel + vec2i(o, -o), top, code));
		found = max(found, thingAt(pixel + vec2i(-o, -o), top, code));
		if (found > 0.0) { nearest = f32(step); break; }
	}
	let fade = clamp(1.0 - (nearest - 1.0) / 4.0, 0.0, 1.0);
	return fade * fade * 0.85;
}
// How much of a hidden thing's shape is on a pixel of it: none where it is seen or what is before it is its own step
// away (what a unit stands in: grass, the ground's rise), strong at its rim. A depth kept is 1 less a part in how far away
fn behindAt(pixel: vec2i, top: vec2i, code: f32, own: f32) -> f32 {
	let away = 1.0 - textureLoad(maskDepth, pixel, 0);
	let before = 1.0 - textureLoad(depth, pixel, 0);
	let hidden = smoothstep(1.018, 1.035, before / max(away, 1e-7));
	if (hidden <= 0.0) { return 0.0; }
	let o = 2;
	let inside = min(
		min(step(0.0, -abs(thingAt(pixel + vec2i(o, 0), top, code) - own)), step(0.0, -abs(thingAt(pixel + vec2i(-o, 0), top, code) - own))),
		min(step(0.0, -abs(thingAt(pixel + vec2i(0, o), top, code) - own)), step(0.0, -abs(thingAt(pixel + vec2i(0, -o), top, code) - own)))
	);
	return hidden * mix(1.0, 0.5, inside);
}
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let pixel = vec2i(in.clip.xy);
	let top = vec2i(textureDimensions(mask)) - 1;
	var out = vec4f(0.0);
	let here = textureLoad(mask, pixel, 0).rg;
	// (where there are only the shapes of what is hidden, nothing is on a pixel no thing is at: most of the screen)
	if (here.r <= 0.0 && edge.count.y < 0.5) { return out; }
	for (var s = 0; s < i32(edge.count.x); s++) {
		let style = edge.styles[s];
		let width = style.colour.a;
		if (width <= 0.0) { continue; }
		let code = f32(s + 1) / 255.0;
		let own = select(0.0, here.r, abs(here.g - code) < 0.002);
		if (style.more.z > 0.5) {
			if (own <= 0.0) { continue; }
			let shown = behindAt(pixel, top, code, own) * min(width, 1.0);
			out = out * (1.0 - shown) + vec4f(style.colour.rgb * shown, shown);
			continue;
		}
		if (style.more.y > 0.5) {
			// a glow: out from the silhouette alone, a reach of four times its width
			if (own > 0.0) { continue; }
			let lit = glowAt(pixel, top, code, width * 4.0);
			out = out * (1.0 - lit) + vec4f(style.colour.rgb * lit, lit);
			continue;
		}
		let low = max(i32(floor(width)), 1);
		var line = lineAt(pixel, top, code, own, low, style.more.x);
		let part = width - f32(low);
		if (part > 0.01) { line = mix(line, lineAt(pixel, top, code, own, low + 1, style.more.x), part); }
		// (thinner than a pixel: as much fainter, so a line can come and go)
		line *= min(width, 1.0);
		out = out * (1.0 - line) + vec4f(style.colour.rgb * line, line);
	}
	// (laid over the view's colours: each colour times how much of its line is there)
	return out;
}
`

/**
 * What the fog of war leaves of a glow (the map's texture, a texel a cell): by the place of what the view drew there, as
 * its own colours have it. What glows in the fog would shine through it else
 */
const FOGGED = /* wgsl */ `
@group(0) @binding(2) var depth: texture_depth_2d;
@group(0) @binding(3) var fogOfWar: texture_2d<f32>;
@group(0) @binding(4) var<uniform> toWorld: mat4x4f;
fn fogged(uv: vec2f) -> f32 {
	let size = vec2i(textureDimensions(depth));
	let stored = textureLoad(depth, clamp(vec2i(uv * vec2f(size)), vec2i(0), size - 1), 0);
	let at = toWorld * vec4f(uv.x * 2.0 - 1.0, 1.0 - uv.y * 2.0, stored, 1.0);
	return textureSampleLevel(fogOfWar, linear, at.xz / at.w / vec2f(textureDimensions(fogOfWar)), 0.0).r;
}
`

/** A blur of the glow along one way by a kernel's taps, a tap `step` texels of what it draws into apart */
const glowBlur = (horizontal: boolean, taps: readonly { offset: number; weight: number }[], step: number, fogged = false): string => /* wgsl */ `
${TRIANGLE}
${fogged ? FOGGED : ''}
@group(0) @binding(0) var source: texture_2d<f32>;
@group(0) @binding(1) var linear: sampler;
@fragment fn fragmentMain(in: Out) -> @location(0) vec4f {
	let size = vec2f(textureDimensions(source));
	let delta = ${horizontal ? `vec2f(${step.toFixed(1)} / size.x, 0.0)` : `vec2f(0.0, ${step.toFixed(1)} / size.y)`};
	var blend = vec4f(0.0);
	${taps
		.map(({ offset, weight }) => ({ at: `in.uv + delta * ${offset.toFixed(6)}`, weight: weight.toFixed(8) }))
		.map(({ at, weight }) => `blend += textureSampleLevel(source, linear, ${at}, 0.0) * ${weight}${fogged ? ` * fogged(${at})` : ''};`)
		.join('\n\t')}
	return blend;
}
`

/**
 * `scene`: the view's target (its colour the edge is drawn over, its depth), `depth` the depth as a pass binds it.
 * Nothing is made until a layer is first drawn.
 */
export function createLayerTargets(
	engine: EngineContext,
	width: number,
	height: number,
	scene: { texture: Texture2D; depthTexture: Texture2D | null },
	depth: ComputeTextureResource
): LayerTargets {
	const owned: ReturnType<typeof createRenderTargetTexture>[] = []
	const uniforms: ReturnType<typeof createUniformBuffer>[] = []
	let disposed = false
	/** A target made the first time it is asked for: nothing until the card has it */
	const lazy = <T>(make: () => Promise<T>): (() => T | undefined) => {
		let made: T | undefined
		let asked = false
		return () => {
			if (!asked) {
				asked = true
				void make().then((result) => (made = result))
			}
			return disposed ? undefined : made
		}
	}
	const target = async (lbl: string, format: GPUTextureFormat, across: number, down: number, own = false) => {
		const made = createRenderTargetTexture(
			engine,
			{
				lbl,
				format,
				...(own && { dFormat: 'depth32float' as const, depthClearValue: 1, depthCompare: 'less-equal' as const }),
				samples: 1,
				size: { width: Math.max(1, across), height: Math.max(1, down) }
			},
			own ? withSampledDepthTexture : undefined
		)
		if (disposed) disposeRenderTargetTexture(made)
		else owned.push(made)
		return { rt: made.rt, colour: await createComputeTextureResource(engine, made.texture), raw: made }
	}

	const velocity = lazy(() => target('velocity', VELOCITY_FORMAT, width, height))
	const mask = lazy(async () => {
		const made = await target('outline mask', MASK_FORMAT, width, height, true)
		return { ...made, depth: await createComputeTextureResource(engine, made.raw.depthTexture!, { sampleType: 'depth' }) }
	})
	/** The glow's at a ratio: its map (with a depth of its own), the one its first blur goes through, and the two at half of that */
	const glows = new Map<number, () => { map: Made; turn: Made; small: Made; smallTurn: Made } | undefined>()
	const glowAt = (ratio: number) => {
		let made = glows.get(ratio)
		if (!made) {
			const across = Math.floor(width * ratio)
			const down = Math.floor(height * ratio)
			glows.set(
				ratio,
				(made = lazy(async () => ({
					map: await target('glow', GLOW_FORMAT, across, down, true),
					turn: await target('glow, blur', 'rgba16float', across, down),
					small: await target('glow, small', 'rgba16float', across >> 1, down >> 1),
					smallTurn: await target('glow, small, blur', 'rgba16float', across >> 1, down >> 1)
				})))
			)
		}
		return made()
	}

	// ---- the chain's own passes over them
	const pass = (name: string): RenderDrawTask => createRenderDrawTask(engine, { name, target: engine.scRT, clear: false })
	const edgeTask = pass('outline')
	const blurTasks = [pass('glow, blur across'), pass('glow, blur down'), pass('glow, small, blur across'), pass('glow, small, blur down')]
	const linear = createComputeSampler(engine, { minFilter: 'linear', magFilter: 'linear' })

	// the edge: onto the view's colours alone (its depth is read, so it is not drawn into: a target of the colour's
	// texture with no depth, as Lite keeps a target)
	const over = {
		_descriptor: { lbl: 'picture, colour', format: scene.texture.texture.format, samples: 1, size: { width, height } },
		_colorTexture: scene.texture.texture,
		_colorView: scene.texture.view,
		_depthTexture: null,
		_depthView: null,
		_width: width,
		_height: height,
		_eager: true
	} as unknown as RenderTarget
	const edgeData = new Float32Array(4 + EDGE_STYLES * 8)
	const edgeUniform = createUniformBuffer(engine, edgeData)
	uniforms.push(edgeUniform)
	/** The fog of war's texture, the renderer's own, given with each frame */
	let fogOfWar!: ComputeTextureResource
	const placeUniform = createUniformBuffer(engine, new Float32Array(16))
	uniforms.push(placeUniform)
	let edgeDraw: RenderDraw | undefined
	const edge = (styles: Float32Array | undefined): void => {
		const masked = styles ? mask() : undefined
		if (!styles || !masked) {
			if (edgeDraw) edgeDraw.enabled = false
			return
		}
		if (!edgeDraw) {
			const shader = createRenderShader(engine, {
				name: 'outline',
				renderSource: EDGE,
				bindings: [
					computeUniformBufferBinding('edge', { group: 0, binding: 0 }),
					computeTextureBinding('mask', { group: 0, binding: 1 }),
					computeTextureBinding('maskDepth', { group: 0, binding: 2, sampleType: 'depth' }),
					computeTextureBinding('depth', { group: 0, binding: 3, sampleType: 'depth' })
				],
				primitive: { topology: 'triangle-list' },
				target: { blend: { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }
			})
			edgeDraw = createRenderDraw(
				shader,
				createRenderBindingSet(shader, { edge: edgeUniform, mask: masked.colour, maskDepth: masked.depth, depth }),
				{ vertexCount: 3 }
			)
			setRenderDrawTaskTarget(edgeTask, over)
			addRenderDraw(edgeTask, edgeDraw)
		}
		edgeData.set(styles)
		updateUniformBuffer(engine, edgeUniform, edgeData)
		edgeDraw.enabled = true
	}

	// the glow's blurs: a shader a kernel and step, a draw a target and kernel
	const blurShaders = new Map<string, RenderShader>()
	const blurDraws = blurTasks.map(() => new Map<string, RenderDraw>())
	const blurDrawn: (RenderDraw | undefined)[] = blurTasks.map(() => undefined)
	const blur = (at: number, on: boolean, key: string, kernel: number, from?: Made, to?: Made, step = 1): void => {
		let draw: RenderDraw | undefined
		if (on && from && to) {
			draw = blurDraws[at].get(key)
			if (!draw) {
				const horizontal = at % 2 === 0
				// (the first of them takes out what lies in the fog)
				const fogged = at === 0
				const name = `glow blur ${horizontal ? 'across' : 'down'} ${kernel} ${step}${fogged ? ' fogged' : ''}`
				let shader = blurShaders.get(name)
				if (!shader) {
					shader = createRenderShader(engine, {
						name,
						renderSource: glowBlur(horizontal, blurKernel(kernel), step, fogged),
						bindings: [
							computeTextureBinding('source', { group: 0, binding: 0 }),
							computeSamplerBinding('linear', { group: 0, binding: 1, type: 'filtering' }),
							...(fogged
								? [
										computeTextureBinding('depth', { group: 0, binding: 2, sampleType: 'depth' }),
										computeTextureBinding('fogOfWar', { group: 0, binding: 3 }),
										computeUniformBufferBinding('toWorld', { group: 0, binding: 4 })
									]
								: [])
						],
						primitive: { topology: 'triangle-list' }
					})
					blurShaders.set(name, shader)
				}
				draw = createRenderDraw(
					shader,
					createRenderBindingSet(shader, { source: from.colour, linear, ...(fogged && { depth, fogOfWar, toWorld: placeUniform }) }),
					{ vertexCount: 3 }
				)
				draw.enabled = false
				addRenderDraw(blurTasks[at], draw)
				blurDraws[at].set(key, draw)
			}
			if (blurTasks[at].target !== to.rt) setRenderDrawTaskTarget(blurTasks[at], to.rt)
		}
		if (blurDrawn[at] !== draw) {
			if (blurDrawn[at]) blurDrawn[at]!.enabled = false
			if (draw) draw.enabled = true
			blurDrawn[at] = draw
		}
	}
	let glowRatio = 0
	const out: { velocity?: Made; glow?: readonly [Made, Made] } = {}

	return {
		tasks: [edgeTask, ...blurTasks],
		depth: scene.depthTexture!,
		velocity: () => velocity()?.rt,
		mask: () => mask()?.rt,
		glow(ratio) {
			glowRatio = ratio
			return glowAt(ratio)?.map.rt
		},
		frame(drawn, toWorld, fog) {
			fogOfWar = fog
			if (drawn?.glow) updateUniformBuffer(engine, placeUniform, toWorld as Float32Array<ArrayBuffer>)
			edge(drawn?.outlines)
			out.velocity = drawn?.velocity ? velocity() : undefined
			const made = drawn?.glow && glowRatio ? glowAt(glowRatio) : undefined
			const kernel = Math.round(drawn?.glow?.kernel ?? 0)
			const key = `${glowRatio} ${kernel}`
			// across into the second target and down back into the map; then from the map across and down at half the size
			// (a tap there two of the map's texels on: Babylon's blur steps by the size it draws into)
			blur(0, !!made, key, kernel, made?.map, made?.turn)
			blur(1, !!made, key, kernel, made?.turn, made?.map)
			blur(2, !!made, key, kernel, made?.map, made?.smallTurn, 2)
			blur(3, !!made, key, kernel, made?.smallTurn, made?.small)
			out.glow = made ? [made.map, made.small] : undefined
			return out
		},
		dispose() {
			disposed = true
			edgeTask.dispose()
			for (const each of blurTasks) each.dispose()
			for (const each of owned) disposeRenderTargetTexture(each)
			for (const each of uniforms) disposeUniformBuffer(each)
		}
	}
}
