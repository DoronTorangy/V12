/**
 * A model's clips baked into rows of matrices, and what plays them on a copy: the client's bake (`render/crowd.ts`,
 * `bakeFrames`) and its `BakedAnimator`, with no Babylon.
 *
 * **The bake**: each clip a model's kinds are played with (and those its looks name beside) stepped at 30 frames a
 * second, 90 frames at most a clip (a longer one is baked slower), each frame a row: the pose's matrix of every
 * joint, 16 floats each, four texels of an RGBA32F texture as wide as four times the joints, as tall as every
 * clip's frames together. The same layout as a row of the texture of the skeletons' poses (`pose.ts`), so one
 * shader's skinning reads either. With each row the box round its joints, for what picks a copy by its body.
 * Worked out from the model's rest for every clip (the client's steps its clips on one copy, so a node a clip
 * does not move stays where the clip before left it: here it rests).
 *
 * **A copy's settings** (four floats, the client's `bakedVertexAnimationSettingsInstanced` as `crowdBlend` reads
 * them): x the row shown, with the fraction of the way to the next (the shader mixes the two); y the same; z the
 * row being left while one clip gives way to another, else 0; w how much of that row is still in the pose, 1 to 0
 * over the blend's seconds, in sixteenths (0: no blend).
 *
 * `BakedAnimator` is the client's line for line: a loop, what is done once over it fitted about its blow, falling
 * and rising, dying, the marks of what is done once, a clip giving way to the next blended, `state` and `resume`.
 */
import type { AnimationKind, ModelDef } from '#client/client/looks'
import {
	type ActionOptions,
	ANIMATION_DEFAULTS,
	blendSeconds,
	type ClipOptions,
	fitAboutHit,
	hitAtOf,
	isAnimationKind,
	pendingOf,
	planMarks,
	type PlannedMark,
	type PlayState
} from './Animator'
import { type Clip, CLIP_FPS, paletteInto, posedWorlds, type Rig, sampleInto } from './skeleton'

/** Frames a second the animations are baked at */
export const BAKE_FPS = 30
/** The most frames baked for one animation: a long one is baked slower */
export const MOST_FRAMES = 90

/** An animation of the model, as it is in the texture: the row it starts at, how many, and how long it takes */
export interface BakedClip {
	start: number
	frames: number
	/** Seconds at normal speed */
	length: number
}

export interface BakedFrames {
	clips: Map<string, BakedClip>
	/** Every row's matrices: `floats` a row */
	data: Float32Array
	/** Floats a row: 16 a joint */
	floats: number
	rows: number
	/** The box round the joints of each row, in the model's space: its lowest corner, then its highest */
	joints: Float32Array
}

/**
 * The row of the texture a clip is at, `part` of the way through it (0 its first frame, 1 its last): between two baked
 * rows, with the fraction of the way to the next (the shader mixes the two). Never past the clip's last row, so never
 * into the next clip's: a loop's part wraps to 0 before it gets there, a clip played once stops on it
 */
export function bakedRow(clip: BakedClip, part: number): number {
	const last = clip.frames - 1
	return clip.start + Math.min(Math.max(part, 0), 1) * last
}

/** How many rows a clip is baked in */
export function bakedFrameCount(clip: Clip): { frames: number; length: number } {
	const length = Math.max((clip.to - clip.from) / CLIP_FPS, 1 / BAKE_FPS)
	return { frames: Math.min(Math.max(Math.round(length * BAKE_FPS) + 1, 2), MOST_FRAMES), length }
}

/** The clips a model's kinds are played with, and those named beside (`extra`: what its looks swing and cast with), each once */
export function bakedNames(model: ModelDef, extra: readonly string[] = []): string[] {
	const names = (Object.keys(ANIMATION_DEFAULTS) as AnimationKind[]).map((kind) => model.animations?.[kind] ?? ANIMATION_DEFAULTS[kind])
	return [...new Set([...names, ...extra])]
}

