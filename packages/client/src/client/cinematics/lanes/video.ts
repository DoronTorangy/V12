import {
	filming,
	type Clip,
	type Cut,
	type CutMediaSound,
	type Ease,
	defineLane,
	type LaneField,
	type RawItem,
	screenColor,
	type StageVideoPlane,
	type VideoPlaneFrame
} from '#client/client/cinematics/api'
import { bool, clamp, isObject, number, oneOf, text } from '@v12-engine/engine'

/**
 * The video lane (CN39): a video file played over the scene for a clip's stretch, drawn into the picture under the
 * screen's pass (CI4: `Stage.videos`, so that the screen lane's fade, letterbox and tint go over it, and a colour of it
 * may be keyed out), or an HTML `<video>` on the stage's interface layer (`Stage.ui`, over the picture, or over
 * everything), in a box of the screen (`x`, `y`, `width`, `height`: shares of it from its top left, the whole of it
 * when left out) as `fit` says, at `opacity` and `volume`; `start` seconds into the file, at `rate`, over and over
 * where it `loop`s. Its box, its opacity and its look go to
 * `to`'s over its `for` along its `ease`, and it comes in and goes out over `in` and `out`: seconds of a fade, or a
 * transition of its own (CN51: a slide, a zoom, a wipe, an iris, a blur, a flip).
 *
 * Its look (CN51): colour filters (brightness, contrast, saturation, grey, sepia, hue, invert), round corners, a turn
 * and a size, a border, drawn by the picture's pass as by the page; and the page's alone: a blur, a blend with what is
 * under it, a shadow, a class and a style of the game's. What a frame draws is a function of the clip's time alone, as
 * its box is: a seek or a pause shows the same.
 *
 * The cinematic's clock leads: every frame the video is where the clip's time puts it, nudged back where it drifts
 * (a browser plays a video on a clock of its own), at the cinematic's rate; paused, or held on a line, it holds its
 * frame; seeked into, it is at that moment at once (the element kept for the next clip of the same file, so that a
 * scrub loads nothing again). It is taken off the screen at the clip's end, at a seek out of it, at a skip and when the
 * cinematic is over; a clip with no `for` lasts until its file ends. Code reaches it as a `CutVideo` (the hooks'
 * `clip.handle`, `cut.running`), and plays one of its own with `cut.video`
 *
 * Its sound is the game's (CN52): the element heard through the stage's sound on a bus (`bus`, the effects' when left
 * out), its `volume` that of the node it goes through (the element's own at 1), so that the player's volumes and mute
 * are its (`CutVideo.sound`). The node is made once for an element and kept with it, as the element is for the next
 * clip of its file. Where the stage has no sound (a test, a page with none), the element's own volume is its
 */

/**
 * Where a video's box is on the screen, and how clear it is: shares of the screen from its top left
 *
 * @beta
 */
export interface VideoBox {
	/** The box's left edge, as a share of the screen's width from its left */
	x?: number
	/** The box's top edge, as a share of the screen's height from its top */
	y?: number
	/** The box's width, as a share of the screen's width */
	width?: number
	/** The box's height, as a share of the screen's height */
	height?: number
	/** How opaque the video is, 0..1 */
	opacity?: number
}

/**
 * A video's box and its look, what `to` eases to over the clip: CSS filters (`blur` in pixels, `brightness`,
 * `contrast`, `saturate` 1 as it is, `grayscale`, `sepia`, `invert` 0 to 1, `hue` turned by degrees), round corners
 * (`radius`, pixels), a turn (`rotate`, degrees) and a size (`scale`, 1 as it is) about its middle, a shadow under it
 * (`shadow`, how far it spreads in pixels)
 *
 * @beta
 */
export interface VideoLook extends VideoBox {
	/** A CSS blur, in pixels */
	blur?: number
	/** A CSS brightness filter; 1 as it is */
	brightness?: number
	/** A CSS contrast filter; 1 as it is */
	contrast?: number
	/** A CSS saturation filter; 1 as it is */
	saturate?: number
	/** A CSS grayscale filter, 0..1 */
	grayscale?: number
	/** A CSS sepia filter, 0..1 */
	sepia?: number
	/** A CSS hue turn, in degrees */
	hue?: number
	/** A CSS invert filter, 0..1 */
	invert?: number
	/** The corners' rounding, in pixels */
	radius?: number
	/** A turn about the video's middle, in degrees */
	rotate?: number
	/** Its size about its middle; 1 as it is */
	scale?: number
	/** How far the shadow under it spreads, in pixels */
	shadow?: number
}

/**
 * How a video comes in and goes out (`in`, `out`)
 *
 * - `fade`: its opacity from 0 (what a plain number of seconds is)
 * - `slide`: in from beyond the screen's side `from`, out by it
 * - `zoom`: its size from `scale` (0) as it fades in, to it as it fades out
 * - `wipe`: shown from the side `from` across (a CSS `clip-path` inset)
 * - `iris`: a circle opening from its middle (or from `at`), closing on it
 * - `blur`: from a blur of `blur` pixels (16) as it fades in
 * - `flip`: turned on its edge from the side `from`, as a card
 *
 * @beta
 */
export type VideoTransitionKind = 'fade' | 'slide' | 'zoom' | 'wipe' | 'iris' | 'blur' | 'flip'

/**
 * A side of the screen, or of a video's box
 *
 * @beta
 */
export type VideoSide = 'left' | 'right' | 'top' | 'bottom'

/**
 * A video's coming in or going out: its kind (`fade` when left out), how long (half a second), along which curve
 * (straight for a fade, `inOutQuad` for the others), from which side (or out by which: `left`), how small a zoom
 * starts, how blurred a blur, and where an iris opens from
 *
 * @beta
 */
export interface VideoTransition {
	/** Which transition it is; `fade` when left out */
	kind?: VideoTransitionKind
	/** How long it takes; 0.5 when left out */
	seconds?: number
	/** The curve it goes along: straight for a fade, `inOutQuad` for the others */
	ease?: string
	/** The side it slides, wipes or flips from (or goes out by); `left` when left out */
	from?: VideoSide
	/** For `zoom`: the size it starts from; 0 when left out */
	scale?: number
	/** For `blur`: the blur in pixels it starts from; 16 when left out */
	blur?: number
	/** Where an iris opens from and closes on: shares of the video's box from its top left (its middle, 0.5 and 0.5) */
	at?: { x?: number; y?: number }
}

/**
 * How a video is played: what a clip of the video lane says besides its file and its moment, and what `cut.video` is
 * handed
 *
 * @beta
 */
