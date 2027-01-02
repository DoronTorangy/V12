/**
 * What a unit's skeleton plays, on the renderer's own players of clips (`skeleton.ts`): the client's `Animator`
 * (`client/Animator.ts`) line for line where it is logic, its Babylon `AnimationGroup` a `ClipPlayer` and its
 * `AnimationGroupMask` the nodes a player writes. A loop for what the unit keeps doing (standing, walking,
 * sleeping), what it does once over it (an attack fitted about its blow, a cast, work), a clip of the game's
 * (`playClip`), clips on a part of the body over the loop (`ClipMask`), falling and getting up, dying, held still
 * (a hit-stop, out of view), the marks of a clip told as they are reached, and where it is carried between a
 * skeleton and a baked copy (`state`, `resume`).
 *
 * Kept beside the client's while both renderers draw the game: the one file once the client is drawn by this one.
 */
import { errorFields } from '@v12-engine/engine'
import { type MaskBone, maskedBones, maskKey } from '#client/client/clipMask'
import { clientLog } from '#client/client/log'
import type { AnimationKind, BlendDef, ClipMask, ModelDef } from '#client/client/looks'
import type { ClipPlayer } from './skeleton'

type AnimationGroup = ClipPlayer
/** The nodes a clip on a part of the body writes */
type AnimationGroupMask = Uint8Array

/**
 * A skeleton's clips, made for it as they are first played: a rig has some fifty, and a unit plays a handful
 */
export interface LazyClips {
	/** Every clip's name, in the order of the file: the first of a name */
	readonly names: readonly string[]
	/** The player of that clip on the unit's own skeleton, made the first time; nothing where there is no such clip */
	make(name: string): ClipPlayer | undefined
	/** The rig as the masks read it, and the nodes of it a set of names keeps */
	readonly bones: readonly MaskBone[]
	mask(kept: ReadonlySet<string>): Uint8Array
}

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

/** How far a model of scale 1 gets in a second with the walk played at normal speed */
const STRIDE = 5.5
/** Seconds one animation takes to give way to the next: a pose melts into the other rather than jumping to it */
const BLEND_TIME = 0.16
/** How long a frame is taken to be until the first one has been measured */
const USUAL_FRAME = 1 / 60
/** How far before its end, in seconds, a clip shown at its end stands (`show`) */
const LAST_MOMENT = 1e-3

type Loop = 'idle' | 'walk' | 'sleep'
type Action = Exclude<AnimationKind, Loop>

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
 * @beta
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

/** Where a layered clip's bones are written after the loop's, so that the clip has the last word on them (`AnimationGroup.playOrder`) */
const OVER = 1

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

/** The clips a warning was given for, each once: by the model's file and the clip */
const warned = new Set<string>()