/** Bakes clips of a rig into rows. Nothing where none of the names is a clip */
export function bakeClips(rig: Rig, clips: ReadonlyMap<string, Clip>, names: readonly string[]): BakedFrames | undefined {
	const wanted = names.map((name) => clips.get(name)).filter((clip): clip is Clip => !!clip)
	if (!wanted.length) return undefined
	const floats = rig.joints.length * 16
	let rows = 0
	for (const clip of wanted) rows += bakedFrameCount(clip).frames
	const data = new Float32Array(rows * floats)
	const joints = new Float32Array(rows * 6)
	const baked = new Map<string, BakedClip>()
	const pose = new Float32Array(rig.rest.length)
	let row = 0
	for (const clip of wanted) {
		const { frames, length } = bakedFrameCount(clip)
		baked.set(clip.name, { start: row, frames, length })
		pose.set(rig.rest)
		for (let i = 0; i < frames; i++, row++) {
			sampleInto(clip, clip.from + ((clip.to - clip.from) * i) / (frames - 1), pose, null)
			paletteInto(rig, pose, data, row * floats)
			// where its joints are in this frame
			const posed = posedWorlds(rig, pose)
			const at = row * 6
			joints[at] = joints[at + 1] = joints[at + 2] = Infinity
			joints[at + 3] = joints[at + 4] = joints[at + 5] = -Infinity
			for (let joint = 0; joint < rig.joints.length; joint++)
				for (let axis = 0; axis < 3; axis++) {
					const value = posed[rig.joints[joint] * 16 + 12 + axis]
					if (value < joints[at + axis]) joints[at + axis] = value
					if (value > joints[at + 3 + axis]) joints[at + 3 + axis] = value
				}
		}
	}
	return { clips: baked, data, floats, rows, joints }
}

/**
 * The rest of a rig as a bake of one row: what a model with no clips at all (a building) is drawn from as a copy,
 * its settings never written (row 0)
 */
export function bakeRest(rig: Rig): BakedFrames {
	const floats = rig.joints.length * 16
	const data = new Float32Array(floats)
	paletteInto(rig, rig.rest, data, 0)
	const posed = posedWorlds(rig, rig.rest)
	const joints = new Float32Array([Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity])
	for (let joint = 0; joint < rig.joints.length; joint++)
		for (let axis = 0; axis < 3; axis++) {
			const value = posed[rig.joints[joint] * 16 + 12 + axis]
			if (value < joints[axis]) joints[axis] = value
			if (value > joints[3 + axis]) joints[3 + axis] = value
		}
	return { clips: new Map(), data, floats, rows: 1, joints }
}

/** A copy's settings written: the row shown, the row being left and how much of it is still there, in sixteenths. Says whether they changed */
export function showInto(settings: Float32Array, at: number, row: number, from = row, weight = 0): boolean {
	const step = Math.round(weight * 16) / 16
	const leaving = step > 0 ? from : 0
	if (settings[at] === row && settings[at + 1] === row && settings[at + 2] === leaving && settings[at + 3] === step) return false
	settings[at] = row
	settings[at + 1] = row
	settings[at + 2] = leaving
	settings[at + 3] = step
	return true
}

/** The two rows a row with a fraction is mixed from */
export function rowsOf(row: number): { row: number; next: number } {
	const whole = Math.floor(row)
	return { row: whole, next: row > whole ? whole + 1 : whole }
}

type Loop = 'idle' | 'walk' | 'sleep'

/** How far a model of scale 1 gets in a second with the walk played at normal speed (as `Animator`'s) */
const STRIDE = 5.5

/**
 * Plays the animations of a unit among the copies, as its own animator would (`Animator`): a loop for what it keeps
 * doing, what it does once over it, falling and getting up, dying; the clips' marks of what it does once are told
 * (`onMark`), a footstep of a loop is not (a crowd's feet are not heard). One clip gives way to the next blended, over
 * the seconds `ModelDef.blends` say. A clip of the game's (`playClip`) is not played here: the unit is drawn with its own skeleton for it
 */
export class BakedAnimator {
	private loop?: { kind: Loop; clip: BakedClip; ratio: number }
	private current?: {
		clip: BakedClip
		ratio: number
		time: number
		repeat: boolean
		backwards: boolean
		/** The clip it gives way to, the frame it was leaving and how long it has been (`blendSeconds`) */
		leaving?: { row: number; seconds: number; time: number }
	}
	/** The row of the texture last shown: what the next clip blends from */
	private row?: number
	private action?: {
		left: number
		attack?: boolean
		walks?: boolean
		/** As `Animator`'s: the attack's blow has landed; a flinch, which walking cuts */
		struck?: boolean
		flinch?: boolean
		toHit?: number
		after?: number
		fire?: PlannedMark[]
		time: number
		clip: string
	}
	/** Where in a loop that says so it starts (`Animator.apart`) */
	apart = 0
	/** Told each mark of what it does once as it is reached (`Animator.onMark`) */
	onMark?: (mark: string, clip: string) => void
	private dead = false
	private lying = false
	/** The clip it stands still in the first frame of (`stand`) */
	private stood?: BakedClip
	/** Seconds it is held still for (`hold`, as `Animator.hold`) */
	private stopped = 0

