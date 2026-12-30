/**
 * What somebody's face and hands do over the clip they are in: the mouth opening with the words, the head turned to who speaks, a hand
 * pointing, a nod, a breath while they stand still. All of it is turns of their bones laid over the clip's pose each frame
 * (`CutProp.bones`), worked out from the film's second alone, so it goes with any clip: one speaks on their knees, or with a dying man in
 * their arms. A gesture the model has a clip for (`Talk_…`, `Free_…`) is played as that clip instead (`talk.ts`)
 */
import type { LiteBones } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import type { Actor } from './actor'
import { MUTTERS } from './looks'
import { clamp, EASES, mix, off, RADIANS } from './sums'
import { mouthAt, type Syllable } from './words'

interface Way {
	x: number
	y: number
	z: number
}
/** A way in somebody's own terms: outward from their middle on the arm's side, up, and ahead */
type Own = readonly [out: number, up: number, ahead: number]
interface Arm {
	upper: Own
	fore: Own
}
/** What a gesture has the body do at a share of its time: an arm or both, the chest and the head (degrees: down, round, tipped) */
interface Pose {
	arms?: 'one' | 'both'
	arm?: Arm
	chest?: readonly [down: number, round: number]
	head?: readonly [down: number, round: number, tipped?: number]
}
/** `t` 0 to 1 through it, `at` seconds into it, `beat` how strongly a word is said now */
type Gesture = (t: number, at: number, beat: number) => Pose

const wave = (at: number, often: number) => Math.sin(at * often * 2 * Math.PI)

/** The gestures done by turning the bones, for whoever has no clip of that name */
export const GESTURES: Record<string, Gesture> = {
	/** The arm out at what is spoken of */
	point: (_t, _at, beat) => ({ arms: 'one', arm: { upper: [0.28, -0.12, 0.8], fore: [0.05, 0.06 + beat * 0.06, 1] }, head: [2 * beat, 0] }),
	/** A hand held out, open */
	openHand: (_t, at, beat) => ({
		arms: 'one',
		arm: { upper: [0.28, -0.85, 0.35 + beat * 0.1], fore: [0.42 + wave(at, 0.35) * 0.1, 0.2 + beat * 0.2, 0.85] },
		head: [3 * beat, 0]
	}),
	/** Both hands held out */
	bothHands: (_t, at, beat) => ({
		arms: 'both',
		arm: { upper: [0.38, -0.85, 0.3 + beat * 0.12], fore: [0.55, 0.18 + beat * 0.25 + wave(at, 0.3) * 0.05, 0.75] },
		chest: [2 * beat, 0]
	}),
	/** A fist raised, shaken with the words */
	fist: (_t, at, beat) => ({
		arms: 'one',
		arm: { upper: [0.3, -0.35, 0.75], fore: [0.05, 0.9 - beat * 0.25 + wave(at, 2.2) * 0.06, 0.5 + beat * 0.3] },
		chest: [3 + 3 * beat, 0],
		head: [3 * beat, 0]
	}),
	/** The flat hand up: no farther */
	stop: () => ({ arms: 'one', arm: { upper: [0.2, -0.2, 0.85], fore: [0.05, 0.75, 0.55] }, head: [-2, 0] }),
	/** Away with it: the hand from before the breast out to the side */
	waveAway: (t) => {
		const out = EASES.soft(clamp((t - 0.2) / 0.35))
		return {
			arms: 'one',
			arm: { upper: [mix(-0.05, 0.6, out), -0.6, 0.6], fore: [mix(-0.8, 0.95, out), mix(0.35, 0.1, out), mix(0.55, 0.4, out)] },
			head: [0, mix(6, -10, out)]
		}
	},
	/** The hand laid on the own breast */
	ownBreast: (_t, _at, beat) => ({ arms: 'one', arm: { upper: [0.42, -0.72, 0.42], fore: [-0.82, 0.36, 0.34] }, head: [4 + 3 * beat, 0] }),
	/** The shoulders up, the hands a little out: how should I know */
	shrug: (t) => {
		const up = Math.sin(Math.PI * clamp(t * 1.4))
		return { arms: 'both', arm: { upper: [0.3 + 0.12 * up, -0.9, 0.12], fore: [0.65, -0.1 + 0.35 * up, 0.65] }, head: [-3 * up, 0, 9 * up] }
	},
	/** The head from side to side */
	shakeHead: (t, at) => ({ head: [5, 15 * wave(at, 0.85) * Math.sin(Math.PI * clamp(t)) ** 0.5] }),
	/** The head down and up, twice */
	nod: (t, at) => ({ head: [9 * Math.max(0, wave(at, 0.95)) * (1 - t * 0.5), 0] }),
	/** Forward, close to who hears it */
	leanIn: (_t, _at, beat) => ({ chest: [11, 0], head: [-6 + 3 * beat, 0] }),
	/** The eyes to the ground */
	lookDown: () => ({ chest: [4, 0], head: [22, 4] }),
	/** The face turned aside, from who speaks or is spoken to */
	lookAway: () => ({ chest: [0, 10], head: [6, 38] }),
	/** Somebody listens: one small nod */
	heed: (t) => ({ head: [6 * Math.sin(Math.PI * clamp(t * 1.6)), 0] }),
	/** Somebody hears what they did not want to: the head back, and slowly down */
	flinch: (t) => ({ chest: [-4 * (1 - t), 0], head: [mix(-9, 7, EASES.soft(t)), 5 * (1 - t)] }),
	/** Somebody listens with the head aside */
	tilt: () => ({ head: [2, 0, 8] })
}
/** How a clip of the same gesture is named after `Talk_` and `Free_`, where that is not the name itself */
export const CLIP_OF: Record<string, string> = { heed: 'Listen' }

