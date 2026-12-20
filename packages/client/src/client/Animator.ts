import type { AnimationKind, BlendDef, ClipMask, ModelDef } from './looks'

/**
 * The animations of the KayKit characters (2.0, with their rig's clips: the characters of `@v12-engine/assets`), which
 * is what a model is played with when its `ModelDef.animations` does not name its own
 */
export const ANIMATION_DEFAULTS: Record<AnimationKind, string> = {
	idle: 'Idle_A',
	walk: 'Running_A',
	attack: 'Melee_1H_Attack_Chop',
	cast: 'Ranged_Magic_Shoot',
	channel: 'Ranged_Magic_Spellcasting_Long',
	work: 'Chop',
	death: 'Death_A',
	sleep: 'Idle_B'
}

/** The kinds of animation a model maps (`ModelDef.animations`), which a clip can be asked for by (`'attack'`) instead of by its name */
const KINDS = new Set<string>(Object.keys(ANIMATION_DEFAULTS))

/**
 * Whether a word is a kind of animation (`idle`, `walk`, `attack`, `cast`, `channel`, `work`, `death`, `sleep`) rather
 * than the name of a clip
 *
 * @beta
 */
export function isAnimationKind(name: string): name is AnimationKind {
	return KINDS.has(name)
}

/** Seconds one animation takes to give way to the next: a pose melts into the other rather than jumping to it */
const BLEND_TIME = 0.16

type Loop = 'idle' | 'walk' | 'sleep'

/** How much faster or slower than it was made a part of a clip timed to a blow is played, at most */
const FIT_LIMITS: [number, number] = [0.25, 4]

/** Where the blow lands in an attack clip, as a share of it, when the clip has no `hit` mark (`ClipDef.marks`) */
const HIT_AT = 0.4

/**
 * Where a mark of a clip is, as a share of the clip (`ClipDef.marks` of `ModelDef.clips`), or nothing where the model
 * says none by that name
 *
 * @beta
 */
export function clipMarkAt(model: ModelDef, clip: string, name: string): number | undefined {
	return model.clips?.[clip]?.marks?.find((mark) => mark.name === name)?.at
}

/**
 * Where the blow lands in a clip, as a share of it: its `hit` mark (`ClipDef.marks`), else two fifths in
 *
 * @beta
 */
export function hitAtOf(model: ModelDef, clip: string): number {
	const at = clipMarkAt(model, clip, 'hit')
	return at === undefined ? HIT_AT : Math.min(Math.max(at, 0), 1)
}

/**
 * A mark of a clip as it will be reached: its name and the seconds into the clip as it is played (the clip's marks are
 * shares of it, `ClipDef.marks`)
 *
 * @internal
 */
export interface PlannedMark {
	name: string
	/** Seconds from the start of the playing */
	in: number
}

/**
 * The marks of a clip in the order they are reached, with the seconds each comes at as the clip is played: at one speed
 * (`ratio`, from `from` seconds of the clip in) or about its blow, the part before the blow at `before` and the part
 * after at `after` (`fitAboutHit`). A mark before where it starts from is not reached
 *
 * @internal
 */
export function planMarks(
	model: ModelDef,
	clip: string,
	length: number,
	speed: { ratio: number; from?: number } | { hitAt: number; before: number; after: number; toHit: number }
): PlannedMark[] {
	const marks = model.clips?.[clip]?.marks
	if (!marks?.length) return []
	const planned: PlannedMark[] = []
	for (const mark of marks) {
		const share = Math.min(Math.max(mark.at, 0), 1)
		let seconds: number
		if ('ratio' in speed) seconds = (share * length - (speed.from ?? 0)) / speed.ratio
		else {
			const into = length * Math.min(Math.max(speed.hitAt, 0), 1)
			const at = share * length
			seconds = at <= into ? at / speed.before : speed.toHit + (at - into) / speed.after
		}
		if (seconds >= 0) planned.push({ name: mark.name, in: seconds })
	}
	return planned.sort((a, b) => a.in - b.in)
}

/**
 * Seconds one clip takes to give way to another, as a model's `blends` say (`BlendDef`): `from` and `to` are each the
 * words the clip goes by (its name and the kinds mapped to it); the row that names the most of the two wins, the first of
 * those alike, and 0.16 where none does
 *
 * @beta
 */
export function blendSeconds(blends: readonly BlendDef[] | undefined, from: readonly string[], to: readonly string[]): number {
	let best: { seconds: number; named: number } | undefined
	for (const blend of blends ?? []) {
		if (blend.from !== undefined && !from.includes(blend.from)) continue
		if (blend.to !== undefined && !to.includes(blend.to)) continue
		const named = (blend.from !== undefined ? 1 : 0) + (blend.to !== undefined ? 1 : 0)
		if (!best || named > best.named) best = { seconds: blend.seconds, named }
	}
	return best && best.seconds >= 0 ? best.seconds : BLEND_TIME
}

/**
 * How an action timed to a moment (the blow of an attack, a spell going off) is played
 *
 * @beta
 */
