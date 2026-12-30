/**
 * Side views: more than one view of things. A portrait on its stage, a model turning in a small box, the world again
 * from another camera (an editor's top view, a cut's old shot still running), the main view once more at four times
 * its pixels for a picture to keep.
 *
 * A side view has its own camera, its own target and the frame's uniforms as it sees them, and a run of slots in
 * every batch it draws (`View`, `Pass` in renderer.ts): its copies are culled for its camera into buffers of its own,
 * as the main view's and each cascade's are. What it draws is one of two things:
 *
 * - `own`: batches made for it (`BatchOptions.view`), lit by its own sun and sky and by none of the world's terms (no
 *   fog of war, haze, clouds, mist or lamps). A batch belongs to one view: the main one, or the side view it was made for.
 * - `world`: every batch of the main view again, under the world's sun, sky and terms. Not a batch at a time: the
 *   two that need it (the cut, the editor) want all of the world, and a list of views a batch would cost every batch
 *   a walk of it each frame. A batch gets its slots in such a view the first time the view is drawn after the batch
 *   is made, and loses them with the view.
 *
 * A side view is drawn when `render` is called, or with every frame while `live`; one that is not drawn costs a frame
 * nothing: its batches are not culled, its tasks are in no graph. Its passes are Lite's tasks, run by the view itself
 * into the frame's encoder where a frame is being recorded (before the main view's passes, in the same submission)
 * and into one of its own where none is (a thumbnail taken while the page is in the background, where no frame comes).
 *
 * Its picture reaches who wants it three ways: as a `Picture` a material or a pass binds; as pixels read back
 * (`read`: a copy into a buffer kept by the view, mapped when the card is done; never waited for in place); and on a
 * canvas of the page (`canvas`: the canvas's own WebGPU context on the renderer's device, the picture copied onto
 * its texture in the same encoder, no pixel through the page's memory). Lite's `createSurface` gives a canvas on the
 * same device too, but takes the canvas's texture every frame for every surface, drawn into or not: a view drawn once
 * would show its picture for one frame and nothing after, and each idle one would cost a texture a frame.
 *
 * Shadows: none (the portraits and the previews have none), or one map of the view's own, made and kept as a
 * cascade of the main view's is (`shadows`). A view from the main view's own camera (a capture) reads the main
 * view's cascades and lamps as its last frame left them.
 *
 * A view of the world from another camera has the lamps binned for it (lamps.ts: a bin a camera). A view with the
 * picture's passes has the targets of the stages that are on and no other (picture.ts).
 *
 * A stream (streams.ts) is drawn in the views it names (`StreamOptions.views`), a draw of its own in each among the
 * view's blended, over the same copies; a view let go of takes the stream's draw in it with it.
 * TODO(layers): the outlines and the glow are the main view's (layers.ts): a capture shows neither.
 */
import {
	createComputeTextureResource,
	createRenderTargetTexture,
	disposeRenderTargetTexture,
	type RenderDrawTask,
	setRenderDrawTaskTarget,
	type Task
} from '@babylonjs/lite'
import { createPicture, type PictureChain, type PictureSettings } from './picture'
import type { CameraState, FrameStats, Picture, SkyState, SunState, View, ViewChain, ViewHost } from './renderer'
import { deviceOf } from './textures'

/**
 * How a side view is made (`Renderer.view`): what it shows, its size, its camera, its shadows and passes
 *
 * @beta
 */
export interface ViewOptions {
	/** What it is called, in its targets' and tasks' labels */
	name?: string
	/** `own` (the default): batches made for it, under its own sun and sky. `world`: the main view's batches again
	 * from its camera, under the world's lights and terms */
	shows?: 'own' | 'world'
	/** Its size in pixels: the canvas's own where one is given and these are not (256 else) */
	width?: number
	/** Its height in pixels: the canvas's own where one is given and this is not (256 else) */
	height?: number
	/** A canvas of the page its picture is put on each time it is drawn */
	canvas?: HTMLCanvasElement | OffscreenCanvas
	/** Its camera at first, over the renderer's defaults: written in place after (`SideView.camera`) */
	camera?: Partial<CameraState>
	/** What it is cleared to, r, g, b and a (0: see-through around what is drawn). Black and see-through where left out */
	clear?: readonly number[]
	/** Drawn with every frame of the renderer; when `render` is called else */
	live?: boolean
	/** The sun's shadows in it: one map of its own, `size` texels a side (1024). None where left out */
	shadows?: false | { size?: number }
	/** The passes after its own, with these settings (read each time it is drawn). None where left out: its colours
	 * as its materials give them */
	post?: PictureSettings
}