/** Says once a clip of a model that cannot be fitted to its attack within the limits */
function warnClamped(model: ModelDef, clip: string, length: number, hit: number, after: number | undefined): void {
	const key = `${model.src}\n${clip}`
	if (warned.has(key)) return
	warned.add(key)
	const at = hitAtOf(model, clip)
	clientLog.warn(
		'animation',
		`The attack clip "${clip}" of ${model.src} (${length.toFixed(2)} s, its blow at ${Math.round(at * 100)}%) cannot be fitted to a windup of ${hit.toFixed(2)} s` +
			(after ? ` and ${after.toFixed(2)} s after it` : '') +
			`: it is played at ${FIT_LIMITS[0]}x to ${FIT_LIMITS[1]}x at most, so the blow on the screen is off the simulation's. Set the attack's damage point or the clip's hit mark in Model Setup (Fit the clip to the attack)`,
		{ model: model.src, clip, length, hitAt: at, windup: hit, after }
	)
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
 * @beta
 */
export interface PlayState {
	/** The loop it keeps: of what kind, which clip, how fast */
	loop?: { kind: Loop; clip: string; ratio: number }
	/** The clip that shows now: seconds into it at its own speed, how fast it plays, whether over and over, whether backwards */
	now?: { clip: string; at: number; ratio: number; repeat: boolean; backwards: boolean }
	/** Still in the first frame of its loop (`stand`) */
	stood?: boolean
	/** What it plays once, as far as it has got (the clip that shows now) */
	action?: {
		left: number
		time: number
		toHit?: number
		after?: number
		attack?: boolean
		walks?: boolean
		struck?: boolean
		flinch?: boolean
		fire?: PlannedMark[]
	}
	dead?: boolean
	lying?: boolean
}

/**
 * Plays the animations of one unit: a loop for what it keeps doing, like standing or walking, and
 * on top of that what it does once, like a swing, after which it goes back to the loop.
 *
 * @beta
 */
export class Animator {
	private readonly groups = new Map<string, AnimationGroup>()
	private loop?: { kind: Loop; group: AnimationGroup }
	private action?: {
		group: AnimationGroup
		left: number
		length?: number
		marks?: { at: number; run: () => void }[]
		onEnd?: (how: ClipStop) => void
		/** Played on demand (`playClip`), not by the game: what `stopClip` stops */
		onDemand?: boolean
		/** An attack, which walking or its swing called off cuts short (`cancelAttack`) */
		attack?: boolean
		/** Played while the unit walks: walking does not cut it */
		walks?: boolean
		/** The attack's blow has landed: what is left of it is the recovery, which a flinch may take the place of (`flinch`) */
		struck?: boolean
		/** A flinch: walking cuts it short, as whatever the unit does next does */
		flinch?: boolean
		/** Seconds to the blow, while it has not come: the clip is played at `after` from then */
		toHit?: number
		after?: number
		/** The model's marks of the clip not reached yet, and the seconds it has been playing (`onMark`) */
		fire?: PlannedMark[]
		time: number
		/** Played on a part of the body (`ClipMask`), the loop going on under it on the rest: the loop is not stopped for it, nor cut by it */
		layered?: boolean
	}
	/** Where a looped clip is, as a share of it, for the marks it passes: footsteps (`onMark`) */
	private phase?: { group: AnimationGroup; at: number }
	/**
	 * Told each mark of the clip being played as it is reached, with its clip: `hit` when the blow lands, `foot` when a foot
	 * comes down, `fx:<name>` and the model's own (`ClipDef.marks`). Loops are told only while the unit is in view
	 */
	onMark?: (mark: string, clip: string) => void
	/** A clip played over and over on demand: what the unit keeps doing waits until it is released */
	private held?: AnimationGroup
	/** Whether the held clip is one shown at a moment (`show`): it stands where it was put, and nothing sets it going (coming into view, the end of a hit-stop) */
	private heldShown = false
	/** The held clip plays on a part of the body (`ClipMask`): the loop goes on under it */
	private heldLayered = false
	/** Who is told as the held clip ends (`ClipOptions.onEnd`) */
	private heldEnd?: (how: ClipStop) => void
	/** The clips that ended while the animator changed, told once it has (what is told may play another at once) */
	private ends: { tell: (how: ClipStop) => void; how: ClipStop }[] = []
	/** The masks the clips are played with, made once each (`maskFor`), by what they keep */
	private readonly masks = new Map<string, AnimationGroupMask>()
	/** The mask each group plays with now, in the model's words (`ClipMask`): what another animator taking over plays it with */
	private readonly asked = new WeakMap<AnimationGroup, ClipMask>()
	private dead = false
	/** Knocked down: it lies where it fell until it gets up, whatever it is told to keep doing */
	private lying = false
	/** Out of view: nothing is worked out until it can be seen again */
	private paused = false
	/** Seconds the last frame took. Babylon blends by a part every frame, so how big that part is depends on it */
	private frame = USUAL_FRAME
	/** The clip started last: what the next blends from (`ModelDef.blends`) */
	private current?: AnimationGroup
	/** The clip it stands still in the first frame of (`stand`) */
	private stood?: AnimationGroup
	/** Seconds it is held still for (`hold`): a hit-stop, on the screen alone */
	private stopped = 0

	/** Where in a loop that says so it starts (`ClipDef.scatter`), as a share of it: its unit's own */
	apart = 0

	constructor(
		private readonly model: ModelDef,
		/** The skeleton's clips, each made as it is first asked for (`get`) */
		private readonly lazy: LazyClips
	) {}

	/**
	 * A clip of the copy's put in the animator's hands: stopped, blended into as it starts. The first of a name wins: the
	 * clips laid from a file of clips come ahead of the model's own (`ModelDef.clipsFile`)
	 */
	private ready(group: AnimationGroup): void {
		group.stop()
		group.enableBlending = true
		if (!this.groups.has(group.name)) this.groups.set(group.name, group)
	}

	/** The clip of a name, made now where it is the copy's first time (`LazyClips`) */
	private get(name: string): AnimationGroup | undefined {
		const made = this.groups.get(name)
		if (made) return made
		const group = this.lazy.make(name)
		if (group) this.ready(group)
		return group && this.groups.get(name)
	}

	/** The name of the clip a kind is played with: the model's, else the usual one */
	private kindClip(kind: AnimationKind): string {
		return this.model.animations?.[kind] ?? ANIMATION_DEFAULTS[kind]
	}

	private group(kind: AnimationKind): AnimationGroup | undefined {
		return this.get(this.kindClip(kind))
	}

	/**
	 * A clip by what it is asked for as: its name in the file (a name wins, also one that is a kind's word), else a kind
	 * (`'attack'`: what the model maps it to, or the usual one), else the end of a name after `|` (a file that prefixes
	 * its clips)
	 */
	find(name: string): AnimationGroup | undefined {
		const exact = this.get(name)
		if (exact) return exact
		if (isAnimationKind(name)) {
			const mapped = this.group(name)
			if (mapped) return mapped
		}
		for (const each of this.clips) if (each.endsWith(`|${name}`)) return this.get(each)
		return undefined
	}

	/** Seconds a clip takes at normal speed, by its name or kind (as `playClip` finds it); nothing when the model has none such */
	seconds(clip: string): number | undefined {
		const group = this.find(clip)
		return group && this.length(group)
	}

	/** Seconds an animation takes at normal speed */
	private length(group: AnimationGroup): number {
		const rate = group.fps
		return (group.to - group.from) / rate
	}

	/** The words a clip goes by, for the blends: its name, and the kinds the model plays with it */
	private words(group: AnimationGroup): string[] {
		const words = [group.name]
		// (by name: a clip of a kind not played yet is not made for it)
		for (const kind of Object.keys(ANIMATION_DEFAULTS) as AnimationKind[])
			if (this.kindClip(kind) === group.name && this.groups.get(group.name) === group) words.push(kind)
		return words
	}

	/** The frames of a clip that are looped (`ClipDef.loop`, shares of it): the whole of it where the model says nothing */
	private loopRange(group: AnimationGroup): { from: number; to: number } {
		const loop = this.model.clips?.[group.name]?.loop
		if (!loop) return { from: group.from, to: group.to }
		const span = group.to - group.from
		const share = (value: number) => Math.min(Math.max(value, 0), 1)
		const from = group.from + span * share(loop.from)
		const to = group.from + span * share(loop.to)
		return to > from ? { from, to } : { from: group.from, to: group.to }
	}

	/**
	 * Keeps a loop going: standing, walking or sleeping. `speed` is how fast it moves, which
	 * sets how fast it walks
	 */
	/**
	 * Keeps a loop going: of a kind, or a clip by its name (`clip`) where the model has it. Walking (`speed` over 0) cuts
	 * an attack short at once: before its blow, the swing was called off; after it, its recovery is walked out of
	 */
	keep(kind: Loop, speed = 0, clip?: string): void {
		if (this.dead || this.lying || (this.held && !this.heldLayered) || this.stopped > 0) return
		const group = (clip ? this.find(clip) : undefined) ?? this.group(kind) ?? this.group('idle')
		if (!group) return
		const ratio = kind === 'walk' ? Math.min(Math.max(speed / ((this.model.stride ?? STRIDE) * this.model.scale), 0.5), 2.5) : 1
		// (an attack on the upper body alone is walked with, not cut: that is what the mask is for)
		if (kind === 'walk' && speed > 0 && ((this.action?.attack && !this.action.walks) || this.action?.flinch) && !this.action.layered) this.cut()
		const stood = this.stood
		this.stood = undefined
		if (this.loop?.group !== group) {
			const runs = this.loopRuns
			if (runs) this.loop?.group.stop()
			this.loop = { kind, group }
			if (runs) this.start(group, true, ratio)
		} else {
			group.speedRatio = ratio
			// it stood in this clip: it plays from there (held still while out of view, `setVisible` goes on with it)
			if (stood === group && !this.paused) group.restart()
			// stopped under this animator's feet (a stage that plays the groups itself): on again
			else if (!group.isStarted && this.loopRuns) this.start(group, true, ratio)
		}
	}

	/**
	 * Stands still in the first frame of the loop `keep` would play, at once and not blended in: the frame a copy of its
	 * crowd stands in (`BakedAnimator.stand`), so it looks the same at any distance. What it does once still plays, and it
	 * stands again after; `keep` plays the loop again
	 */
	stand(kind: Loop, clip?: string): void {
		if (this.dead || this.lying || (this.held && !this.heldLayered)) return
		const group = (clip ? this.find(clip) : undefined) ?? this.group(kind) ?? this.group('idle')
		if (!group) return
		if (this.loop?.group !== group) {
			if (this.loopRuns) this.loop?.group.stop()
			this.loop = { kind, group }
		}
		if ((this.action && !this.action.layered) || this.stood === group) return
		// (what blends is settled as a group starts: off before that, back on for the next to start)
		group.enableBlending = false
		this.start(group, true, 1)
		group.goToFrame(group.from)
		group.enableBlending = true
		group.pause()
		this.stood = group
	}

	/**
	 * Plays something once. `seconds` is how long it may take at most, `hit` when the moment that matters (the blow
	 * landing, the spell going off) comes, in seconds from now: the clip is timed about it (`ModelDef.hitAt`), its part
	 * before fitted to `hit`, its part after to `options.recovery` or what is left of `seconds`. `clip` names an
	 * animation of the file to play instead of the usual one for that kind
	 */
	play(kind: Action, seconds?: number, hit?: number, clip?: string, options: ActionOptions = {}): void {
		if (this.dead || this.lying) return
		this.unhold()
		// the animation of this one ability, where there is one
		const group = (clip ? this.find(clip) : undefined) ?? this.group(kind)
		if (!group) return
		const length = this.length(group)
		// on a part of the body, the loop goes on under it: a death takes the whole body whatever the clip says
		const mask = kind === 'death' ? undefined : this.maskFor(group, options.mask)
		this.layer(!!mask)
		// at its own pace (`speed: 'fixed'`): not fitted to the moment, nor to the seconds it may take
		const fixed = options.speed === 'fixed'
		const factor = typeof options.speed === 'number' ? options.speed : 1
		if (hit && hit > 0 && !fixed) {
			const after = options.recovery && options.recovery > 0 ? options.recovery : seconds && seconds > hit ? seconds - hit : undefined
			const fit = fitAboutHit(length, hitAtOf(this.model, group.name), hit, after, factor)
			if (fit.clamped && kind === 'attack' && factor === 1) warnClamped(this.model, group.name, length, hit, after)
			this.start(group, false, fit.before, false, 0, mask)
			const hitAt = hitAtOf(this.model, group.name)
			this.action = {
				group,
				left: fit.left,
				toHit: fit.toHit,
				after: fit.after,
				time: 0,
				fire: planMarks(this.model, group.name, length, { hitAt, before: fit.before, after: fit.after, toHit: fit.toHit })
			}
		} else {
			let ratio = 1
			if (seconds && seconds > 0 && !fixed) ratio = Math.max(ratio, length / seconds)
			if (!fixed) ratio = Math.min(Math.max(Math.min(Math.max(ratio, 0.5), 3) * factor, FIT_LIMITS[0]), FIT_LIMITS[1])
			this.start(group, false, ratio, false, 0, mask)
			this.action = { group, left: length / ratio, time: 0, fire: planMarks(this.model, group.name, length, { ratio }) }
		}
		if (mask) this.action.layered = true
		if (kind === 'attack') {
			this.action.attack = true
			if (options.walks) this.action.walks = true
		}
		if (kind === 'death') this.dead = true
		this.tell()
	}

	/** Whether the loop plays now: nothing over it, or what is over it is on a part of the body alone */
	private get loopRuns(): boolean {
		if (this.held) return this.heldLayered
		return !this.action || !!this.action.layered
	}

	/**
	 * What plays once or is held is about to start, on a part of the body (`layered`) or the whole of it: what was there
	 * before is stopped, and the loop is left going under a layered clip, started again where it had been stopped for a
	 * whole-body one, or stopped for one
	 */
	private layer(layered: boolean): void {
		const loop = this.loop?.group
		const ran = this.loopRuns
		this.ended('replaced')
		this.stop(this.action?.group)
		this.stop(this.held)
		this.held = undefined
		this.heldShown = false
		this.heldLayered = false
		this.action = undefined
		if (!loop) return
		if (!layered) loop.stop()
		else if (!ran) this.start(loop, true, loop.speedRatio)
	}

	/**
	 * The mask a clip is played with: as asked (`ClipOptions.mask`, `ActionOptions.mask`), else as the model says of
	 * the clip (`ClipDef.mask`); none for `null`, or where the mask keeps no bone of the rig
	 */
	private maskFor(group: AnimationGroup, asked: ClipMask | null | undefined): AnimationGroupMask | undefined {
		const mask = asked === undefined ? this.model.clips?.[group.name]?.mask : asked
		if (!mask) return undefined
		this.asked.set(group, mask)
		const key = maskKey(mask)
		let made = this.masks.get(key)
		if (!made) {
			made = this.lazy.mask(maskedBones(this.lazy.bones, mask))
			this.masks.set(key, made)
		}
		return made
	}

	/** A group stopped, and its mask taken off: what plays it next, here or elsewhere (a stage), plays the whole of it unless it says */
	private stop(group: AnimationGroup | undefined): void {
		if (!group) return
		group.stop()
		if (group.mask) group.mask = null
		group.playOrder = 0
	}

	/**
	 * A loop that went on under a layered clip, now over, blended again from the pose that clip left: started again from
	 * the frame it is at, so the part of the body the clip had melts back into the loop while the rest walks on
	 */
	private reblend(group: AnimationGroup): void {
		const frame = group.isStarted ? group.masterFrame : undefined
		const ratio = group.speedRatio
		group.stop()
		this.start(group, true, ratio)
		if (frame !== undefined) group.goToFrame(frame)
	}

	/** Whether it plays something once now (a swing, a cast, a clip of the game's) or holds a clip over the whole body */
	get acting(): boolean {
		return !this.dead && (!!this.action || (!!this.held && !this.heldLayered))
	}

	/**
	 * It flinches as it is struck: a clip played once where nothing is cut for it but what is left of an attack once its
	 * blow has landed. What the unit does next (its next swing, on time) takes over from wherever the flinch is, blended.
	 * On the upper body, or `whole` for all of it where it stands. Whether it did
	 */
	flinch(clip: string, whole = false): boolean {
		const { action } = this
		if (this.dead || this.lying || this.held || this.stopped > 0 || !this.find(clip)) return false
		if (action && (!action.struck || action.fire?.length)) return false
		if (!this.playClip(clip, { mask: whole && this.loop?.kind !== 'walk' ? null : 'upper' })) return false
		if (this.action) this.action.flinch = true
		return true
	}

	/** Whether it is playing an attack now: walking cuts it short */
	get swinging(): boolean {
		return !!this.action?.attack && !this.dead && !this.lying
	}

	/** Whether the blow of the attack it plays is still to come */
	get winding(): boolean {
		return this.swinging && !this.action!.struck && this.action!.toHit !== undefined
	}

	/** Its swing was called off (`attackCancelled`): the attack cut at once, back to what it keeps doing, blended */
	cancelAttack(): void {
		if (this.action?.attack && !this.dead && !this.lying) this.cut()
	}

	/** Cuts what it does once short, back to the loop it keeps (blended into it, as any other change) */
	private cut(how: ClipStop = 'replaced'): void {
		const action = this.action!
		if (action.onEnd) this.ends.push({ tell: action.onEnd, how })
		this.stop(action.group)
		this.action = undefined
		const loop = this.loop?.group
		if (loop) {
			if (action.layered) this.reblend(loop)
			else this.start(loop, true, loop.speedRatio)
		}
		this.tell()
	}

	/** What plays on demand now (once, or held) is over, `how`: told once the animator has changed (`tell`) */
	private ended(how: ClipStop): void {
		if (this.action?.onEnd) this.ends.push({ tell: this.action.onEnd, how })
		if (this.action) this.action.onEnd = undefined
		if (this.heldEnd) this.ends.push({ tell: this.heldEnd, how })
		this.heldEnd = undefined
	}

	/** Tells the clips that ended that they did, now that the animator stands as it will: one told may play another */
	private tell(): void {
		if (!this.ends.length) return
		const ends = this.ends
		this.ends = []
		for (const { tell, how } of ends) {
			try {
				tell(how)
			} catch (error) {
				clientLog.error('animation', 'what was told of a clip ending threw', { error: errorFields(error) })
			}
		}
	}

	/** The names of the clips of the model, for `playClip` */
	get clips(): string[] {
		return [...this.lazy.names]
	}

	/**
	 * Plays a clip of the model by its name, whatever the unit is doing: a cheer, a pose, a gesture in a cutscene.
	 * Once, and back to what it keeps doing after; or over and over with `loop`, until `release`. Whether the model
	 * has such a clip
	 */
	playClip(clip: string, options: ClipOptions = {}): boolean {
		const group = this.find(clip)
		if (!group || this.dead) return false
		if (options.unlessBusy && (this.acting || this.held || this.lying)) return false
		this.unhold()
		const length = this.length(group)
		const ratio = options.seconds ? Math.min(Math.max(length / options.seconds, 0.2), 5) : 1
		// on a part of the body (`mask`), the loop goes on under it; a unit lying down gets up for it, and plays the whole of it
		const mask = this.lying ? undefined : this.maskFor(group, options.mask)
		this.layer(!!mask)
		this.lying = false
		// from part way in: so many of its frames skipped, and so much less of it left
		const into = Math.min(Math.max(options.from ?? 0, 0), length)
		this.start(group, !!options.loop, ratio, false, into, mask)
		if (options.loop) {
			this.held = group
			this.heldShown = false
			this.heldLayered = !!mask
			this.heldEnd = options.onEnd
			this.phase = undefined
		} else
			this.action = {
				group,
				left: (length - into) / ratio,
				length: length / ratio,
				time: 0,
				fire: planMarks(this.model, group.name, length, { ratio, from: into }),
				marks: options.marks && [...options.marks].sort((a, b) => a.at - b.at),
				onEnd: options.onEnd,
				onDemand: true,
				layered: !!mask || undefined
			}
		this.tell()
		return true
	}

	/**
	 * Shows a clip at a moment of it (seconds in, at its own speed) and holds it there, whatever the unit is doing: an
	 * actor of a film, posed frame by frame by what plays the film, so that slow motion, a freeze, a seek and a clip run
	 * backwards are the caller's arithmetic and not the animator's. The first time a clip is shown it is blended into
	 * from the pose before it, over `blend` seconds (the model's own blend when left out, none for 0); shown again it
	 * only moves. Held until another clip is played, shown, or it is let go of (`release`). Whether the model has it
	 */
	show(clip: string, at: number, blend?: number): boolean {
		const group = this.find(clip)
		if (!group || this.dead) return false
		if (this.held !== group || !group.isStarted) {
			this.unhold()
			this.layer(false)
			this.lying = false
			this.start(group, true, 1)
			if (blend !== undefined) group.blendingSpeed = blend > 0 ? Math.min(Math.max(this.frame / blend, 0.01), 1) : 1
			group.pause()
			this.held = group
			this.heldShown = true
			this.heldLayered = false
			this.heldEnd = undefined
			this.tell()
			// with no blend, the pose before it has no frame of its own: a blend's first frame is all of what it found
			if (group.blendingSpeed >= 1) group.goToFrame(group.from)
		}
		group.goToFrame(group.from + Math.min(Math.max(at, 0), this.length(group) - LAST_MOMENT) * group.fps)
		// (set going under it by something else, a body made again: it stands)
		if (group.isPlaying) group.pause()
		return true
	}

	/** Lets go of a clip played over and over: back to what the unit keeps doing. One played once goes on (`stopClip` stops either) */
	release(): void {
		if (!this.held) return
		const layered = this.heldLayered
		this.ended('stopped')
		this.stop(this.held)
		this.held = undefined
		this.heldShown = false
		this.heldLayered = false
		const loop = this.loop?.group
		if (loop) {
			if (layered) this.reblend(loop)
			else this.start(loop, true, loop.speedRatio)
		}
		this.tell()
	}

	/**
	 * Stops the clip played on demand (`playClip`), once or over and over, where it is: back to what the unit keeps doing,
	 * blended into it, and its `onEnd` told `'stopped'`. What the game plays (a swing, a cast, a death) is not stopped.
	 * Whether there was one to stop
	 */
	stopClip(): boolean {
		if (this.dead || this.lying) return false
		if (this.held) {
			this.unhold()
			this.release()
			return true
		}
		if (!this.action?.onDemand) return false
		this.unhold()
		this.cut('stopped')
		return true
	}

	/** Whether it plays a clip on demand now (`playClip`): once, or over and over */
	get playingClip(): boolean {
		return !this.dead && !this.lying && (!!this.held || !!this.action?.onDemand)
	}

	/** Whether a clip plays on a part of the body now (`ClipMask`), the loop going on under it */
	get layered(): boolean {
		return this.held ? this.heldLayered : !!this.action?.layered
	}

	/** Knocked down: it falls the way it dies, and lies there until it gets up */
	fall(): void {
		const group = this.group('death')
		if (this.dead || this.lying || !group) return
		this.ended('replaced')
		this.loop?.group.stop()
		this.stop(this.action?.group)
		this.action = undefined
		this.lying = true
		this.start(group, false, 1)
		this.tell()
	}

	/** Gets up again, the way it fell the other way round, over `seconds`, and goes on with what it keeps doing */
	rise(seconds: number): void {
		const group = this.group('death')
		if (this.dead || !this.lying || !group) return
		this.lying = false
		group.stop()
		const ratio = this.length(group) / seconds
		this.start(group, false, ratio, true)
		this.action = { group, left: seconds, time: 0 }
	}

	/**
	 * Whether the unit is in view. What cannot be seen is not animated, which is most of the time animations
	 * take on a big map; it goes on from where it was once it comes back into view
	 */
	setVisible(visible: boolean): void {
		if (visible !== this.paused) return
		this.paused = !visible
		// (held still by a hit-stop, it goes on as that ends)
		if (this.stopped > 0) return
		for (const group of [this.loop?.group, this.action?.group, this.going]) {
			if (!group?.isStarted) continue
			if (visible) group.restart()
			else group.pause()
		}
	}

	/**
	 * Holds it still for `seconds`, on the screen alone (a hit-stop: the attacker and the struck pause a few frames on a
	 * critical strike or a kill); what it plays goes on from there after. The simulation goes on meanwhile: what it does
	 * once ends that much later. Another clip played lets it go at once
	 */
	hold(seconds: number): void {
		if (this.dead || !(seconds > 0) || seconds <= this.stopped) return
		const was = this.stopped > 0
		this.stopped = seconds
		if (was || this.paused) return
		for (const group of [this.loop?.group, this.action?.group, this.held]) if (group?.isPlaying) group.pause()
	}

	/** The held clip, where it is one that plays: one shown at a moment stands (`show`) */
	private get going(): AnimationGroup | undefined {
		return this.heldShown ? undefined : this.held
	}

	/** Whether it is held still now (`hold`) */
	get holding(): boolean {
		return this.stopped > 0
	}

	/** Lets go of a hold (`hold`): what it plays goes on */
	private unhold(): void {
		if (this.stopped <= 0) return
		this.stopped = 0
		if (this.paused) return
		for (const group of [this.loop?.group, this.action?.group, this.going]) if (group?.isStarted && !group.isPlaying) group.restart()
	}

	/**
	 * The swing under way goes on as another clip, from that clip's own blow (its `hit` mark, `ClipDef.marks`): a critical
	 * strike's flourish (`AttackLook.crit`). Its blow still lands when the swing's would, and the rest is fitted to what is
	 * left of the swing. Whether it did: not while it plays no attack, nor where the model has no such clip
	 */
	finishWith(clip: string): boolean {
		const action = this.action
		if (!action?.attack || this.dead || this.lying) return false
		const group = this.find(clip)
		if (!group || group === action.group) return false
		const length = this.length(group)
		const into = length * hitAtOf(this.model, group.name)
		const toHit = Math.max(action.toHit ?? 0, 0)
		const before = action.group.speedRatio || 1
		// from as far before its blow as the swing's blow is still away
		const from = Math.max(into - toHit * before, 0)
		const after = Math.min(Math.max((length - into) / Math.max(action.left - toHit, 0.05), FIT_LIMITS[0]), FIT_LIMITS[1])
		const mask = action.group.mask ?? undefined
		this.stop(action.group)
		this.unhold()
		this.start(group, false, toHit > 0 ? before : after, false, from, mask)
		action.group = group
		action.after = after
		if (toHit <= 0) action.toHit = undefined
		return true
	}

	/**
	 * Where it is, for a copy of its crowd to go on from (`PlayState`): what it keeps doing and what it does once, on the
	 * whole body. Nothing shows where it plays on a part of the body or holds a clip: a copy cannot
	 *
	 * @beta
	 */
	state(): PlayState {
		const action = this.action && !this.action.layered && !this.held ? this.action : undefined
		const group = this.held ? undefined : action ? action.group : this.loopRuns ? this.loop?.group : undefined
		const animatable = group?.isStarted ? group : undefined
		const rate = group?.fps ?? 60
		return {
			loop: this.loop && { kind: this.loop.kind, clip: this.loop.group.name, ratio: this.loop.group.speedRatio },
			now:
				group && animatable
					? {
							clip: group.name,
							at: (animatable.masterFrame - group.from) / rate,
							ratio: group.speedRatio,
							repeat: group.loopAnimation,
							backwards: animatable.fromFrame > animatable.toFrame
						}
					: undefined,
			stood: !!this.stood && this.stood === group,
			action: action && {
				left: action.left,
				time: action.time,
				toHit: action.toHit,
				after: action.after,
				attack: action.attack,
				walks: action.walks,
				struck: action.struck,
				flinch: action.flinch,
				fire: action.fire && [...action.fire]
			},
			dead: this.dead,
			lying: this.lying
		}
	}

	/**
	 * Goes on from where a copy of its crowd was (`PlayState`): the clip that showed, at the same moment of it, at once and
	 * not blended in from the pose the skeleton stands in; the loop it keeps, what it does once and how far into it
	 *
	 * @internal
	 */
	resume(state: PlayState): void {
		this.dead = !!state.dead
		this.lying = !!state.lying
		const loop = state.loop && this.find(state.loop.clip)
		if (loop) {
			loop.speedRatio = state.loop!.ratio
			this.loop = { kind: state.loop!.kind, group: loop }
		}
		const now = state.now
		const group = now && this.find(now.clip)
		if (!now || !group) return
		const rate = group.fps
		const span = group.to - group.from
		let frame = group.from + now.at * rate
		if (now.repeat) {
			// the part of it that is looped (`ClipDef.loop`): where a copy, which loops the whole of it, is in that part
			const range = this.loopRange(group)
			const length = range.to - range.from
			if (length > 0 && (frame < range.from || frame > range.to)) frame = range.from + ((((frame - range.from) % length) + length) % length)
		} else frame = Math.min(Math.max(frame, group.from), group.from + span)
		// (what blends is settled as a group starts: off before that, back on for the next to start)
		group.enableBlending = false
		this.start(group, now.repeat, now.ratio, now.backwards)
		group.goToFrame(frame)
		group.enableBlending = true
		if (state.stood) {
			group.pause()
			this.stood = group
		}
		const action = state.action
		if (action && !now.repeat) this.action = { ...action, group, fire: action.fire && [...action.fire] }
	}

	/**
	 * Goes on from where another left off, on another model of the same skeleton (the unit drawn at another level of
	 * detail): what it keeps doing, what it does once and how far into it, a clip held, lying, dead. The other is stopped
	 */
	takeOver(other: Animator): void {
		const same = (group: AnimationGroup | undefined) => (group ? this.get(group.name) : undefined)
		const frameOf = (group: AnimationGroup) => (group.isStarted ? group.masterFrame : undefined) ?? group.from
		const carry = (from: AnimationGroup | undefined, loop: boolean): AnimationGroup | undefined => {
			const to = same(from)
			if (!from || !to || !from.isStarted) return to
			// on the same part of the body, the same bones by name, written in the same order
			const asked = other.asked.get(from)
			to.mask = from.mask && asked ? (this.maskFor(to, asked) ?? null) : null
			to.playOrder = from.playOrder
			to.start(loop, from.speedRatio, from.from, from.to)
			to.goToFrame(frameOf(from))
			if (this.paused || !from.isPlaying) to.pause()
			return to
		}
		this.frame = other.frame
		this.paused = other.paused
		this.dead = other.dead
		this.lying = other.lying
		this.current = same(other.current)
		const loop = other.loop && same(other.loop.group)
		const action = other.action && same(other.action.group)
		// the one playing now carried on from its frame, and the loop under a layered one; the others only known
		if (other.held) {
			this.held = carry(other.held, true)
			this.heldShown = other.heldShown
			this.heldLayered = other.heldLayered
			this.heldEnd = other.heldEnd
			other.heldEnd = undefined
		} else if (other.action) carry(other.action.group, false)
		if (other.loop && other.loopRuns) carry(other.loop.group, true)
		if (loop) this.loop = { kind: other.loop!.kind, group: loop }
		if (action) this.action = { ...other.action!, group: action }
		for (const group of other.groups.values()) other.stop(group)
	}

	/**
	 * Starts a group, held still at once while the unit is out of view, blended in over the seconds the model gives the
	 * two clips (`ModelDef.blends`), a loop over the part of it the model loops (`ClipDef.loop`). `backwards` plays it
	 * from its end to its start; `mask` on a part of the body alone (`ClipMask`)
	 */
	private start(group: AnimationGroup, loop: boolean, ratio: number, backwards = false, into = 0, mask?: AnimationGroupMask): void {
		this.stood = undefined
		// blended in over the same time whatever the frame rate: at 240 frames a second a fixed part every frame is no blend at all
		const seconds = blendSeconds(this.model.blends, this.current ? this.words(this.current) : [], this.words(group))
		group.blendingSpeed = seconds > 0 ? Math.min(Math.max(this.frame / seconds, 0.01), 1) : 1
		this.current = group
		this.phase = undefined
		// on a part of the body: its bones alone, written after the loop's so that it has the last word on them
		group.mask = mask ?? null
		group.playOrder = mask ? OVER : 0
		const { from, to } = loop ? this.loopRange(group) : { from: group.from, to: group.to }
		if (backwards) group.start(loop, ratio, to, from)
		else if (into > 0) {
			const rate = group.fps
			group.start(loop, ratio, Math.min(from + into * rate, to), to)
		} else group.start(loop, ratio, from, to)
		// (a loop each starts somewhere of its own in)
		if (loop && this.apart && this.model.clips?.[group.name]?.scatter) group.goToFrame(from + (to - from) * this.apart)
		if (this.paused) group.pause()
	}

	/**
	 * Whether a mark of that name is still to come in what it plays once: the blow of the swing under way (what is told
	 * of it by `onMark`, so that it is not told another way as well)
	 */
	marking(name: string): boolean {
		return !this.dead && !this.lying && !!this.action?.fire?.some((mark) => mark.name === name)
	}

	/**
	 * Seconds from now to each mark still to come in what it plays once, by name (the first of a name): an effect played
	 * on the unit starts its parts that wait for a mark (`PartTiming.mark`) by them. None while it plays nothing once
	 */
	pendingMarks(): Record<string, number> {
		return pendingOf(this.dead || this.lying ? undefined : this.action)
	}

	/** The marks a looped clip passes in `dt` seconds: a clip's own, each once a round. Not while it is out of view */
	private passMarks(dt: number): void {
		if (!this.onMark || this.paused || this.stood || this.dead || this.lying || dt <= 0) return
		const group = this.held && !this.heldLayered ? this.held : this.loop?.group
		const marks = group && this.model.clips?.[group.name]?.marks
		if (!group || !marks?.length) return
		const span = group.to - group.from
		const range = this.loopRange(group)
		const first = (range.from - group.from) / span
		const last = (range.to - group.from) / span
		if (this.phase?.group !== group) this.phase = { group, at: first }
		const phase = this.phase
		let left = (dt * group.speedRatio) / this.length(group)
		// round after round, but a few at most: a long frame does not sound a clip a hundred times
		for (let rounds = 0; left > 0 && last > first && rounds < 4; rounds++) {
			const next = Math.min(phase.at + left, last)
			for (const mark of marks) if (mark.at > phase.at && mark.at <= next) this.onMark(mark.name, group.name)
			left -= next - phase.at
			phase.at = next
			if (phase.at >= last) {
				// round again: a mark at the start of the loop belongs to the new round
				phase.at = first
				for (const mark of marks) if (mark.at === first) this.onMark(mark.name, group.name)
			}
		}
	}

	/** Moves the playing clip on by `dt` seconds, with the marks it passes and the ending of the clip */
	update(dt: number): void {
		if (dt > 0) this.frame = Math.min(dt, 0.05)
		if (this.stopped > 0) {
			this.stopped -= dt
			if (this.stopped > 0) return
			this.stopped = 0
			if (!this.paused)
				for (const group of [this.loop?.group, this.action?.group, this.going]) if (group?.isStarted && !group.isPlaying) group.restart()
			return
		}
		const action = this.action
		if (!action || action.layered) this.passMarks(dt)
		if (!action || this.dead || this.lying) return
		action.left -= dt
		action.time += dt
		// the model's marks it has got to (the end of the clip reaches the rest)
		if (action.fire?.length && this.onMark) {
			while (action.fire.length && (action.fire[0].in <= action.time || action.left <= 0)) this.onMark(action.fire.shift()!.name, action.group.name)
		}
		// past the blow: the rest of the clip as fast as the recovery takes
		if (action.toHit !== undefined && (action.toHit -= dt) <= 0) {
			action.toHit = undefined
			if (action.attack) action.struck = true
			if (action.after !== undefined) action.group.speedRatio = action.after
		}
		if (action.marks?.length) {
			// the moments it has got to: each once, in order
			const done = 1 - Math.max(action.left, 0) / action.length!
			while (action.marks.length && action.marks[0].at <= done) action.marks.shift()!.run()
		}
		if (action.left > 0) return
		this.stop(action.group)
		this.action = undefined
		const loop = this.loop?.group
		// the loop again: from its start where it had stopped for the clip, melting back from the clip's pose where it went on under it
		if (loop && action.layered) this.reblend(loop)
		else if (loop) this.start(loop, true, loop.speedRatio)
		if (action.onEnd) this.ends.push({ tell: action.onEnd, how: 'done' })
		this.tell()
	}
}