export interface VideoOptions extends VideoLook {
	/** How the picture fills its box: whole (`contain`, the default), the box filled and cut to it (`cover`), stretched (`fill`) */
	fit?: 'contain' | 'cover' | 'fill'
	/** How loud, 0 to 1 (1 when left out); 0 plays it silent */
	volume?: number
	/** The bus of the game's sound it is heard on (`effects` when left out): its volume the player's for it */
	bus?: 'music' | 'effects' | 'voice' | 'ambience' | 'interface'
	/** Whether the file plays over and over */
	loop?: boolean
	/** Seconds into the file the clip begins at */
	start?: number
	/** How fast the file plays (1), times the cinematic's own rate */
	rate?: number
	/** How it comes in at its start, and goes out at its end: seconds of a fade, or a transition */
	in?: number | VideoTransition
	/** How it goes out at its end: seconds of a fade, or a transition */
	out?: number | VideoTransition
	/** Where the box is, how clear, and its look at the clip's end: eased to from the clip's own along its `ease` */
	to?: VideoLook
	/**
	 * In the picture, under the screen's pass (`picture`, the default: the screen lane's fade, letterbox, tint go over it),
	 * or an element of the page: over the picture (`screen`), over everything (`hud`)
	 */
	layer?: VideoLayer
	/** Its stacking on its layer */
	z?: number
	/** A colour of it taken out, as a green screen's (CSS: `#00ff00`), on the `picture` layer: what is under it shows there */
	chroma?: string
	/** How far from the key's colour a colour is taken out, 0 to 1 (0.3) */
	chromaThreshold?: number
	/** Over how much more it comes back, 0 to 1 (0.1): a soft edge */
	chromaSoft?: number
	/** How it mixes with what is under it on the page (CSS `mix-blend-mode`): `screen` lets the black of a flare go */
	blend?: VideoBlend
	/** The shadow's colour, as CSS has it (a dark grey, half clear) */
	shadowColor?: string
	/** A border of so many pixels, of `borderColor` (white) */
	border?: number
	/** The border's colour, as CSS has it; white when left out */
	borderColor?: string
	/** Classes of the game's stylesheet on the element */
	class?: string
	/** Styles of its own, as `element.style` has them (`{ boxShadow: '0 0 40px gold' }`): put on it as it comes up */
	css?: Record<string, string>
	/** How long, seconds; until the file ends when left out */
	for?: number
	/** The name of the curve its `to` look is eased along */
	ease?: string
	/** Its name for code (`cut.runningOf`, the hooks `item:<id>:start` and `:end`) */
	id?: string
	/** As long as its file, whatever its `for` */
	whole?: boolean
}

/**
 * Where a video is drawn: in the picture under the screen's pass (`picture`), or an element of the page over the picture
 * (`screen`) or over everything (`hud`)
 *
 * @beta
 */
export type VideoLayer = 'picture' | 'screen' | 'hud'

/**
 * How a video mixes with what is under it (CSS `mix-blend-mode`)
 *
 * @beta
 */
export type VideoBlend = (typeof BLENDS)[number]

/**
 * A clip of the video lane: a video file played with the options of `VideoOptions`
 *
 * @beta
 */
export interface VideoClip extends Clip, VideoOptions {
	/** The file: a path in the game's `videos/` (`intro.mp4`), or an address of its own */
	video: string
}

/**
 * A video playing (CN51): what code reaches of a clip of the video lane (the hooks' `clip.handle`, `cut.running`) and
 * what `cut.video` gives back. `element` is the page's `<video>`, to listen to, style, draw from, anything the DOM does;
 * the cinematic's clock leads it all the same (where it is in its file, whether it plays, its rate), and what of its
 * style the clip says (its box, opacity, the look it eases, a transition's) is the clip's, put back as that changes.
 * Taken off the screen as its clip ends, `stop`, a skip. On the `picture` layer the element is on no page: what draws
 * it is `plane` (its texture and its pass)
 *
 * @beta
 */
export interface CutVideo {
	/** The page's `<video>` element, to listen to, style or draw from */
	readonly element: HTMLVideoElement
	/** What draws it into the picture (the `picture` layer): Babylon's `VideoTexture` of it and the pass, once made */
	readonly plane: StageVideoPlane | undefined
	/** What it plays, as read */
	readonly clip: VideoClip
	/** Seconds into the clip now, on the cinematic's clock */
	readonly time: number
	/** Whether it is still on the screen */
	readonly playing: boolean
	/** Settles as its file played to its end by itself (never, for one that loops) */
	readonly ended: Promise<void>
	/** Settles as it is taken off the screen, for whatever reason */
	readonly done: Promise<void>
	/**
	 * Its sound through the game's (CN52): its volume's node, its element's source, nodes of code's put in before its
	 * volume. None where the stage has no sound (its element's own volume is its then)
	 */
	readonly sound: CutMediaSound | undefined
	/** Takes it off the screen now */
	stop(): void
}

const FITS = ['contain', 'cover', 'fill'] as const
const LAYERS = ['picture', 'screen', 'hud'] as const
const BUSES = ['music', 'effects', 'voice', 'ambience', 'interface'] as const
const KINDS = ['fade', 'slide', 'zoom', 'wipe', 'iris', 'blur', 'flip'] as const
const SIDES = ['left', 'right', 'top', 'bottom'] as const
const BLENDS = [
	'normal',
	'multiply',
	'screen',
	'overlay',
	'darken',
	'lighten',
	'color-dodge',
	'color-burn',
	'hard-light',
	'soft-light',
	'difference',
	'exclusion',
	'hue',
	'saturation',
	'color',
	'luminosity'
] as const
const BOX = ['x', 'y', 'width', 'height', 'opacity'] as const
/** The look's numbers, eased by `to` */
const LOOK = ['blur', 'brightness', 'contrast', 'saturate', 'grayscale', 'sepia', 'hue', 'invert', 'radius', 'rotate', 'scale', 'shadow'] as const
/** The look's numbers that are CSS filters, in the order they are drawn, and how */
const FILTERS: readonly [keyof VideoLook, (n: number) => string][] = [
	['blur', (n) => `blur(${n}px)`],
	['brightness', (n) => `brightness(${n})`],
	['contrast', (n) => `contrast(${n})`],
	['saturate', (n) => `saturate(${n})`],
	['grayscale', (n) => `grayscale(${n})`],
	['sepia', (n) => `sepia(${n})`],
	['hue', (n) => `hue-rotate(${n}deg)`],
	['invert', (n) => `invert(${n})`]
]
/** What a box and a look left out are: the whole screen, clear, as the file has it */
const PLAIN: Required<VideoLook> = {
	x: 0,
	y: 0,
	width: 1,
	height: 1,
	opacity: 1,
	blur: 0,
	brightness: 1,
	contrast: 1,
	saturate: 1,
	grayscale: 0,
	sepia: 0,
	hue: 0,
	invert: 0,
	radius: 0,
	rotate: 0,
	scale: 1,
	shadow: 0
}
/** Seconds of a transition that does not say */
const TRANSITION = 0.5
/** Pixels of a blur's start that does not say */
const BLURRED = 16
/** Seconds the video may be from where the clock puts it before it is put back: a browser's own clock wanders */
const DRIFT = 1 / 6
/** Seconds within which a paused video is at its moment: a frame */
const FRAME = 1 / 60
/** The elements of a file kept for its next clip, at most: a scrub plays a clip again and again */
const KEPT = 2
/**
 * How long the files played are, seconds, by the name a clip gives them (`video`), as each said once its head was
 * read: what a clip with no `for` lasts (the lane's `length`), for a seek into it and the cinematic's length. The page's
 * own: one game's files at a time
 */
const fileLengths = new Map<string, number>()

/** What a clip with no `for` lasts: what is left of its file from `start` at its `rate`, once the file said how long it is (a loop goes on) */
function lengthOfFile(clip: VideoClip): number | undefined {
	const file = fileLengths.get(clip.video)
	if (clip.loop || file === undefined) return undefined
	return Math.max(file - (clip.start ?? 0), 0) / (clip.rate ?? 1)
}