/**
 * Another view of things than the main one: its own camera, lights, batches and target, drawn when asked or with
 * every frame
 *
 * @beta
 */
export interface SideView {
	/** What it is called */
	readonly name: string
	/** Its camera, written in place */
	readonly camera: CameraState
	/** Its own; the world's where it shows the world */
	readonly sun: SunState
	/** Its own sky's light; the world's where it shows the world */
	readonly sky: SkyState
	/** Its width in pixels */
	readonly width: number
	/** Its height in pixels */
	readonly height: number
	/** Drawn with every frame of the renderer */
	live: boolean
	/** What it last drew, for a material's or a pass's bindings. Another one after `resize` */
	readonly picture: Picture
	/** Draws it once, now: its batches culled for its camera, its passes recorded and sent (with the frame, inside one) */
	render(): void
	/** The pixels of what it last drew: four bytes each (r, g, b, a as the target holds them), the top row first.
	 * Into `into` where given (its width by its height by 4 bytes) */
	read(into?: Uint8ClampedArray): Promise<Uint8ClampedArray>
	/** Its targets made again at another size (its canvas's with them) */
	resize(width: number, height: number): Promise<void>
	/** What its last frame drew */
	readonly stats: FrameStats
	/** Its batches taken apart (the main view's keep theirs), its targets and buffers freed */
	dispose(): void
	/** The view as the renderer keeps it: its slots, passes and uniforms @internal */
	readonly core: View
}

/**
 * How the main view is captured (`Renderer.capture`)
 *
 * @beta
 */
export interface CaptureOptions {
	/** Times the canvas's pixels (1, 2, 4): never past what the card draws into at once */
	scale?: number
}

/**
 * A picture read back from the card: its pixels and its size
 *
 * @beta
 */
export interface Capture {
	/** Four bytes a pixel, the top row first */
	pixels: Uint8ClampedArray
	/** Its width in pixels */
	width: number
	/** Its height in pixels */
	height: number
}

/** `GPUTextureUsage`'s, `GPUBufferUsage`'s and `GPUMapMode`'s flags by their numbers (textures.ts says why) */
const TEXTURE_COPY_DST = 0x02
const RENDER_ATTACHMENT = 0x10
const BUFFER_MAP_READ = 0x01
const BUFFER_COPY_DST = 0x08
const MAP_READ = 1

const NO_JITTER = [0, 0] as const

/**
 * How big a picture at a scale is: the canvas's pixels times it, no wider or taller than `most` (the client's `viewCaptureSize`)
 *
 * @beta
 */
export function captureSize(width: number, height: number, scale: number, most: number): { width: number; height: number } {
	const fit = Math.min(scale, most / Math.max(width, 1), most / Math.max(height, 1))
	return { width: Math.max(1, Math.round(width * fit)), height: Math.max(1, Math.round(height * fit)) }
}

/**
 * The bytes a row takes in a buffer a texture is copied into: a multiple of 256
 *
 * @beta
 */
export const paddedRow = (width: number): number => Math.ceil((width * 4) / 256) * 256

/**
 * The rows of a copy (`row` bytes each, the pixels first) as pixels one after the other, red first (`swap`: the copy's are blue first)
 *
 * @beta
 */
export function unpackRows(copy: Uint8Array, width: number, height: number, row: number, swap: boolean, into: Uint8ClampedArray): Uint8ClampedArray {
	const across = width * 4
	for (let y = 0; y < height; y++) into.set(copy.subarray(y * row, y * row + across), y * across)
	if (swap)
		for (let i = 0; i < across * height; i += 4) {
			const blue = into[i]
			into[i] = into[i + 2]
			into[i + 2] = blue
		}
	return into
}

/** What a side view draws into at a size: its target, the chain after it where it has one, its picture */
interface Made {
	target: ReturnType<typeof createRenderTargetTexture>
	chain?: PictureChain
	picture: Picture
	/** Buffers a read copies into, kept between reads */
	staging: GPUBuffer[]
	dispose(): void
}

