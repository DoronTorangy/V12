import {
	type Clip,
	DEFAULT_SCREEN,
	defineLane,
	ease as curves,
	groupFields,
	type OverlayBlend,
	type ScreenBars,
	screenColor,
	type ScreenState
} from '#client/client/cinematics/api'
import { isObject, number, oneOf, text } from '@v12-engine/engine'

/**
 * The screen lane (cinematic plan B4): clips over stretches of the cinematic that put something on the screen, the
 * way a film's frame is dressed: a letterbox or an aspect, a fade to a colour, a vignette, a tint, an overlay, a crop
 * or a stretch, a blur, a flash. A clip holds what it says for its `for` seconds, coming in over `in` seconds and
 * going out over `out` (0.4 each when left out, along `ease`), so a letterbox clip of 10 seconds slides its bars in,
 * holds them and slides them out. The lane is sampled: at any time, what the screen is is worked out from the clips
 * around it (`screenAt`), so scrubbing backwards is free. A knob no clip of the lane names is left alone (a script's
 * own fade stays); one some clip names is the lane's, off where no clip has it
 */

/**
 * A clip of the screen lane: what it leaves out, it does not touch
 *
 * @beta
 */
export interface ScreenClip extends Clip {
	/** Seconds it comes in over, and goes out over: 0.4 each when left out */
	in?: number
	/** Seconds it goes out over; 0.4 when left out */
	out?: number
	/** Bars above and below: a picture's ratio (2.39), or `true` for the look's share */
	letterbox?: number | true
	/** Bars at the sides, the same way */
	pillarbox?: number | true
	/** The picture in a ratio, centred, bars wherever they are needed, the HUD inside */
	aspect?: number
	/** A part of the picture filling the frame: shares of its width and height from its top left */
	crop?: { x: number; y: number; w: number; h: number }
	/** The picture stretched about its centre */
	stretch?: { x: number; y: number }
	/** The screen faded to `fadeColor` (black when left out), so far (1 all colour) */
	fade?: number
	/** The colour (CSS) the screen fades to; black when left out */
	fadeColor?: string
	/** The corners darkened, so much; `vignetteSoft` how softly (0.5 when left out) */
	vignette?: number
	/** How softly the corners fade, 0..1; 0.5 when left out */
	vignetteSoft?: number
	/** The picture coloured by `tintColor`, so far */
	tint?: number
	/** The colour (CSS) the picture is tinted with */
	tintColor?: string
	/** A colour (CSS) or a picture (a path of the game's textures) laid over everything, at `overlayOpacity` (1 when left out), `blend`ed */
	overlay?: string
	/** A colour (CSS) laid over everything, the same as giving a colour to `overlay` */
	overlayColor?: string
	/** How opaque the overlay is, 0..1; 1 when left out */
	overlayOpacity?: number
	/** How the overlay mixes with the picture under it (`OverlayBlend`) */
	blend?: OverlayBlend
	/** The picture blurred by so many pixels */
	blur?: number
	/** A flash of a colour at the clip's start, clearing over its `for` */
	flash?: string
	/** The bars' colour and edge while the clip has bars */
	barColor?: string
	/** How softly the bars' edge fades; sharp when left out */
	barSoft?: number
}

const IN_OUT = 0.4
/** The knobs a clip may set, by the fields that set them: a clip with any of a knob's fields owns the knob for its span */
const KNOBS = {
	bars: ['letterbox', 'pillarbox', 'aspect'],
	barLook: ['barColor', 'barSoft'],
	crop: ['crop'],
	stretch: ['stretch'],
	fade: ['fade'],
	vignette: ['vignette'],
	tint: ['tint'],
	overlay: ['overlay', 'flash'],
	blur: ['blur']
} as const
type Knob = keyof typeof KNOBS

/** Whether a clip says anything of a knob */
const has = (clip: ScreenClip, knob: Knob) => KNOBS[knob].some((field) => clip[field] !== undefined)