const readLook = (value: unknown, what: string): VideoLook => {
	if (!isObject(value)) throw new Error(`${what} is a box and a look: { x, y, width, height, opacity, blur, ... }`)
	const look: VideoLook = {}
	for (const key of [...BOX, ...LOOK]) if (value[key] !== undefined) look[key] = number(value[key], `${what}.${key}`)
	return look
}

const readTransition = (value: unknown, what: string): number | VideoTransition => {
	if (typeof value === 'number') return number(value, what)
	if (!isObject(value)) throw new Error(`${what} is seconds of a fade, or a transition: { kind, seconds, from, ease }`)
	const transition: VideoTransition = {}
	if (value.kind !== undefined) transition.kind = oneOf(...KINDS)(value.kind, `${what}.kind`)
	if (value.from !== undefined) transition.from = oneOf(...SIDES)(value.from, `${what}.from`)
	if (value.ease !== undefined) transition.ease = text(value.ease, `${what}.ease`)
	for (const key of ['seconds', 'scale', 'blur'] as const) if (value[key] !== undefined) transition[key] = number(value[key], `${what}.${key}`)
	if (value.at !== undefined) {
		const at = value.at
		if (!isObject(at)) throw new Error(`${what}.at is where an iris opens, shares of the box: { x, y }`)
		transition.at = {}
		for (const key of ['x', 'y'] as const) if (at[key] !== undefined) transition.at[key] = number(at[key], `${what}.at.${key}`)
	}
	return transition
}

/** A transition as it is played: a number is seconds of a fade */
const transitionOf = (given: number | VideoTransition | undefined): Required<Pick<VideoTransition, 'kind' | 'seconds'>> & VideoTransition =>
	typeof given === 'number' ? { kind: 'fade', seconds: given } : { ...given, kind: given?.kind ?? 'fade', seconds: given?.seconds ?? TRANSITION }

/** What the transitions do to a frame, put together: opacity times, transforms and filters added, one clip of it */
interface Shown {
	opacity: number
	transforms: string[]
	filters: string[]
	clip?: { path: string; shown: number }
}

/**
 * What a transition does to the frame `shown` of the way in (0: not yet, 1: all of it), the box where it is: what a
 * frame of a clip's coming in and going out is
 */
function transitionAt(transition: VideoTransition, shown: number, box: Required<VideoBox>, into: Shown): void {
	const hidden = 1 - shown
	const side = transition.from ?? 'left'
	switch (transition.kind ?? 'fade') {
		case 'fade':
			into.opacity *= shown
			return
		case 'slide': {
			// beyond the screen's side: as far as its box is from it, and its own width (or height) more
			const across = side === 'left' || side === 'right'
			const size = Math.max(across ? box.width : box.height, 1e-3)
			const far = side === 'left' ? -(box.x + box.width) : side === 'right' ? 1 - box.x : side === 'top' ? -(box.y + box.height) : 1 - box.y
			into.transforms.push(`translate${across ? 'X' : 'Y'}(${(far / size) * hidden * 100}%)`)
			return
		}
		case 'zoom': {
			const from = transition.scale ?? 0
			into.transforms.push(`scale(${from + (1 - from) * shown})`)
			into.opacity *= shown
			return
		}
		case 'wipe': {
			const cut = `${hidden * 100}%`
			const inset = side === 'left' ? `0 ${cut} 0 0` : side === 'right' ? `0 0 0 ${cut}` : side === 'top' ? `0 0 ${cut} 0` : `${cut} 0 0 0`
			if (!into.clip || shown < into.clip.shown) into.clip = { path: `inset(${inset})`, shown }
			return
		}
		case 'iris': {
			// its middle where `at` says, of its box; open, it reaches the box's farthest corner: a share of the box's
			// diagonal over √2 (CSS's measure of a circle), 71% of it from the middle, twice as far from a corner
			const x = transition.at?.x ?? 0.5
			const y = transition.at?.y ?? 0.5
			const reach = Math.max(x, 1 - x, y, 1 - y) * 142
			if (!into.clip || shown < into.clip.shown) into.clip = { path: `circle(${shown * reach}% at ${x * 100}% ${y * 100}%)`, shown }
			return
		}
		case 'blur':
			into.filters.push(`blur(${(transition.blur ?? BLURRED) * hidden}px)`)
			into.opacity *= shown
			return
		case 'flip': {
			const sign = side === 'left' || side === 'top' ? -1 : 1
			into.transforms.unshift(`perspective(1200px) rotate${side === 'left' || side === 'right' ? 'Y' : 'X'}(${sign * hidden * 90}deg)`)
			return
		}
	}
}

/**
 * The style of a video's element at a moment of its clip (`seconds` into it), `length` seconds long where that is
 * known (its `for`, or what is left of its file): its box, its opacity, its look eased to `to`'s, its coming in and
 * going out. Only what the clip uses is in it: the rest of the element's style is the game's. Of the clip's time alone
 *
 * @internal
 */
export function videoStyleAt(
	clip: VideoOptions,
	seconds: number,
	length: number | undefined,
	eases: { of(name?: string): Ease }
): Record<string, string> {
	const k = clip.for ? eases.of(clip.ease)(clamp(seconds / clip.for, 0, 1)) : 0
	const uses = (key: keyof VideoLook) => clip[key] !== undefined || clip.to?.[key] !== undefined
	const at = (key: keyof VideoLook) => {
		const was = clip[key] ?? PLAIN[key]
		return was + ((clip.to?.[key] ?? was) - was) * k
	}
	const box = { x: at('x'), y: at('y'), width: at('width'), height: at('height'), opacity: at('opacity') }
	const shown: Shown = { opacity: 1, transforms: [], filters: [] }
	const kinds = new Set<VideoTransitionKind>()
	for (const [given, coming] of [
		[clip.in, true],
		[clip.out, false]
	] as const) {
		if (given === undefined) continue
		const transition = transitionOf(given)
		kinds.add(transition.kind)
		const left = coming ? seconds : length === undefined ? undefined : length - seconds
		const t = left === undefined ? 1 : transition.seconds > 0 ? clamp(left / transition.seconds, 0, 1) : 1
		const curve = eases.of(transition.ease ?? (transition.kind === 'fade' ? 'linear' : 'inOutQuad'))
		transitionAt(transition, t >= 1 ? 1 : curve(t), box, shown)
	}
	const style: Record<string, string> = {
		left: `${box.x * 100}%`,
		top: `${box.y * 100}%`,
		width: `${box.width * 100}%`,
		height: `${box.height * 100}%`,
		opacity: String(clamp(box.opacity * shown.opacity, 0, 1))
	}
	if (uses('rotate') || uses('scale') || kinds.has('slide') || kinds.has('zoom') || kinds.has('flip')) {
		const own = [uses('rotate') ? `rotate(${at('rotate')}deg)` : '', uses('scale') ? `scale(${at('scale')})` : ''].filter(Boolean)
		style.transform = [...shown.transforms, ...own].join(' ') || 'none'
	}
	if (FILTERS.some(([key]) => uses(key)) || uses('shadow') || kinds.has('blur')) {
		const filters = FILTERS.filter(([key]) => uses(key)).map(([key, css]) => css(at(key)))
		if (uses('shadow')) {
			const shadow = at('shadow')
			filters.push(`drop-shadow(0 ${shadow / 3}px ${shadow}px ${clip.shadowColor ?? 'rgba(0, 0, 0, 0.5)'})`)
		}
		style.filter = [...filters, ...shown.filters].join(' ') || 'none'
	}
	if (kinds.has('wipe') || kinds.has('iris')) style.clipPath = shown.clip?.path ?? 'none'
	if (uses('radius')) style.borderRadius = `${at('radius')}px`
	return style
}

