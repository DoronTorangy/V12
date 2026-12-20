import type { Cut } from '#client/client/cinematic'
import { betweenScreens, DEFAULT_SCREEN, type OverlayBlend, type ScreenColor, screenColor, type ScreenState } from '#client/client/screenState'

/**
 * The screen as a script drives it (`cut.screen`, cinematic plan B4): the code form of the screen lane's clips. Each
 * call eases the screen from where it is to what is asked over `seconds`, on the cut's clock (a pause holds it, a
 * seek is a jump), and settles when it is there; one not waited for goes on with the rest. What a call does not name
 * stays as it is; `reset` brings everything back. The stage draws it (`Stage.screen`, the renderer's `ScreenPass`);
 * on a stage without a screen (a test's) the calls only take their time
 *
 * @beta
 */
export class CutScreen {
	constructor(private readonly cut: Cut) {}

	/** The screen as it is now, as the stage draws it */
	get state(): ScreenState {
		return this.cut.stage.screen?.get() ?? DEFAULT_SCREEN
	}

	/**
	 * Bars above and below: of the look's share (`true`), leaving a picture of `ratio` between them (2.39, 1.85,
	 * 16/9), or none (`false`), eased over `seconds`. `look` is their colour and how soft their edge is
	 */
	letterbox(ratio: number | boolean, seconds = 0.4, look?: { color?: ScreenColor; soft?: number }): Promise<void> {
		return this.bars('letterbox', ratio, seconds, look)
	}

	/** Bars at the sides, as `letterbox` above and below */
	pillarbox(ratio: number | boolean, seconds = 0.4, look?: { color?: ScreenColor; soft?: number }): Promise<void> {
		return this.bars('pillarbox', ratio, seconds, look)
	}

	/**
	 * The picture in a ratio, centred: bars above and below or at the sides, whichever make it, and the HUD laid out
	 * inside it (`ui.screenBox`). `false` for the whole screen again
	 */
	aspect(ratio: number | false, seconds = 0.4, look?: { color?: ScreenColor; soft?: number }): Promise<void> {
		return this.bars('aspect', ratio, seconds, look)
	}

	private bars(
		kind: 'letterbox' | 'pillarbox' | 'aspect',
		ratio: number | boolean,
		seconds: number,
		look?: { color?: ScreenColor; soft?: number }
	): Promise<void> {
		const now = this.state
		const to: Partial<ScreenState> = {
			bars: ratio === false ? { ...now.bars, amount: 0 } : { kind, ratio: ratio === true ? true : ratio, amount: 1 }
		}
		// the look is the bars' from the start: they slide in white, not from black to white
		const look_: Partial<ScreenState> = {}
		if (look?.color !== undefined) look_.barColor = screenColor(look.color)
		if (look?.soft !== undefined) look_.barSoft = look.soft
		this.cut.stage.screen?.set(look_)
		return this.to(to, seconds)
	}

	/** A part of the picture filling the frame: shares of its width and height from its top left; `false` the whole */
	crop(region: { x: number; y: number; w: number; h: number } | false, seconds = 0.5): Promise<void> {
		return this.to({ crop: region === false ? { ...DEFAULT_SCREEN.crop } : { ...region } }, seconds)
	}

	/** The picture stretched about its centre, `x` and `y` times; `false` as it is */
	stretch(by: { x: number; y: number } | false, seconds = 0.5): Promise<void> {
		return this.to({ stretch: by === false ? { ...DEFAULT_SCREEN.stretch } : { ...by } }, seconds)
	}

	/** The screen faded to a colour, `opacity` of the way (1 all colour, 0 clear), over `seconds`. It stays as left */
	fade(color: ScreenColor, opacity: number, seconds = 1): Promise<void> {
		return this.to({ fade: { color: screenColor(color), opacity: Math.min(Math.max(opacity, 0), 1) } }, seconds)
	}

	/** The corners darkened by `amount` (0 to 1), coming in over `softness` of the way from the edge (0 a ring, 1 from the centre) */
	vignette(amount: number, softness = 0.5, seconds = 0.5): Promise<void> {
		return this.to({ vignette: { amount, softness } }, seconds)
	}

	/** The picture blurred by `px` pixels (0 sharp), over `seconds` */
	blur(px: number, seconds = 0.5): Promise<void> {
		return this.to({ blur: Math.max(px, 0) }, seconds)
	}

	/** The picture coloured by `color`, `amount` of the way (0 as it is), over `seconds` */
	tint(color: ScreenColor, amount: number, seconds = 0.5): Promise<void> {
		return this.to({ tint: { color: screenColor(color), amount } }, seconds)
	}

	/**
	 * A colour, or a picture of the game's textures coloured by `color` (white as it is), laid over everything at
	 * `opacity`, blended over it, darkening (`multiply`), lightening (`screen`) or added; `false` takes it off
	 */
	overlay(what: string | false, options: { color?: ScreenColor; opacity?: number; blend?: OverlayBlend; seconds?: number } = {}): Promise<void> {
		const now = this.state.overlay
		if (what === false) return this.to({ overlay: { ...now, opacity: 0 } }, options.seconds ?? 0.5)
		const texture = /^#|^rgb|^[a-z]+$/i.test(what) && !/[/.]/.test(what) ? undefined : what
		const overlay: ScreenState['overlay'] = {
			color: screenColor(options.color ?? (texture ? 'white' : what)),
			texture,
			opacity: options.opacity ?? 1,
			blend: options.blend ?? now.blend
		}
		return this.to({ overlay }, options.seconds ?? 0.5)
	}

	/** A flash: the screen all `color` at once, clearing over `seconds` */
	flash(color: ScreenColor = 'white', seconds = 0.3): Promise<void> {
		const set = this.cut.stage.screen
		const now = this.state.overlay
		set?.set({ overlay: { color: screenColor(color), opacity: 1, blend: 'normal' } })
		return this.to({ overlay: { ...now, color: screenColor(color), opacity: 0, blend: 'normal' } }, seconds)
	}

	/** Everything back to the plain picture, over `seconds` */
	reset(seconds = 0.4): Promise<void> {
		return this.to({ ...DEFAULT_SCREEN }, seconds)
	}

	/** Eases the screen from where it is to `state` over `seconds`, on the cut's clock, and settles there */
	to(state: Partial<ScreenState>, seconds: number): Promise<void> {
		const screen = this.cut.stage.screen
		const from = { ...this.state }
		const target: ScreenState = { ...from, ...state }
		if (!screen || seconds <= 0) {
			screen?.set(target)
			return this.cut.wait(Math.max(seconds, 0))
		}
		return this.cut.tween(seconds, (t) => screen.set(betweenScreens(from, target, t)))
	}
}
