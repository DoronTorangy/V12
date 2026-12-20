/**
 * The screen's frame on the renderer of our own: `client/screen.ts`'s `ScreenPass` member for member (the
 * cinematic's state, the client's own fade and frame eased on the screen's timers, the look, the box the HUD lays out
 * in, the transform of the layers over a cropped picture, the videos under the frame), with the renderer's stages in
 * the place of Babylon's post-processes (`@v12-engine/render`, `post/screen.ts`): each frame it writes what to draw
 * into `ScreenStages` (the frame's values, the blur, the videos), and nothing where nothing is asked, so the plain
 * picture has no pass of the screen's.
 *
 * A pass of the game's own in this one's place (`GameView.cinematics.screen.process`, of a view written for another
 * renderer) is refused by name (`refusedScreenProcess`).
 */
import type { Renderer, ScreenFrame, ScreenPicture, ScreenStages, ScreenVideo } from '@v12-engine/render'
import type { StageVideoPlane, StageVideos } from '#client/client/cinematics/videoPlane'
import type { Rgb } from '#client/client/render/kit'
import { WHOLE_SCREEN } from '#client/client/screenBox'
import {
	BAR_SHARE,
	barShares,
	DEFAULT_SCREEN,
	layerTransform,
	type OverlayBlend,
	plainScreen,
	type ScreenBars,
	type ScreenBox,
	screenColor,
	type ScreenLook,
	type ScreenState
} from '#client/client/screenState'
import { ease as curves, type ViewTimers } from '#client/client/viewTimers'

/** A fade under this is not drawn: less than half a step of a byte */
const FAINT = 1 / 512

const BLENDS: Record<OverlayBlend, number> = { normal: 0, multiply: 1, screen: 2, add: 3 }

/**
 * What a game's screen pass of its own is told on this renderer: it was Babylon's post-process, and is not drawn
 *
 * @beta
 */
export const refusedScreenProcess = (): string =>
	"GameView.cinematics.screen.process makes a Babylon post-process: on this renderer the screen's frame is the client's own, and the game's pass is not drawn"

/** What the pass asks of what draws: the stages it writes, the size of the picture, a picture made of an image */
export interface LiteScreenHost {
	/** The renderer's stages (`renderer.post.settings.screen`) */
	readonly stages: ScreenStages
	/** The picture's size in pixels, and the canvas's as the page lays it out */
	size(): { width: number; height: number; clientWidth: number; clientHeight: number }
	/** A picture on the card of an image: the overlay's */
	picture: Renderer['picture']
}

/**
 * The screen's frame on this renderer, the client's `ScreenPass` member for member: the cinematic's state, the client's
 * fade and frame, the look, written each frame into the renderer's `ScreenStages`
 *
 * @beta
 */
export class LiteScreenPass {
	/** What the pass draws: the cinematic's (its lane, `cut.screen`), over the client's own fade and frame below */
	state: ScreenState = { ...DEFAULT_SCREEN }
	/** The client's fade (`client.fade`), kept apart from a cinematic's so it stays as it is left when one is over */
	fadeNow: { color: Rgb; opacity: number } = { color: [0, 0, 0], opacity: 0 }
	/** The cinematic's frame (`PlayOptions.letterbox`), eased in and out by the client: drawn with the state's bars, whichever is more */
	frameBars: ScreenBars = { kind: 'none', ratio: true, amount: 0 }
	/** The look the game gave the frame (`GameView.cinematics.screen.look`) */
	look: Required<Pick<ScreenLook, 'barSoft' | 'barShare'>> & { barColor: Rgb; fadeColor: Rgb } = {
		barColor: [0, 0, 0],
		barSoft: 0,
		fadeColor: [0, 0, 0],
		barShare: BAR_SHARE
	}
	/** Where a texture's file is, by its path (`textures/...` of the game's files) */
	resolve: (path: string) => string = (path) => path
	/** Heard when where the picture shows between the bars changes: the HUD lays out to it */
	onBox?: (box: ScreenBox) => void
	/** Heard when a crop or a stretch moves the picture: the layers over it follow (`layerTransform`) */
	onLayers?: (transform: string) => void

