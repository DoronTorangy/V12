/**
 * A stream: many copies of a few vertices with no geometry, each copy a record of the caller's own layout (a
 * particle, a ribbon's segment), drawn over the view by one direct instanced draw whose count the caller says each
 * frame. Nothing of it is culled, nothing casts; it is placed among the blended by its order.
 *
 * The caller owns the bytes (`data`), writes the copies it has this frame from the start and calls `send(count)`:
 * one write of that many records to the card, one draw of `vertices` by `count` in each view it is drawn in.
 *
 * Its views (`views`): the main view's where left out; any side views (views.ts: lines on a model's stage, handles
 * in a panel's look at the map), each with a draw of its own among that view's blended, reading the same copies
 * through that view's frame (its camera, its sun). A side view let go of takes its draw with it.
 */
import {
	type ComputeBindingDecl,
	createRenderBindingSet,
	createRenderDraw,
	createRenderShader,
	createStorageBuffer,
	disposeRenderBindingSet,
	type EngineContext,
	type RenderDraw,
	type RenderShader,
	setRenderDrawCount
} from '@babylonjs/lite'
import { freeVertices } from './copies'
import { deviceOf } from './textures'
import type { SideView } from './views'

/**
 * How a blended draw is laid over what is behind it
 *
 * @beta
 */
export type BlendMode = 'alpha' | 'premultiplied' | 'add' | 'multiply' | 'untoned'

/**
 * The card's state for a way of blending, as Babylon's engine had them: `alpha` (ALPHA_COMBINE), `add` (ALPHA_ADD:
 * the source times its alpha, added), `multiply` (ALPHA_MULTIPLY), and `premultiplied`, which serves the first two
 * from one shader: a fragment that writes `rgb * a` with `a` is laid over, with 0 it is added. `untoned`: laid over as
 * `premultiplied` is, and the main view's alpha left the share of the pixel that is not its (`a` times less): the
 * finish tone maps that share alone and leaves the rest as drawn (the words in the world: `post/shaders.ts` `finish`).
 * For the main view alone, whose alpha is otherwise 1 throughout
 *
 * @beta
 */
export const blendState = (mode: BlendMode): GPUBlendState =>
	mode === 'premultiplied'
		? { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } }
		: mode === 'untoned'
			? { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one-minus-src-alpha' } }
		: mode === 'add'
			? { color: { srcFactor: 'src-alpha', dstFactor: 'one' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }
			: mode === 'multiply'
				? { color: { srcFactor: 'dst', dstFactor: 'zero' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } }
				: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } }

/**
 * How a stream is made (`Renderer.stream`): its WGSL, its bindings, its record's layout, how many and how it blends
 *
 * @beta
 */
export interface StreamOptions {
	/** What it is called, in its shader's and buffer's labels */
	name: string
	/** The WGSL of its draw, beginning with `FRAME`: `vertexMain` (the vertex's index and a copy's record), `fragmentMain` */
	source: string
	/** Its own group of bindings (group 1) and what each is bound to, by name */
	bindings: readonly ComputeBindingDecl[]
	/** What each of its bindings is bound to, by name */
	resources: Record<string, unknown>
	/** A copy's record: its attributes and how many bytes it takes (a multiple of 4) */
	attributes: readonly GPUVertexAttribute[]
	/** How many bytes a copy's record takes, a multiple of 4 */
	stride: number
	/** Vertices drawn a copy (a quad as two triangles: 6) */
	vertices: number
	/** The most copies it holds */
	capacity: number
	/** How it is laid over what is behind it */
	blend: BlendMode
	/** `always` for what shows through everything (a mark over the world); hidden by what is nearer when left out */
	depthCompare?: 'less-equal' | 'always'
	/** Its place among the blended, lowest first */
	order: number
	/** The views it is drawn in: `main` for the main view, side views by themselves. The main view alone where left out */
	views?: readonly ('main' | SideView)[]
}

