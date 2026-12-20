import type { SessionEvent } from '@v12-engine/engine'
import type { EntityView, GameState } from '#client/client/GameState'
import type { Ease } from '#client/client/viewTimers'

/*
 * Floating combat text, declared (indicators-plan F1): what a word or a number over the world says, how it looks, how
 * it moves and how several of it become one. A def is data (a game's file, the editor's Words panel) where it can be,
 * and code where it must: every field a value or a function of what is floated (`FloatValue`). This module is the
 * kit's reading of a def, pure and in numbers: the floats themselves (pooled, drawn) are `FloatingText`'s.
 *
 * Units: what goes up goes in world units (`up`, so a float over a tall unit and a small one rise alike in the world);
 * what goes sideways and what shakes goes in screen pixels (`x`, `y`, so it reads the same at every zoom); a scale is
 * times the def's size.
 */

/**
 * What a float is made from: the event it shows (none for one put up in code), the entity it is over, the number it
 * says, its kind (`damage`, `heal`, a game's own), and the game's own knobs
 *
 * @beta
 */
export interface FloatInput {
	/** The kind it is floated as (`damage`, `xp`, a game event's id, `custom`) */
	kind: string
	/** The session's event it is floated for, where it is one */
	event?: SessionEvent
	/** The unit it floats over, where it has one */
	entity?: EntityView
	/** The number it is about: the damage, the healing, the experience. Merged floats carry the merged number */
	amount?: number
	/** Who did it, when known: an entity's id */
	source?: number
	/** The game as this screen knows it */
	state?: GameState
	/** Words and numbers its def's words fill in by braces (`{name}`, `{level}`, `{resource}`) and its functions read */
	params?: Readonly<Record<string, unknown>>
}

/**
 * A field of a float: a value, or a function of what is floated (`({ amount }) => \`-${amount}\``)
 *
 * @beta
 */
export type FloatValue<T> = T | ((input: FloatInput) => T)

/**
 * How a float looks: its font, size, colour, outline, a box behind it, an icon before it
 *
 * @beta
 */
export interface FloatStyle {
	/** A CSS font family (`'"Cinzel", serif'`): the overlay's when left out. The size is `size` */
	font?: string
	/** A CSS font weight: 700 when left out */
	weight?: number | 'normal' | 'bold'
	/**
	 * Pixels (screen pixels at a pixel ratio of 1): 17 when left out. In the world (`render: 'world'`), 36 pixels are a
	 * world unit (`FLOAT_WORLD_PIXELS`), and it is smaller as it is further
	 */
	size?: FloatValue<number>
	/** CSS colour: white when left out */
	color?: FloatValue<string>
	/** The outline: a colour and a width in pixels, black 3 when left out; false for none */
	stroke?: { color?: string; width?: number } | false
	/** A box behind the words: none when left out */
	background?: { color: string; padding?: number; radius?: number } | false
	/** A picture before the words: a path in the game's files */
	icon?: FloatValue<string | undefined>
	/** 0 to 1, times the fading: 1 when left out */
	opacity?: number
	/**
	 * Lit by the scene's light, darker at night and in shade, for a float drawn in the world (`render: 'world'`): its
	 * own colours whatever the light when left out
	 */
	lit?: boolean
}

/**
 * A float's offset, size and opacity at a time: what the motions add up to
 *
 * @beta
 */
export interface FloatPose {
	/** World units up from where it started */
	up: number
	/** Screen pixels to the right */
	x: number
	/** Screen pixels down */
	y: number
	/** Times the style's size */
	scale: number
	/** 0 to 1 */
	opacity: number
}

/**
 * A name of the client's eases (`kit.eases`, the cinematics' `EaseRegistry`: `linear`, `outQuad`, `outBack`, a
 * game's own), or a curve of its own: a function of the time alone, read once at 1,024 steps the first time a float
 * moves by it, and between those as it moves
 *
 * @beta
 */
export type FloatEase = string | Ease

/**
 * How a float moves: each a primitive with an ease over the float's life (or over its own `seconds`), or the game's own
 * function of time. Several are added up (offsets) and multiplied (scale, opacity)
 *
 * @beta
 */