	constructor(
		/** The animations baked: the model's */
		private readonly baked: { readonly clips: ReadonlyMap<string, BakedClip> },
		/** Shows a row on its copy: the row, the row being left, how much of that is still there */
		private readonly shows: (row: number, from?: number, weight?: number) => void,
		private readonly model: ModelDef
	) {}

	private clip(kind: AnimationKind, name?: string): BakedClip | undefined {
		return (name ? this.baked.clips.get(name) : undefined) ?? this.baked.clips.get(this.model.animations?.[kind] ?? ANIMATION_DEFAULTS[kind])
	}

	/** Whether this has an animation of that name baked: one it has not is the skeleton's to play */
	has(name: string): boolean {
		return this.baked.clips.has(name)
	}

	keep(kind: Loop, speed = 0, name?: string): void {
		if (this.dead || this.lying || this.stopped > 0) return
		const clip = this.clip(kind, name) ?? this.clip('idle')
		if (!clip) return
		const ratio = kind === 'walk' ? Math.min(Math.max(speed / ((this.model.stride ?? STRIDE) * this.model.scale), 0.5), 2.5) : 1
		// walking cuts an attack short, as `Animator.keep` does
		if (kind === 'walk' && speed > 0 && ((this.action?.attack && !this.action.walks) || this.action?.flinch)) this.cut()
		this.stood = undefined
		if (this.loop?.clip !== clip) {
			this.loop = { kind, clip, ratio }
			if (!this.action) this.start(clip, true, ratio)
		} else {
			this.loop.ratio = ratio
			if (!this.action && this.current) this.current.ratio = ratio
		}
	}

	/** Stands still in the first frame of its loop, as `Animator.stand` does, the same frame: what it does once still plays */
	stand(kind: Loop, name?: string): void {
		if (this.dead || this.lying) return
		const clip = this.clip(kind, name) ?? this.clip('idle')
		if (!clip) return
		if (this.loop?.clip !== clip) this.loop = { kind, clip, ratio: 1 }
		if (this.action || this.stood === clip) return
		this.current = { clip, ratio: 1, time: 0, repeat: true, backwards: false }
		this.stood = clip
	}

	play(kind: Exclude<AnimationKind, Loop>, seconds?: number, hit?: number, name?: string, options: ActionOptions = {}): void {
		if (this.dead || this.lying) return
		const clip = this.clip(kind, name)
		if (!clip) return
		this.stopped = 0
		const fixed = options.speed === 'fixed'
		const factor = typeof options.speed === 'number' ? options.speed : 1
		if (hit && hit > 0 && !fixed) {
			// timed about its blow, as `Animator.play` does (it warns of a clip that cannot be: the same model's)
			const after = options.recovery && options.recovery > 0 ? options.recovery : seconds && seconds > hit ? seconds - hit : undefined
			const played = name && this.baked.clips.has(name) ? name : (this.model.animations?.[kind] ?? ANIMATION_DEFAULTS[kind])
			const fit = fitAboutHit(clip.length, hitAtOf(this.model, played), hit, after, factor)
			this.start(clip, false, fit.before)
			this.action = {
				left: fit.left,
				toHit: fit.toHit,
				after: fit.after,
				time: 0,
				clip: played,
				fire: planMarks(this.model, played, clip.length, {
					hitAt: hitAtOf(this.model, played),
					before: fit.before,
					after: fit.after,
					toHit: fit.toHit
				})
			}
		} else {
			let ratio = 1
			if (seconds && seconds > 0 && !fixed) ratio = Math.max(ratio, clip.length / seconds)
			if (!fixed) ratio = Math.min(Math.max(Math.min(Math.max(ratio, 0.5), 3) * factor, 0.25), 4)
			this.start(clip, false, ratio)
			const played = this.nameOf(clip)
			this.action = { left: clip.length / ratio, time: 0, clip: played, fire: planMarks(this.model, played, clip.length, { ratio }) }
		}
		if (kind === 'attack') {
			this.action.attack = true
			if (options.walks) this.action.walks = true
		}
		if (kind === 'death') this.dead = true
	}