const IN = 0.32
const OUT = 0.5
/** How far from the camera the face of who speaks turns at most, where the picture is of them (as on a stage: half to the other, half to the house) */
export const SEEN = 62 * RADIANS
/** How far a head turns from the breast, and up and down, in radians; past the last nobody looks round at all */
const [ROUND, UP_DOWN, BEHIND] = [66 * RADIANS, 24 * RADIANS, 135 * RADIANS]
/** How long a head takes to turn to somebody, in seconds */
const TURNS = 0.55
/** How far the mouth opens at a word's widest, and the lids to be shut, in degrees */
const JAW = 15
const SHUT = 46

/** Somebody looked at, or a place, so high over the ground */
export type Regard = Actor | (Vec2 & { h?: number })
const isActor = (what: Regard): what is Actor => 'acting' in what

interface Speech {
	from: number
	until: number
	said: readonly Syllable[]
	loud: number
}
interface Look {
	at: number
	to: Regard | null
	/** The heading to the camera that sees them say it: their face never turns further from it than a face can be seen */
	lens?: number
}
interface Done {
	from: number
	until: number
	gesture: Gesture
	much: number
	/** The arm it is done with, where the hands are not told: `l` or `r` */
	side?: 'l' | 'r'
}
const last = <T>(list: readonly T[], is: (each: T) => boolean): T | undefined => {
	for (let i = list.length - 1; i >= 0; i--) if (is(list[i])) return list[i]
	return undefined
}

export class Acting {
	private readonly speeches: Speech[] = []
	private readonly looks: Look[] = []
	private readonly gestures: Done[] = []
	/** Which hands hold nothing */
	free: { l: boolean; r: boolean } = { l: true, r: true }
	/** Where the mouth was drawn last, and which way the face looked: for whoever checks a film */
	readonly face = { x: 0, y: 0, z: 0, yaw: 0, open: 0 }
	private hooked = false
	private film = 0
	private world = 0
	private clip = ''
	private loops = true

	constructor(private readonly actor: Actor) {}

	/** Says something from a second of the film to another */
	speaks(from: number, until: number, said: readonly Syllable[], loud = 1): void {
		this.speeches.push({ from, until, said, loud })
	}
	/** Turns the head to somebody from a second of the film on, or to nobody (null) */
	looksAt(at: number, to: Regard | null, lens?: number): void {
		this.looks.push({ at, to, lens })
		this.looks.sort((a, b) => a.at - b.at)
	}
	/** Does a gesture by its bones, from a second of the film to another */
	gesture(from: number, until: number, name: string, much = 1, side?: 'l' | 'r'): void {
		const gesture = GESTURES[name]
		if (Object.hasOwn(GESTURES, name)) this.gestures.push({ from, until, gesture, much, side })
	}
	/** Whether it is speaking at a second of the film */
	speaking(film: number): boolean {
		return !!last(this.speeches, (each) => each.from <= film && film < each.until)
	}
	/** Has its bones turned from now on, though it says and looks at nothing: it breathes */
	alive(): void {
		if (this.hooked || !this.actor.prop.bones) return
		this.hooked = true
		this.actor.prop.bones((bones) => this.turn(bones))
	}