export type FloatMotion =
	/** World units up over the life */
	| { rise: number; ease?: FloatEase }
	/** Sideways in screen pixels and up in world units, over the life */
	| { drift: { x: number; up?: number }; ease?: FloatEase }
	/** Lobbed: sideways in pixels and up to `height` world units and down again, over the life */
	| { arc: { x: number; height: number }; ease?: FloatEase }
	/** Its size from `from` to `to` times over `seconds`, then kept at `to` */
	| { pop: { from: number; to?: number; seconds: number; ease?: FloatEase } }
	/** Bounces `times` times, `height` world units at first, lower each time, over `seconds` (the life when left out) */
	| { bounce: { height: number; times?: number; seconds?: number } }
	/** Shakes `amount` pixels, less and less, over `seconds` */
	| { shake: { amount: number; seconds: number } }
	/**
	 * Its size times so much the whole life: a bigger number for a bigger hit, as a number, a function of what is
	 * floated, or by the amount as data (`{ small: 10, big: 400, most: 1.6 }`, as `byAmount` does)
	 */
	| { scaleBy: FloatValue<number> | FloatByAmount }
	/** The game's own: given the time (0 to 1 of the life) and the float, says how far it is from where it started */
	| { custom: (t: number, at: FloatClock, input: FloatInput) => Partial<FloatPose> }

/**
 * A size by the amount, as data (`FloatMotion.scaleBy`): 1 at `small` and below, `most` at `big` and above, by the
 * logarithm between
 *
 * @beta
 */
export interface FloatByAmount {
	/** The amount at and below which it is its own size */
	small: number
	/** The amount at and above which it is the most */
	big: number
	/** Times its size at `big` */
	most: number
}

/**
 * The times a motion is read at: how far along the life (0 to 1), seconds since the float started (or its life was
 * started over), seconds since it was last merged into (`merge`), the life in seconds, how many merges
 *
 * @beta
 */
export interface FloatClock {
	/** How far along its life, 0 to 1 */
	t: number
	/** Seconds since it was put up, or its life started over */
	age: number
	/** Seconds since it was last merged into or told a new number */
	sinceUpdate: number
	/** Its life, in seconds */
	seconds: number
	/** How many times it was merged into (or told a new number) since it was put up: 0 when left out */
	merges?: number
}

/**
 * How several floats of the same key become one (a hit every tenth of a second: one number that grows), counted up as
 * it grows
 *
 * @beta
 */
export interface FloatMerge {
	/**
	 * What makes two floats one: the entity they are over (default), the entity and the kind, who did it, or a key of
	 * the game's own. Floats of different defs are never one
	 */
	key?: 'entity' | 'entity+kind' | 'source' | ((input: FloatInput) => string | undefined)
	/** Seconds after the last one within which a new one joins it rather than starting its own: 0.8 when left out */
	window?: number
	/** The number merged: the amounts added (default), how many times it was hit, the largest */
	mode?: 'sum' | 'count' | 'max'
	/**
	 * Seconds over which the number shown runs from what it says to the new one, by whole numbers (50, 51, … 55);
	 * 0.25 when left out; false to show the new one at once
	 */
	countUp?: number | false
	/** Played again from its start on every merge (a pop): none when left out */
	pulse?: FloatMotion | readonly FloatMotion[] | false
	/** Whether a merge starts the life over: yes when left out */
	restart?: boolean
}

/**
 * A floating word or number (`GameView.hud.floats`, `client.floats.show`): what it says, how it looks and moves, for how
 * long, and how several of it become one
 *
 * @beta
 */
export interface FloatDef {
	/**
	 * The words: a string, or a function of what is floated; the amount (`42`) when left out. A string fills in what is
	 * floated where it names it in braces: `{amount}` (the number, whole), `{+amount}` (with its sign: `+12`, `-35`),
	 * and any of the input's `params` (`{name}`, `{level}`, `{resource}`): `'-{amount}'`, `'Level {amount}'`
	 */
	text?: FloatValue<string>
	/** How it looks: font, size, colour, outline, a box, an icon */
	style?: FloatStyle
	/** How it moves: up 1.5 world units when left out */
	motion?: FloatMotion | readonly FloatMotion[]
	/** Seconds it lives: 1.4 when left out */
	seconds?: FloatValue<number>
	/** How it goes at the end: fading out (default), shrinking away, or not at all */
	fade?: 'out' | 'shrink' | 'none'
	/** Where it starts on the entity: over its head (default), its middle, its feet; a float with no entity, at its point */
	at?: 'head' | 'chest' | 'feet'
	/** Screen pixels from there, to the right and down */
	offset?: { x?: number; y?: number }
	/** Pixels: a random sideways start within so much, so that floats of one entity do not cover each other */
	spread?: number
	/** Several of it as one: none when left out (each float its own) */
	merge?: FloatMerge
	/** With its entity as it moves (default), or where it started */
	follow?: boolean
	/**
	 * How it is drawn: on the overlay canvas with the plates (default), as an element of the page over the world, in
	 * the world itself (`'world'`: a plane facing the camera, hidden by what stands before
	 * it, fogged by the scene's fog, lit where its style says, smaller as it is further; a number counting up drawn
	 * again ten times a second at most), or by the game's own drawing on the overlay
	 */
	render?: 'canvas' | 'dom' | 'world' | FloatDraw
	/** Cells from what the camera looks at past which it is not put up: always when left out */
	within?: number
	/** At most so many of this def up at once, the oldest let go: none when left out */
	most?: number
}

