/**
 * The lite twins of `Animator.test.ts` (the cases the lite tests did not hold yet: B24, B21, stopping and why, the
 * attack on the screen, what a model says of its clips), `animatorTakeOver.test.ts` and `viewToolkit.test.ts` (the
 * screen's timers, the lite client's own `ViewTimers`; clips played on demand) and `animatorFeel.test.ts` (speed, a
 * critical strike's clip, a hit-stop, on a skeleton and among baked copies) and `playHandOff.test.ts` (a unit handed
 * between a baked copy and a skeleton of its own): the units' animator on the
 * renderer of our own (`lite/units/Animator`, the client's line for line), on players of clips of its own skeleton
 * (`lite/units/skeleton`: `ClipPlayer`) where the client's had Babylon's animation groups. Each clip turns a node of
 * its own about y from 0 to 6 over 2 seconds (`CLIP_FPS` frames a second: 120 frames, where the client's were 60 at
 * 30 a second), as the client's tests made theirs.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { clientLog } from '#client/client/log'
import type { ModelDef } from '#client/client/looks'
import { ease, ViewTimers } from '#client/client/viewTimers'
import { Animator, blendSeconds, clipMarkAt, fitAboutHit, hitAtOf } from '#client/lite/units/Animator'
import { type BakedClip, BakedAnimator } from '#client/lite/units/bake'
import {
	type Clip,
	CLIP_FPS,
	type ClipPlayer,
	LINEAR,
	maskBonesOf,
	maskOf,
	POSE_FLOATS,
	type Rig,
	ROTATION,
	sampleInto,
	Skeleton
} from '#client/lite/units/skeleton'

/** A frame at 60 a second */
const FRAME = 1 / 60
/** The frames of a 2 s clip */
const END = 2 * CLIP_FPS

/** A rig of a node a clip, each at rest unturned */
function rigOf(names: readonly string[]): Rig {
	const rest = new Float32Array(names.length * POSE_FLOATS)
	for (let node = 0; node < names.length; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * POSE_FLOATS)
	const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	return {
		names: names.map((name) => `${name}-node`),
		parents: new Int16Array(names.length).fill(-1),
		rest,
		joints: new Int16Array(names.map((_, node) => node)),
		inverseBind: new Float32Array(names.flatMap(() => identity)),
		base: new Float32Array(identity)
	}
}

/** A clip turning its own node about y from 0 to 6 over 2 seconds (or so many) */
function clipOf(name: string, node: number, seconds = 2): Clip {
	const half = 3
	const end = seconds * CLIP_FPS
	return {
		name,
		from: 0,
		to: end,
		timelines: [new Float32Array([0, end / 2, end])],
		tracks: [
			{
				node,
				path: ROTATION,
				timeline: 0,
				values: new Float32Array([0, 0, 0, 1, 0, Math.sin(half / 2), 0, Math.cos(half / 2), 0, Math.sin(half), 0, Math.cos(half)]),
				mode: LINEAR,
				constant: false
			}
		]
	}
}

/** An animator of a knight with the usual clips (or these), its players by name, and its skeleton */
function knight(model: Partial<ModelDef> = {}, names = ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop'], seconds: Record<string, number> = {}) {
	const rig = rigOf(names)
	const skeleton = new Skeleton(rig)
	const players = new Map<string, ClipPlayer>()
	const clips = names.map((name, node) => clipOf(name, node, seconds[name]))
	const animator = new Animator(
		{ src: 'knight.glb', scale: 1, ...model },
		{
			names,
			// (made the first time, as the units' own are; the first of a name wins)
			make: (name) => {
				let player = players.get(name)
				if (!player) {
					const clip = clips.find((each) => each.name === name)
					if (clip) players.set(name, (player = skeleton.player(clip)))
				}
				return player
			},
			bones: maskBonesOf(rig),
			mask: (kept) => maskOf(rig, kept)
		}
	)
	const of = (name: string) => {
		animator.find(name)
		return players.get(name)!
	}
	/** The turn of a clip's node about y now, in radians */
	const turnOf = (name: string) => {
		const at = names.indexOf(name) * POSE_FLOATS + 3
		return 2 * Math.atan2(skeleton.pose[at + 1], skeleton.pose[at + 3])
	}
	return { animator, skeleton, idle: of('Idle_A'), walk: of('Running_A'), attack: of('Melee_1H_Attack_Chop'), of, turnOf, players, rig, clips }
}

afterEach(() => vi.restoreAllMocks())

describe('two clips of one name (Animator.test.ts)', () => {
	it('plays the first, which is the file of clips’ edit ahead of the model’s own (B24)', () => {
		const names = ['Melee_1H_Attack_Chop', 'Melee_1H_Attack_Chop', 'Idle_A']
		const rig = rigOf(names)
		const skeleton = new Skeleton(rig)
		const [edit, own, other] = names.map((name, node) => skeleton.player(clipOf(name, node)))
		const animator = new Animator(
			{ src: 'knight.glb', scale: 1, clipsFile: 'knight.clips.glb' },
			{
				names,
				make: (name) => [edit, own, other].find((each) => each.name === name),
				bones: maskBonesOf(rig),
				mask: (kept) => maskOf(rig, kept)
			}
		)
		expect(animator.find('Melee_1H_Attack_Chop')).toBe(edit)
		expect(animator.find('attack')).toBe(edit)
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.update(FRAME)
		expect(edit.isPlaying).toBe(true)
		expect(own.isPlaying).toBeFalsy()
	})
})