	private overlay: { path: string; picture?: ScreenPicture } | undefined
	private boxNow: ScreenBox = WHOLE_SCREEN
	private layersNow = ''
	private tweens = new Set<number>()
	private disposed = false
	private drawing = false
	/** The videos drawn under the frame, in their stacking (`z`, then the order they came in) */
	private readonly videos: { z: number; video: ScreenVideo }[] = []

	constructor(
		private readonly host: LiteScreenHost,
		/** The screen's timers (`kit.timers`): what the client's own fade and frame ease on */
		private readonly timers: ViewTimers
	) {}

	/** A video drawn into the picture under the frame (`Stage.videos`), from the next frame on, until `remove` */
	video(element: HTMLVideoElement, options: Parameters<StageVideos['show']>[1]): StageVideoPlane {
		const { host } = this
		const entry = {
			z: options.z ?? 0,
			video: {
				element,
				screen: () => {
					const size = host.size()
					return { width: size.clientWidth || size.width, height: size.clientHeight || size.height }
				},
				box: (screen: { width: number; height: number }, video: { width: number; height: number }) => options.frame(screen, video)
			} satisfies ScreenVideo
		}
		const at = this.videos.findIndex((other) => other.z > entry.z)
		this.videos.splice(at < 0 ? this.videos.length : at, 0, entry)
		const videos = this.videos
		return {
			remove() {
				const at = videos.indexOf(entry)
				if (at >= 0) videos.splice(at, 1)
			}
		}
	}

	/** Settles at once: the code that draws videos is the renderer's, there with it */
	get videosLoaded(): Promise<void> {
		return Promise.resolve()
	}

	/** Changes parts of the state: `set({ blur: 4 })` */
	set(state: Partial<ScreenState>): void {
		Object.assign(this.state, state)
	}

	/** The cinematic's state back to the plain picture (its fade too: `client.fade`'s stays) */
	reset(): void {
		this.state = { ...DEFAULT_SCREEN }
	}

	/** The look, as the game gave it */
	setLook(look: ScreenLook | undefined): void {
		this.look = {
			barColor: screenColor(look?.barColor ?? 'black'),
			barSoft: look?.barSoft ?? 0,
			fadeColor: screenColor(look?.fadeColor ?? 'black'),
			barShare: look?.barShare ?? BAR_SHARE
		}
	}

	/** The client's fade to its colour, `opacity` of the way, over `seconds` of the screen's time (`client.fade`) */
	fadeTo(opacity: number, seconds: number): void {
		const from = this.fadeNow.opacity
		const to = Math.min(Math.max(opacity, 0), 1)
		this.fadeNow.color = this.look.fadeColor
		this.ease(seconds, (t) => (this.fadeNow.opacity = from + (to - from) * t))
	}

	/** The cinematic's frame put on (bars of a ratio, or `true` for the look's share) or taken off (`false`), eased over `seconds` */
	setFrame(letterbox: boolean | number, seconds = 0.4): void {
		const from = this.frameBars.amount
		const to = letterbox === false ? 0 : 1
		if (letterbox !== false) this.frameBars = { kind: 'letterbox', ratio: letterbox === true ? true : letterbox, amount: from }
		this.ease(seconds, (t) => (this.frameBars.amount = from + (to - from) * t))
	}

	private ease(seconds: number, step: (t: number) => void): void {
		if (seconds <= 0) {
			step(1)
			return
		}
		const id = this.timers.tween(seconds, step, { ease: curves.inOutQuad, onEnd: () => this.tweens.delete(id) })
		this.tweens.add(id)
	}

	/** The state as the pass draws it this frame: the cinematic's over the client's fade and frame */
	get drawn(): ScreenState {
		const { state } = this
		const fade = state.fade.opacity >= this.fadeNow.opacity ? state.fade : this.fadeNow
		return { ...state, fade }
	}

	/** Where the picture shows between the bars, as of the last frame */
	get box(): ScreenBox {
		return this.boxNow
	}

