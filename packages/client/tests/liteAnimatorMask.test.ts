/**
 * The lite twin of `animatorMask.test.ts`: clips layered on a part of the body (`ClipMask`) by the units' animator on
 * the renderer of our own (`lite/units/Animator`, the client's line for line) over players of its own skeleton
 * (`lite/units/skeleton` `ClipPlayer`, whose `mask` is a byte a node: 1 where it writes), where the client's had
 * Babylon's animation groups and `AnimationGroupMask`. An attack on the upper body plays over the walk, which keeps
 * the legs going and is not cut by it; the attack keeps the spine's bones alone and is written after the walk; once it
 * is over the walk goes on from where it is; the loop changes under a layered clip at once; a clip of the game's with
 * a mask is held over the loop and let go of; a `null` mask plays the whole body; a mask that keeps no bone of the rig
 * moves nothing; an animator taking over carries the mask and the loop under it. (What the masked pose looks like
 * beside Babylon's is `liteUnitsSkeleton`'s.)
 */
import { describe, expect, it } from 'vitest'
import type { ModelDef } from '#client/client/looks'
import { Animator } from '#client/lite/units/Animator'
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
	Skeleton
} from '#client/lite/units/skeleton'

/** A frame at 60 a second */
const FRAME = 1 / 60

/** A rig of four bones: the hips, a leg under them, a spine over them and an arm on the spine */
function rig(): Rig {
	const names = ['Hips', 'UpperLeg_L', 'Spine', 'UpperArm_R']
	const rest = new Float32Array(names.length * POSE_FLOATS)
	for (let node = 0; node < names.length; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * POSE_FLOATS)
	const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	return {
		names,
		parents: Int16Array.from([-1, 0, 0, 2]),
		rest,
		joints: Int16Array.from([0, 1, 2, 3]),
		inverseBind: new Float32Array(names.flatMap(() => identity)),
		base: new Float32Array(identity)
	}
}

/** A clip that turns every bone of the rig over 2 seconds */
function clipOf(name: string, nodes: number): Clip {
	const end = 2 * CLIP_FPS
	return {
		name,
		from: 0,
		to: end,
		timelines: [new Float32Array([0, end / 2, end])],
		tracks: Array.from({ length: nodes }, (_, node) => ({
			node,
			path: ROTATION,
			timeline: 0,
			values: new Float32Array([0, 0, 0, 1, 0, Math.sin(1.5), 0, Math.cos(1.5), 0, Math.sin(3), 0, Math.cos(3)]),
			mode: LINEAR,
			constant: false
		}))
	}
}

const NAMES = ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Wave']

/** A knight whose attack is on the upper body, unless the model says otherwise */
function knight(model: Partial<ModelDef> = { clips: { Melee_1H_Attack_Chop: { mask: 'upper' } } }) {
	const bones = rig()
	const skeleton = new Skeleton(bones)
	const players = new Map<string, ClipPlayer>()
	const animator = new Animator(
		{ src: 'knight.glb', scale: 1, ...model },
		{
			names: NAMES,
			make: (name) => {
				let player = players.get(name)
				if (!player && NAMES.includes(name)) players.set(name, (player = skeleton.player(clipOf(name, bones.names.length))))
				return player
			},
			bones: maskBonesOf(bones),
			mask: (kept) => maskOf(bones, kept)
		}
	)
	const of = (name: string) => {
		animator.find(name)
		return players.get(name)!
	}
	/** Which bones a player writes, by name: every one with no mask */
	const running = (player: ClipPlayer) => bones.names.filter((_, node) => !player.mask || player.mask[node] === 1).sort()
	const step = (dt = FRAME) => {
		animator.update(dt)
		skeleton.update(dt)
	}
	return { animator, skeleton, step, running, idle: of('Idle_A'), walk: of('Running_A'), attack: of('Melee_1H_Attack_Chop'), wave: of('Wave') }
}