/**
 * A float drawn by the game (`FloatDef.render`): the overlay's context, moved to where the float is and scaled, its
 * words as they are now, the float's pose and style
 *
 * @beta
 */
export type FloatDraw = (
	ctx: CanvasRenderingContext2D,
	float: { text: string; value?: number; pose: FloatPose; size: number; color: string; input: FloatInput }
) => void

/**
 * A def as it is read for one float: every field a value
 *
 * @internal
 */
export interface ReadFloat {
	/** The words, filled in */
	text: string
	/** Its size in style pixels */
	size: number
	/** Its CSS colour */
	color: string
	/** The picture before the words, where there is one */
	icon?: string
	/** Its life, in seconds */
	seconds: number
	/** The number its words count, when they are a number's (the amount) */
	value?: number
}

/**
 * The defaults of the kit, as `FloatingText` used them before there were defs
 *
 * @internal
 */
export const FLOAT_DEFAULTS = {
	seconds: 1.4,
	size: 17,
	color: '#ffffff',
	rise: 1.5,
	window: 0.8,
	countUp: 0.25
} as const

/**
 * A field as it is for this float: read from the input when it is a function of it
 *
 * @internal
 */
export function readValue<T>(value: FloatValue<T> | undefined, input: FloatInput): T | undefined {
	return typeof value === 'function' ? (value as (input: FloatInput) => T)(input) : value
}

/**
 * A def read for one float: its words (the amount, rounded, when it says none), size, colour, icon, life
 *
 * @internal
 */
export function readFloat(def: FloatDef, input: FloatInput): ReadFloat {
	const value = input.amount === undefined ? undefined : Math.round(input.amount)
	const words = readValue(def.text, input)
	const text = words === undefined ? (value === undefined ? '' : String(value)) : words.includes('{') ? fillWords(words, value, input) : words
	return {
		text,
		size: readValue(def.style?.size, input) ?? FLOAT_DEFAULTS.size,
		color: readValue(def.style?.color, input) ?? FLOAT_DEFAULTS.color,
		icon: readValue(def.style?.icon, input),
		seconds: Math.max(readValue(def.seconds, input) ?? FLOAT_DEFAULTS.seconds, 0.05),
		value
	}
}

/** What braces name in a float's words, filled in: `{amount}`, `{+amount}`, a param's */
const BRACES = /\{(\+?)([\w.-]+)\}/g

/** Words with braces, cut once into what is said as it is (strings) and what is filled in (`[sign, name]`) */
const TEMPLATES = new Map<string, readonly (string | readonly [boolean, string])[]>()
function templateOf(words: string): readonly (string | readonly [boolean, string])[] {
	let parts = TEMPLATES.get(words)
	if (parts) return parts
	const out: (string | readonly [boolean, string])[] = []
	let from = 0
	for (const match of words.matchAll(BRACES)) {
		if (match.index > from) out.push(words.slice(from, match.index))
		out.push([match[1] === '+', match[2]])
		from = match.index + match[0].length
	}
	if (from < words.length) out.push(words.slice(from))
	// (a game's words are few: a bound all the same)
	if (TEMPLATES.size > 512) TEMPLATES.clear()
	TEMPLATES.set(words, (parts = out))
	return parts
}

/**
 * A float's words with what they name in braces filled in (`FloatDef.text`): `{amount}` the number, whole; `{+amount}`
 * with its sign; any other name the input's param of that name (nothing where it has none). Spaces at the ends cut off.
 * The words are cut once, then put together as each number comes (a count up reads them again for every number)
 *
 * @internal
 */
export function fillWords(words: string, value: number | undefined, input: Pick<FloatInput, 'params'>): string {
	let out = ''
	for (const part of templateOf(words)) {
		if (typeof part === 'string') out += part
		else if (part[1] === 'amount') {
			const amount = value ?? 0
			out += part[0] && amount > 0 ? `+${amount}` : `${amount}`
		} else {
			const param = input.params?.[part[1]]
			if (param !== undefined && param !== null) out += String(param)
		}
	}
	return out.trim()
}