	/** Once a frame: what the stages draw this frame, the HUD's box and the layers' transform */
	frame(): void {
		if (this.disposed) return
		const { stages } = this.host
		const asked = this.drawn
		// (a fade too faint to see is none: an easing cut short leaves a ten-thousandth, which would keep a pass for nothing)
		const drawn = asked.fade.opacity > 0 && asked.fade.opacity < FAINT ? { ...asked, fade: { ...asked.fade, opacity: 0 } } : asked
		const frameOn = this.frameBars.kind !== 'none' && this.frameBars.amount > 0
		const wanted = frameOn || !plainScreen(drawn)
		const size = this.host.size()
		const frame = size.width / Math.max(size.height, 1)
		// the bars: the cinematic's and the frame's, whichever reaches farther on each side
		const a = barShares(drawn.bars, frame, this.look.barShare)
		const b = barShares(this.frameBars, frame, this.look.barShare)
		const bars = {
			top: Math.max(a.top, b.top),
			bottom: Math.max(a.bottom, b.bottom),
			left: Math.max(a.left, b.left),
			right: Math.max(a.right, b.right)
		}
		const box: ScreenBox = { x: bars.left, y: bars.top, w: Math.max(1 - bars.left - bars.right, 0), h: Math.max(1 - bars.top - bars.bottom, 0) }
		if (box.x !== this.boxNow.x || box.y !== this.boxNow.y || box.w !== this.boxNow.w || box.h !== this.boxNow.h) {
			this.boxNow = box
			this.onBox?.(box)
		}
		const layers = layerTransform(drawn.crop, drawn.stretch)
		if (layers !== this.layersNow) {
			this.layersNow = layers
			this.onLayers?.(layers)
		}
		// the videos, the lowest first
		if (stages.videos.length || this.videos.length) {
			stages.videos.length = 0
			for (const each of this.videos) stages.videos.push(each.video)
		}
		this.drawing = wanted
		if (!wanted) {
			stages.frame = undefined
			stages.blur = 0
			return
		}
		stages.blur = drawn.blur > 0.01 ? drawn.blur : 0
		const values = (stages.frame ??= {
			bars: [0, 0, 0, 0],
			barColour: [0, 0, 0],
			barSoft: 0,
			fade: { colour: [0, 0, 0], opacity: 0 },
			vignette: { amount: 0, softness: 0.5 },
			tint: { colour: [1, 1, 1], amount: 0 },
			overlay: { colour: [1, 1, 1], opacity: 0, blend: 0 },
			crop: [0, 0, 1, 1],
			stretch: [1, 1]
		} satisfies ScreenFrame)
		values.bars = [bars.top, bars.bottom, bars.left, bars.right]
		values.barColour = drawn.barColor
		values.barSoft = Math.max(drawn.barSoft, this.look.barSoft)
		values.fade.colour = drawn.fade.color
		values.fade.opacity = drawn.fade.opacity
		values.vignette.amount = drawn.vignette.amount
		values.vignette.softness = drawn.vignette.softness
		values.tint.colour = drawn.tint.color
		values.tint.amount = drawn.tint.amount
		values.overlay.colour = drawn.overlay.color
		values.overlay.opacity = drawn.overlay.opacity
		values.overlay.blend = BLENDS[drawn.overlay.blend] ?? 0
		values.overlay.picture = this.overlayFor(drawn.overlay.texture)
		values.crop = [drawn.crop.x, drawn.crop.y, drawn.crop.w, drawn.crop.h]
		values.stretch = [drawn.stretch.x, drawn.stretch.y]
	}

	/** The overlay's picture, loaded once by its path: none until it is there, and none for a file that is not one */
	private overlayFor(path: string | undefined): ScreenPicture | undefined {
		if (!path) return undefined
		if (this.overlay?.path !== path) {
			const loading: NonNullable<typeof this.overlay> = (this.overlay = { path })
			void fetch(this.resolve(path))
				.then((answer) => (answer.ok ? answer.blob() : Promise.reject(new Error(`${answer.status}`))))
				.then((blob) => createImageBitmap(blob))
				.then((image) => this.host.picture(image))
				.then((picture) => {
					if (this.overlay === loading && !this.disposed) loading.picture = picture
				})
				.catch(() => undefined)
		}
		return this.overlay.picture
	}

	/** Whether the frame is drawn now */
	get on(): boolean {
		return this.drawing
	}

	/** The frame, the blur and the videos out of the stages, the tweens let go of */
	dispose(): void {
		if (this.disposed) return
		this.disposed = true
		for (const id of this.tweens) this.timers.cancel(id)
		this.videos.length = 0
		const { stages } = this.host
		stages.videos.length = 0
		stages.frame = undefined
		stages.blur = 0
	}
}