/** A colour matrix: three rows of red, green, blue and a constant */
type ColorMatrix = VideoPlaneFrame['color']
const SAME: ColorMatrix = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0]
/** A 3×3 matrix with no constant, row by row, as a colour matrix */
const rows = (m: number[]): ColorMatrix => [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0]
/** `b` after `a`: what the colour is once both have been applied */
function after(b: ColorMatrix, a: ColorMatrix): ColorMatrix {
	const out = [...SAME] as ColorMatrix
	for (let r = 0; r < 3; r++)
		for (let c = 0; c < 4; c++) out[r * 4 + c] = b[r * 4] * a[c] + b[r * 4 + 1] * a[4 + c] + b[r * 4 + 2] * a[8 + c] + (c === 3 ? b[r * 4 + 3] : 0)
	return out
}
/** The CSS filters of colour as matrices (Filter Effects, "Shorthands"), in the order the page draws them */
const COLOR_FILTERS: readonly [keyof VideoLook, (n: number) => ColorMatrix][] = [
	['brightness', (n) => rows([n, 0, 0, 0, n, 0, 0, 0, n])],
	['contrast', (n) => [n, 0, 0, 0.5 - 0.5 * n, 0, n, 0, 0.5 - 0.5 * n, 0, 0, n, 0.5 - 0.5 * n]],
	[
		'saturate',
		(s) =>
			rows([
				0.213 + 0.787 * s,
				0.715 - 0.715 * s,
				0.072 - 0.072 * s,
				0.213 - 0.213 * s,
				0.715 + 0.285 * s,
				0.072 - 0.072 * s,
				0.213 - 0.213 * s,
				0.715 - 0.715 * s,
				0.072 + 0.928 * s
			])
	],
	[
		'grayscale',
		(g) => {
			const k = 1 - clamp(g, 0, 1)
			return rows([
				0.2126 + 0.7874 * k,
				0.7152 - 0.7152 * k,
				0.0722 - 0.0722 * k,
				0.2126 - 0.2126 * k,
				0.7152 + 0.2848 * k,
				0.0722 - 0.0722 * k,
				0.2126 - 0.2126 * k,
				0.7152 - 0.7152 * k,
				0.0722 + 0.9278 * k
			])
		}
	],
	[
		'sepia',
		(a) => {
			const k = 1 - clamp(a, 0, 1)
			return rows([
				0.393 + 0.607 * k,
				0.769 - 0.769 * k,
				0.189 - 0.189 * k,
				0.349 - 0.349 * k,
				0.686 + 0.314 * k,
				0.168 - 0.168 * k,
				0.272 - 0.272 * k,
				0.534 - 0.534 * k,
				0.131 + 0.869 * k
			])
		}
	],
	[
		'hue',
		(degrees) => {
			const cos = Math.cos((degrees * Math.PI) / 180)
			const sin = Math.sin((degrees * Math.PI) / 180)
			return rows([
				0.213 + cos * 0.787 - sin * 0.213,
				0.715 - cos * 0.715 - sin * 0.715,
				0.072 - cos * 0.072 + sin * 0.928,
				0.213 - cos * 0.213 + sin * 0.143,
				0.715 + cos * 0.285 + sin * 0.14,
				0.072 - cos * 0.072 - sin * 0.283,
				0.213 - cos * 0.213 - sin * 0.787,
				0.715 - cos * 0.715 + sin * 0.715,
				0.072 + cos * 0.928 + sin * 0.072
			])
		}
	],
	[
		'invert',
		(i) => {
			const n = clamp(i, 0, 1)
			return [1 - 2 * n, 0, 0, n, 0, 1 - 2 * n, 0, n, 0, 0, 1 - 2 * n, n]
		}
	]
]

/** A move of the plane, `[a, b, c, d, e, f]`: `x' = a x + c y + e`, `y' = b x + d y + f` */
type Affine = [number, number, number, number, number, number]
const STILL: Affine = [1, 0, 0, 1, 0, 0]
/** `m` then `n` applied to a point after it: the matrix of `m n` as CSS writes a list of transforms */
const times = (m: Affine, n: Affine): Affine => [
	m[0] * n[0] + m[2] * n[1],
	m[1] * n[0] + m[3] * n[1],
	m[0] * n[2] + m[2] * n[3],
	m[1] * n[2] + m[3] * n[3],
	m[0] * n[4] + m[2] * n[5] + m[4],
	m[1] * n[4] + m[3] * n[5] + m[5]
]
function inverseOf(m: Affine): Affine {
	const det = m[0] * m[3] - m[1] * m[2]
	// a plane scaled to nothing: nowhere on the screen is on it
	if (Math.abs(det) < 1e-9) return [0, 0, 0, 0, 1e9, 1e9]
	const [a, b, c, d, e, f] = m
	return [d / det, -b / det, -c / det, a / det, (c * f - d * e) / det, (b * e - a * f) / det]
}
const turned = (degrees: number): Affine => {
	const r = (degrees * Math.PI) / 180
	return [Math.cos(r), Math.sin(r), -Math.sin(r), Math.cos(r), 0, 0]
}
const scaled = (x: number, y = x): Affine => [x, 0, 0, y, 0, 0]

/**
 * What the picture's pass draws of a video at a moment of its clip (`seconds` into it, `length` long where that is
 * known), on a screen of `screen` pixels from a file of `video` pixels (CI4): the page's `videoStyleAt` as numbers, its
 * box, opacity, look and transitions alike. A flip is drawn flat (its turn on its edge seen straight on: it narrows),
 * a blur's coming in fades it only; the page's alone (a blur, a blend, a shadow, a class, styles) are not in it
 *
 * @internal
 */