/**
 * The key a float merges by (`FloatMerge.key`), or nothing for one that merges with none: no merge in the def, or
 * nothing to key it by (no entity, no source)
 *
 * @internal
 */
export function mergeKey(def: FloatDef, input: FloatInput): string | undefined {
	const merge = def.merge
	if (!merge) return undefined
	const key = merge.key ?? 'entity'
	if (typeof key === 'function') return key(input)
	const entity = input.entity?.id
	if (key === 'source') return input.source === undefined ? undefined : `s${input.source}:${input.kind}`
	if (entity === undefined) return undefined
	return key === 'entity+kind' ? `e${entity}:${input.kind}` : `e${entity}`
}

/**
 * The number of a merge: the amounts added, the hits counted, the largest (`FloatMerge.mode`)
 *
 * @internal
 */
export function mergedAmount(mode: FloatMerge['mode'], before: number, count: number, amount: number): number {
	if (mode === 'count') return count
	if (mode === 'max') return Math.max(before, amount)
	return before + amount
}

/**
 * The number shown as it counts toward `target` (`FloatMerge.countUp`): moved by `rate` a second (how far it had to
 * go over the seconds it was given), whole numbers shown on the way, never past the target. `counted` is the exact
 * number so far, kept by the caller; the one to show is its whole part toward where it started
 *
 * @internal
 */
export function countTo(counted: number, target: number, rate: number, dt: number): number {
	if (counted === target || rate <= 0) return target
	const step = rate * dt
	return counted < target ? Math.min(counted + step, target) : Math.max(counted - step, target)
}

/**
 * The rate a count runs at to get from `from` to `target` in `seconds` (`FloatMerge.countUp`): at least one a frame of
 * a 60 Hz screen's worth so a short count is still seen number by number
 *
 * @internal
 */
export function countRate(from: number, target: number, seconds: number | false | undefined): number {
	const over = seconds === false ? 0 : (seconds ?? FLOAT_DEFAULTS.countUp)
	if (over <= 0) return Number.POSITIVE_INFINITY
	return Math.abs(target - from) / over
}

/**
 * The number a count shows: its whole part toward where it started (counting up, 50.7 shows 50; down, 50.3 shows 51),
 * so every number on the way is shown and the last is the target
 *
 * @internal
 */
export const countShown = (counted: number, target: number): number => (counted <= target ? Math.floor(counted + 1e-9) : Math.ceil(counted - 1e-9))

const clamp01 = (value: number) => Math.min(Math.max(value, 0), 1)

/** Steps a curve a float moves by is sampled at: read between two, as near the curve as a ten-thousandth */
const CURVE_STEPS = 1024
/** Each curve's samples, made the first time a float moves by it (a curve is a function of the time alone) */
const curveSamples = new WeakMap<Ease, Float64Array>()

function samplesOf(ease: Ease): Float64Array {
	let samples = curveSamples.get(ease)
	if (!samples) {
		samples = new Float64Array(CURVE_STEPS + 1)
		for (let i = 0; i <= CURVE_STEPS; i++) samples[i] = ease(i / CURVE_STEPS)
		curveSamples.set(ease, samples)
	}
	return samples
}

/**
 * A float's pose with nothing moved: where it starts, its size, all there
 *
 * @internal
 */
export const restPose = (): FloatPose => ({ up: 0, x: 0, y: 0, scale: 1, opacity: 1 })

/**
 * Where a float is at a time, from its motions, its fade and its pulse (on a merge): offsets added, scales and
 * opacities multiplied. `eases` names the curves (`kit.eases.of`). Written into `out`, which is given back
 *
 * @internal
 */
export function floatPoseAt(
	def: FloatDef,
	clock: FloatClock,
	input: FloatInput,
	eases: (ease?: FloatEase) => Ease,
	out: FloatPose = restPose()
): FloatPose {
	out.up = 0
	out.x = 0
	out.y = 0
	out.scale = 1
	out.opacity = 1
	// (a motion alone or a list: no list made for the one, as this runs for every float every frame)
	const motions = def.motion ?? DEFAULT_MOTION
	if (Array.isArray(motions)) for (const motion of motions) move(motion, clock, false, input, eases, out)
	else move(motions as FloatMotion, clock, false, input, eases, out)
	const pulse = def.merge?.pulse
	if (pulse && (clock.merges ?? 0) > 0) {
		// a merge's pulse is read from the last merge on; the first showing is the def's own motions'
		if (Array.isArray(pulse)) for (const motion of pulse) move(motion, clock, true, input, eases, out)
		else move(pulse as FloatMotion, clock, true, input, eases, out)
	}
	const t = clamp01(clock.t)
	const fade = def.fade ?? 'out'
	if (fade === 'out') out.opacity *= 1 - t * t
	else if (fade === 'shrink') out.scale *= 1 - t * t
	out.opacity *= def.style?.opacity ?? 1
	return out
}

