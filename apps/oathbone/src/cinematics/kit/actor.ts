/**
 * Somebody in a film: where they are, what they play and what their face and hands do at every second of the world, worked out from marks
 * alone. What a line has them do (the mouth, the look, a gesture) is laid over the clip by turning their bones (`acting.ts`)
 */
import type { CutProp, ModelDef, UnitLook } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import { Acting } from './acting'
import { type Ease, EASES, Keys, mix, turn } from './sums'

/** How an actor plays a clip (`Actor.play`) */
export interface ClipPlay {
	/** How fast, times the clip's own speed */
	rate?: number
	/** Seconds into the clip it starts */
	from?: number
	/** Over and over; else it stands in its last frame, or goes on to `then` */
	loop?: boolean
	/** The clip it goes on with, over and over, once this one is through: mostly `'Idle_A'` */
	then?: string
	/** Seconds it is blended into from the pose before */
	blend?: number
}

interface Step {
	at: number
	x: number
	z: number
	ease: Ease
	/** Which of its walks this is a leg of */
	walk?: number
}

export interface Playing extends Required<Omit<ClipPlay, 'then' | 'blend'>> {
	at: number
	/** The clip, or several to take the first of that the model has: a clip made for the film, then what stands in for it */
	clip: string | readonly string[]
	then?: string
	blend?: number
}

/**
 * A second that is no number would have whoever it is drawn nowhere at all, and nobody told why: mostly a clip's length asked of the prop
 * (`prop.seconds`) while its clips still load. `actingClips[clip].seconds` (`folk/view`) knows it at once
 */
function told(at: number, what: string | readonly string[]): void {
	if (!Number.isFinite(at))
		throw new Error(`An actor of the film is to do "${what}" at the second ${at}: is it timed by \`prop.seconds\` of a clip not loaded yet?`)
}

/** Somebody in a film: a model of its own, apart from the rules' world, that is where its marks say at every second of the world */
export class Actor {
	private readonly steps: Step[] = []
	private readonly headings: { at: number; facing: number }[] = []
	private readonly clips: Playing[] = []
	private readonly height = new Keys(0)
	private readonly there = new Keys(1)
	private shown?: string
	private lifted = 0
	/** Out of the picture for now: it stands before the camera of the shot (`sight.ts`) */
	covers = false
	/** What its face and its hands do over its clip */
	readonly acting: Acting
	/** The unit type it is of, where the film knows it, and how such a one looks: its blows, its blood, how it dies */
	type?: string
	look?: UnitLook
	/** The model it was made with: its clips' marks, its points */
	model?: ModelDef
	owner?: number
	/** How tall it stands, in metres, and how far round it reaches */
	tall = 2
	round = 0.45

	constructor(
		readonly prop: CutProp,
		/** A number of its own from 0 to 1, the same every time the film plays: what sets the members of a crowd apart */
		readonly seed: number,
		/** Metres a second its feet cover in a clip played at its own speed, by the clip's name (`folk.json`) */
		private readonly strides: Readonly<Record<string, number>> = {},
		/** How high its eyes are over the ground, in metres, where the film was told (`film.actor(…, { eyes })`): for a camera to find its face */
		readonly eyes = 0
	) {
		this.acting = new Acting(this)
	}

	/** Stands at a place from a second on, turned `facing` (radians): it is there at once, not walked to, and faces until then the way it did */
	stand(at: number, place: Vec2, facing?: number): this {
		const last = this.steps.at(-1)
		if (last && last.at < at) this.steps.push({ ...last, at: at - 1e-4, ease: 'steady' })
		this.steps.push({ at, x: place.x, z: place.z, ease: 'steady' })
		if (facing === undefined) return this
		if (this.headings.length) this.turned(at - 1e-4, this.facing(at - 1e-4), 0)
		this.turned(at, facing, 0)
		return this
	}

	/** Is moved to a place by a second, from where it is at `at - over`, with no clip of its own: a shove, a slide, a step inside a clip */
	shift(at: number, place: Vec2, over: number, ease: Ease = 'out'): this {
		told(at, 'shift')
		const from = this.place(at - over)
		this.steps.push({ at: at - over, x: from.x, z: from.z, ease: 'steady' }, { at, x: place.x, z: place.z, ease })
		this.steps.sort((a, b) => a.at - b.at)
		return this
	}