export interface ActionOptions {
	/**
	 * Seconds after the blow the clip's rest is fitted to: the attack's recovery (`AttackDef.recovery`). What is left of
	 * `seconds` after the blow when left out or 0
	 */
	recovery?: number
	/** Played while the unit walks (an attack fired on the move): walking does not cut it short */
	walks?: boolean
	/**
	 * The part of the body it plays on (`ClipMask`), over what the unit keeps doing on the rest: the clip's own
	 * (`ClipDef.mask`) when left out, `null` for the whole body whatever the clip says
	 */
	mask?: ClipMask | null
	/**
	 * How fast it plays (`AttackLook.speed`, `CastLook.speed`): a factor on the speed it is fitted with (within 0.25x-4x
	 * of the clip's own), or `fixed` for the clip's own pace, not fitted to the moment. Fitted as it is when left out
	 */
	speed?: number | 'fixed'
}

/**
 * A clip timed about its blow (`ModelDef.hitAt` of its `length`): the part before the blow fitted to the windup
 * (`hit` seconds), the part after to `after` seconds (the recovery, or the rest of the attack's period), each as fast
 * as that takes within `FIT_LIMITS`. Gives the speed of each part, the seconds to the blow and to the end as played,
 * and whether a part had to be held within the limits
 *
 * @beta
 */
export function fitAboutHit(
	length: number,
	hitAt: number,
	hit: number,
	after?: number,
	speed = 1
): { before: number; after: number; toHit: number; left: number; clamped: boolean } {
	const [low, high] = FIT_LIMITS
	const into = length * Math.min(Math.max(hitAt, 0), 1)
	const rest = length - into
	// a factor on the fitted speed (`ActionOptions.speed`): the clip faster or slower than the swing, within the limits
	const factor = speed > 0 && Number.isFinite(speed) ? speed : 1
	const wanted = into > 0 ? (into / hit) * factor : undefined
	const wantedAfter = after && after > 0 && rest > 0 ? (rest / after) * factor : undefined
	const first = Math.min(Math.max(wanted ?? wantedAfter ?? factor, low), high)
	const second = Math.min(Math.max(wantedAfter ?? first, low), high)
	const clamped = (wanted !== undefined && wanted !== first) || (wantedAfter !== undefined && wantedAfter !== second)
	return { before: first, after: second, toHit: into / first, left: into / first + rest / second, clamped }
}

/**
 * Seconds from now to each mark of what a unit does once that it has not reached, by name (the first of a name)
 *
 * @internal
 */
export function pendingOf(action: { fire?: readonly PlannedMark[]; time: number } | undefined): Record<string, number> {
	const out: Record<string, number> = {}
	for (const mark of action?.fire ?? []) if (!(mark.name in out)) out[mark.name] = Math.max(mark.in - action!.time, 0)
	return out
}

/**
 * Why a clip played on demand ended (`ClipOptions.onEnd`): it played to its end (`'done'`), it was stopped
 * (`stopClip`, `'stopped'`), or something else took the unit's body (another clip, its death, a fall: `'replaced'`)
 *
 * @beta
 */
export type ClipStop = 'done' | 'stopped' | 'replaced'

/**
 * How a clip is played on demand (`playClip`)
 *
 * @beta
 */
export interface ClipOptions {
	/** Seconds it takes. Its own speed when left out */
	seconds?: number
	/** Over and over, until another clip is played or it is stopped (`stopClip`, `release`): for a cutscene, a cheer, a pose held */
	loop?: boolean
	/** Moments of the clip, as a part of its length (0.4: two fifths in), and what happens at each: the hit of a swing */
	marks?: { at: number; run: () => void }[]
	/**
	 * Once it is over, told once with why (`ClipStop`): played to its end, stopped, or cut off by something else. A loop
	 * is told when it is stopped or cut off
	 */
	onEnd?: (how: ClipStop) => void
	/** Seconds into the clip it starts from: a cinematic seeked into the middle of it */
	from?: number
	/**
	 * The part of the body it plays on (`ClipMask`: `'upper'`, `'lower'`, bones by name), layered over what the unit keeps
	 * doing on the rest (a wave while it walks); the clip's own (`ClipDef.mask`) when left out, `null` for the whole body
	 */
	mask?: ClipMask | null
	/**
	 * Only where it does nothing else now: a swing, a cast, a death or a clip of the game's are not cut for it, and it is
	 * not played (a flinch as it is struck, `HitLook.clip`)
	 */
	unlessBusy?: boolean
}

/**
 * Where a unit's animation is, handed over as it is drawn another way: from a copy among its crowd's
 * (`BakedAnimator.state`) to a skeleton of its own (`Animator.resume`) as it comes up close, and back. The clip goes on
 * from the same moment of it, not from its start blended in from the skeleton's rest
 *
 * @internal
 */
export interface PlayState {
	/** The loop it keeps: of what kind, which clip, how fast */
	loop?: { kind: Loop; clip: string; ratio: number }
	/** The clip that shows now: seconds into it at its own speed, how fast it plays, whether over and over, whether backwards */
	now?: { clip: string; at: number; ratio: number; repeat: boolean; backwards: boolean }
	/** Still in the first frame of its loop (`stand`) */
	stood?: boolean
	/** What it plays once, as far as it has got (the clip that shows now) */
	action?: { left: number; time: number; toHit?: number; after?: number; attack?: boolean; walks?: boolean; fire?: PlannedMark[] }
	dead?: boolean
	lying?: boolean
}