	/** Held still for `seconds` on the screen alone, as `Animator.hold`: what it plays goes on from there after */
	hold(seconds: number): void {
		if (!this.dead && seconds > this.stopped) this.stopped = seconds
	}

	/** Whether it is held still now (`hold`) */
	get holding(): boolean {
		return this.stopped > 0
	}

	/**
	 * The swing under way goes on as another clip from that clip's own blow, as `Animator.finishWith`: where that clip is
	 * baked (`bakeFrames` bakes the clips the looks name)
	 */
	finishWith(name: string): boolean {
		const action = this.action
		const current = this.current
		const clip = this.baked.clips.get(name)
		if (!action?.attack || this.dead || this.lying || !clip || !current || current.clip === clip) return false
		const into = clip.length * hitAtOf(this.model, name)
		const toHit = Math.max(action.toHit ?? 0, 0)
		const before = current.ratio || 1
		const after = Math.min(Math.max((clip.length - into) / Math.max(action.left - toHit, 0.05), 0.25), 4)
		this.stopped = 0
		this.start(clip, false, toHit > 0 ? before : after)
		this.current!.time = Math.max(into - toHit * before, 0)
		action.after = after
		action.clip = name
		if (toHit <= 0) action.toHit = undefined
		return true
	}

	/** The name of a baked clip */
	private nameOf(clip: BakedClip): string {
		for (const [name, each] of this.baked.clips) if (each === clip) return name
		return ''
	}

	/** The words a clip goes by, for the blends: its name, and the kinds the model plays with it */
	private words(clip: BakedClip): string[] {
		const name = this.nameOf(clip)
		const words = [name]
		for (const kind of Object.keys(ANIMATION_DEFAULTS) as AnimationKind[])
			if ((this.model.animations?.[kind] ?? ANIMATION_DEFAULTS[kind]) === name) words.push(kind)
		return words
	}

	/** Whether a mark of that name is still to come in what it does once (`Animator.marking`) */
	marking(name: string): boolean {
		return !this.dead && !this.lying && !!this.action?.fire?.some((mark) => mark.name === name)
	}

	/** Seconds from now to each mark still to come in what it does once, by name (`Animator.pendingMarks`) */
	pendingMarks(): Record<string, number> {
		return pendingOf(this.dead || this.lying ? undefined : this.action)
	}

	/** Whether it is playing an attack now */
	get swinging(): boolean {
		return !!this.action?.attack && !this.dead && !this.lying
	}

	/** Whether the blow of the attack it plays is still to come */
	get winding(): boolean {
		return this.swinging && !this.action!.struck && this.action!.toHit !== undefined
	}

	/** Its swing was called off: back to its loop at once */
	cancelAttack(): void {
		if (this.action?.attack && !this.dead && !this.lying) this.cut()
	}

	private cut(): void {
		this.action = undefined
		if (this.loop) this.start(this.loop.clip, true, this.loop.ratio)
	}

	get clips(): string[] {
		return [...this.baked.clips.keys()]
	}

	/** Seconds a clip takes at normal speed, by its name or kind; nothing when none is baked */
	seconds(clip: string): number | undefined {
		return (this.baked.clips.get(clip) ?? (isAnimationKind(clip) ? this.clip(clip) : undefined))?.length
	}

	/** It flinches as it is struck, as `Animator.flinch`: with the whole of its body, so not while it walks. Whether it did */
	flinch(name: string): boolean {
		const { action } = this
		const clip = this.baked.clips.get(name)
		if (!clip || this.dead || this.lying || this.stopped > 0 || this.loop?.kind === 'walk') return false
		if (action && (!action.struck || action.fire?.length)) return false
		this.start(clip, false, 1)
		this.action = { left: clip.length, time: 0, clip: name, flinch: true }
		return true
	}

	/** Not here: the game's clips are played on the unit's own skeleton */
	playClip(_clip: string, _options?: ClipOptions): boolean {
		return false
	}

	release(): void {}

	stopClip(): boolean {
		return false
	}

	fall(): void {
		const clip = this.clip('death')
		if (this.dead || this.lying || !clip) return
		this.action = undefined
		this.lying = true
		this.start(clip, false, 1)
	}