/** @internal A side view of the renderer's (`renderer.view`). `twin`: the main view's own camera, cascades and lamps (a capture) */
export async function createSideView(host: ViewHost, given: ViewOptions = {}, twin = false): Promise<SideView> {
	const { engine } = host
	const device = deviceOf(engine)
	const name = given.name ?? 'side view'
	const canvas = given.canvas
	const size = {
		width: Math.max(1, Math.floor(given.width ?? canvas?.width ?? 256)),
		height: Math.max(1, Math.floor(given.height ?? canvas?.height ?? 256))
	}
	// (a canvas's texture is the card's own kind, which the picture is then copied onto as it is)
	const format: GPUTextureFormat = canvas ? navigator.gpu.getPreferredCanvasFormat() : 'rgba8unorm'
	const context = canvas ? (canvas.getContext('webgpu') as GPUCanvasContext | null) : undefined
	if (canvas && !context) throw new Error(`The canvas of the view "${name}" has another kind of context`)
	const fit = (): void => {
		if (!canvas || !context) return
		if (canvas.width !== size.width) canvas.width = size.width
		if (canvas.height !== size.height) canvas.height = size.height
		context.configure({ device, format, alphaMode: 'premultiplied', usage: RENDER_ATTACHMENT | TEXTURE_COPY_DST })
	}
	fit()

	const make = async (): Promise<Made> => {
		// with the picture's passes: the chain's own target for the view's, and one the last of them draws onto;
		// without: one target, colour and depth, the view's passes draw into as they are
		const target = given.post
			? createRenderTargetTexture(engine, { lbl: name, format, samples: 1, size: { ...size } })
			: createRenderTargetTexture(engine, {
					lbl: name,
					format,
					dFormat: 'depth32float',
					depthClearValue: 1,
					depthCompare: 'less-equal',
					samples: 1,
					size: { ...size }
				})
		// (cleared see-through, its alpha kept through the passes: what is drawn stands on nothing)
		const chain = given.post ? await createPicture(engine, size, given.post, target.rt, 1, (given.clear ? (given.clear[3] ?? 1) : 0) < 1) : undefined
		// (its target is the view's: freed with it, not by its picture)
		const picture = {
			resource: await createComputeTextureResource(engine, target.texture),
			view: target.texture.view,
			sampler: host.pictureSampler,
			dispose() {}
		}
		const staging: GPUBuffer[] = []
		return {
			target,
			chain,
			picture,
			staging,
			dispose() {
				chain?.dispose()
				disposeRenderTargetTexture(target)
				for (const each of staging) each.destroy()
				staging.length = 0
			}
		}
	}
	let made = await make()
	// (the chain is made again at another size: what the view's frame asks of it goes to the one there is)
	const chain: ViewChain = {
		get processed() {
			return made.chain?.processed ?? false
		},
		jitter: (count) => made.chain?.jitter(count) ?? NO_JITTER,
		frame: (count, view) => made.chain?.frame(count, view)
	}
	const main = host.main
	const clear = given.clear ?? [0, 0, 0, 0]
	const core = host.open({
		name,
		world: twin || given.shows === 'world',
		twin,
		camera: twin ? main.camera : { position: [0, 2, -6], target: [0, 0, 0], fov: 0.8, near: 0.1, far: 500, ...given.camera },
		size,
		target: made.chain?.target ?? made.target.rt,
		clear: { r: clear[0] ?? 0, g: clear[1] ?? 0, b: clear[2] ?? 0, a: clear[3] ?? 1 },
		shadowSize: twin || !given.shadows ? 0 : (given.shadows.size ?? 1024),
		chain
	})
	await (core as { ready?: Promise<void> }).ready
	const own: RenderDrawTask[] = []
	for (let at = 0; at < core.cascadeTasks.length; at++) own.push(core.stillTasks[at], core.cascadeTasks[at])
	own.push(core.viewTask, core.blendTask)

	let disposed = false
	let stopLive: (() => void) | undefined
	const inner = engine as unknown as { _currentEncoder?: GPUCommandEncoder }
	const run = (tasks: readonly Task[]): void => {
		for (const task of tasks) if (task.executionEnabled !== false) task.execute?.()
	}
	const render = (): void => {
		if (disposed) return
		host.show(core)
		// into the frame's encoder inside a frame (Lite's own, which its tasks record into), into one of the view's else
		const within = inner._currentEncoder
		const encoder = within ?? device.createCommandEncoder({ label: name })
		inner._currentEncoder = encoder
		try {
			run(own)
			if (made.chain) run(made.chain.tasks)
			if (context)
				encoder.copyTextureToTexture({ texture: made.target.texture.texture }, { texture: context.getCurrentTexture() }, [size.width, size.height])
		} finally {
			if (!within) {
				inner._currentEncoder = undefined
				device.queue.submit([encoder.finish()])
			}
		}
	}
	const read = async (into?: Uint8ClampedArray): Promise<Uint8ClampedArray> => {
		if (disposed) throw new Error(`The view "${name}" was let go of`)
		const { width, height } = size
		const from = made
		const row = paddedRow(width)
		const buffer = from.staging.pop() ?? device.createBuffer({ label: `${name}, read`, size: row * height, usage: BUFFER_MAP_READ | BUFFER_COPY_DST })
		// after what drew it: in the frame's encoder inside a frame (mapped once the frame is sent), in one of its own else
		const within = inner._currentEncoder
		const encoder = within ?? device.createCommandEncoder({ label: `${name}, read` })
		encoder.copyTextureToBuffer({ texture: from.target.texture.texture }, { buffer, bytesPerRow: row, rowsPerImage: height }, [width, height])
		if (within) await Promise.resolve()
		else device.queue.submit([encoder.finish()])
		await buffer.mapAsync(MAP_READ)
		const pixels = unpackRows(
			new Uint8Array(buffer.getMappedRange()),
			width,
			height,
			row,
			format.startsWith('bgra'),
			into ?? new Uint8ClampedArray(width * height * 4)
		)
		buffer.unmap()
		if (from === made && !disposed) from.staging.push(buffer)
		else buffer.destroy()
		return pixels
	}

	const view: SideView = {
		name,
		camera: core.camera,
		sun: core.sun,
		sky: core.sky,
		get width() {
			return size.width
		},
		get height() {
			return size.height
		},
		get live() {
			return !!stopLive
		},
		set live(on) {
			if (on === !!stopLive || disposed) return
			if (on) stopLive = host.live(render)
			else {
				stopLive?.()
				stopLive = undefined
			}
		},
		get picture() {
			return made.picture
		},
		render,
		read,
		async resize(width, height) {
			const next = { width: Math.max(1, Math.floor(width)), height: Math.max(1, Math.floor(height)) }
			if (disposed || (next.width === size.width && next.height === size.height)) return
			Object.assign(size, next)
			const old = made
			const remade = await make()
			if (disposed || size.width !== next.width || size.height !== next.height) return remade.dispose()
			made = remade
			fit()
			for (const task of [core.viewTask, core.blendTask]) setRenderDrawTaskTarget(task, made.chain?.target ?? made.target.rt)
			old.dispose()
		},
		get stats() {
			return core.stats
		},
		dispose() {
			if (disposed) return
			disposed = true
			stopLive?.()
			stopLive = undefined
			host.close(core)
			made.dispose()
			context?.unconfigure()
		},
		core
	}
	if (given.live) view.live = true
	return view
}

/**
 * The main view once more, as its last frame was, at `scale` times the canvas's pixels: a view of the world from the
 * main view's camera with its cascades and lamps, through the picture's passes as they are set (less the temporal
 * blend, which one frame has nothing to blend with; the glow as wide on the picture as on the screen), read back
 *
 * @internal
 */
export async function captureOf(host: ViewHost, settings: PictureSettings, given: CaptureOptions = {}): Promise<Capture> {
	const { canvas, main } = host
	const most = deviceOf(host.engine).limits.maxTextureDimension2D
	const { width, height } = captureSize(canvas.width, canvas.height, given.scale ?? 1, most)
	const { r, g, b, a } = main.viewTask.clearColor
	const view = await createSideView(
		host,
		{
			name: 'capture',
			width,
			height,
			clear: [r, g, b, a],
			post: { ...settings, taa: false, bloomSpread: (settings.bloomSpread * width) / Math.max(canvas.width, 1) }
		},
		true
	)
	try {
		view.render()
		return { pixels: await view.read(), width, height }
	} finally {
		view.dispose()
	}
}