/**
 * Many copies of a few vertices with no geometry, each a record of the caller's own, drawn by one instanced draw
 *
 * @beta
 */
export interface Stream {
	/** The copies' records, written from the start by who owns the stream */
	readonly data: ArrayBuffer
	/** The most copies it holds */
	readonly capacity: number
	/** How many copies the last `send` drew */
	readonly count: number
	/** Sends the first `count` records and has the draw draw that many (none: no draw at all) */
	send(count: number): void
	/** Takes its draws out of every view and frees its buffer */
	dispose(): void
}

/** A view as a stream is drawn in it: the frame's group as it binds it, and its blended draws' list */
export interface StreamPlace {
	frameResources(): Record<string, unknown>
	/** Puts a draw among the blended at its order; takes it out again */
	add(draw: RenderDraw, order: number): void
	remove(draw: RenderDraw): void
	/** Calls `gone` when the view is let go of (a side view); what it gives back stops that */
	closing?(gone: () => void): () => void
}

/** What the renderer gives a stream of its own: the frame's group, and each view's place */
export interface StreamHost {
	engine: EngineContext
	frameBindings: readonly ComputeBindingDecl[]
	place(view: 'main' | SideView): StreamPlace
	/** Has the card make the stream's pipeline for the main view ahead, off the frame */
	prepare?(shader: RenderShader): void
}

export function createStream(host: StreamHost, given: StreamOptions): Stream {
	const { engine } = host
	const shader = createRenderShader(engine, {
		name: given.name,
		renderSource: given.source,
		bindings: [...host.frameBindings, ...given.bindings],
		vertexBuffers: [{ arrayStride: given.stride, stepMode: 'instance', attributes: [...given.attributes] }],
		primitive: { topology: 'triangle-list', cullMode: 'none' },
		target: { blend: blendState(given.blend) },
		depth: { depthWriteEnabled: false, depthCompare: given.depthCompare ?? 'less-equal' }
	})
	if ((given.views ?? ['main']).includes('main')) host.prepare?.(shader)
	const data = new ArrayBuffer(given.capacity * given.stride)
	// (written on the device itself: Lite's own write keeps a second copy of the bytes and wants a view made a frame)
	const buffer = createStorageBuffer(engine, given.capacity * given.stride, { vertex: true })
	const card = (buffer as unknown as { _buffer: GPUBuffer })._buffer
	const queue = deviceOf(engine).queue
	/** A draw in each view, over the same copies */
	const drawn = new Set<{ draw: RenderDraw; free(): void }>()
	for (const view of new Set(given.views ?? ['main'])) {
		const place = host.place(view)
		const bindings = createRenderBindingSet(shader, { ...place.frameResources(), ...given.resources })
		const draw = createRenderDraw(shader, bindings, { vertexCount: given.vertices, instanceCount: 0, vertexBuffers: [buffer] })
		draw.enabled = false
		place.add(draw, given.order)
		let unwatch: (() => void) | undefined
		const each = {
			draw,
			free() {
				drawn.delete(each)
				draw.enabled = false
				place.remove(draw)
				disposeRenderBindingSet(bindings)
				unwatch?.()
			}
		}
		// (the view let go of first: its tasks are gone, the draw with them)
		unwatch = place.closing?.(() => each.free())
		drawn.add(each)
	}
	const stream = {
		data,
		capacity: given.capacity,
		count: 0,
		send(count: number) {
			const now = Math.min(count, given.capacity)
			if (now) queue.writeBuffer(card, 0, data, 0, now * given.stride)
			for (const { draw } of drawn) {
				if (now !== stream.count) setRenderDrawCount(draw, given.vertices, now)
				draw.enabled = now > 0
			}
			stream.count = now
		},
		dispose() {
			for (const each of [...drawn]) each.free()
			freeVertices(engine, buffer)
		}
	}
	return stream
}
