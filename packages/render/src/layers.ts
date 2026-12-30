/**
 * The layers: three passes that draw some of the main view's batches once more, each into a target of its own, for
 * what a pass after the view's reads. None of them is run in a frame that has nothing for it.
 *
 * - **velocity**: where a point of what moves by itself was a frame ago. The temporal blend finds where a pixel was
 *   from its depth and the two frames' cameras, which is right for whatever stands; a batch that moves (`velocity`,
 *   by default what `moving` says) is drawn again, in the frames it was touched in, with its copies' matrices of the
 *   frame before, into two half floats the blend then reads in place of its own sum. The target is cleared to a
 *   number no velocity is (`NO_VELOCITY`): the camera's reprojection stands wherever nothing moving was drawn. It has
 *   no depth of its own: a fragment is left out where the view's depth says something is in front of it.
 * - **outline**: the copies marked (`Batch.outline`) drawn into a mask, a thing's number and its style a pixel, with
 *   a depth of the mask's own (what is outlined is drawn whole, hidden or not); the edge pass (post/layers.ts) draws
 *   the line where the number changes, dimmed where the view's depth says the thing is hidden.
 * - **glow**: the batches given a glow (`Batch.glow`) drawn in their glow's colour at a half or a quarter of the
 *   picture, with a depth of the glow's own (a wall does not hide the glow of a lamp behind it, as in the client,
 *   unless `glow.hidden` says so: the view's depth is laid into it first);
 *   blurred and added in the finish.
 *
 * A layer's draw of a batch is the batch's own geometry with another shader of its kind (`MaterialKind.layer`). The
 * velocity's and the glow's read the copies the view's pass keeps, in its buffer: nothing is culled or sent twice.
 * The outline's reads a buffer of the marked copies alone, written each frame there are any.
 *
 * Only the main view's batches are in them: a side view has no layer (TODO(views): a capture shows neither outline
 * nor glow).
 */
import {
	addRenderDraw,
	computeTextureBinding,
	computeUniformBufferBinding,
	type ComputeBindingDecl,
	type ComputeTextureResource,
	createComputeTextureResource,
	createRenderBindingSet,
	createRenderDraw,
	createRenderDrawTask,
	createRenderShader,
	createStorageBuffer,
	createUniformBuffer,
	disposeRenderBindingSet,
	disposeUniformBuffer,
	type EngineContext,
	invalidateComputeTextureResource,
	prepareRenderShader,
	removeRenderDraw,
	type RenderBindingSet,
	type RenderDraw,
	type RenderDrawTask,
	type RenderShader,
	type RenderTarget,
	setRenderDrawCount,
	setRenderDrawTaskTarget,
	type StorageBuffer,
	type Texture2D,
	updateStorageBuffer,
	updateUniformBuffer
} from '@babylonjs/lite'
import { freeVertices } from './copies'
import { type Beside, drawFrom, type Stretch } from './shelves'
import type { Mat4 } from './math'
import { EDGE_STYLES, GLOW_FORMAT, type LayerFrame, type LayerTargets, MASK_FORMAT, VELOCITY_FORMAT } from './post/layers'
import type { BatchState, Material } from './renderer'
import { glowDepth, LAYER_FLOATS, type LayerName, NO_VELOCITY } from './layerShaders'
import { type MaterialKind, vertexBuffers } from './shaders'

/**
 * How many ways of drawing an outline there are at once
 *
 * @beta
 */
export const OUTLINE_STYLES = EDGE_STYLES

/**
 * A layer's vertex buffers for a kind: the view's, and what the layer adds to a copy. `reads`: the locations of the
 * view's the layer's shader reads, where it says (the rest are left out of the pipeline: a card takes 16 attributes
 * a pipeline, and a kind with many would pass that with the velocity's four more). `first`: the first location of
 * what the layer adds, where it is not the one after the copy's record
 */