export function videoPlaneAt(
	clip: VideoOptions,
	seconds: number,
	length: number | undefined,
	eases: { of(name?: string): Ease },
	screen: { width: number; height: number },
	video: { width: number; height: number }
): VideoPlaneFrame {
	const k = clip.for ? eases.of(clip.ease)(clamp(seconds / clip.for, 0, 1)) : 0
	const uses = (key: keyof VideoLook) => clip[key] !== undefined || clip.to?.[key] !== undefined
	const at = (key: keyof VideoLook) => {
		const was = clip[key] ?? PLAIN[key]
		return was + ((clip.to?.[key] ?? was) - was) * k
	}
	const box = { x: at('x'), y: at('y'), width: at('width'), height: at('height'), opacity: at('opacity') }
	const size: [number, number] = [box.width * screen.width, box.height * screen.height]
	let opacity = 1
	const moves: Affine[] = []
	let inset: [number, number, number, number] = [0, 0, 0, 0]
	let iris: [number, number, number] = [0.5, 0.5, -1]
	let shownLeast = 2
	for (const [given, coming] of [
		[clip.in, true],
		[clip.out, false]
	] as const) {
		if (given === undefined) continue
		const transition = transitionOf(given)
		const left = coming ? seconds : length === undefined ? undefined : length - seconds
		const t = left === undefined ? 1 : transition.seconds > 0 ? clamp(left / transition.seconds, 0, 1) : 1
		const curve = eases.of(transition.ease ?? (transition.kind === 'fade' ? 'linear' : 'inOutQuad'))
		const shown = t >= 1 ? 1 : curve(t)
		const hidden = 1 - shown
		const side = transition.from ?? 'left'
		switch (transition.kind) {
			case 'fade':
			case 'blur':
				opacity *= shown
				break
			case 'zoom': {
				const from = transition.scale ?? 0
				moves.push(scaled(from + (1 - from) * shown))
				opacity *= shown
				break
			}
			case 'slide': {
				const across = side === 'left' || side === 'right'
				const share = Math.max(across ? box.width : box.height, 1e-3)
				const far = side === 'left' ? -(box.x + box.width) : side === 'right' ? 1 - box.x : side === 'top' ? -(box.y + box.height) : 1 - box.y
				const by = (far / share) * hidden * (across ? size[0] : size[1])
				moves.push(across ? [1, 0, 0, 1, by, 0] : [1, 0, 0, 1, 0, by])
				break
			}
			case 'flip': {
				const narrow = Math.cos(hidden * (Math.PI / 2))
				moves.unshift(side === 'left' || side === 'right' ? scaled(narrow, 1) : scaled(1, narrow))
				break
			}
			case 'wipe':
			case 'iris': {
				// the one that shows less, as the page's one clip-path
				if (shown >= shownLeast) break
				shownLeast = shown
				if (transition.kind === 'wipe') {
					inset = side === 'left' ? [0, hidden, 0, 0] : side === 'right' ? [0, 0, 0, hidden] : side === 'top' ? [0, 0, hidden, 0] : [hidden, 0, 0, 0]
					iris = [0.5, 0.5, -1]
				} else {
					const x = transition.at?.x ?? 0.5
					const y = transition.at?.y ?? 0.5
					const reach = Math.max(x, 1 - x, y, 1 - y) * 1.42 * (Math.hypot(size[0], size[1]) / Math.SQRT2)
					iris = [x, y, shown * reach]
					inset = [0, 0, 0, 0]
				}
				break
			}
		}
	}
	if (uses('rotate')) moves.push(turned(at('rotate')))
	if (uses('scale')) moves.push(scaled(at('scale')))
	const forward = moves.reduce(times, STILL)
	// the picture in the box (inside its border), as `fit` lays it, in the middle as the page's `object-position`
	const border = clip.border ?? 0
	const inner = [Math.max(size[0] - 2 * border, 0), Math.max(size[1] - 2 * border, 0)]
	const fit = clip.fit ?? 'contain'
	let picture: [number, number, number, number] = [0, 0, 1, 1]
	let source: [number, number, number, number] = [0, 0, 1, 1]
	if (video.width > 0 && video.height > 0 && inner[0] > 0 && inner[1] > 0 && fit !== 'fill') {
		const scale = (fit === 'cover' ? Math.max : Math.min)(inner[0] / video.width, inner[1] / video.height)
		const shown = [(video.width * scale) / inner[0], (video.height * scale) / inner[1]]
		if (fit === 'contain') picture = [(1 - shown[0]) / 2, (1 - shown[1]) / 2, shown[0], shown[1]]
		else source = [(1 - 1 / shown[0]) / 2, (1 - 1 / shown[1]) / 2, 1 / shown[0], 1 / shown[1]]
	}
	if (border > 0 && size[0] > 0 && size[1] > 0) {
		const [bx, by] = [border / size[0], border / size[1]]
		picture = [bx + picture[0] * (1 - 2 * bx), by + picture[1] * (1 - 2 * by), picture[2] * (1 - 2 * bx), picture[3] * (1 - 2 * by)]
	}
	let color = SAME
	for (const [key, matrix] of COLOR_FILTERS) if (uses(key)) color = after(matrix(at(key)), color)
	return {
		middle: [(box.x + box.width / 2) * screen.width, (box.y + box.height / 2) * screen.height],
		size,
		inverse: inverseOf(forward),
		opacity: clamp(box.opacity * opacity, 0, 1),
		picture,
		source,
		inset,
		iris,
		radius: uses('radius') ? Math.max(at('radius'), 0) : 0,
		border,
		borderColor: screenColor(clip.borderColor ?? 'white'),
		color,
		...(clip.chroma !== undefined && {
			chroma: { color: screenColor(clip.chroma), threshold: clip.chromaThreshold ?? CHROMA_THRESHOLD, soft: clip.chromaSoft ?? CHROMA_SOFT }
		})
	}
}

/** How far from the key's colour a colour is taken out, and over how much more it comes back, where a clip does not say */
const CHROMA_THRESHOLD = 0.3
const CHROMA_SOFT = 0.1
/** What of a clip's look only the page draws: said once where a clip on the picture has it */
const PAGE_ONLY = ['blur', 'blend', 'shadow', 'class', 'css'] as const

/** Says something once in a cut: the first clip that asks */
function saidOnce(cut: Cut, what: string, say: () => void): void {
	const state = cut.lane('video').state as { said?: Set<string> }
	const said = (state.said ??= new Set())
	if (said.has(what)) return
	said.add(what)
	say()
}

/** The elements of the cut kept for the next clip of their file, by its address */
function keptOf(cut: Cut): Map<string, HTMLVideoElement[]> {
	const state = cut.lane('video').state as { kept?: Map<string, HTMLVideoElement[]> }
	return (state.kept ??= new Map())
}

/**
 * Plays a clip of the video lane `from` seconds into it, until it is stopped (`CutVideo.stop`): what the lane's `run`
 * and `cut.video` do. In the picture where the stage draws videos into it (`Stage.videos`), on its page otherwise (a
 * test's stage, a tool's: said once); nothing where the stage has no such file, or neither
 *
 * @internal
 */