describe('an attack on the screen (Animator.test.ts)', () => {
	it('cuts to the walk within a frame when the unit walks off before its blow', () => {
		const { animator, walk, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.update(FRAME)
		expect(attack.isPlaying).toBe(true)
		expect(animator.swinging).toBe(true)
		animator.keep('idle')
		animator.keep('walk', 0)
		animator.update(FRAME)
		expect(attack.isPlaying).toBe(true)
		animator.keep('walk', 3)
		expect(attack.isStarted).toBe(false)
		expect(walk.isPlaying).toBe(true)
		expect(animator.swinging).toBe(false)
	})

	it('cuts to what it keeps doing at once when the swing is called off (attackCancelled)', () => {
		const { animator, idle, walk, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.update(FRAME)
		animator.cancelAttack()
		expect(attack.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(true)
		animator.keep('walk', 3)
		expect(walk.isPlaying).toBe(true)
		animator.cancelAttack()
		expect(walk.isPlaying).toBe(true)
	})

	it('cuts the recovery after the blow as soon as the unit moves', () => {
		const { animator, walk, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4, undefined, { recovery: 0.3 })
		expect(attack.speedRatio).toBeCloseTo(2)
		animator.update(0.45)
		expect(attack.speedRatio).toBeCloseTo(4)
		expect(attack.isPlaying).toBe(true)
		animator.keep('walk', 3)
		expect(attack.isStarted).toBe(false)
		expect(walk.isPlaying).toBe(true)
	})

	it('is not cut by walking where it is fired on the move', () => {
		const { animator, attack } = knight()
		animator.keep('walk', 3)
		animator.play('attack', 1, 0.4, undefined, { walks: true })
		animator.keep('walk', 3)
		expect(attack.isPlaying).toBe(true)
		animator.update(1.1)
		expect(attack.isStarted).toBe(false)
	})

	it('times the clip about its hit mark: the windup before, the recovery or the rest of the period after', () => {
		expect(fitAboutHit(1, 0.4, 0.4, 0.6)).toEqual({ before: 1, after: 1, toHit: 0.4, left: 1, clamped: false })
		expect(fitAboutHit(1, 0.4, 0.2, 0.3)).toMatchObject({ before: 2, after: 2, toHit: 0.2, clamped: false })
		const recovered = fitAboutHit(1, 0.4, 0.4, 0.2)
		expect(recovered.before).toBeCloseTo(1)
		expect(recovered.after).toBeCloseTo(3)
		expect(recovered.left).toBeCloseTo(0.6)
		expect(fitAboutHit(1, 0.4, 0.4)).toMatchObject({ before: 1, after: 1, left: 1 })
		expect(fitAboutHit(2, 0.5, 0.1, 0.1)).toMatchObject({ before: 4, after: 4, clamped: true })
		expect(fitAboutHit(0.2, 0.5, 2, 2)).toMatchObject({ before: 0.25, after: 0.25, clamped: true })
	})

	it('says once of a model whose attack clip cannot be fitted, naming it and the numbers', () => {
		const warn = vi.spyOn(clientLog, 'warn').mockImplementation(() => {})
		const { animator } = knight({ src: 'slow-ogre.glb', clips: { Melee_1H_Attack_Chop: { marks: [{ name: 'hit', at: 0.5 }] } } })
		animator.play('attack', 0.5, 0.1)
		animator.play('attack', 0.5, 0.1)
		expect(warn).toHaveBeenCalledTimes(1)
		const [topic, message, fields] = warn.mock.calls[0]
		expect(topic).toBe('animation')
		expect(message).toContain('slow-ogre.glb')
		expect(message).toContain('Melee_1H_Attack_Chop')
		expect(message).toContain('0.10 s')
		expect(fields).toMatchObject({ model: 'slow-ogre.glb', clip: 'Melee_1H_Attack_Chop', windup: 0.1 })
		knight({ src: 'knight-fits.glb' }).animator.play('attack', 1, 0.4)
		expect(warn).toHaveBeenCalledTimes(1)
	})
})

describe('a clip held over and over (Animator.test.ts)', () => {
	it('started out of view, goes on as the unit comes into view (a unit drawn anew is out of view for a frame)', () => {
		const { animator, idle } = knight()
		animator.setVisible(false)
		expect(animator.playClip('Idle_A', { loop: true })).toBe(true)
		expect(idle.isPlaying).toBe(false)
		animator.setVisible(true)
		expect(idle.isPlaying).toBe(true)
	})
})

describe('what a model says of its clips (Animator.test.ts: AN2)', () => {
	it('takes the blow from the clip’s hit mark, two fifths in without one', () => {
		const model: ModelDef = {
			src: 'k.glb',
			scale: 1,
			clips: {
				Swing: {
					marks: [
						{ name: 'foot', at: 0.1 },
						{ name: 'hit', at: 0.7 }
					]
				}
			}
		}
		expect(hitAtOf(model, 'Swing')).toBe(0.7)
		expect(hitAtOf(model, 'Other')).toBe(0.4)
		expect(clipMarkAt(model, 'Swing', 'foot')).toBe(0.1)
		expect(clipMarkAt(model, 'Swing', 'fx')).toBeUndefined()
		const { animator, attack } = knight({ clips: { Melee_1H_Attack_Chop: { marks: [{ name: 'hit', at: 0.7 }] } } })
		animator.play('attack', 2, 0.7)
		expect(attack.speedRatio).toBeCloseTo(2)
	})

	it('blends two clips over the seconds the model gives the two, the row naming most winning', () => {
		const blends = [
			{ seconds: 0.3 },
			{ to: 'attack', seconds: 0.05 },
			{ from: 'Idle_A', to: 'Melee_1H_Attack_Chop', seconds: 0 },
			{ from: 'walk', seconds: 0.5 }
		]
		expect(blendSeconds(undefined, ['Idle_A', 'idle'], ['Running_A', 'walk'])).toBe(0.16)
		expect(blendSeconds(blends, ['Idle_A', 'idle'], ['Running_A', 'walk'])).toBe(0.3)
		expect(blendSeconds(blends, ['Running_A', 'walk'], ['Melee_1H_Attack_Chop', 'attack'])).toBe(0.05)
		expect(blendSeconds(blends, ['Idle_A', 'idle'], ['Melee_1H_Attack_Chop', 'attack'])).toBe(0)
		expect(blendSeconds(blends, ['Running_A', 'walk'], ['Idle_A', 'idle'])).toBe(0.5)
		const { animator, idle, walk, attack } = knight({
			blends: [
				{ from: 'idle', to: 'walk', seconds: 0.32 },
				{ to: 'attack', seconds: 0 }
			]
		})
		animator.keep('idle')
		animator.update(FRAME)
		animator.keep('walk', 3)
		expect(walk.blendingSpeed).toBeCloseTo(FRAME / 0.32)
		animator.play('attack', 1, 0.4)
		expect(attack.blendingSpeed).toBe(1)
		animator.update(2)
		expect(walk.blendingSpeed).toBeCloseTo(0.05 / 0.16)
		expect(idle.isStarted).toBe(false)
	})

	it('loops the part of a clip the model says, and plays a clip once whole', () => {
		const { animator, walk, attack } = knight({
			clips: { Running_A: { loop: { from: 0.25, to: 0.75 } }, Melee_1H_Attack_Chop: { loop: { from: 0.5, to: 1 } } }
		})
		animator.keep('walk', 3)
		expect([walk.fromFrame, walk.toFrame]).toEqual([END / 4, (END * 3) / 4])
		animator.play('attack', 1, 0.4)
		expect([attack.fromFrame, attack.toFrame]).toEqual([0, END])
		const whole = knight({ clips: { Running_A: { loop: { from: 0.8, to: 0.2 } } } })
		whole.animator.keep('walk', 3)
		expect([whole.walk.fromFrame, whole.walk.toFrame]).toEqual([0, END])
	})
})

describe('standing still on a map nobody plays (Animator.test.ts: B21)', () => {
	it('holds the first frame of its loop, whatever was playing, not blended in, until it is told to play', () => {
		const { animator, skeleton, idle, walk, turnOf } = knight()
		const frames = (count: number) => {
			for (let i = 0; i < count; i++) {
				animator.update(FRAME)
				skeleton.update(FRAME)
			}
		}
		// its idle played a while, its node turned; then a walk: the idle's node left where it was
		animator.keep('idle')
		frames(40)
		animator.keep('walk', 3)
		frames(20)
		expect(Math.abs(turnOf('Idle_A'))).toBeGreaterThan(0.3)
		animator.stand('idle')
		expect(walk.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(false)
		expect(turnOf('Idle_A')).toBeCloseTo(0, 6)
		// frames pass: it does not move, and is not started anew
		const start = vi.spyOn(idle, 'start')
		for (let i = 0; i < 5; i++) {
			animator.stand('idle')
			animator.update(0.1)
			skeleton.update(0.1)
		}
		expect(start).not.toHaveBeenCalled()
		expect(turnOf('Idle_A')).toBeCloseTo(0, 6)
		animator.keep('idle')
		expect(idle.isPlaying).toBe(true)
	})

	it('tells no marks of the loop it stands in, and plays what it does once, standing again after', () => {
		const { animator, idle, attack } = knight({ clips: { Idle_A: { marks: [{ name: 'fx:breath', at: 0.1 }] } } })
		const marks: string[] = []
		animator.onMark = (mark) => marks.push(mark)
		animator.stand('idle')
		animator.update(1)
		expect(marks).toEqual([])
		animator.play('attack', 0.5)
		expect(attack.isPlaying).toBe(true)
		animator.stand('idle')
		expect(attack.isPlaying).toBe(true)
		animator.update(1)
		animator.stand('idle')
		expect(attack.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(false)
	})
})

describe('stopping a clip played on demand, and why it ended (Animator.test.ts)', () => {
	it('stops a clip played once where it is, back to the loop, told it was stopped', () => {
		const { animator, idle, attack } = knight()
		animator.keep('idle')
		const ends: string[] = []
		animator.playClip('Melee_1H_Attack_Chop', { onEnd: (how) => ends.push(how) })
		animator.update(0.5)
		expect(animator.playingClip).toBe(true)
		expect(animator.stopClip()).toBe(true)
		expect(ends).toEqual(['stopped'])
		expect(attack.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(true)
		expect(animator.playingClip).toBe(false)
		animator.update(3)
		expect(ends).toEqual(['stopped'])
		expect(animator.stopClip()).toBe(false)
	})

	it('stops a looped clip, told it was stopped', () => {
		const { animator, idle, walk } = knight()
		animator.keep('idle')
		const ends: string[] = []
		animator.playClip('Running_A', { loop: true, onEnd: (how) => ends.push(how) })
		animator.update(5)
		expect(ends).toEqual([])
		expect(animator.stopClip()).toBe(true)
		expect(ends).toEqual(['stopped'])
		expect(walk.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(true)
	})

	it('tells a clip played to its end it is done, and one another took the place of it was replaced', () => {
		const { animator } = knight()
		animator.keep('idle')
		const ends: string[] = []
		animator.playClip('Melee_1H_Attack_Chop', { onEnd: (how) => ends.push(`first ${how}`) })
		animator.playClip('Running_A', { onEnd: (how) => ends.push(`second ${how}`) })
		expect(ends).toEqual(['first replaced'])
		animator.update(2.1)
		expect(ends).toEqual(['first replaced', 'second done'])
	})

	it("tells a clip cut off by the game's own (a swing, a death) it was replaced", () => {
		const { animator } = knight()
		animator.keep('idle')
		const ends: string[] = []
		animator.playClip('Running_A', { loop: true, onEnd: (how) => ends.push(how) })
		animator.play('attack', 1, 0.4)
		expect(ends).toEqual(['replaced'])
	})

	it('does not stop what the game plays: a swing goes on', () => {
		const { animator, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		expect(animator.stopClip()).toBe(false)
		expect(attack.isPlaying).toBe(true)
	})

	it('lets what it tells play another clip at once', () => {
		const { animator, walk } = knight()
		animator.keep('idle')
		animator.playClip('Melee_1H_Attack_Chop', { onEnd: () => animator.playClip('Running_A', { loop: true }) })
		animator.stopClip()
		expect(walk.isPlaying).toBe(true)
		expect(animator.playingClip).toBe(true)
	})
})

describe('an animator taking over from another (animatorTakeOver.test.ts)', () => {
	it('goes on with the same clip from the same frame, and stops the other', () => {
		const old = knight()
		old.animator.keep('walk', 5.5)
		old.walk.goToFrame(48)
		const fresh = knight()
		fresh.animator.takeOver(old.animator)
		expect(fresh.walk.isPlaying).toBe(true)
		expect(fresh.walk.masterFrame).toBeCloseTo(48, 0)
		expect(old.walk.isStarted).toBe(false)
		// what it does once, and back to its loop after, on the new one
		fresh.animator.play('attack', 1)
		const third = knight()
		third.animator.takeOver(fresh.animator)
		expect(third.attack.isPlaying).toBe(true)
		third.animator.update(1.1)
		expect(third.attack.isStarted).toBe(false)
		expect(third.walk.isPlaying).toBe(true)
	})
})

describe('the view toolkit (viewToolkit.test.ts): timers of the screen', () => {
	it('go off after their seconds of frames, once or so many times, and can be cancelled', () => {
		const timers = new ViewTimers()
		const said: string[] = []
		timers.after(0.5, () => said.push('once'))
		timers.every(0.2, () => said.push('tick'), 2)
		const id = timers.every(0.1, () => said.push('never'))
		timers.cancel(id)
		for (let i = 0; i < 10; i++) timers.update(0.1)
		expect(said).toEqual(['tick', 'tick', 'once'])
		expect(timers.size).toBe(0)
	})

	it('tween through a curve to the end, and say so', () => {
		const timers = new ViewTimers()
		const seen: number[] = []
		let ended = false
		timers.tween(1, (t) => seen.push(Math.round(t * 100) / 100), { ease: ease.linear, onEnd: () => (ended = true) })
		for (let i = 0; i < 4; i++) timers.update(0.25)
		expect(seen).toEqual([0.25, 0.5, 0.75, 1])
		expect(ended).toBe(true)
	})

	it('are all gone when cleared: nothing of a game that is over goes off in the next', () => {
		const timers = new ViewTimers()
		let went = false
		timers.after(0.1, () => (went = true))
		timers.clear()
		timers.update(1)
		expect(went).toBe(false)
	})

	it('have curves that start at 0 and end at 1', () => {
		for (const curve of Object.values(ease)) {
			expect(curve(0)).toBeCloseTo(0)
			expect(curve(1)).toBeCloseTo(1)
		}
	})
})

describe('the view toolkit (viewToolkit.test.ts): clips played on demand', () => {
	const animator = () => {
		const made = knight({ src: '' }, ['Idle_A', 'Cheer', 'Dance'], { Cheer: 1 })
		made.animator.keep('idle')
		return { made: made.animator, of: made.of }
	}

	it('play once, with their moments in order, then go back to what the unit keeps doing', () => {
		const { made, of } = animator()
		const said: string[] = []
		expect(
			made.playClip('Cheer', {
				marks: [
					{ at: 0.8, run: () => said.push('late') },
					{ at: 0.3, run: () => said.push('early') }
				],
				onEnd: () => said.push('end')
			})
		).toBe(true)
		expect(of('Cheer').isPlaying).toBe(true)
		expect(of('Idle_A').isPlaying).toBe(false)
		made.update(0.4)
		expect(said).toEqual(['early'])
		made.update(0.7)
		expect(said).toEqual(['early', 'late', 'end'])
		expect(of('Idle_A').isPlaying).toBe(true)
	})

	it('take the seconds they are given', () => {
		const { made, of } = animator()
		made.playClip('Dance', { seconds: 1 })
		expect(of('Dance').speedRatio).toBe(2)
	})

	it('loop until released, whatever the unit is told to keep doing meanwhile', () => {
		const { made, of } = animator()
		made.playClip('Dance', { loop: true })
		made.keep('walk', 5)
		made.update(5)
		expect(of('Dance').isPlaying).toBe(true)
		made.release()
		expect(of('Dance').isPlaying).toBe(false)
		expect(of('Idle_A').isPlaying).toBe(true)
	})

	it('are not there for a model without them', () => {
		const { made } = animator()
		expect(made.playClip('Backflip')).toBe(false)
		expect(made.clips).toEqual(['Idle_A', 'Cheer', 'Dance'])
	})
})

describe('attack clips on the screen (animatorFeel.test.ts): speed', () => {
	const feel = (model: Partial<ModelDef> = {}) => knight(model, ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Spin', 'Hit_A'])

	it('is a factor on the speed the clip is fitted to the swing with', () => {
		expect(fitAboutHit(2, 0.4, 0.4, 0.6).before).toBeCloseTo(2)
		expect(fitAboutHit(2, 0.4, 0.4, 0.6, 1.5).before).toBeCloseTo(3)
		expect(fitAboutHit(2, 0.4, 0.4, 0.6, 1.5).after).toBeCloseTo(3)
		expect(fitAboutHit(2, 0.4, 0.4, 0.6, 10).before).toBe(4)
		const { animator, attack } = feel()
		animator.keep('idle')
		animator.play('attack', 1, 0.4, undefined, { recovery: 0.6, speed: 1.5 })
		expect(attack.speedRatio).toBeCloseTo(3)
	})

	it('fixed: the clip at its own pace, whatever the swing', () => {
		const { animator, attack } = feel()
		animator.keep('idle')
		animator.play('attack', 1, 0.4, undefined, { recovery: 0.6, speed: 'fixed' })
		expect(attack.speedRatio).toBe(1)
		expect(animator.swinging).toBe(true)
		for (let i = 0; i < 90; i++) animator.update(FRAME)
		expect(animator.swinging).toBe(true)
		for (let i = 0; i < 40; i++) animator.update(FRAME)
		expect(animator.swinging).toBe(false)
	})

	it('a cast fitted to its seconds, faster by its speed', () => {
		const { animator, of } = feel()
		animator.play('cast', 1, undefined, 'Spin', { speed: 1.5 })
		expect(of('Spin').speedRatio).toBeCloseTo(3)
	})
})

describe('attack clips on the screen (animatorFeel.test.ts): a critical strike’s clip', () => {
	const feel = (model: Partial<ModelDef> = {}) => knight(model, ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Spin', 'Hit_A'])

	it('takes over the swing from its own blow, the rest fitted to what is left', () => {
		const { animator, attack, of } = feel({ clips: { Spin: { marks: [{ name: 'hit', at: 0.5 }] } } })
		animator.keep('idle')
		animator.play('attack', 1, 0.4, undefined, { recovery: 0.6 })
		for (let i = 0; i < 25; i++) animator.update(FRAME)
		expect(animator.finishWith('Spin')).toBe(true)
		const spin = of('Spin')
		expect(spin.isPlaying).toBe(true)
		expect(attack.isStarted).toBe(false)
		// from its blow, 1 s in: its second half over the 0.6 s of recovery
		expect(spin.fromFrame).toBeGreaterThanOrEqual(CLIP_FPS - 1)
		expect(spin.speedRatio).toBeCloseTo(1 / (0.6 - FRAME), 2)
		expect(animator.swinging).toBe(true)
		for (let i = 0; i < 40; i++) animator.update(FRAME)
		expect(animator.swinging).toBe(false)
	})

	it('not where the unit swings nothing, or the model has no such clip', () => {
		const { animator } = feel()
		animator.keep('idle')
		expect(animator.finishWith('Spin')).toBe(false)
		animator.play('attack', 1, 0.4)
		expect(animator.finishWith('Nothing')).toBe(false)
	})
})

describe('attack clips on the screen (animatorFeel.test.ts): hit-stop', () => {
	it('holds what it plays still for the moment, then goes on from there, the swing that much longer', () => {
		const { animator, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4, undefined, { recovery: 0.6 })
		for (let i = 0; i < 24; i++) animator.update(FRAME)
		animator.hold(0.1)
		expect(animator.holding).toBe(true)
		expect(attack.isPlaying).toBe(false)
		animator.keep('walk', 0)
		for (let i = 0; i < 5; i++) animator.update(FRAME)
		expect(animator.holding).toBe(true)
		for (let i = 0; i < 2; i++) animator.update(FRAME)
		expect(animator.holding).toBe(false)
		expect(attack.isPlaying).toBe(true)
		for (let i = 0; i < 30; i++) animator.update(FRAME)
		expect(animator.swinging).toBe(true)
	})

	it('is let go by another clip played', () => {
		const { animator, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.hold(0.5)
		animator.play('attack', 1, 0.4)
		expect(animator.holding).toBe(false)
		expect(attack.isPlaying).toBe(true)
	})

	it('a shorter hold does not cut a longer one short', () => {
		const { animator } = knight()
		animator.keep('idle')
		animator.hold(0.2)
		animator.hold(0.05)
		for (let i = 0; i < 6; i++) animator.update(FRAME)
		expect(animator.holding).toBe(true)
	})
})

describe('attack clips on the screen (animatorFeel.test.ts): among baked copies', () => {
	function baked() {
		const clips = new Map<string, BakedClip>([
			['Idle_A', { start: 0, frames: 31, length: 1 }],
			['Melee_1H_Attack_Chop', { start: 31, frames: 31, length: 1 }],
			['Spin', { start: 62, frames: 31, length: 1 }]
		])
		const shown: number[] = []
		const animator = new BakedAnimator({ clips }, (row) => void shown.push(row), { src: 'knight.glb', scale: 1 })
		return { animator, last: () => shown[shown.length - 1] }
	}

	it('holds its frame through a hit-stop', () => {
		const { animator, last } = baked()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.update(0.1)
		const at = last()
		animator.hold(0.1)
		animator.update(0.05)
		expect(last()).toBe(at)
		animator.update(0.06)
		animator.update(0.05)
		expect(last()).toBeGreaterThan(at)
	})

	it('goes on as its crit clip, where that is baked', () => {
		const { animator, last } = baked()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.update(0.4)
		expect(animator.finishWith('Spin')).toBe(true)
		animator.update(0.01)
		expect(last()).toBeGreaterThanOrEqual(62 + 12)
		expect(animator.finishWith('Nothing')).toBe(false)
	})

	it('plays at its own pace when fixed', () => {
		const { animator, last } = baked()
		animator.keep('idle')
		animator.play('attack', 0.25, 0.1, undefined, { speed: 'fixed' })
		animator.update(0.5)
		expect(last()).toBe(31 + 15)
	})
})

describe('a unit handed between its baked copy and a skeleton of its own (playHandOff.test.ts)', () => {
	const MODEL = { src: 'knight.glb', scale: 1, blends: [{ from: '*', to: '*', seconds: 0.2 }] }
	const SECONDS = { Idle_A: 32 / 30, Running_A: 20 / 30, Melee_1H_Attack_Chop: 1 }
	const own = () => knight(MODEL, ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop'], SECONDS)
	/** The same clips baked, a row a thirtieth of a second */
	function baked() {
		const clips = new Map<string, BakedClip>([
			['Idle_A', { start: 0, frames: 33, length: 32 / 30 }],
			['Running_A', { start: 33, frames: 21, length: 20 / 30 }],
			['Melee_1H_Attack_Chop', { start: 54, frames: 31, length: 1 }]
		])
		const shown: number[] = []
		const animator = new BakedAnimator({ clips }, (row) => void shown.push(row), MODEL)
		return { animator, last: () => shown[shown.length - 1] }
	}

	it('goes on with its loop from the moment the copy showed, at once and not blended from the rest pose', () => {
		const copy = baked()
		copy.animator.keep('idle')
		copy.animator.update(0.5)
		const { animator, skeleton, idle, walk, rig, clips } = own()
		animator.resume(copy.animator.state())
		animator.keep('idle')
		expect(idle.isPlaying).toBe(true)
		expect(idle.masterFrame).toBeCloseTo(0.5 * CLIP_FPS, 3)
		// drawn now: at the clip's pose at that moment, nothing of the rest pose blended in
		skeleton.update(0)
		const expected = rig.rest.slice()
		sampleInto(clips[0], 0.5 * CLIP_FPS, expected, null)
		for (let k = 3; k < 7; k++) expect(skeleton.pose[k]).toBeCloseTo(expected[k], 5)
		// and later clips still blend into each other as before
		animator.keep('walk', 5)
		expect(walk.enableBlending).toBe(true)
		expect(walk.blendingSpeed).toBeLessThan(1)
	})

	it('goes on from a loop that went round, and back among the copies at the frame the skeleton is at', () => {
		const copy = baked()
		copy.animator.keep('walk', 5)
		for (let i = 0; i < 10; i++) copy.animator.update(0.1 + 1 / 30 / 10)
		const at = copy.animator.state().now!.at % (20 / 30)
		const { animator, walk } = own()
		animator.resume(copy.animator.state())
		expect(walk.masterFrame).toBeCloseTo(at * CLIP_FPS, 3)
		walk.goToFrame((12 / 30) * CLIP_FPS)
		const back = baked()
		back.animator.resume(animator.state())
		back.animator.keep('walk', 5)
		back.animator.update(0)
		expect(back.last()).toBe(33 + 12)
	})

	it('goes on with what it does once, as far into it as it got, and back to its loop after', () => {
		const copy = baked()
		copy.animator.keep('idle')
		copy.animator.play('attack', 1)
		copy.animator.update(0.4)
		const { animator, attack, idle } = own()
		animator.resume(copy.animator.state())
		expect(attack.isPlaying).toBe(true)
		expect(attack.masterFrame).toBeCloseTo(0.4 * CLIP_FPS, 3)
		expect(animator.swinging).toBe(true)
		animator.update(0.7)
		expect(attack.isStarted).toBe(false)
		expect(idle.isPlaying).toBe(true)
	})

	it('stands still where the copy stood', () => {
		const copy = baked()
		copy.animator.stand('idle')
		const { animator, idle } = own()
		animator.resume(copy.animator.state())
		animator.stand('idle')
		expect(idle.isStarted).toBe(true)
		expect(idle.isPlaying).toBe(false)
		expect(idle.masterFrame).toBe(0)
	})
})

describe('a unit’s clips made as they are first played (lazyClips.test.ts)', () => {
	it('plays as before: the animator makes only what it plays, and knows every clip', () => {
		const names = ['Idle_A', 'Running_A', 'Cheer', 'Dance', 'Melee_1H_Attack_Chop']
		const rig = rigOf(names)
		const skeleton = new Skeleton(rig)
		const made: ClipPlayer[] = []
		const make = (name: string) => {
			const node = names.indexOf(name)
			if (node < 0) return undefined
			const player = skeleton.player(clipOf(name, node, name === 'Cheer' ? 1 : 2))
			made.push(player)
			return player
		}
		const animator = new Animator({ src: 'knight.glb', scale: 1 }, { names, make, bones: maskBonesOf(rig), mask: (kept) => maskOf(rig, kept) })
		expect(animator.clips).toEqual(names)
		expect(made).toHaveLength(0)
		animator.keep('idle')
		expect(made.map((player) => player.name)).toEqual(['Idle_A'])
		expect(made[0].isPlaying).toBe(true)
		expect(made[0].enableBlending).toBe(true)
		animator.keep('walk', 2)
		expect(made.map((player) => player.name)).toEqual(['Idle_A', 'Running_A'])
		expect(animator.seconds('Cheer')).toBeCloseTo(1)
		expect(animator.playClip('Cheer')).toBe(true)
		expect(made.map((player) => player.name)).toEqual(['Idle_A', 'Running_A', 'Cheer'])
		// each made once
		animator.keep('idle')
		animator.playClip('Cheer')
		expect(made).toHaveLength(3)
	})
})

describe('a loop each unit starts somewhere of its own in (`ClipDef.scatter`)', () => {
	const model = { clips: { Idle_A: { scatter: true } } }

	it('on a skeleton: its share of the way in, and from the start where the clip says nothing', () => {
		const at = (given: Partial<ModelDef>) => {
			const { animator, skeleton, turnOf } = knight(given)
			animator.apart = 0.25
			animator.keep('idle')
			for (let i = 0; i < 21; i++) {
				animator.update(FRAME)
				skeleton.update(FRAME)
			}
			return turnOf('Idle_A')
		}
		// (its node turns 6 radians over the 2 seconds: a quarter of them ahead of one that started with the clip)
		expect(at({})).toBeCloseTo(1, 1)
		expect(at(model)).toBeCloseTo(2.5, 1)
	})

	it('among baked copies', () => {
		const shown: number[] = []
		const clips = new Map<string, BakedClip>([['Idle_A', { start: 0, frames: 31, length: 1 }]])
		const animator = new BakedAnimator({ clips }, (row) => void shown.push(row), { src: 'knight.glb', scale: 1, ...model })
		animator.apart = 0.5
		animator.keep('idle')
		animator.update(0)
		expect(shown.at(-1)).toBeCloseTo(15, 0)
	})
})

describe('a flinch (`flinch`)', () => {
	const NAMES = ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Hit_A']

	it('waits for its own blow, takes the recovery’s place, and gives way to the next swing on time and blended', () => {
		const { animator, attack, of, turnOf, skeleton } = knight({}, NAMES, { Hit_A: 0.4 })
		const step = (seconds: number) => {
			for (let t = 0; t < seconds - 1e-9; t += FRAME) {
				animator.update(FRAME)
				skeleton.update(FRAME)
			}
		}
		animator.keep('idle')
		step(0.5)
		animator.play('attack', 1, 0.3)
		step(0.1)
		// before the blow: the swing is not cut
		expect(animator.flinch('Hit_A', true)).toBe(false)
		expect(animator.swinging).toBe(true)
		step(0.25)
		expect(animator.flinch('Hit_A', true)).toBe(true)
		expect(of('Hit_A').isPlaying).toBe(true)
		// one at a time
		expect(animator.flinch('Hit_A', true)).toBe(false)
		step(0.1)
		const left = turnOf('Hit_A')
		expect(Math.abs(left)).toBeGreaterThan(0.1)
		// the next swing, mid-flinch: its blow as far off as ever, the flinch melting away and not gone at once
		animator.play('attack', 1, 0.3)
		expect(animator.swinging).toBe(true)
		expect(of('Hit_A').isPlaying).toBe(false)
		expect(attack.isPlaying).toBe(true)
		expect(animator.state().action!.toHit).toBeCloseTo(0.3)
		step(FRAME)
		// (of the way it had turned, some is there still)
		expect(Math.abs(turnOf('Hit_A'))).toBeGreaterThan(0.02)
		expect(Math.abs(turnOf('Hit_A'))).toBeLessThan(Math.abs(left) + 1e-6)
		step(0.25)
		expect(animator.flinch('Hit_A', true)).toBe(false)
		step(0.05)
		expect(animator.flinch('Hit_A', true)).toBe(true)
		// and walking cuts it
		animator.keep('walk', 5)
		expect(animator.acting).toBe(false)
	})

	it('the same of a copy of its baked clips, but not as it walks', () => {
		const clips = new Map<string, BakedClip>(
			NAMES.map((name, i) => [name, { start: i * 100, frames: 60, length: name === 'Hit_A' ? 0.4 : 2 } as unknown as BakedClip])
		)
		const animator = new BakedAnimator({ clips }, () => {}, { src: 'knight.glb', scale: 1 })
		animator.keep('idle')
		animator.play('attack', 1, 0.3)
		expect(animator.flinch('Hit_A')).toBe(false)
		animator.update(0.31)
		expect(animator.flinch('Hit_A')).toBe(true)
		animator.play('attack', 1, 0.3)
		expect(animator.swinging).toBe(true)
		animator.update(0.31)
		animator.keep('walk', 5)
		expect(animator.flinch('Hit_A')).toBe(false)
	})
})

describe('a clip shown at a moment (`show`)', () => {
	const NAMES = ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Cheer']

	it('stands at the moment asked whatever time goes by, moves only as it is shown again, and goes backwards as well', () => {
		const { animator, skeleton, turnOf } = knight({}, NAMES)
		const step = (seconds: number) => {
			for (let t = 0; t < seconds - 1e-9; t += FRAME) {
				animator.keep('idle')
				animator.update(FRAME)
				skeleton.update(FRAME)
			}
		}
		animator.keep('idle')
		step(0.2)
		// (a clip's node turns 3 radians a second: half a second in is 1.5)
		expect(animator.show('Cheer', 0.5, 0)).toBe(true)
		expect(turnOf('Cheer')).toBeCloseTo(1.5, 3)
		step(1)
		expect(turnOf('Cheer')).toBeCloseTo(1.5, 3)
		animator.show('Cheer', 1)
		expect(turnOf('Cheer')).toBeCloseTo(3, 3)
		animator.show('Cheer', 0.25)
		expect(turnOf('Cheer')).toBeCloseTo(0.75, 3)
		// past its end it stands in its last frame
		animator.show('Cheer', 9)
		expect(turnOf('Cheer')).toBeCloseTo(6, 2)
		// (and stays there: a clip held over and over does not go round to its start)
		step(0.2)
		expect(turnOf('Cheer')).toBeCloseTo(6, 2)
		// out of view and in again (a cut of the film's camera): it is not set going, and stands where it was shown
		animator.setVisible(false)
		animator.setVisible(true)
		step(0.2)
		expect(turnOf('Cheer')).toBeCloseTo(6, 2)
		expect(animator.show('Nothing', 0)).toBe(false)
	})

	it('is blended into the first time over the seconds given, and let go of by `release`', () => {
		const { animator, skeleton, turnOf, idle } = knight({}, NAMES)
		animator.keep('idle')
		animator.update(FRAME)
		skeleton.update(FRAME)
		animator.show('Cheer', 1, 0.5)
		const first = turnOf('Cheer')
		expect(first).toBeLessThan(0.5)
		for (let frame = 0; frame < 40; frame++) animator.show('Cheer', 1)
		expect(turnOf('Cheer')).toBeCloseTo(3, 3)
		expect(animator.playingClip).toBe(true)
		animator.release()
		expect(animator.playingClip).toBe(false)
		expect(idle.isPlaying).toBe(true)
	})
})