export const layerVertexBuffers = (
	layer: LayerName,
	kind: MaterialKind,
	flags: string,
	reads?: readonly number[],
	first?: number
): GPUVertexBufferLayout[] => {
	const copyFloats = kind.copyFloats(flags)
	const buffers = vertexBuffers(kind.streams, copyFloats)
	if (reads)
		for (let at = 0; at < buffers.length; at++)
			buffers[at] = { ...buffers[at], attributes: [...buffers[at].attributes].filter((each) => reads.includes(each.shaderLocation)) }
	// (`first`: a kind whose record reaches past the 12th location puts the velocity's four where it reads nothing: a location is under 16)
	const next = first ?? 1 + kind.streams.length + 4 + copyFloats / 4
	if (layer === 'velocity')
		buffers.push({
			arrayStride: 64,
			stepMode: 'instance',
			attributes: Array.from({ length: 4 }, (_, row) => ({ shaderLocation: next + row, offset: row * 16, format: 'float32x4' as const }))
		})
	if (layer === 'outline') {
		const copies = buffers[buffers.length - 1]
		buffers[buffers.length - 1] = {
			...copies,
			arrayStride: copies.arrayStride + 16,
			attributes: [...copies.attributes, { shaderLocation: next, offset: copies.arrayStride, format: 'float32x4' }]
		}
	}
	return buffers
}

/**
 * How an outline is drawn (the client's `OutlineLook`, less its pulse, which is its `width` written each frame)
 *
 * @beta
 */
export interface OutlineLook {
	/** Pale gold, `[1, 0.85, 0.4]`, where left out */
	colour?: readonly [number, number, number]
	/** In pixels of the picture (2) */
	width?: number
	/** Seen whole behind what hides the thing; dimmed there where left out */
	through?: boolean
	/** A soft glow out from its silhouette, as far as `width` reaches, fading (Babylon's `HighlightLayer` with no inner glow), not a line */
	glow?: boolean
	/**
	 * Not a line round the thing but the thing itself where something hides it: its shape in the colour, thin within and
	 * strong at its rim, over what stands before it; nothing where it is seen. `width` is how strong, 0..1
	 */
	behind?: boolean
}

/**
 * A way of drawing an outline: written in place by who owns it, read each frame
 *
 * @beta
 */
export interface Outline {
	/** Its colour */
	colour: [number, number, number]
	/** In pixels of the picture: a pulse is this written each frame */
	width: number
	/** Seen whole behind what hides the thing; dimmed there where not */
	through: boolean
	/** A glow out from the silhouette, not a line (`OutlineLook.glow`) */
	glow: boolean
	/** The thing's shape where something hides it, nothing where it is seen (`OutlineLook.behind`); `width` is how strong, 0..1 */
	behind: boolean
	/** Given back: the copies still marked with it are no longer outlined */
	remove(): void
	/** @internal Its place among the styles, -1 once removed */
	readonly at: number
}

/**
 * The renderer's outlines: the ways of drawing them, and what the last frame drew
 *
 * @beta
 */
export interface Outlines {
	/** A way of drawing outlines, `OUTLINE_STYLES` of them at most at once */
	style(look?: OutlineLook): Outline
	/** How many copies the last frame drew into the mask */
	readonly drawn: number
}

/**
 * The glow, as a game sets it (the client's `WorldGlow.frame` works these out from its looks and the hour)
 *
 * @beta
 */
export interface GlowSettings {
	/** What the blurred glow is multiplied by when added (1) */
	intensity: number
	/** How wide the blur is, in taps at the glow's size (32, Babylon's `blurKernelSize`) */
	kernel: number
	/** At a quarter of the picture's pixels a side, at a half, or not drawn */
	quality: 'off' | 'low' | 'high'
	/** What stands before a thing that glows hides its glow: false, and a lamp shows through the wall before it */
	hidden: boolean
}

/** The least glow, times the intensity, that is drawn (the client's `GLOW_SEEN`) */
const GLOW_SEEN = 0.02
const GLOW_SIZES = { low: 0.25, high: 0.5 } as const

interface Made {
	draw: RenderDraw
	bindings: RenderBindingSet
}

/** @internal What a batch with a velocity keeps for it */
export interface Moving {
	/** Every copy's matrix as the frame before had it, in the batch's own order */
	previous: Float32Array
	/** How many of them were ever written */
	known: number
	/** Those of the copies the view keeps, in its order, beside the view's own (`shelves.ts`), and whose place that is */
	beside?: Beside
	place?: Stretch
	/** Touched since the last frame */
	moved: boolean
	made?: Made
}

/** @internal The copies of a batch that are outlined */
export interface Outlined {
	copies: number[]
	things: number[]
	styles: Outline[]
	where: Map<number, number>
	data: Float32Array
	buffer?: StorageBuffer
	room: number
	made?: Made
}