export function playVideo(cut: Cut, clip: VideoClip, from: number): CutVideo | undefined {
	if (!clip.video) return undefined
	const url = cut.stage.videoUrl(clip.video)
	if (!url) {
		cut.log.warn('cinematic', `no video "${clip.video}" here`, { video: clip.video })
		return undefined
	}
	const { videos, ui } = cut.stage
	const layer = clip.layer ?? 'picture'
	const onPicture = layer === 'picture' && !!videos
	if (!onPicture && !ui) return undefined
	if (layer === 'picture' && !videos)
		saidOnce(cut, 'page', () => cut.log.info('cinematic', 'this stage draws no video into its picture: on its page', {}))
	const pageOnly = PAGE_ONLY.filter((key) => clip[key] !== undefined || (key === 'blur' && clip.to?.blur !== undefined))
	if (onPicture && pageOnly.length)
		saidOnce(cut, `look:${clip.video}`, () =>
			cut.log.warn('cinematic', `"${clip.video}" is drawn into the picture: its ${pageOnly.join(', ')} are the page's (layer "screen")`, {
				video: clip.video
			})
		)
	if (!onPicture && clip.chroma !== undefined)
		saidOnce(cut, `chroma:${clip.video}`, () =>
			cut.log.warn('cinematic', `"${clip.video}" is on the page: its chroma key is the picture's (layer "picture")`, { video: clip.video })
		)
	const { clock } = cut
	const kept = keptOf(cut)
	const element = kept.get(url)?.pop() ?? document.createElement('video')
	// drawn into a texture: a file of another address may only be with its server's leave (CORS), asked for before it loads
	if (onPicture && element.crossOrigin !== 'anonymous') {
		element.crossOrigin = 'anonymous'
		if (element.getAttribute('src')) element.src = url
	}
	if (element.getAttribute('src') !== url) element.src = url
	element.preload = 'auto'
	element.playsInline = true
	element.loop = !!clip.loop
	const volume = clamp(clip.volume ?? 1, 0, 1)
	// heard through the game's sound where the stage has it: its volume the node's, the element's own at 1
	const sound = cut.stage.audio?.media?.(element, clip.bus ?? 'effects') ?? undefined
	sound?.volume(volume)
	element.volume = sound ? 1 : volume
	element.muted = volume === 0
	element.dataset.cutVideo = clip.video
	if (!onPicture) {
		if (clip.class) element.className = clip.class
		Object.assign(element.style, clip.css, { position: 'absolute', pointerEvents: 'none', objectFit: clip.fit ?? 'contain', margin: '0' })
		if (clip.blend) element.style.mixBlendMode = clip.blend
		if (clip.border) element.style.border = `${clip.border}px solid ${clip.borderColor ?? 'white'}`
		if (clip.border) element.style.boxSizing = 'border-box'
	}
	const begun = clock.time - from
	let ended = false
	let said = false

	/** Where the clip is in its own time, and in the file */
	const elapsed = () => Math.max(clock.time - begun, 0)
	const fileTime = (seconds: number) => {
		const t = (clip.start ?? 0) + seconds * (clip.rate ?? 1)
		const length = element.duration
		if (!Number.isFinite(length) || length <= 0) return t
		return clip.loop ? t % length : Math.min(t, length)
	}
	/** How long the clip is: its `for`, or what is left of its file once that is known (a loop goes on) */
	const length = () => {
		if (clip.for !== undefined && !clip.whole) return clip.for
		const file = element.duration
		if (clip.loop || !Number.isFinite(file) || file <= 0) return clip.for
		return Math.max(file - (clip.start ?? 0), 0) / (clip.rate ?? 1)
	}
	/** The element's style at a moment of the clip: what changed of it written */
	const drawn: Record<string, string> = {}
	const place = (seconds: number) => {
		// in the picture, its pass asks for its frame as it draws (`videoPlaneAt`)
		if (onPicture) return
		const style = videoStyleAt(clip, seconds, length(), cut.eases)
		for (const key in style) {
			if (drawn[key] === style[key]) continue
			drawn[key] = style[key]
			element.style.setProperty(
				key.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`),
				style[key]
			)
		}
	}
	const play = () => {
		const playing = element.play() as Promise<void> | undefined
		// a page that has not been clicked yet may not play sound: silent, then, and said once
		void playing?.catch(() => {
			if (element.muted || ended) return
			element.muted = true
			if (!said) cut.log.warn('cinematic', `the page may not play "${clip.video}" with sound yet: played silent`, { video: clip.video })
			said = true
			void (element.play() as Promise<void> | undefined)?.catch(() => undefined)
		})
	}
	/** The video where the clock puts it: playing at the cinematic's rate, or held on its frame */
	const sync = () => {
		if (ended) return
		const seconds = elapsed()
		place(seconds)
		const want = fileTime(seconds)
		const speed = (clip.rate ?? 1) * clock.rate
		// (in a film of the page its own clock does not run: put on each of its frames in turn, which the next frame waits for)
		if (clock.paused || clock.held || speed <= 0 || filming.now) {
			if (!element.paused) element.pause()
			if (Math.abs(element.currentTime - want) <= (filming.now ? 1e-3 : FRAME)) return
			element.currentTime = want
			filming.now?.wait(new Promise((there) => element.addEventListener('seeked', there, { once: true })))
			return
		}
		element.playbackRate = clamp(speed, 1 / 16, 16)
		if (Math.abs(element.currentTime - want) > DRIFT * Math.max(speed, 1)) element.currentTime = want
		if (element.paused && !element.ended) play()
	}
	const plane =
		onPicture && videos
			? videos.show(element, {
					...(clip.z !== undefined && { z: clip.z }),
					frame: (screen, file) => (ended ? null : videoPlaneAt(clip, elapsed(), length(), cut.eases, screen, file))
				})
			: undefined
	const unmount = plane ? () => plane.remove() : ui!.mount(element, layer === 'hud' ? 'hud' : 'screen', clip.z)
	// its moment once the file says how long it is (a loop goes round it); its length kept for the lane's `length`
	const known = () => {
		if (Number.isFinite(element.duration) && element.duration > 0) fileLengths.set(clip.video, element.duration)
		sync()
	}
	element.addEventListener('loadedmetadata', known)
	// its file played to its end: a clip that lasts as long as it (`whole`, or no `for`) is over then (the player's)
	let endedBy: () => void = () => {}
	const playedOut = new Promise<void>((resolve) => (endedBy = resolve))
	const over = () => {
		if (!clip.loop) endedBy()
	}
	element.addEventListener('ended', over)
	let doneBy: () => void = () => {}
	const done = new Promise<void>((resolve) => (doneBy = resolve))
	// every frame of the screen the cinematic goes on (not while it is paused: it is told of that)
	const frames = cut.screenTimers.every(0, sync)
	const unpause = clock.onPause(sync)
	const finish = () => {
		if (ended) return
		ended = true
		cut.screenTimers.cancel(frames)
		unpause()
		element.removeEventListener('loadedmetadata', known)
		element.removeEventListener('ended', over)
		element.pause()
		unmount()
		// the next clip of its file starts from a plain element: what this one, and code, put on it gone
		element.removeAttribute('style')
		element.removeAttribute('class')
		// kept for the next clip of its file: a scrub plays it again at once
		const list = kept.get(url) ?? []
		if (list.length < KEPT) kept.set(url, [...list, element])
		else {
			element.removeAttribute('src')
			// gone: heard no more (a clip that takes it again would put it back)
			sound?.gain.disconnect()
		}
		doneBy()
	}
	sync()
	return {
		element,
		plane,
		clip,
		get time() {
			return elapsed()
		},
		get playing() {
			return !ended
		},
		ended: playedOut,
		done,
		sound,
		stop: finish
	}
}

/**
 * A clip of the video lane read from what a file or code says of it
 *
 * @internal
 */
export function readVideo(item: RawItem, what: string): VideoClip {
	const clip: VideoClip = { ...item, video: text(item.video, `${what}.video`) }
	for (const key of [...BOX, ...LOOK, 'volume', 'start', 'rate', 'z', 'border', 'chromaThreshold', 'chromaSoft'] as const)
		if (item[key] !== undefined) clip[key] = number(item[key], `${what}.${key}`)
	for (const key of ['in', 'out'] as const) if (item[key] !== undefined) clip[key] = readTransition(item[key], `${what}.${key}`)
	if (item.fit !== undefined) clip.fit = oneOf(...FITS)(item.fit, `${what}.fit`)
	if (item.layer !== undefined) clip.layer = oneOf(...LAYERS)(item.layer, `${what}.layer`)
	if (item.bus !== undefined) clip.bus = oneOf(...BUSES)(item.bus, `${what}.bus`)
	if (item.blend !== undefined) clip.blend = oneOf(...BLENDS)(item.blend, `${what}.blend`)
	for (const key of ['shadowColor', 'borderColor', 'class', 'chroma'] as const)
		if (item[key] !== undefined) clip[key] = text(item[key], `${what}.${key}`)
	if (item.css !== undefined) {
		if (!isObject(item.css)) throw new Error(`${what}.css is styles: { boxShadow: '0 0 40px gold' }`)
		clip.css = Object.fromEntries(Object.entries(item.css).map(([key, value]) => [key, text(value, `${what}.css.${key}`)]))
	}
	if (item.loop !== undefined) clip.loop = bool(item.loop, `${what}.loop`)
	if (item.to !== undefined) clip.to = readLook(item.to, `${what}.to`)
	if (clip.rate !== undefined && clip.rate <= 0) throw new Error(`${what}.rate is how fast it plays: more than 0`)
	return clip
}

/** The kinds of transition that go from or to a side */
const SIDED = new Set<string>(['slide', 'wipe', 'flip'])
/** An item's transition (`in`, `out`), where it is one rather than a fade's seconds */
const transitionIn = (item: VideoClip, key: 'in' | 'out') => (isObject(item[key]) ? (item[key] as VideoTransition) : undefined)

/** The Inspector's fields of a transition (`in`, `out`): its seconds as a fade's, or its kind and what that has */
function transitionFields(key: 'in' | 'out', name: string): LaneField<VideoClip>[] {
	const kind = (item: VideoClip) => transitionIn(item, key)?.kind ?? 'fade'
	return withGroup(name, [
		{
			key: `${key}.kind`,
			kind: 'choice',
			label: name,
			options: KINDS,
			optional: true,
			hint: `How it ${key === 'in' ? 'comes in at its start' : 'goes out at its end'}: a fade, a slide, a zoom, a wipe, an iris, a blur, a flip (a fade where it says seconds of none)`
		},
		{ key, kind: 'seconds', label: `${name}: fade`, hint: 'Seconds of a plain fade', optional: true, when: (item) => typeof item[key] === 'number' },
		{
			key: `${key}.seconds`,
			kind: 'seconds',
			label: `${name}: for`,
			hint: `Seconds (${TRANSITION})`,
			optional: true,
			when: (item) => !!transitionIn(item, key)
		},
		{
			key: `${key}.from`,
			kind: 'choice',
			label: `${name}: ${key === 'in' ? 'from' : 'by'}`,
			options: SIDES,
			optional: true,
			hint: `The side it ${key === 'in' ? 'comes in from' : 'goes out by'} (left)`,
			when: (item) => SIDED.has(kind(item))
		},
		{
			key: `${key}.scale`,
			kind: 'number',
			label: `${name}: size`,
			hint: `Its size as it ${key === 'in' ? 'starts' : 'ends'} (0)`,
			step: 0.1,
			min: 0,
			optional: true,
			when: (item) => kind(item) === 'zoom'
		},
		{
			key: `${key}.blur`,
			kind: 'number',
			label: `${name}: blur`,
			hint: `Pixels of blur (${BLURRED})`,
			step: 1,
			min: 0,
			optional: true,
			when: (item) => kind(item) === 'blur'
		},
		...(['x', 'y'] as const).map((axis): LaneField<VideoClip> => ({
			key: `${key}.at.${axis}`,
			kind: 'number',
			label: `${name}: middle ${axis}`,
			hint: `Where the circle ${key === 'in' ? 'opens from' : 'closes on'}: a share of the box from its ${axis === 'x' ? 'left' : 'top'} (0.5)`,
			step: 0.05,
			optional: true,
			when: (item) => kind(item) === 'iris'
		})),
		{ key: `${key}.ease`, kind: 'ease', label: `${name}: ease`, optional: true, when: (item) => !!transitionIn(item, key) }
	])
}

/** The Inspector's fields of a clip as it is: its file, its box, how it plays, comes in and goes out, its look */
/** Fields laid out together in the Inspector, two a line, under a name of theirs (`LaneField.group`) */
const withGroup = (group: string, fields: LaneField<VideoClip>[]): LaneField<VideoClip>[] => fields.map((field) => ({ ...field, group }))

/** Which fields of a clip are laid out together, by key */
const GROUP_OF: Record<string, string> = {
	x: 'Box',
	y: 'Box',
	width: 'Box',
	height: 'Box',
	volume: 'Sound',
	bus: 'Sound',
	start: 'Playback',
	rate: 'Playback',
	brightness: 'Look',
	contrast: 'Look',
	saturate: 'Look',
	grayscale: 'Look',
	sepia: 'Look',
	hue: 'Look',
	invert: 'Look',
	blur: 'Look',
	radius: 'Shape',
	rotate: 'Shape',
	scale: 'Shape',
	shadow: 'Shadow',
	shadowColor: 'Shadow',
	border: 'Border',
	borderColor: 'Border',
	chroma: 'Chroma key',
	chromaThreshold: 'Chroma key',
	chromaSoft: 'Chroma key'
}

/** Whether a clip is an element of the page (`layer` `screen` or `hud`), not drawn into the picture */
const onPage = (item: VideoClip) => item.layer === 'screen' || item.layer === 'hud'
/** A field of what only the page draws: shown for a clip on the page, or one that says it (so that it can be taken off) */
const pageOnly = (field: LaneField<VideoClip>): LaneField<VideoClip> => ({
	...field,
	hint: `${field.hint ? `${field.hint}. ` : ''}The page’s alone: layer screen or hud`,
	when: (item) => (onPage(item) || item[field.key as keyof VideoClip] !== undefined) && (field.when?.(item) ?? true)
})

/** A clip's fields with the groups they are laid out in (`GROUP_OF`) */
const grouped = (fields: LaneField<VideoClip>[]): LaneField<VideoClip>[] =>
	fields.map((field) => (GROUP_OF[field.key] && !field.group ? { ...field, group: GROUP_OF[field.key] } : field))

const PLAIN_FIELDS: LaneField<VideoClip>[] = grouped([
	{ key: 'video', kind: 'video', label: 'Video', hint: 'A file of the game’s videos/ (MP4, WebM), or an address' },
	{ key: 'x', kind: 'number', label: 'X', hint: 'Its box’s left, a share of the screen (0)', step: 0.05, optional: true },
	{ key: 'y', kind: 'number', label: 'Y', hint: 'Its box’s top, a share of the screen (0)', step: 0.05, optional: true },
	{ key: 'width', kind: 'number', label: 'Width', hint: 'A share of the screen (1)', step: 0.05, min: 0, optional: true },
	{ key: 'height', kind: 'number', label: 'Height', hint: 'A share of the screen (1)', step: 0.05, min: 0, optional: true },
	{
		key: 'fit',
		kind: 'choice',
		label: 'Fit',
		options: FITS,
		optional: true,
		hint: 'contain: the whole picture; cover: the box filled; fill: stretched'
	},
	{ key: 'opacity', kind: 'number', label: 'Opacity', step: 0.05, min: 0, max: 1, optional: true },
	{ key: 'volume', kind: 'number', label: 'Volume', step: 0.05, min: 0, max: 1, optional: true },
	{ key: 'bus', kind: 'choice', label: 'Bus', options: BUSES, optional: true, hint: 'Of the game’s sound it is heard on: effects when left out' },
	{ key: 'loop', kind: 'toggle', label: 'Loop', optional: true },
	{ key: 'start', kind: 'seconds', label: 'Start', hint: 'Seconds into the file it begins at', optional: true },
	{ key: 'rate', kind: 'number', label: 'Rate', hint: 'How fast the file plays (1)', step: 0.1, min: 0.05, optional: true },
	...transitionFields('in', 'In'),
	...transitionFields('out', 'Out'),
	// its look: the page's filters, a blend, its corners, a turn, a size, a shadow, a border
	{ key: 'brightness', kind: 'number', label: 'Brightness', hint: '1 as it is', step: 0.05, min: 0, optional: true },
	{ key: 'contrast', kind: 'number', label: 'Contrast', hint: '1 as it is', step: 0.05, min: 0, optional: true },
	{ key: 'saturate', kind: 'number', label: 'Saturation', hint: '1 as it is, 0 grey', step: 0.05, min: 0, optional: true },
	{ key: 'grayscale', kind: 'number', label: 'Grey', hint: '0 to 1', step: 0.05, min: 0, max: 1, optional: true },
	{ key: 'sepia', kind: 'number', label: 'Sepia', hint: '0 to 1', step: 0.05, min: 0, max: 1, optional: true },
	{ key: 'hue', kind: 'number', label: 'Hue', hint: 'Turned by so many degrees', step: 5, optional: true },
	{ key: 'invert', kind: 'number', label: 'Invert', hint: '0 to 1', step: 0.05, min: 0, max: 1, optional: true },
	pageOnly({ key: 'blur', kind: 'number', label: 'Blur', hint: 'Pixels', step: 0.5, min: 0, optional: true }),
	pageOnly({
		key: 'blend',
		kind: 'choice',
		label: 'Blend',
		options: BLENDS,
		optional: true,
		hint: 'How it mixes with what is under it: screen lets its black go, multiply its white'
	}),
	{ key: 'radius', kind: 'number', label: 'Corners', hint: 'Pixels of round corners', step: 1, min: 0, optional: true },
	{ key: 'rotate', kind: 'number', label: 'Turn', hint: 'Degrees, about its middle', step: 1, optional: true },
	{ key: 'scale', kind: 'number', label: 'Size', hint: 'About its middle (1)', step: 0.05, min: 0, optional: true },
	pageOnly({ key: 'shadow', kind: 'number', label: 'Shadow', hint: 'Pixels it spreads under it', step: 1, min: 0, optional: true }),
	pageOnly({ key: 'shadowColor', kind: 'color', label: 'Shadow colour', optional: true, when: (item) => item.shadow !== undefined }),
	{ key: 'border', kind: 'number', label: 'Border', hint: 'Pixels', step: 1, min: 0, optional: true },
	{ key: 'borderColor', kind: 'color', label: 'Border colour', optional: true, when: (item) => item.border !== undefined },
	pageOnly({ key: 'class', kind: 'text', label: 'Class', hint: 'Classes of the game’s stylesheet on the element', optional: true }),
	// a colour taken out, as a green screen's: the picture's alone
	{
		key: 'chroma',
		kind: 'color',
		label: 'Key colour',
		hint: 'A colour of it taken out, as a green screen’s: what is under it shows there. The picture’s alone: layer picture',
		optional: true,
		when: (item) => !onPage(item) || item.chroma !== undefined
	},
	{
		key: 'chromaThreshold',
		kind: 'number',
		label: 'Key reach',
		hint: `How far from the key’s colour a colour is taken out, 0 to 1 (${CHROMA_THRESHOLD})`,
		step: 0.02,
		min: 0,
		max: 1,
		optional: true,
		when: (item) => item.chroma !== undefined
	},
	{
		key: 'chromaSoft',
		kind: 'number',
		label: 'Key edge',
		hint: `Over how much more it comes back, 0 to 1 (${CHROMA_SOFT}): a soft edge`,
		step: 0.02,
		min: 0,
		max: 1,
		optional: true,
		when: (item) => item.chroma !== undefined
	}
])
/** The numbers `to` eases */
const EASED = new Set<string>([...BOX, ...LOOK])
/** The field of a number at the clip's end (`to.<key>`), as its own field has it: left out, it stays as it is */
const endOf = (field: LaneField<VideoClip>): LaneField<VideoClip> => ({
	key: `to.${field.key}`,
	kind: 'number',
	label: `End ${field.label && field.label.length > 1 ? field.label.toLowerCase() : field.label}`,
	hint: 'At the clip’s end, eased to from its own over its `for` (left out: as it is)',
	...(field.group && { group: `End ${field.group.toLowerCase()}` }),
	...(field.step !== undefined && { step: field.step }),
	...(field.min !== undefined && { min: field.min }),
	...(field.max !== undefined && { max: field.max }),
	// the page's blur, at the end: shown as its own is
	...(field.key === 'blur' && { when: (item: VideoClip) => onPage(item) || item.to?.blur !== undefined }),
	optional: true
})

export const videoLane = defineLane<VideoClip>({
	kind: 'video',
	name: 'Video',
	// with no `for`, as long as what is left of its file once a clip of it has read its head: before, unknown (a seek
	// lands in it only in its first seconds, and the cinematic's length does not count it)
	length: (clip) => clip.for ?? lengthOfFile(clip),
	read: readVideo,
	run(cut, clip, from) {
		const video = playVideo(cut, clip, from)
		// what code reaches of it (`cut.running`, the hooks `lane:video:start`): its element, its time, its end
		return video && { stop: video.stop, handle: video, ended: video.ended }
	},
	editor: {
		hint: 'A video file played over the scene for a stretch: in a box of the screen or the whole of it, moved, styled and brought in and out over the clip, in time with the cinematic',
		color: '#d68c6c',
		icon: 'play',
		fields: [
			...PLAIN_FIELDS,
			// where it goes, and how it looks, at its end: every number of the box and the look, after its own
			...PLAIN_FIELDS.filter((field) => EASED.has(field.key)).map(endOf),
			{ key: 'ease', kind: 'ease', label: 'Ease', optional: true },
			{
				key: 'layer',
				kind: 'choice',
				label: 'Layer',
				options: LAYERS,
				optional: true,
				hint: 'picture (when left out): in the picture, under the screen lane’s fade, bars and tint; screen: an element over the picture; hud: over everything'
			},
			{ key: 'for', kind: 'seconds', label: 'For', hint: 'Until the file ends when left out' }
		],
		media: (clip) => (clip.video ? { kind: 'video', name: clip.video, from: clip.start } : undefined),
		label: (clip) => clip.video || 'video'
	}
})