const DEFAULT_MOTION: readonly FloatMotion[] = [{ rise: FLOAT_DEFAULTS.rise }]

/**
 * One motion added to a pose, read at the clock's time, or from its last merge on (`pulse`). The times are read from the
 * clock here, not handed in: a number that is not whole, handed to a function that is not inlined, is boxed anew for
 * every call (32 bytes a motion a float a frame, measured). For the same reason a curve is read from its samples here,
 * not called: the curves of a set differ (outQuad, outBack, a game's own), so a call to one is not inlined, and its
 * number was boxed going in and coming out (32 bytes more); nor is a function made to read them inlined here
 */
function move(motion: FloatMotion, clock: FloatClock, pulse: boolean, input: FloatInput, eases: (ease?: FloatEase) => Ease, out: FloatPose): void {
	const age = pulse ? clock.sinceUpdate : clock.age
	const along = clamp01(pulse ? clock.sinceUpdate / clock.seconds : clock.t)
	// the motions on a curve: its value at their time, read between two of its samples
	let e = 0
	if ('rise' in motion || 'drift' in motion || 'arc' in motion || 'pop' in motion) {
		const pop = 'pop' in motion ? motion.pop : undefined
		const samples = samplesOf(eases(pop ? pop.ease : (motion as { ease?: FloatEase }).ease))
		const at = (pop ? (pop.seconds > 0 ? clamp01(age / pop.seconds) : 1) : along) * CURVE_STEPS
		const i = Math.min(Math.floor(at), CURVE_STEPS - 1)
		e = samples[i] + (samples[i + 1] - samples[i]) * (at - i)
	}
	if ('rise' in motion) out.up += motion.rise * e
	else if ('drift' in motion) {
		out.x += motion.drift.x * e
		out.up += (motion.drift.up ?? 0) * e
	} else if ('arc' in motion) {
		out.x += motion.arc.x * e
		out.up += motion.arc.height * 4 * e * (1 - e)
	} else if ('pop' in motion) {
		const { from, to = 1 } = motion.pop
		out.scale *= from + (to - from) * e
	} else if ('bounce' in motion) {
		const { height, times = 2, seconds } = motion.bounce
		const p = seconds ? clamp01(age / seconds) : along
		// `times` hops in the time, each lower by half: |sin| of a hop, its height halved each time
		const hop = Math.min(Math.floor(p * times), times - 1)
		const within = p * times - hop
		out.up += p >= 1 ? 0 : height * 0.5 ** hop * Math.sin(Math.PI * within)
	} else if ('shake' in motion) {
		const { amount, seconds } = motion.shake
		if (age < seconds) {
			const left = 1 - age / seconds
			out.x += Math.sin(age * 71) * amount * left
			out.y += Math.cos(age * 53) * amount * left * 0.5
		}
	} else if ('scaleBy' in motion) {
		const by = motion.scaleBy
		// (the def's object and the input handed over, not their numbers: a number not whole handed to a function is boxed)
		out.scale *= typeof by === 'object' ? scaleOf(by, input) : (readValue(by, input) ?? 1)
	} else if ('custom' in motion) {
		const pose = motion.custom(along, clock, input)
		out.up += pose.up ?? 0
		out.x += pose.x ?? 0
		out.y += pose.y ?? 0
		out.scale *= pose.scale ?? 1
		out.opacity *= pose.opacity ?? 1
	}
}

/**
 * A bigger number for a bigger hit: 1 at `small` and below, `most` at `big` and above, by the logarithm between
 * (`{ scaleBy: byAmount(10, 500, 1.6) }`)
 *
 * @beta
 */
export function byAmount(small: number, big: number, most: number): (input: FloatInput) => number {
	const by: FloatByAmount = { small, big, most }
	return (input) => scaleOf(by, input)
}

/** The size of a float by its amount: 1 at `small`, `most` at `big`, by the logarithm between */
function scaleOf(by: FloatByAmount, input: FloatInput): number {
	const { small, big, most } = by
	const value = Math.abs(input.amount ?? 0)
	if (value <= small || small <= 0) return 1
	if (value >= big) return most
	return 1 + ((most - 1) * Math.log(value / small)) / Math.log(big / small)
}