	/**
	 * Walks from where it is at `at` through the points, at `speed` metres a second, its feet in step with the ground (the clip is
	 * played as fast as it walks), turning into each leg; then stands (`then`). Gives the second it arrives
	 */
	walk(at: number, through: readonly Vec2[], options: { speed?: number; clip?: string; then?: string } = {}): number {
		const { clip = 'Walking_A', then = 'Idle_A' } = options
		told(at, clip)
		// (who drags a body goes backward: such a stride is less than none)
		const back = (this.strides[clip] ?? 1) < 0 ? Math.PI : 0
		const stride = Math.abs(this.strides[clip] ?? 1.2)
		const speed = options.speed ?? stride
		let from = this.place(at)
		let time = at
		const walk = ++this.walks
		this.steps.push({ at, x: from.x, z: from.z, ease: 'steady', walk })
		for (const to of through) {
			const far = Math.hypot(to.x - from.x, to.z - from.z)
			if (far < 1e-3) continue
			this.turned(time + Math.min(0.5, far / speed), Math.atan2(to.x - from.x, to.z - from.z) + back, Math.min(0.5, far / speed))
			time += far / speed
			this.steps.push({ at: time, x: to.x, z: to.z, ease: 'steady', walk })
			from = to
		}
		this.play(at, clip, { loop: true, rate: speed / stride, from: this.seed, blend: 0.25 })
		this.play(time, then, { loop: true, from: this.seed * 9, blend: 0.35 })
		return time
	}

	/** Breaks off the walk it is on at a second: it stays where it is then, until it is put or moved elsewhere */
	halt(at: number): this {
		const after = this.steps.findIndex((step) => step.at > at)
		const walk = after > 0 ? this.steps[after].walk : undefined
		if (walk === undefined || !this.steps.some((step) => step.walk === walk && step.at <= at)) return this
		const { x, z } = this.place(at)
		const kept = this.steps.filter((step) => step.walk !== walk || step.at < at)
		this.steps.splice(0, this.steps.length, ...kept, { at, x, z, ease: 'steady' })
		this.steps.sort((one, other) => one.at - other.at)
		return this
	}
	private walks = 0

	/** Goes by one step at a time, for who fights: is at a place by a second, straight from its last step */
	track(at: number, place: Vec2): void {
		this.steps.push({ at, x: place.x, z: place.z, ease: 'steady' })
	}

	/** Turns to a heading (radians), or to face a place, by a second, over `over` seconds */
	face(at: number, to: number | Vec2, over = 0.5): this {
		told(at, 'face')
		const from = this.place(at)
		this.turned(at, typeof to === 'number' ? to : Math.atan2(to.x - from.x, to.z - from.z), over)
		return this
	}

	/**
	 * Plays a clip of its model from a second on (`ClipPlay`). Several names: the first the model has, so that a clip made for a film
	 * can be named before it exists, with what stands in for it after
	 */
	play(at: number, clip: string | readonly string[], options: ClipPlay = {}): this {
		told(at, clip)
		this.clips.push({
			at,
			clip,
			rate: options.rate ?? 1,
			from: options.from ?? 0,
			loop: options.loop ?? false,
			then: options.then,
			blend: options.blend
		})
		this.clips.sort((a, b) => a.at - b.at)
		return this
	}

	/** So far over the ground (metres) at a second, from where it was `over` seconds before: a leap, a body thrown; under 0, it is sunk in the ground or the water */
	lift(at: number, height: number, over?: number, ease: Ease = 'soft'): this {
		told(at, 'lift')
		this.height.key(at, height, over, ease)
		return this
	}

	/** How much of it is there at a second (0 none, 1 all), from what it was `over` seconds before: out of nowhere, and gone */
	fade(at: number, alpha: number, over?: number): this {
		told(at, 'fade')
		this.there.key(at, alpha, over, 'steady')
		return this
	}

	/** Where it is at a second of the world */
	place(at: number): Vec2 {
		const { steps } = this
		if (!steps.length) return { x: this.prop.root.position.x, z: this.prop.root.position.z }
		if (at <= steps[0].at) return steps[0]
		for (let i = 1; i < steps.length; i++) {
			const [before, after] = [steps[i - 1], steps[i]]
			if (at >= after.at) continue
			const t = EASES[after.ease]((at - before.at) / (after.at - before.at || 1))
			return { x: mix(before.x, after.x, t), z: mix(before.z, after.z, t) }
		}
		return steps[steps.length - 1]
	}

	/** Which way it faces at a second of the world, in radians */
	facing(at: number): number {
		const { headings } = this
		if (!headings.length) return this.prop.root.rotation.y
		if (at <= headings[0].at) return headings[0].facing
		for (let i = 1; i < headings.length; i++) {
			const [before, after] = [headings[i - 1], headings[i]]
			if (at < after.at) return turn(before.facing, after.facing, EASES.soft((at - before.at) / (after.at - before.at || 1)))
		}
		return headings[headings.length - 1].facing
	}