	/** Told each frame which second it is, and what clip it is in */
	now(film: number, world: number, moment?: { clip: string; loops: boolean }): void {
		this.film = film
		this.world = world
		this.clip = moment?.clip ?? ''
		this.loops = moment?.loops ?? true
		if (this.speeches.length || this.looks.length || this.gestures.length) this.alive()
	}

	private turn(bones: LiteBones): void {
		const { actor, film, world, face } = this
		const head = bones.find('head')
		if (head < 0 || actor.down(world)) return void (face.open = 0)
		const [neck, chest, jaw, lids] = ['neck', 'chest', 'jaw', 'lids'].map((name) => bones.find(name))
		const facing = bones.facing
		// somebody's right is to the east of north: across is to their left (`LiteBones.wayOf`)
		const right = (): Way => {
			const across = bones.wayOf(head, 'across')
			return { x: -across.x, y: -across.y, z: -across.z }
		}
		const level: Way = { x: Math.cos(facing), y: 0, z: -Math.sin(facing) }
		const speech = last(this.speeches, (each) => each.from <= film && film < each.until)
		const open = speech ? mouthAt(speech.said, film - speech.from) : 0
		const beat = clamp(open * (speech?.loud ?? 1))

		// the gestures under way: each eased into and out of
		let [down, round, tipped, bent, twisted] = [0, 0, 0, 0, 0]
		const still = this.loops && !/Walk|Run/.test(this.clip)
		for (const done of this.gestures) {
			if (film < done.from || film >= done.until) continue
			const at = film - done.from
			const long = done.until - done.from
			const much = done.much * EASES.soft(clamp(at / IN)) * EASES.soft(clamp((done.until - film) / OUT))
			const pose = done.gesture(at / long, at, beat)
			down += (pose.head?.[0] ?? 0) * much
			round += (pose.head?.[1] ?? 0) * much
			tipped += (pose.head?.[2] ?? 0) * much
			bent += (pose.chest?.[0] ?? 0) * much
			twisted += (pose.chest?.[1] ?? 0) * much
			if (!pose.arm || !still) continue
			const { l, r } = this.free
			const side = done.side ?? (l ? 'l' : 'r')
			if (pose.arms === 'both')
				for (const each of ['l', 'r'] as const) reach(bones, each, pose.arm, facing, much * ((each === 'l' ? l : r) ? 1 : 0.35))
			else reach(bones, side, pose.arm, facing, much)
		}
		// a breath, where the clip is held at its end or is none that breathes; and with it the body goes along with the words
		if (!this.loops) bent += Math.sin(world * 1.7 + actor.seed * 9) * 0.9
		bent += beat * 1.6
		if (chest >= 0 && (bent || twisted)) {
			bones.rotate(chest, level, bent * RADIANS)
			bones.rotate(chest, UP, twisted * RADIANS)
		}

		// the head to whoever it looks at, a little beyond what the neck does by itself, and what the gesture does over that
		const at = bones.worldOf(head)
		const ahead = bones.wayOf(head, 'deep')
		const is = { yaw: off(Math.atan2(ahead.x, ahead.z), facing), pitch: -Math.asin(clamp(ahead.y, -1, 1)) }
		const to = this.regard(at, facing, is)
		const [yaw, pitch] = [to.yaw - is.yaw + round * RADIANS, to.pitch - is.pitch + down * RADIANS]
		const side: Way = { x: Math.cos(facing + to.yaw), y: 0, z: -Math.sin(facing + to.yaw) }
		for (const [node, share] of neck >= 0
			? ([
					[neck, 0.4],
					[head, 0.6]
				] as const)
			: ([[head, 1]] as const)) {
			bones.rotate(node, UP, yaw * share)
			bones.rotate(node, side, pitch * share)
		}
		if (tipped) bones.rotate(head, bones.wayOf(head, 'deep'), tipped * RADIANS)

		if (jaw >= 0 && speech) bones.rotate(jaw, right(), (1.5 + JAW * this.mouths(speech.loud) * open * speech.loud) * RADIANS)
		if (lids >= 0 && !this.loops) bones.rotate(lids, right(), SHUT * this.blink() * RADIANS)
		const mouth = bones.worldOf(jaw >= 0 ? jaw : head)
		const looks = bones.wayOf(head, 'deep')
		Object.assign(face, mouth, { yaw: Math.atan2(looks.x, looks.z), open })
	}