/** How far in a clip is at `t`: eased in over `in`, out over `out`, 1 between; 0 outside it */
function amountOf(clip: ScreenClip, t: number, eases: { of(ease: string | undefined): (t: number) => number }): number {
	const span = clip.for ?? (clip.flash !== undefined ? 0.3 : Infinity)
	if (t < clip.at || t >= clip.at + span) return 0
	// a flash is all there from its first instant: it clears over its length instead
	if (clip.flash !== undefined) return 1
	const ease = eases.of(clip.ease)
	const into = clip.in ?? IN_OUT
	const outOver = clip.out ?? IN_OUT
	const coming = into > 0 ? Math.min((t - clip.at) / into, 1) : 1
	const going = Number.isFinite(span) && outOver > 0 ? Math.min((clip.at + span - t) / outOver, 1) : 1
	return ease(Math.min(coming, going))
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t

/**
 * What the screen is at a moment of a screen lane, as the parts of `ScreenState` the lane's clips name: each from the
 * clip of it that is on at `t` (the last begun), so far in as the clip is; off where none is; left out where no clip
 * of the lane names it. Pure in `t`
 *
 * @beta
 */
export function screenAt(
	items: readonly ScreenClip[],
	t: number,
	eases: { of(ease: string | undefined): (t: number) => number }
): Partial<ScreenState> {
	const out: Partial<ScreenState> = {}
	const named = new Set<Knob>()
	for (const clip of items) for (const knob of Object.keys(KNOBS) as Knob[]) if (has(clip, knob)) named.add(knob)
	/** The clip of a knob that is on at `t`, and how far in */
	const on = (knob: Knob): { clip: ScreenClip; amount: number } | undefined => {
		let found: { clip: ScreenClip; amount: number } | undefined
		for (const clip of items) {
			if (!has(clip, knob) || clip.at > t) continue
			const amount = amountOf(clip, t, eases)
			if (amount > 0) found = { clip, amount }
		}
		return found
	}
	if (named.has('bars')) {
		const it = on('bars')
		const bars: ScreenBars = { ...DEFAULT_SCREEN.bars }
		if (it) {
			const { clip, amount } = it
			if (clip.aspect !== undefined) Object.assign(bars, { kind: 'aspect', ratio: clip.aspect, amount })
			else if (clip.pillarbox !== undefined) Object.assign(bars, { kind: 'pillarbox', ratio: clip.pillarbox, amount })
			else Object.assign(bars, { kind: 'letterbox', ratio: clip.letterbox, amount })
		}
		out.bars = bars
	}
	if (named.has('barLook')) {
		const it = on('barLook')
		out.barColor = screenColor(it?.clip.barColor ?? 'black')
		out.barSoft = it?.clip.barSoft ?? 0
	}
	if (named.has('crop')) {
		const it = on('crop')
		const to = it?.clip.crop ?? DEFAULT_SCREEN.crop
		const a = it?.amount ?? 0
		out.crop = { x: mix(0, to.x, a), y: mix(0, to.y, a), w: mix(1, to.w, a), h: mix(1, to.h, a) }
	}
	if (named.has('stretch')) {
		const it = on('stretch')
		const to = it?.clip.stretch ?? DEFAULT_SCREEN.stretch
		const a = it?.amount ?? 0
		out.stretch = { x: mix(1, to.x, a), y: mix(1, to.y, a) }
	}
	if (named.has('fade')) {
		const it = on('fade')
		out.fade = { color: screenColor(it?.clip.fadeColor ?? 'black'), opacity: it ? (it.clip.fade ?? 0) * it.amount : 0 }
	}
	if (named.has('vignette')) {
		const it = on('vignette')
		out.vignette = { amount: it ? (it.clip.vignette ?? 0) * it.amount : 0, softness: it?.clip.vignetteSoft ?? 0.5 }
	}
	if (named.has('tint')) {
		const it = on('tint')
		out.tint = { color: screenColor(it?.clip.tintColor ?? 'white'), amount: it ? (it.clip.tint ?? 0) * it.amount : 0 }
	}
	if (named.has('overlay')) {
		const it = on('overlay')
		if (!it) out.overlay = { ...DEFAULT_SCREEN.overlay }
		else if (it.clip.flash !== undefined) {
			// a flash: all colour at the clip's start, clearing over its length (its `out` does not apply)
			const span = it.clip.for ?? 0.3
			const cleared = span > 0 ? Math.min((t - it.clip.at) / span, 1) : 1
			out.overlay = { color: screenColor(it.clip.flash), opacity: 1 - curves.outQuad(cleared), blend: 'normal' }
		} else {
			const what = it.clip.overlay!
			const texture = /^#|^rgb/i.test(what) || !/[/.]/.test(what) ? undefined : what
			out.overlay = {
				color: screenColor(it.clip.overlayColor ?? (texture ? 'white' : what)),
				texture,
				opacity: (it.clip.overlayOpacity ?? 1) * it.amount,
				blend: it.clip.blend ?? 'normal'
			}
		}
	}
	if (named.has('blur')) {
		const it = on('blur')
		out.blur = it ? (it.clip.blur ?? 0) * it.amount : 0
	}
	return out
}

const BLENDS: readonly OverlayBlend[] = ['normal', 'multiply', 'screen', 'add']

/** A ratio of the file: a number over 0, or `true` */
function ratio(value: unknown, what: string): number | true {
	if (value === true) return true
	const n = number(value, what)
	if (n <= 0) throw new Error(`${what} is a ratio over 0, or true`)
	return n
}

function box(value: unknown, what: string, keys: readonly string[]): Record<string, number> {
	if (!isObject(value)) throw new Error(`${what} is { ${keys.join(', ')} }`)
	const out: Record<string, number> = {}
	for (const key of keys) out[key] = number(value[key], `${what}.${key}`)
	return out
}

export const screenLane = defineLane<ScreenClip>({
	kind: 'screen',
	name: 'Screen',
	read(item, what) {
		if ('value' in item) throw new Error(`${what} is a clip of the screen: { at, for, letterbox | fade | ... }`)
		const clip: ScreenClip = { ...item } as ScreenClip
		const numberField = (key: keyof ScreenClip, min = -Infinity) => {
			if (item[key] === undefined) return
			const n = number(item[key], `${what}.${key}`)
			if (n < min) throw new Error(`${what}.${key} is ${min} or more`)
			;(clip as Record<string, unknown>)[key] = n
		}
		const textField = (key: keyof ScreenClip) => {
			if (item[key] !== undefined) (clip as Record<string, unknown>)[key] = text(item[key], `${what}.${key}`)
		}
		numberField('in', 0)
		numberField('out', 0)
		if (item.letterbox !== undefined) clip.letterbox = ratio(item.letterbox, `${what}.letterbox`)
		if (item.pillarbox !== undefined) clip.pillarbox = ratio(item.pillarbox, `${what}.pillarbox`)
		if (item.aspect !== undefined) clip.aspect = number(item.aspect, `${what}.aspect`)
		if (item.crop !== undefined) clip.crop = box(item.crop, `${what}.crop`, ['x', 'y', 'w', 'h']) as ScreenClip['crop']
		if (item.stretch !== undefined) clip.stretch = box(item.stretch, `${what}.stretch`, ['x', 'y']) as ScreenClip['stretch']
		numberField('fade', 0)
		numberField('vignette', 0)
		numberField('vignetteSoft', 0)
		numberField('tint', 0)
		numberField('overlayOpacity', 0)
		numberField('blur', 0)
		numberField('barSoft', 0)
		for (const key of ['fadeColor', 'tintColor', 'overlay', 'overlayColor', 'flash', 'barColor'] as const) textField(key)
		if (item.blend !== undefined) clip.blend = oneOf(...BLENDS)(item.blend, `${what}.blend`)
		return clip
	},
	sample(cut, items, t) {
		const screen = cut.stage.screen
		if (!screen) return
		screen.set(screenAt(items, t, cut.eases))
	},
	// skipped part way: the screen as the lane leaves it at the end (the player keeps the fade of it, and puts the rest back)
	skipped(cut, items, end) {
		cut.stage.screen?.set(screenAt(items, end, cut.eases))
	},
	editor: {
		// what the screen is, is all its clips at that time added up
		slot: () => null,
		hint: 'What the screen does over a stretch: a letterbox or an aspect, a fade, a vignette, a tint, an overlay, a crop, a blur, a flash. A clip comes in and goes out over its in and out seconds',
		color: '#8c8c8c',
		icon: 'screen',
		fields: groupFields(
			[
				{ key: 'letterbox', kind: 'number', label: 'Letterbox', hint: 'The picture’s ratio between the bars (2.39, 1.85)', optional: true },
				{ key: 'aspect', kind: 'number', label: 'Aspect', hint: 'The picture in this ratio, the HUD inside it', optional: true },
				{ key: 'fade', kind: 'number', label: 'Fade', hint: '0 clear to 1 all colour', optional: true },
				{ key: 'fadeColor', kind: 'color', label: 'Fade colour', optional: true },
				{ key: 'vignette', kind: 'number', label: 'Vignette', optional: true },
				{ key: 'tint', kind: 'number', label: 'Tint', optional: true },
				{ key: 'tintColor', kind: 'color', label: 'Tint colour', optional: true },
				{ key: 'overlay', kind: 'text', label: 'Overlay', hint: 'A colour, or a picture of the game’s textures', optional: true },
				{ key: 'overlayOpacity', kind: 'number', label: 'Overlay opacity', optional: true },
				{ key: 'blend', kind: 'choice', label: 'Blend', options: BLENDS, optional: true },
				{ key: 'blur', kind: 'number', label: 'Blur', hint: 'Pixels', optional: true },
				{ key: 'flash', kind: 'color', label: 'Flash', optional: true },
				{ key: 'in', kind: 'seconds', label: 'In', optional: true },
				{ key: 'out', kind: 'seconds', label: 'Out', optional: true },
				{ key: 'ease', kind: 'ease', label: 'Ease' }
			],
			{
				Bars: ['letterbox', 'aspect'],
				Fade: ['fade', 'fadeColor'],
				Tint: ['tint', 'tintColor'],
				Overlay: ['overlay', 'overlayOpacity'],
				'In and out': ['in', 'out']
			}
		),
		label: (clip) => {
			const parts: string[] = []
			if (clip.aspect !== undefined) parts.push(`aspect ${clip.aspect}`)
			else if (clip.letterbox !== undefined) parts.push(clip.letterbox === true ? 'letterbox' : `letterbox ${clip.letterbox}`)
			else if (clip.pillarbox !== undefined) parts.push('pillarbox')
			if (clip.fade !== undefined) parts.push(`fade ${clip.fade}`)
			if (clip.vignette !== undefined) parts.push('vignette')
			if (clip.tint !== undefined) parts.push('tint')
			if (clip.overlay !== undefined) parts.push('overlay')
			if (clip.blur !== undefined) parts.push(`blur ${clip.blur}`)
			if (clip.flash !== undefined) parts.push('flash')
			if (clip.crop !== undefined) parts.push('crop')
			if (clip.stretch !== undefined) parts.push('stretch')
			return parts.join(', ') || 'screen'
		}
	}
})