	/** The mark it plays by at a second of the world: which clip, since when, how */
	playing(at: number): Playing | undefined {
		let playing: Playing | undefined
		for (const each of this.clips) {
			if (each.at > at) break
			playing = each
		}
		return playing
	}

	/** It is dead from a second on: what it was to do later as one alive it does not, only what the dead do (`Rise_Dead`, `Carried_…`) */
	ends(at: number): void {
		const kept = this.clips.filter((mark) => mark.at <= at || /Dead|Rise|Carried|Held|Lie|Executed/.test(this.clipOf(mark.clip)))
		this.clips.splice(0, this.clips.length, ...kept)
	}

	/** When the swings began whose blows are struck already, with all that belongs to them (`strikes.ts`) */
	readonly struck = new Set<number>()

	/** All it plays, in order */
	get marks(): readonly Playing[] {
		return this.clips
	}

	/** The clip of a mark its model has: the first of several */
	clipOf(clip: string | readonly string[]): string {
		const name = typeof clip === 'string' ? clip : (clip.find((each) => this.prop.clips.includes(each)) ?? clip[0])
		// (who holds nothing rests with empty hands, `acting(id, { armed: false })`)
		return name === 'Idle_A' && this.model?.hold?.length === 0 && this.prop.clips.includes('Free_Idle') ? 'Free_Idle' : name
	}

	/** Which clip it is in at a second of the world, and how far into it, in the clip's own seconds */
	moment(at: number): { clip: string; moment: number; blend?: number; loops: boolean } | undefined {
		const playing = this.playing(at)
		if (!playing) return undefined
		let clip = this.clipOf(playing.clip)
		const long = this.prop.seconds(clip)
		let moment = playing.from + (at - playing.at) * playing.rate
		let loops = playing.loop
		if (long && playing.loop) moment = ((moment % long) + long) % long
		else if (long && playing.then && moment >= long) {
			clip = this.clipOf(playing.then)
			moment = (this.seed * 9 + (moment - long) / playing.rate) % (this.prop.seconds(clip) ?? 1)
			loops = true
		}
		return { clip, moment, blend: playing.blend, loops }
	}

	/** Whether it stands about at a second of the world, its hands free for a gesture: in its rest, and not faded away */
	idle(at: number): boolean {
		return (
			/^(Idle|Free_Idle|talk$|Stand$|Talk_Listen)/.test(this.moment(at)?.clip ?? 'Idle_A') &&
			!/Dead/.test(this.moment(at)?.clip ?? '') &&
			this.seen(at)
		)
	}

	/** How high its eyes are over where it stands, at a second of the world: lower on its knees, and near the ground for who lies there */
	eyesAt(at: number): number {
		const eyes = this.eyes || this.tall * 0.85
		if (this.down(at)) return 0.35
		return /Kneel|OneKnee|Beg|Film_Down|Sit_|Cower|Weep|Hold_Dying|Crouch|Fallen/.test(this.moment(at)?.clip ?? '') ? eyes * 0.62 : eyes
	}

	/** Whether it lies dead or senseless at a second of the world */
	down(at: number): boolean {
		return /^(Death|Collapse|Held_|Executed|Carried|Lie|Sleep)/.test(this.moment(at)?.clip ?? '')
	}

	/** Whether any of it is there to be seen at a second of the world */
	seen(at: number): boolean {
		return this.there.at(at) > 0.05
	}

	/** How high it is over the ground at a second of the world */
	high(at: number): number {
		return this.height.at(at)
	}

	/** Puts the model where it is at a second of the world, in the moment of the clip it plays then, its face as it is at that second of the film */
	pose(at: number, film = at): void {
		const { prop } = this
		prop.place(this.place(at), this.facing(at))
		// (the engine counts a prop's height over the ground from where it was: what is given is the change)
		const height = this.height.at(at)
		const lifted = Math.max(0, height)
		if (lifted !== this.lifted) prop.root.position.y = prop.root.position.y + lifted - this.lifted
		this.lifted = lifted
		prop.under = Math.max(0, -height)
		const alpha = this.covers ? 0 : this.there.at(at)
		if (prop.alpha !== alpha) prop.alpha = alpha
		const now = this.moment(at)
		this.acting.now(film, at, now)
		if (!now) return
		const { clip, moment, blend } = now
		prop.show(clip, moment, clip === this.shown ? undefined : this.shown === undefined ? 0 : (blend ?? 0.18))
		this.shown = clip
	}

	private turned(at: number, facing: number, over: number): void {
		if (over > 0) this.headings.push({ at: at - over, facing: this.facing(at - over) })
		this.headings.push({ at, facing })
		this.headings.sort((a, b) => a.at - b.at)
	}
}