/** @internal A batch's glow */
export interface Glowing {
	colour: Float32Array
	uniform: ReturnType<typeof createUniformBuffer>
	strength: number
	made?: Made
}

/** @internal What the renderer asks of the layers */
export interface Layers {
	/** The three passes, to go into the frame's graph after the view's and before the picture's */
	readonly tasks: readonly RenderDrawTask[]
	readonly outlines: Outlines
	readonly glow: GlowSettings
	/** A batch that has a velocity: its matrices of the frame before kept from now on */
	move(state: BatchState): void
	outline(state: BatchState, copy: number, style: Outline | undefined, thing: number): void
	glowOf(state: BatchState, colour: readonly number[] | undefined): void
	/** A batch's draws in the layers freed: it is drawn with another material from now on (made again when next drawn), or let go of for good */
	forget(state: BatchState, whole: boolean): void
	/** Has the card make a material's pipelines of the layers ahead, off the frame (`Renderer.prepare`): the velocity's
	 * (unless it blends: none has one), the outline's and the glow's, where its kind draws into them; what was made
	 * before is not made again. A layer's pipeline made at its first draw is made on the GPU process's own thread, and the
	 * frame waits for it */
	prepare(material: Material): Promise<void>[]
	/** The picture's chain is another: the view's depth the velocity reads is that one's */
	chain(targets: LayerTargets): void
	/** The main view's frame, once its copies are kept: each layer's draws set, each pass on or off; what the chain reads of them */
	frame(viewProjection: Mat4, plain: Mat4, last: Mat4, targets: LayerTargets, width: number, height: number, fogHides: number): LayerFrame
	/** The fog of war's texture, which the glow of what stands on land never seen goes by: given once it is made, before anything glows */
	fogOfWar?: ComputeTextureResource
	dispose(): void
}

/** The layers whose pipelines `prepare` makes ahead, and the formats of what each draws into (`post/layers.ts` makes the
 * targets so: the velocity's two halves alone, the outline's mask and the glow's map each with a depth of its own) */
const PREPARED_LAYERS: readonly LayerName[] = ['velocity', 'outline', 'glow']
const LAYER_TARGETS: Record<LayerName, { format: GPUTextureFormat; dFormat?: GPUTextureFormat; depthCompare?: GPUCompareFunction; samples: number }> =
	{
		velocity: { format: VELOCITY_FORMAT, samples: 1 },
		outline: { format: MASK_FORMAT, dFormat: 'depth32float', depthCompare: 'less-equal', samples: 1 },
		glow: { format: GLOW_FORMAT, dFormat: 'depth32float', depthCompare: 'less-equal', samples: 1 }
	}