	rise(seconds: number): void {
		const clip = this.clip('death')
		if (this.dead || !this.lying || !clip) return
		this.lying = false
		this.start(clip, false, clip.length / seconds, true)
		this.action = { left: seconds, time: 0, clip: this.nameOf(clip) }
	}

	/** Copies are drawn in a go: one out of view costs nothing to go on with */
	setVisible(_visible: boolean): void {}

	/**
	 * Where it is, for a skeleton of the unit's own to go on from (`PlayState`, `Animator.resume`)
	 *
	 * @internal
	 */
	state(): PlayState {
		const { current, action } = this
		return {
			loop: this.loop && { kind: this.loop.kind, clip: this.nameOf(this.loop.clip), ratio: this.loop.ratio },
			now: current && {
				clip: this.nameOf(current.clip),
				// (seconds at its own speed: a copy played backwards counts them from its end)
				at: current.backwards ? current.clip.length - current.time : current.time,
				ratio: current.ratio,
				repeat: current.repeat,
				backwards: current.backwards
			},
			stood: !!this.stood,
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
	 * Goes on from where the unit's skeleton was (`PlayState`, `Animator.state`): the same clip at the same moment, not blended
	 *
	 * @internal
	 */
	resume(state: PlayState): void {
		this.dead = !!state.dead
		this.lying = !!state.lying
		const loop = state.loop && this.baked.clips.get(state.loop.clip)
		if (loop) this.loop = { kind: state.loop!.kind, clip: loop, ratio: state.loop!.ratio }
		const now = state.now
		const clip = now && this.baked.clips.get(now.clip)
		if (!now || !clip) return
		this.current = { clip, ratio: now.ratio, time: now.backwards ? clip.length - now.at : now.at, repeat: now.repeat, backwards: now.backwards }
		this.stood = state.stood ? clip : undefined
		const action = state.action
		if (action && !now.repeat) this.action = { ...action, clip: now.clip, fire: action.fire && [...action.fire] }
	}

	private start(clip: BakedClip, repeat: boolean, ratio: number, backwards = false): void {
		this.stood = undefined
		const before = this.current
		const seconds = before && this.row !== undefined ? blendSeconds(this.model.blends, this.words(before.clip), this.words(clip)) : 0
		// (a loop each starts somewhere of its own in: `ClipDef.scatter`)
		const time = repeat && this.apart && this.model.clips?.[this.nameOf(clip)]?.scatter ? this.apart * clip.length : 0
		this.current = { clip, ratio, time, repeat, backwards, leaving: seconds > 0 ? { row: this.row!, seconds, time: 0 } : undefined }
	}

	update(dt: number): void {
		if (this.stopped > 0) {
			// held still: the same frame shown
			this.stopped -= dt
			this.show()
			return
		}
		const current = this.current
		if (current && !this.stood) {
			current.time += dt * current.ratio
			if (current.leaving && (current.leaving.time += dt) >= current.leaving.seconds) current.leaving = undefined
		}
		if (this.action && !this.dead && !this.lying) {
			this.action.left -= dt
			this.action.time += dt
			const fire = this.action.fire
			if (fire?.length && this.onMark)
				while (fire.length && (fire[0].in <= this.action.time || this.action.left <= 0)) this.onMark(fire.shift()!.name, this.action.clip)
			// past the blow: the rest as fast as the recovery takes
			if (this.action.toHit !== undefined && (this.action.toHit -= dt) <= 0) {
				this.action.toHit = undefined
				if (this.action.attack) this.action.struck = true
				if (current && this.action.after !== undefined) current.ratio = this.action.after
			}
			if (this.action.left <= 0) {
				this.action = undefined
				if (this.loop) this.start(this.loop.clip, true, this.loop.ratio)
			}
		}
		this.show()
	}

	/** The frame of the texture it is at, on its copy */
	private show(): void {
		const current = this.current
		if (!current) return
		const { clip } = current
		const at = current.time / clip.length
		let part = current.repeat ? at - Math.floor(at) : Math.min(at, 1)
		if (current.backwards) part = 1 - part
		const row = bakedRow(clip, part)
		const { leaving } = current
		// the frame it was leaving, less of it as the seconds pass
		if (leaving) this.shows(row, leaving.row, Math.max(1 - leaving.time / leaving.seconds, 0))
		else this.shows(row)
		this.row = row
	}
}
