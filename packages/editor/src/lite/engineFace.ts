/**
 * The renderer under the names the editor asks an engine by: the loop (`runRenderLoop`, `stopRenderLoop`), the clock
 * (`getDeltaTime`, `getFps`), the canvas's size (`resize`, `getRenderWidth`), a cap on the frames (`maxFPS`). The
 * editor's own files call these; what is read of it besides does nothing and is said once.
 *
 * The loop is the renderer's: a frame of the editor runs inside `renderer.onFrame`, before anything is culled, and
 * the renderer draws once it returns. `maxFPS` is the renderer's cap (`Renderer.maxFps`): the frames in between are
 * left out whole, nothing drawn or sent (the idle rule's "stop" does stop it).
 */
import { notYetPart, type Renderer } from './client'

/** The editor's loop, clock and canvas's size, as the stage gives them (`EditorLiteStage.engine`) @beta */
export interface EngineFace {
	readonly isWebGPU: true
	readonly version: number
	/** Frames a second at most: the renderer's (`Renderer.maxFps`), as many as the screen shows where none */
	maxFPS: number | undefined
	runRenderLoop(loop: () => void): void
	stopRenderLoop(loop?: () => void): void
	getDeltaTime(): number
	getFps(): number
	resize(): void
	getRenderingCanvas(): HTMLCanvasElement
	getRenderWidth(): number
	getRenderHeight(): number
	getCaps(): { maxRenderTextureSize: number }
	dispose(): void
}

/** How long the frames a second are evened out over, in milliseconds */
const FPS_OVER = 1000

/**
 * Whether a frame is the editor's under a cap, given when its last was run: the frames in between are the renderer's
 * alone. A frame a little early still counts (the screen's own beat is not exact)
 */
export function frameDue(now: number, last: number, maxFps: number | undefined): boolean {
	if (!maxFps || !(maxFps > 0)) return true
	return now - last >= 1000 / maxFps - 1.5
}

export function createEngineFace(renderer: Renderer, canvas: HTMLCanvasElement): { face: EngineFace; engine: EngineFace } {
	const loops = new Set<() => void>()
	const frames: number[] = []
	let delta = 16
	let ran = -Infinity
	let off: (() => void) | undefined
	const frame = (deltaMs: number) => {
		const now = performance.now()
		frames.push(now)
		while (frames.length && now - frames[0] > FPS_OVER) frames.shift()
		// (under a cap the renderer runs no frame in between: each that comes is the editor's)
		// the time the editor's things move by is from its own last frame, whatever the renderer drew between
		delta = Number.isFinite(ran) && face.maxFPS ? now - ran : deltaMs
		ran = now
		for (const loop of [...loops]) loop()
	}
	const face: EngineFace = {
		isWebGPU: true,
		version: 1,
		get maxFPS() {
			return renderer.maxFps || undefined
		},
		set maxFPS(fps) {
			renderer.maxFps = fps ?? 0
		},
		runRenderLoop(loop) {
			loops.add(loop)
			off ??= renderer.onFrame(frame)
			if (!renderer.running) void renderer.start()
		},
		stopRenderLoop(loop) {
			if (loop) loops.delete(loop)
			else loops.clear()
			if (loops.size) return
			off?.()
			off = undefined
			renderer.stop()
		},
		getDeltaTime: () => delta,
		getFps: () => (frames.length > 1 ? ((frames.length - 1) * 1000) / (frames[frames.length - 1] - frames[0]) : 0),
		// the canvas follows its place on the page each frame, and the picture's targets a size that held (`Renderer.resize`)
		resize: () => void renderer.resize().catch(() => {}),
		getRenderingCanvas: () => canvas,
		getRenderWidth: () => canvas.width,
		getRenderHeight: () => canvas.height,
		getCaps: () => ({ maxRenderTextureSize: renderer.card.device.limits.maxTextureDimension2D }),
		dispose() {
			loops.clear()
			off?.()
			off = undefined
		}
	}
	return { face, engine: notYetPart<EngineFace>(undefined, 'editor.engine', face) }
}