	/** How much of the usual way its mouth goes: less for who talks quietly (`MUTTERS`), and all of it in a shout */
	private mouths(loud: number): number {
		const little = MUTTERS[this.actor.type ?? ''] ?? 1
		return mix(little, 1, clamp((loud - 1) / 0.25))
	}

	/** Which way the head is to be, off the breast's: to who is looked at now, on the way there from who was before */
	private regard(at: Way, facing: number, is: { yaw: number; pitch: number }): { yaw: number; pitch: number } {
		const { looks, film } = this
		const way = (look: Look | undefined) => {
			if (!look?.to) return is
			const to = this.placeOf(look.to)
			let toward = Math.atan2(to.x - at.x, to.z - at.z)
			if (look.lens !== undefined) toward = look.lens + clamp(off(toward, look.lens), -SEEN, SEEN)
			const yaw = off(toward, facing)
			if (Math.abs(yaw) > BEHIND) return is
			const pitch = Math.atan2(at.y - to.y, Math.hypot(to.x - at.x, to.z - at.z) || 1)
			return { yaw: clamp(yaw, -ROUND, ROUND), pitch: clamp(pitch, -UP_DOWN, UP_DOWN) }
		}
		let i = -1
		while (i + 1 < looks.length && looks[i + 1].at <= film) i++
		if (i < 0) return is
		const t = EASES.soft(clamp((film - looks[i].at) / TURNS))
		const now = way(looks[i])
		if (t >= 1) return now
		const before = way(looks[i - 1])
		return { yaw: mix(before.yaw, now.yaw, t), pitch: mix(before.pitch, now.pitch, t) }
	}

	private placeOf(to: Regard): Way {
		const ground = this.actor.prop.root.position.y
		if (!isActor(to)) return { x: to.x, y: ground + (to.h ?? 1.6), z: to.z }
		const place = to.place(this.world)
		return { ...place, y: to.prop.root.position.y - to.prop.under + to.eyesAt(this.world) }
	}

	/** How far the lids are down now: every three to five seconds, for a quarter of one */
	private blink(): number {
		const { seed } = this.actor
		const lap = 3.1 + seed * 1.9
		const t = ((this.world + seed * 11) % lap) / 0.24
		return t > 0 && t < 1 ? Math.sin(Math.PI * t) : 0
	}
}

const UP: Way = { x: 0, y: 1, z: 0 }
/** An arm brought toward where a gesture has it, `much` of the way */
function reach(bones: LiteBones, side: 'l' | 'r', arm: Arm, facing: number, much: number): void {
	const joints = ['upperarm', 'lowerarm', 'hand'].map((name) => bones.find(`${name}.${side}`))
	if (joints.some((node) => node < 0) || much <= 0) return
	const outward = side === 'r' ? 1 : -1
	const world = ([out, up, ahead]: Own): Way => ({
		x: Math.cos(facing) * out * outward + Math.sin(facing) * ahead,
		y: up,
		z: -Math.sin(facing) * out * outward + Math.cos(facing) * ahead
	})
	for (const [i, own] of [arm.upper, arm.fore].entries()) {
		const [from, to] = [bones.worldOf(joints[i]), bones.worldOf(joints[i + 1])]
		const is = unit({ x: to.x - from.x, y: to.y - from.y, z: to.z - from.z })
		const goes = unit(world(own))
		const axis = { x: is.y * goes.z - is.z * goes.y, y: is.z * goes.x - is.x * goes.z, z: is.x * goes.y - is.y * goes.x }
		const angle = Math.acos(clamp(is.x * goes.x + is.y * goes.y + is.z * goes.z, -1, 1))
		if (angle > 1e-3) bones.rotate(joints[i], axis, angle * much)
	}
}
const unit = ({ x, y, z }: Way): Way => {
	const long = Math.hypot(x, y, z) || 1
	return { x: x / long, y: y / long, z: z / long }
}
