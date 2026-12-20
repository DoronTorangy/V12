import type { Rgb } from './render/kit'
import { WHOLE_SCREEN } from './screenBox'

/*
 * What the screen's pass is told to draw (`screen.ts`), as values: the state, its defaults, the colours as it reads
 * them, the bars' shares, what lies between two states. Nothing here draws: what plays a cinematic reads these without
 * the pass's code (`screen.ts` gives every name here again)
 */

/**
 * A colour as the screen takes it: numbers from 0 to 1, or CSS (`#rrggbb`, `#rgb`, `rgb(r g b)`, `black`, `white`)
 *
 * @beta
 */
export type ScreenColor = Rgb | string

/**
 * How an overlay is laid over the picture: over it, darkening it, lightening it, added to it
 *
 * @beta
 */
export type OverlayBlend = 'normal' | 'multiply' | 'screen' | 'add'

/**
 * The bars of the frame: a letterbox (above and below), a pillarbox (at the sides), or an aspect (whichever makes a
 * picture of the ratio, the HUD laid out inside it); `ratio` is the picture's width over its height (2.39 the widest
 * of films, 1.85, 16/9, 4/3), or `true` for bars of a set share (11% each); `amount` is how far in they are, 0 to 1:
 * what a cinematic eases
 *
 * @beta
 */
export interface ScreenBars {
	/** What the bars are: `none`, a `letterbox`, a `pillarbox` or an `aspect` frame */
	kind: 'none' | 'letterbox' | 'pillarbox' | 'aspect'
	/** The picture's width over its height (2.39, 1.85, 16/9), or `true` for bars of a set share (11% each) */
	ratio: number | true
	/** How far the bars are in, 0 (out) to 1 (all the way): what a cinematic eases */
	amount: number
}

/**
 * Everything the screen pass draws, as values: what a cinematic's screen lane samples, what `cut.screen` eases. Every
 * field has a plain default (`DEFAULT_SCREEN`): the picture as it is
 *
 * @beta
 */
export interface ScreenState {
	/** The bars of the frame */
	bars: ScreenBars
	/** The bars' colour, and how soft their edge is (a share of the frame's height, 0 for a hard edge) */
	barColor: Rgb
	/** How soft the bars' edge is, as a share of the frame's height; 0 is hard */
	barSoft: number
	/** The screen faded to a colour, `opacity` of the way (1 is all colour) */
	fade: { color: Rgb; opacity: number }
	/** The corners darkened: how much, and how soft the darkening comes in (0 a hard ring, 1 from the centre) */
	vignette: { amount: number; softness: number }
	/** The picture coloured, `amount` of the way */
	tint: { color: Rgb; amount: number }
	/** A colour, or a picture (a path of the game's textures) coloured by it, laid over the picture */
	overlay: { color: Rgb; texture?: string; opacity: number; blend: OverlayBlend }
	/** The part of the picture that fills the frame: shares of its width and height from its top left. The whole when 0, 0, 1, 1 */
	crop: { x: number; y: number; w: number; h: number }
	/** The picture stretched about its centre: 1, 1 as it is; 1.2, 1 wider */
	stretch: { x: number; y: number }
	/** The picture blurred by so many pixels; 0 sharp */
	blur: number
}

/**
 * The screen as it is with nothing asked of it
 *
 * @internal
 */
export const DEFAULT_SCREEN: ScreenState = {
	bars: { kind: 'none', ratio: true, amount: 0 },
	barColor: [0, 0, 0],
	barSoft: 0,
	fade: { color: [0, 0, 0], opacity: 0 },
	vignette: { amount: 0, softness: 0.5 },
	tint: { color: [1, 1, 1], amount: 0 },
	overlay: { color: [1, 1, 1], opacity: 0, blend: 'normal' },
	crop: { x: 0, y: 0, w: 1, h: 1 },
	stretch: { x: 1, y: 1 },
	blur: 0
}

/**
 * How a game's frame looks, where a cinematic does not say (`GameView.cinematics.screen.look`): the bars' colour and the softness
 * of their edge, the colour a fade goes to, the share of the frame `letterbox: true` bars take. Black, hard, black and
 * 11% when left out, as a film's
 *
 * @beta
 */
export interface ScreenLook {
	/** The bars' colour; black when left out */
	barColor?: ScreenColor
	/** How soft the bars' edge is, as a share of the frame's height; 0 (hard) when left out */
	barSoft?: number
	/** The colour a fade goes to; black when left out */
	fadeColor?: ScreenColor
	/** The share of the frame's height each bar of `letterbox: true` takes; 11% when left out */
	barShare?: number
}

/**
 * The share of the frame's height each bar of `letterbox: true` takes
 *
 * @internal
 */
export const BAR_SHARE = 0.11

const NAMED: Record<string, Rgb> = { black: [0, 0, 0], white: [1, 1, 1], red: [1, 0, 0], transparent: [0, 0, 0] }

/**
 * A colour as numbers from 0 to 1: as given, or read from CSS (`#rgb`, `#rrggbb`, `rgb(r, g, b)` or `rgb(r g b)` in
 * 0..255, a few names). Black for what cannot be read
 *
 * @internal
 */
export function screenColor(color: ScreenColor | undefined): Rgb {
	if (!color) return [0, 0, 0]
	if (Array.isArray(color)) return [color[0], color[1], color[2]]
	const css = color.trim().toLowerCase()
	if (NAMED[css]) return NAMED[css]
	const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(css)
	if (hex) {
		const digits = hex[1].length === 3 ? [...hex[1]].map((d) => d + d) : [hex[1].slice(0, 2), hex[1].slice(2, 4), hex[1].slice(4, 6)]
		return digits.map((d) => parseInt(d, 16) / 255) as Rgb
	}
	const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(css)
	if (rgb) return [1, 2, 3].map((i) => Math.min(parseFloat(rgb[i]) / 255, 1)) as Rgb
	return [0, 0, 0]
}

