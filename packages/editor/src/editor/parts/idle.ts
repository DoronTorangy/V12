import type { EngineFace } from '#editor/lite/engineFace'

/*
 * The editor left alone (master plan OD2, the user's rule of 2026-10-14): after a few seconds with no hand on it and
 * nothing changing, it draws as its setting says (`EditorPrefs.whenIdle`): every frame as always (`full`, the
 * default: nothing looks different), 15 frames a second (`slow`: the water, the grass and, with View › Animate units, the
 * units' idle clips go on, slower), or not at all (`stop`) until a key, the pointer, a change of the map or of the camera wakes it
 */

/**
 * How the editor draws when it is left alone: every frame, 15 a second, or not until something wakes it
 *
 * @beta
 */
export type WhenIdle = 'full' | 'slow' | 'stop'

/** The settings' words for each @internal */
export const WHEN_IDLE: readonly { value: WhenIdle; label: string }[] = [
	{ value: 'full', label: 'Draw as always' },
	{ value: 'slow', label: '15 frames a second' },
	{ value: 'stop', label: 'Stop drawing' }
]

/** How long nothing happens before the editor is idle, in milliseconds @internal */
export const IDLE_AFTER = 3000
/** The frames a second of `slow` @internal */
export const IDLE_FPS = 15

/** What a hand on the page is */
const HANDS = ['pointermove', 'pointerdown', 'wheel', 'keydown'] as const

/** What the editor's idle rule acts on @beta */
export interface IdleHost {
	/** The loop the idle rule stops and starts (the stage's) */
	readonly engine: EngineFace
	/** The rule as set, and the frames a second at most otherwise (0: as many as the screen shows) */
	readonly rule: () => { whenIdle: WhenIdle; maxFps: number }
	/** Whether it may be idle now: not while a game is played over it */
	readonly mayIdle: () => boolean
	/** Draws a frame: what the render loop runs */
	readonly frame: () => void
}

/**
 * When the editor is idle, and what it does then (`EditorClient.idle`): told of each change (`wake`), checked each
 * frame (`check`). `idle` says whether it is now
 *
 * @beta
 */
export class EditorIdle {
	private last = performance.now()
	private state: 'awake' | 'slow' | 'stopped' = 'awake'
	private readonly loop = () => this.host.frame()
	private readonly hand = () => this.wake()
	private running = false

	constructor(private readonly host: IdleHost) {
		if (typeof document !== 'undefined') for (const type of HANDS) document.addEventListener(type, this.hand, { capture: true, passive: true })
	}

	/** Whether the editor is idle now: drawing slowly, or not at all */
	get idle(): boolean {
		return this.state !== 'awake'
	}

	/** Starts drawing: the render loop */
	start(): void {
		if (this.running) return
		this.running = true
		this.host.engine.runRenderLoop(this.loop)
	}

	/** Something happened (a hand on the page, a change, the camera moved): drawn as always again, from now */
	wake(): void {
		this.last = performance.now()
		if (this.state === 'awake') return
		const was = this.state
		this.state = 'awake'
		this.host.engine.maxFPS = capOf(this.host.rule().maxFps)
		if (was === 'stopped') this.start()
	}

	/** After a frame: idle once nothing happened for a while, as the rule says */
	check(): void {
		if (this.state !== 'awake' || performance.now() - this.last < IDLE_AFTER || !this.host.mayIdle()) return
		const { whenIdle, maxFps } = this.host.rule()
		if (whenIdle === 'slow') {
			this.state = 'slow'
			this.host.engine.maxFPS = maxFps > 0 ? Math.min(maxFps, IDLE_FPS) : IDLE_FPS
		} else if (whenIdle === 'stop') {
			this.state = 'stopped'
			this.running = false
			this.host.engine.stopRenderLoop(this.loop)
		}
	}

	/** Stops the render loop and takes off the page's listeners */
	dispose(): void {
		if (typeof document !== 'undefined') for (const type of HANDS) document.removeEventListener(type, this.hand, { capture: true })
		this.host.engine.stopRenderLoop(this.loop)
		this.running = false
	}
}

const capOf = (fps: number) => (Number.isFinite(fps) && fps > 0 ? fps : undefined)