/** @internal The layers of a renderer, made with it */
export function createLayers(engine: EngineContext, depth: Texture2D): Layers {
	// ---- what the layers' draws read: the frame's cameras, and the view's depth (the chain's, pointed at the one there is)
	const data = new Float32Array(LAYER_FLOATS)
	const uniform = createUniformBuffer(engine, data)
	const depthNow = { ...depth }
	let depthResource: ComputeTextureResource | undefined
	const depthReady = createComputeTextureResource(engine, depthNow, { sampleType: 'depth' }).then((made) => (depthResource = made))

	const task = (name: string, clearColor: GPUColorDict): RenderDrawTask => {
		const made = createRenderDrawTask(engine, { name, target: engine.scRT, clear: true, clearColor })
		made.executionEnabled = false
		return made
	}
	const passes: Record<LayerName, RenderDrawTask> = {
		velocity: task('velocity', { r: NO_VELOCITY, g: NO_VELOCITY, b: 0, a: 0 }),
		outline: task('outline mask', { r: 0, g: 0, b: 0, a: 0 }),
		glow: task('glow', { r: 0, g: 0, b: 0, a: 1 })
	}
	const targets: Record<LayerName, RenderTarget | undefined> = { velocity: undefined, outline: undefined, glow: undefined }
	const aim = (layer: LayerName, target: RenderTarget | undefined): boolean => {
		if (!target) return false
		if (targets[layer] !== target) setRenderDrawTaskTarget(passes[layer], (targets[layer] = target))
		return true
	}

	// ---- the shaders, one a kind's variant and layer
	const group: Record<LayerName, readonly ComputeBindingDecl[]> = {
		velocity: [
			computeUniformBufferBinding('layer', { group: 0, binding: 0 }),
			computeTextureBinding('sceneDepth', { group: 0, binding: 1, sampleType: 'depth' })
		],
		outline: [computeUniformBufferBinding('layer', { group: 0, binding: 0 })],
		glow: [
			computeUniformBufferBinding('layer', { group: 0, binding: 0 }),
			computeUniformBufferBinding('glow', { group: 0, binding: 1 }),
			computeTextureBinding('fogOfWar', { group: 0, binding: 2 })
		]
	}
	const shaders = new Map<string, RenderShader | undefined>()
	/** The shaders whose pipelines were asked for ahead (`prepare`) */
	const prepared = new Set<RenderShader>()
	const shaderOf = (layer: LayerName, material: Material): RenderShader | undefined => {
		const { kind, flags, backFaceCulling } = material
		const key = `${kind.name} ${flags} ${layer} ${backFaceCulling} ${material.bindings.length}`
		if (shaders.has(key)) return shaders.get(key)
		const given = kind.layer?.(flags, layer)
		const source = typeof given === 'string' ? given : given?.source
		const shader =
			source === undefined
				? undefined
				: createRenderShader(engine, {
						name: key,
						renderSource: source,
						bindings: [...group[layer], ...material.bindings],
						vertexBuffers: layerVertexBuffers(
							layer,
							kind,
							flags,
							typeof given === 'object' ? given.reads : undefined,
							typeof given === 'object' ? given.at : undefined
						),
						// (the mask and the glow take both faces: a thing's whole shape, whichever way its faces are wound)
						primitive: { topology: 'triangle-list', frontFace: 'ccw', cullMode: backFaceCulling && layer === 'velocity' ? 'back' : 'none' },
						depth: { depthWriteEnabled: true, depthCompare: 'less-equal' }
					})
		shaders.set(key, shader)
		return shader
	}
	/** A batch's draw in a layer, reading `copies` (and `more`, after it) as its copies: nothing where its kind has no shader for the layer */
	const make = (
		layer: LayerName,
		state: BatchState,
		resources: Record<string, unknown>,
		copies: StorageBuffer,
		first: number,
		more?: StorageBuffer
	): Made | undefined => {
		const shader = shaderOf(layer, state.material)
		if (!shader) return undefined
		const of = state.geometry
		const bindings = createRenderBindingSet(shader, { layer: uniform, ...resources, ...state.material.resources })
		const draw = createRenderDraw(shader, bindings, {
			vertexCount: of.indexCount,
			instanceCount: 0,
			vertexBuffers: [of.positions, ...state.streams, copies, ...(more ? [more] : [])],
			indexBuffer: of.indices,
			indexFormat: 'uint32'
		})
		draw.enabled = false
		drawFrom(draw, first)
		addRenderDraw(passes[layer], draw)
		return { draw, bindings }
	}
	const unmake = (layer: LayerName, made: Made | undefined): undefined => {
		if (!made) return undefined
		made.draw.enabled = false
		removeRenderDraw(passes[layer], made.draw)
		disposeRenderBindingSet(made.bindings)
		return undefined
	}
	/** A draw of as many copies as the view keeps of the batch, of the indices it draws */
	const count = (state: BatchState, draw: RenderDraw, copies: number): void => {
		const indices = state.rangeCount < 0 ? state.geometry.indexCount : state.rangeCount
		setRenderDrawCount(draw, indices, copies)
		;(draw as unknown as { _firstVertex: number })._firstVertex = state.rangeCount < 0 ? 0 : state.rangeFirst
		draw.enabled = copies > 0
	}

	// ---- what hides the glow: the view's depth, the first draw of the glow's pass, one for each of the glow's sizes
	const hides = Object.values(GLOW_SIZES).map((ratio) => {
		const shader = createRenderShader(engine, {
			name: `glow depth ${ratio}`,
			renderSource: glowDepth(1 / ratio),
			bindings: [computeTextureBinding('sceneDepth', { group: 0, binding: 0, sampleType: 'depth' })],
			primitive: { topology: 'triangle-list' },
			depth: { depthWriteEnabled: true, depthCompare: 'always' }
		})
		return { ratio, shader, draw: undefined as RenderDraw | undefined }
	})
	void depthReady.then((sceneDepth) => {
		for (const each of hides) {
			each.draw = createRenderDraw(each.shader, createRenderBindingSet(each.shader, { sceneDepth }), { vertexCount: 3 })
			each.draw.enabled = false
			addRenderDraw(passes.glow, each.draw)
		}
	})

	// ---- the batches in each layer
	const moving = new Set<BatchState>()
	const outlined = new Set<BatchState>()
	const glowing = new Set<BatchState>()
	const styles: (Outline | undefined)[] = Array.from({ length: OUTLINE_STYLES }, () => undefined)
	const styleData = new Float32Array(4 + OUTLINE_STYLES * 8)
	let drawn = 0
	const glow: GlowSettings = { intensity: 1, kernel: 32, quality: 'high', hidden: false }
	const frameOut: LayerFrame = { velocity: false, outlines: undefined, glow: undefined }
	const glowOut = { strength: 1, kernel: 16 }

	const outlines: Outlines = {
		style(look = {}) {
			const at = styles.indexOf(undefined)
			if (at < 0) throw new Error(`No more than ${OUTLINE_STYLES} styles of outline at once`)
			const colour = look.colour ?? [1, 0.85, 0.4]
			const made = {
				colour: [colour[0], colour[1], colour[2]] as [number, number, number],
				width: look.width ?? 2,
				through: look.through ?? false,
				glow: look.glow ?? false,
				behind: look.behind ?? false,
				at,
				remove() {
					if (made.at < 0) return
					styles[made.at] = undefined
					made.at = -1
				}
			}
			styles[at] = made
			return made
		},
		get drawn() {
			return drawn
		}
	}

	const frame: Layers['frame'] = (viewProjection, plain, last, chain, width, height, fogHides) => {
		// ---- the velocity: the batches touched since the last frame, each copy the view keeps with its matrix of then
		let any = false
		const velocityTarget = moving.size && depthResource ? chain.velocity() : undefined
		for (const state of moving) {
			const m = state.velocity!
			const own = state.kept[0]
			const { matrices } = state
			// (a copy that was not there a frame ago was where it is)
			if (state.count > m.known) {
				m.previous.set(matrices.subarray(m.known * 16, state.count * 16), m.known * 16)
				m.known = state.count
			}
			let copies = 0
			if (m.moved && velocityTarget && own?.count && !state.parts) {
				if (m.place !== own.place) {
					m.place = own.place
					m.beside = own.place.beside()
				}
				const beside = m.beside!
				m.made ??= make('velocity', state, { sceneDepth: depthResource }, own.place.buffer, own.place.first, beside.buffer)
				if (m.made) {
					copies = own.count
					const { previous } = m
					const { data: prev } = beside
					const { source } = own
					// (what stands and only plays its clip was where it was a frame ago as well: on the card already)
					let low = 0
					let high = 0
					for (let slot = 0; slot < copies; slot++) {
						const from = (state.box ? slot : source[slot]) * 16
						const to = slot * 16
						for (let k = 0; k < 16; k++) {
							if (prev[to + k] === previous[from + k]) continue
							prev[to + k] = previous[from + k]
							if (!high) low = to
							high = to + 16
						}
					}
					beside.touch(low, high)
					count(state, m.made.draw, copies)
					any = true
				}
			}
			if (!copies && m.made) m.made.draw.enabled = false
			if (m.moved) {
				m.previous.set(matrices.subarray(0, state.count * 16))
				m.moved = false
			}
		}
		passes.velocity.executionEnabled = any && aim('velocity', velocityTarget)
		frameOut.velocity = passes.velocity.executionEnabled

		// ---- the outlines: the marked copies as they are now, with their marks
		any = false
		drawn = 0
		const maskTarget = outlined.size ? chain.mask() : undefined
		// (whether a style drawn reaches out of its things: a line, a glow. The shapes of what is hidden do not)
		let reaches = false
		for (const state of outlined) {
			const o = state.outlined!
			const own = state.kept[0]
			let copies = 0
			if (maskTarget && own && o.copies.length && !state.parts) {
				const stride = state.stride + 4
				if (o.room < o.copies.length || !o.buffer) {
					// (room for the copies marked and as many again, in a buffer of its own: its draw is made on it)
					o.made = unmake('outline', o.made)
					if (o.buffer) freeVertices(engine, o.buffer)
					o.room = Math.max(8, o.copies.length * 2)
					o.data = new Float32Array(o.room * stride)
					o.buffer = createStorageBuffer(engine, o.data, { vertex: true })
				}
				o.made ??= make('outline', state, {}, o.buffer, 0)
				if (o.made) {
					const { matrices, extra } = state
					const more = state.stride - 16
					for (let k = 0; k < o.copies.length; k++) {
						const i = o.copies[k]
						const style = o.styles[k]
						if (i >= state.count || style.at < 0) continue
						if (!style.behind && style.width > 0) reaches = true
						const to = copies * stride
						for (let f = 0; f < 16; f++) o.data[to + f] = matrices[i * 16 + f]
						if (extra) for (let f = 0; f < more; f++) o.data[to + 16 + f] = extra[i * more + f]
						o.data[to + state.stride] = (1 + (o.things[k] % 255)) / 255
						o.data[to + state.stride + 1] = (style.at + 1) / 255
						copies++
					}
					if (copies) updateStorageBuffer(engine, o.buffer, o.data.subarray(0, copies * stride))
					count(state, o.made.draw, copies)
					drawn += copies
					if (copies) any = true
				}
			}
			if (!copies && o.made) o.made.draw.enabled = false
		}
		passes.outline.executionEnabled = any && aim('outline', maskTarget)
		if (passes.outline.executionEnabled) {
			let most = 0
			for (let at = 0; at < OUTLINE_STYLES; at++) {
				const style = styles[at]
				if (!style) continue
				most = at + 1
				styleData.set(
					[style.colour[0], style.colour[1], style.colour[2], style.width, style.through ? 1 : 0, style.glow ? 1 : 0, style.behind ? 1 : 0, 0],
					4 + at * 8
				)
			}
			styleData[0] = most
			styleData[1] = reaches ? 1 : 0
			frameOut.outlines = styleData
		} else frameOut.outlines = undefined

		// ---- the glow: what glows and is in the view, the copies the view keeps
		any = false
		let strongest = 0
		const ratio = glow.quality === 'off' ? 0 : GLOW_SIZES[glow.quality]
		// (not before the view's depth is there to be read: what lays it down is the first of the pass's draws)
		const glowTarget = glowing.size && ratio && depthResource ? chain.glow(ratio) : undefined
		for (const state of glowing) {
			const g = state.glowing!
			const own = state.kept[0]
			const copies = glowTarget && own ? own.count : 0
			if (copies && own) {
				g.made ??= make('glow', state, { glow: g.uniform, fogOfWar: layers.fogOfWar }, own.place.buffer, own.place.first)
				if (g.made) {
					if (own.runs) {
						// (a batch in parts: the runs the view keeps, recorded as the view's draw records them)
						setRenderDrawCount(g.made.draw, 0, 1)
						;(g.made.draw as unknown as { _record: unknown })._record = own.record
						g.made.draw.enabled = own.runCount > 0
					} else count(state, g.made.draw, copies)
					strongest = Math.max(strongest, g.strength)
					continue
				}
			}
			if (g.made) g.made.draw.enabled = false
		}
		any = strongest * glow.intensity >= GLOW_SEEN
		passes.glow.executionEnabled = any && aim('glow', glowTarget)
		for (const each of hides) if (each.draw) each.draw.enabled = glow.hidden && each.ratio === ratio
		if (passes.glow.executionEnabled) {
			glowOut.strength = glow.intensity
			// (Babylon's glow layer blurs with half the kernel it is given, at both its sizes)
			glowOut.kernel = Math.max(1, glow.kernel / 2)
			frameOut.glow = glowOut
		} else frameOut.glow = undefined

		if (frameOut.velocity || frameOut.outlines || frameOut.glow) {
			data.set(viewProjection, 0)
			data.set(plain, 16)
			data.set(last, 32)
			data.set([width, height, 1 / width, 1 / height, fogHides], 48)
			updateUniformBuffer(engine, uniform, data)
		}
		return frameOut
	}

	const layers: Layers = {
		tasks: [passes.velocity, passes.outline, passes.glow],
		outlines,
		glow,
		move(state) {
			const capacity = Math.floor(state.matrices.length / 16)
			const previous = new Float32Array(capacity * 16)
			previous.set(state.matrices.subarray(0, state.count * 16))
			state.velocity = { previous, known: state.count, moved: false }
			moving.add(state)
		},
		outline(state, copy, style, thing) {
			let o = state.outlined
			const at = o?.where.get(copy)
			if (!style || style.at < 0) {
				if (!o || at === undefined) return
				// (the last one into its place)
				const end = o.copies.length - 1
				o.copies[at] = o.copies[end]
				o.things[at] = o.things[end]
				o.styles[at] = o.styles[end]
				o.where.set(o.copies[at], at)
				o.where.delete(copy)
				o.copies.length = o.things.length = o.styles.length = end
				if (!end) {
					// (its draw would go on as it last was: nothing goes over a batch with no copy marked)
					if (o.made) o.made.draw.enabled = false
					outlined.delete(state)
				}
				return
			}
			if (!o) o = state.outlined = { copies: [], things: [], styles: [], where: new Map(), data: new Float32Array(0), room: 0 }
			const to = at ?? o.copies.length
			o.copies[to] = copy
			o.things[to] = thing
			o.styles[to] = style
			o.where.set(copy, to)
			outlined.add(state)
		},
		glowOf(state, colour) {
			let g = state.glowing
			const strength = colour ? Math.max(colour[0], colour[1], colour[2]) : 0
			if (!colour || strength <= 0) {
				if (g?.made) g.made.draw.enabled = false
				glowing.delete(state)
				return
			}
			if (!g) {
				const floats = new Float32Array(4)
				g = state.glowing = { colour: floats, uniform: createUniformBuffer(engine, floats), strength: 0 }
			}
			// (as the floats it is kept in: a colour of 0.1 is never the 0.1 it was given as, and would be sent every frame)
			const { colour: kept } = g
			const alpha = colour[3] ?? 1
			if (
				kept[0] !== Math.fround(colour[0]) ||
				kept[1] !== Math.fround(colour[1]) ||
				kept[2] !== Math.fround(colour[2]) ||
				kept[3] !== Math.fround(alpha)
			) {
				kept.set([colour[0], colour[1], colour[2], alpha])
				updateUniformBuffer(engine, g.uniform, g.colour)
			}
			g.strength = strength
			glowing.add(state)
		},
		forget(state, whole) {
			const { velocity: m, outlined: o, glowing: g } = state
			if (m) m.made = unmake('velocity', m.made)
			if (o) o.made = unmake('outline', o.made)
			if (g) g.made = unmake('glow', g.made)
			if (!whole) return
			moving.delete(state)
			outlined.delete(state)
			glowing.delete(state)
			if (o?.buffer) freeVertices(engine, o.buffer)
			if (g) disposeUniformBuffer(g.uniform)
			state.velocity = state.outlined = state.glowing = undefined
		},
		chain(next) {
			void depthReady.then((resource) => {
				Object.assign(depthNow, next.depth)
				invalidateComputeTextureResource(resource)
			})
			targets.velocity = targets.outline = targets.glow = undefined
			// (each pass pointed away from the old chain's targets, which are freed next: a task of the graph keeps its
			// target, and the graph is built again, every task in it whether it runs or not, whenever the canvas changes
			// size; a freed target there is Lite's error 1021, `checkTargetOwnership`)
			for (const each of Object.values(passes)) {
				each.executionEnabled = false
				setRenderDrawTaskTarget(each, engine.scRT)
			}
		},
		prepare(material) {
			const asked: Promise<void>[] = []
			for (const layer of PREPARED_LAYERS) {
				if (layer === 'velocity' && material.blend) continue
				const shader = shaderOf(layer, material)
				if (!shader || prepared.has(shader)) continue
				prepared.add(shader)
				// (a pipeline is made for its target's formats alone: one that stands for the layer's target, which is made
				// as it is first drawn into, a few frames after it is first asked for)
				asked.push(prepareRenderShader(shader, { _descriptor: LAYER_TARGETS[layer] } as unknown as RenderTarget).catch(() => undefined))
			}
			return asked
		},
		frame,
		dispose() {
			for (const each of Object.values(passes)) each.dispose()
			disposeUniformBuffer(uniform)
		}
	}
	return layers
}