/**
 * The bars' shares of the frame, by side, for bars of a kind and ratio on a frame of `frame` width over height
 *
 * @internal
 */
export function barShares(bars: ScreenBars, frame: number, share = BAR_SHARE): { top: number; bottom: number; left: number; right: number } {
	const none = { top: 0, bottom: 0, left: 0, right: 0 }
	if (bars.kind === 'none' || bars.amount <= 0) return none
	const amount = Math.min(bars.amount, 1)
	if (bars.ratio === true) {
		const each = share * amount
		if (bars.kind === 'pillarbox') return { ...none, left: each, right: each }
		return { ...none, top: each, bottom: each }
	}
	// a picture of the ratio centred in the frame: bars above and below where it is wider than the frame, at the
	// sides where it is narrower
	const ratio = Math.max(bars.ratio, 1e-3)
	const wider = ratio >= frame
	const vertical = wider ? ((1 - frame / ratio) / 2) * amount : 0
	const horizontal = wider ? 0 : ((1 - ratio / frame) / 2) * amount
	if (bars.kind === 'letterbox') return { ...none, top: vertical, bottom: vertical }
	if (bars.kind === 'pillarbox') return { ...none, left: horizontal, right: horizontal }
	return { top: vertical, bottom: vertical, left: horizontal, right: horizontal }
}

/**
 * The part of the frame the picture shows in, as shares of it: where the HUD lays out while there are bars
 *
 * @beta
 */
export interface ScreenBox {
	/** Distance of the box's left edge from the frame's, as a share of its width */
	x: number
	/** Distance of the box's top edge from the frame's, as a share of its height */
	y: number
	/** Width of the box, as a share of the frame's width */
	w: number
	/** Height of the box, as a share of the frame's height */
	h: number
}

// the box that is the whole frame, where there are no bars: kept where the HUD's state reads it without this file
export { WHOLE_SCREEN }

/**
 * A CSS transform for the layers drawn over the picture by where things are in it (the bars' canvas, what is pinned
 * to the world), so that they follow a crop or a stretch of it; empty for the picture as it is
 *
 * @internal
 */
export function layerTransform(crop: ScreenState['crop'], stretch: ScreenState['stretch']): string {
	const cropped = crop.x !== 0 || crop.y !== 0 || crop.w !== 1 || crop.h !== 1
	const stretched = stretch.x !== 1 || stretch.y !== 1
	if (!cropped && !stretched) return ''
	const parts: string[] = []
	// the stretch about the centre, then the crop from the top left, as the pass does it the other way round
	if (stretched) parts.push(`translate(50%, 50%) scale(${stretch.x}, ${stretch.y}) translate(-50%, -50%)`)
	if (cropped) parts.push(`scale(${1 / crop.w}, ${1 / crop.h}) translate(${-crop.x * 100}%, ${-crop.y * 100}%)`)
	return parts.join(' ')
}

/**
 * Two states `t` of the way from one to the other: what the eases of `cut.screen` step through
 *
 * @internal
 */
export function betweenScreens(from: ScreenState, to: ScreenState, t: number): ScreenState {
	const mix = (a: number, b: number) => a + (b - a) * t
	const rgb = (a: Rgb, b: Rgb): Rgb => [mix(a[0], b[0]), mix(a[1], b[1]), mix(a[2], b[2])]
	return {
		bars: {
			kind: t < 1 && to.bars.kind === 'none' ? from.bars.kind : to.bars.kind,
			ratio: t < 1 && to.bars.kind === 'none' ? from.bars.ratio : to.bars.ratio,
			amount: mix(from.bars.amount, to.bars.amount)
		},
		barColor: rgb(from.barColor, to.barColor),
		barSoft: mix(from.barSoft, to.barSoft),
		fade: { color: rgb(from.fade.color, to.fade.color), opacity: mix(from.fade.opacity, to.fade.opacity) },
		vignette: { amount: mix(from.vignette.amount, to.vignette.amount), softness: mix(from.vignette.softness, to.vignette.softness) },
		tint: { color: rgb(from.tint.color, to.tint.color), amount: mix(from.tint.amount, to.tint.amount) },
		overlay: {
			color: rgb(from.overlay.color, to.overlay.color),
			texture: to.overlay.texture ?? (t < 1 ? from.overlay.texture : undefined),
			opacity: mix(from.overlay.opacity, to.overlay.opacity),
			blend: to.overlay.blend
		},
		crop: { x: mix(from.crop.x, to.crop.x), y: mix(from.crop.y, to.crop.y), w: mix(from.crop.w, to.crop.w), h: mix(from.crop.h, to.crop.h) },
		stretch: { x: mix(from.stretch.x, to.stretch.x), y: mix(from.stretch.y, to.stretch.y) },
		blur: mix(from.blur, to.blur)
	}
}

/**
 * Whether a state asks nothing of the pass: the picture as it is
 *
 * @internal
 */
export function plainScreen(state: ScreenState): boolean {
	const { bars, fade, vignette, tint, overlay, crop, stretch, blur } = state
	return (
		(bars.kind === 'none' || bars.amount <= 0) &&
		fade.opacity <= 0 &&
		vignette.amount <= 0 &&
		tint.amount <= 0 &&
		overlay.opacity <= 0 &&
		crop.x === 0 &&
		crop.y === 0 &&
		crop.w === 1 &&
		crop.h === 1 &&
		stretch.x === 1 &&
		stretch.y === 1 &&
		blur <= 0
	)
}