describe('a clip on a part of the body (animatorMask.test.ts)', () => {
	it('plays the attack over the walk: the walk goes on, the attack keeps the spine and the arm alone, written after', () => {
		const { animator, walk, attack, running } = knight()
		animator.keep('walk', 5.5)
		animator.play('attack', 1, 0.4)
		expect(walk.isPlaying).toBe(true)
		expect(attack.isPlaying).toBe(true)
		expect(animator.layered).toBe(true)
		expect(attack.mask).not.toBeNull()
		expect(running(attack)).toEqual(['Spine', 'UpperArm_R'])
		expect(running(walk)).toEqual(['Hips', 'Spine', 'UpperArm_R', 'UpperLeg_L'])
		expect(attack.playOrder).toBeGreaterThan(walk.playOrder)
	})

	it('is not cut by walking, and the walk goes on from where it is once the attack is over', () => {
		const { animator, walk, attack, step } = knight()
		animator.keep('walk', 5.5)
		animator.play('attack', 1, 0.4)
		step()
		animator.keep('walk', 6)
		expect(attack.isPlaying).toBe(true)
		expect(animator.swinging).toBe(true)
		// the walk a way in by the time the attack ends
		walk.goToFrame(CLIP_FPS / 2)
		const at = walk.masterFrame
		step(1.1)
		expect(attack.isStarted).toBe(false)
		expect(attack.mask).toBeNull()
		expect(walk.isPlaying).toBe(true)
		// from where it was, not from its start
		expect(walk.masterFrame).toBeCloseTo(at, 0)
		expect(at).toBeGreaterThan(0)
		expect(animator.layered).toBe(false)
	})

	it('changes the loop under a layered clip at once, and stands under it', () => {
		const { animator, idle, walk, attack } = knight()
		animator.keep('idle')
		animator.play('attack', 1, 0.4)
		animator.keep('walk', 5.5)
		expect(idle.isStarted).toBe(false)
		expect(walk.isPlaying).toBe(true)
		expect(attack.isPlaying).toBe(true)
	})

	it('holds a clip of the game’s over the loop with a mask, and lets it go', () => {
		const { animator, walk, wave, running } = knight()
		animator.keep('walk', 5.5)
		expect(animator.playClip('Wave', { loop: true, mask: ['UpperArm_R'] })).toBe(true)
		expect(walk.isPlaying).toBe(true)
		expect(wave.isPlaying).toBe(true)
		expect(running(wave)).toEqual(['UpperArm_R'])
		// the loop may change under it
		animator.keep('idle')
		expect(walk.isStarted).toBe(false)
		expect(wave.isPlaying).toBe(true)
		animator.release()
		expect(wave.isStarted).toBe(false)
		expect(animator.layered).toBe(false)
	})

	it('plays the whole body for a null mask, whatever the clip says', () => {
		const { animator, walk, attack } = knight({ clips: { Melee_1H_Attack_Chop: { mask: 'upper' }, Death_A: { mask: 'upper' } } })
		animator.keep('walk', 5.5)
		animator.play('attack', 1, 0.4, undefined, { mask: null })
		expect(walk.isStarted).toBe(false)
		expect(attack.mask).toBeNull()
		expect(animator.layered).toBe(false)
	})

	it('plays a clip that moves nothing where the mask keeps no bone of the rig, the loop going on', () => {
		const { animator, walk, attack } = knight()
		animator.keep('walk', 5.5)
		animator.play('attack', 1, 0.4, undefined, { mask: ['Tail'] })
		expect(walk.isPlaying).toBe(true)
		expect(attack.mask && Array.from(attack.mask)).toEqual([0, 0, 0, 0])
	})

	it('is carried over by an animator taking over, the loop under it too', () => {
		const { animator: old } = knight()
		old.keep('walk', 5.5)
		old.play('attack', 1, 0.4)
		const { animator: fresh, walk, attack, running } = knight()
		fresh.takeOver(old)
		expect(attack.isPlaying).toBe(true)
		expect(walk.isPlaying).toBe(true)
		expect(running(attack)).toEqual(['Spine', 'UpperArm_R'])
		expect(attack.playOrder).toBeGreaterThan(walk.playOrder)
		expect(fresh.layered).toBe(true)
	})
})
