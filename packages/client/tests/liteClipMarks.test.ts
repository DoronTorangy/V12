/**
 * The lite twin of `clipMarks.test.ts`: marks in play (AN3) on the units' animator of the renderer of our own
 * (`lite/units/Animator`, the client's line for line, over players of its own skeleton) and on a crowd's copy
 * (`lite/units/bake.ts` `BakedAnimator`). The moments a model's clips name (`ClipDef.marks`) are told as the animator
 * reaches them, on the clock the clip is played by: planned at their share of a clip at one pace or about its blow;
 * the blow at the windup, the marks after it in the recovery, none of a swing called off, the rest when the clip ends
 * in a long frame; a clip's length by its name or its kind; a footstep at each `foot` of a loop, round after round,
 * quicker as the unit walks faster, none out of view or standing, only the loop's range; the marks still to come.
 * A crowd's copy tells the marks still to come, a baked clip's length, blends the frame it leaves into the next over
 * the model's blend time (or snaps), and tells the marks of what it does once. (A baked copy tells the same marks at
 * the same moments as a skeleton: `liteUnitsLife`.)
 *
 * Obsolete on lite: the shader of a blended copy put into Babylon's `ShaderStore` for both of its languages
 * (`installBakedBlend`, `BLENDED_GLSL`, `BLENDED_WGSL`, its `readMatrixFromRawSamplerVAT` reads): the units' kind
 * reads a copy's two rows in its own WGSL by the four settings `showInto` writes (`liteUnitsSkeleton`).
 *
 * What a mark does on a unit (`lite/client/clipMarks.ts`, the lite client's `UnitsOptions.onMark`): the blow sounded at
 * a swing's hit mark once where the swing claimed it (`UnitsOptions.claimBlow`, the audio's), left to the clock where the
 * clip has none; a footstep's sound; `fx:` and `sound:` marks; `kit.onMark` listeners told first, a look's `onMark`
 * taking over.
 */
import { type ClipMarkHost, playClipMark } from '#client/lite/client/clipMarks'
import { describe, expect, it } from 'vitest'
import type { ModelDef } from '#client/client/looks'
import { Animator, planMarks } from '#client/lite/units/Animator'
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
	Skeleton
} from '#client/lite/units/skeleton'

const MODEL: ModelDef = {
	src: 'knight.glb',
	scale: 1,
	clips: {
		Melee_1H_Attack_Chop: {
			marks: [
				{ name: 'hit', at: 0.5 },
				{ name: 'fx:sparks', at: 0.75 }
			]
		},
		Running_A: {
			marks: [
				{ name: 'foot', at: 0.25 },
				{ name: 'foot', at: 0.75 }
			]
		}
	}
}

const NAMES = ['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop']

/** A node a clip, each clip turning its own about y over 2 seconds */
function knight(model: ModelDef = MODEL) {
	const rest = new Float32Array(NAMES.length * POSE_FLOATS)
	for (let node = 0; node < NAMES.length; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * POSE_FLOATS)
	const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
	const rig: Rig = {
		names: NAMES.map((name) => `${name}-node`),
		parents: new Int16Array(NAMES.length).fill(-1),
		rest,
		joints: Int16Array.from(NAMES.map((_, node) => node)),
		inverseBind: new Float32Array(NAMES.flatMap(() => identity)),
		base: new Float32Array(identity)
	}
	const end = 2 * CLIP_FPS
	const clipOf = (name: string, node: number): Clip => ({
		name,
		from: 0,
		to: end,
		timelines: [new Float32Array([0, end / 2, end])],
		tracks: [
			{
				node,
				path: ROTATION,
				timeline: 0,
				values: new Float32Array([0, 0, 0, 1, 0, Math.sin(1.5), 0, Math.cos(1.5), 0, Math.sin(3), 0, Math.cos(3)]),
				mode: LINEAR,
				constant: false
			}
		]
	})
	const skeleton = new Skeleton(rig)
	const players = new Map<string, ClipPlayer>()
	const animator = new Animator(model, {
		names: NAMES,
		make: (name) => {
			let player = players.get(name)
			const node = NAMES.indexOf(name)
			if (!player && node >= 0) players.set(name, (player = skeleton.player(clipOf(name, node))))
			return player
		},
		bones: maskBonesOf(rig),
		mask: (kept) => maskOf(rig, kept)
	})
	const told: [string, string, number][] = []
	let now = 0
	animator.onMark = (mark, clip) => told.push([mark, clip, Math.round(now * 1000) / 1000])
	const step = (dt: number) => {
		now += dt
		animator.update(dt)
		skeleton.update(dt)
	}
	/** Runs for `seconds` in frames of a sixtieth */
	const run = (seconds: number) => {
		for (let i = 0; i < Math.round(seconds * 60); i++) step(1 / 60)
	}
	return { animator, told, run, step }
}

describe('planMarks (clipMarks.test.ts)', () => {
	it('puts a mark at its share of a clip played at one pace, from where it starts', () => {
		const model: ModelDef = {
			src: 'a.glb',
			scale: 1,
			clips: {
				c: {
					marks: [
						{ name: 'b', at: 0.75 },
						{ name: 'a', at: 0.25 }
					]
				}
			}
		}
		expect(planMarks(model, 'c', 2, { ratio: 1 })).toEqual([
			{ name: 'a', in: 0.5 },
			{ name: 'b', in: 1.5 }
		])
		expect(planMarks(model, 'c', 2, { ratio: 2 }).map((mark) => mark.in)).toEqual([0.25, 0.75])
		expect(planMarks(model, 'c', 2, { ratio: 1, from: 1 })).toEqual([{ name: 'b', in: 0.5 }])
		expect(planMarks(model, 'none', 2, { ratio: 1 })).toEqual([])
	})

	it('counts the two parts of a clip timed about its blow at their own paces', () => {
		const model: ModelDef = {
			src: 'a.glb',
			scale: 1,
			clips: {
				c: {
					marks: [
						{ name: 'hit', at: 0.5 },
						{ name: 'end', at: 1 }
					]
				}
			}
		}
		expect(planMarks(model, 'c', 2, { hitAt: 0.5, before: 4, after: 2, toHit: 0.25 })).toEqual([
			{ name: 'hit', in: 0.25 },
			{ name: 'end', in: 0.75 }
		])
	})
})

describe('the marks of what a unit does once (clipMarks.test.ts)', () => {
	it('tells the blow as the screen lands it, at the windup, and the marks after it in the recovery', () => {
		const { animator, told, run } = knight()
		animator.keep('idle')
		animator.play('attack', 0.75, 0.25, undefined, { recovery: 0.5 })
		expect(animator.marking('hit')).toBe(true)
		run(0.2)
		expect(told).toEqual([])
		run(0.1)
		expect(told.map(([name]) => name)).toEqual(['hit'])
		expect(told[0][2]).toBeGreaterThanOrEqual(0.25)
		expect(told[0][2]).toBeLessThan(0.28)
		expect(animator.marking('hit')).toBe(false)
		run(0.1)
		expect(told).toHaveLength(1)
		run(0.15)
		expect(told.map(([name, clip]) => `${name}@${clip}`)).toEqual(['hit@Melee_1H_Attack_Chop', 'fx:sparks@Melee_1H_Attack_Chop'])
	})

	it('tells nothing of a swing called off before its blow', () => {
		const { animator, told, run } = knight()
		animator.keep('idle')
		animator.play('attack', 0.6, 0.2)
		run(0.1)
		animator.cancelAttack()
		expect(animator.marking('hit')).toBe(false)
		run(1)
		expect(told).toEqual([])
	})

	it('tells the rest of the marks when the clip ends, so that none is lost to a frame', () => {
		const { animator, told, step } = knight()
		animator.playClip('Melee_1H_Attack_Chop', { seconds: 1 })
		step(1.5)
		expect(told.map(([name]) => name)).toEqual(['hit', 'fx:sparks'])
	})
})

describe('the length of a clip (clipMarks.test.ts: Animator.seconds)', () => {
	it('is told by a clip’s name or its kind, nothing for a clip the model has not', () => {
		const { animator } = knight()
		expect(animator.seconds('attack')).toBe(animator.seconds('Melee_1H_Attack_Chop'))
		expect(animator.seconds('attack')).toBeGreaterThan(0)
		expect(animator.seconds('no-such-clip')).toBeUndefined()
	})
})

describe('the marks of a loop (clipMarks.test.ts)', () => {
	it('tells a footstep each time a foot mark is passed, round after round, at the pace the clip is played', () => {
		const { animator, told, run } = knight()
		animator.keep('walk', 5.5)
		run(4.05)
		expect(told.map(([name]) => name)).toEqual(['foot', 'foot', 'foot', 'foot'])
		expect(told.map(([, , at]) => at)).toEqual([0.5, 1.5, 2.5, 3.5].map((at) => expect.closeTo(at, 1)))
	})

	it('comes quicker as the unit walks faster', () => {
		const { animator, told, run } = knight()
		animator.keep('walk', 11)
		run(2)
		expect(told).toHaveLength(4)
	})

	it('tells nothing while the unit is out of view, nor once it stands', () => {
		const { animator, told, run } = knight()
		animator.keep('walk', 5.5)
		animator.setVisible(false)
		run(2)
		expect(told).toEqual([])
		animator.setVisible(true)
		animator.keep('idle')
		run(2)
		expect(told).toEqual([])
	})

	it('tells a mark of the loop range alone', () => {
		const { animator, told, run } = knight({
			...MODEL,
			clips: {
				Running_A: {
					marks: [
						{ name: 'foot', at: 0.1 },
						{ name: 'foot', at: 0.6 }
					],
					loop: { from: 0.5, to: 1 }
				}
			}
		})
		animator.keep('walk', 5.5)
		run(1)
		expect(told).toHaveLength(1)
		run(2)
		expect(told).toHaveLength(3)
	})
})

describe('a crowd copy (clipMarks.test.ts)', () => {
	function copy(model: ModelDef = MODEL) {
		const clips = new Map<string, BakedClip>([
			['Idle_A', { start: 0, frames: 31, length: 1 }],
			['Running_A', { start: 31, frames: 21, length: 0.66 }],
			['Melee_1H_Attack_Chop', { start: 52, frames: 31, length: 1 }]
		])
		const shown: { row: number; from: number; weight: number }[] = []
		const baked = new BakedAnimator({ clips }, (row, from = row, weight = 0) => shown.push({ row, from, weight }), model)
		const told: string[] = []
		baked.onMark = (mark) => told.push(mark)
		return { baked, shown, told }
	}

	it('tells the marks still to come as the animator does', () => {
		const { baked } = copy()
		baked.keep('idle')
		expect(baked.pendingMarks()).toEqual({})
		baked.play('attack')
		expect(baked.pendingMarks()['hit']).toBeCloseTo(0.5)
		baked.update(0.6)
		expect(baked.pendingMarks()).not.toHaveProperty('hit')
	})

	it('tells the length of a clip baked, by its name or its kind', () => {
		const { baked } = copy()
		expect(baked.seconds('attack')).toBe(1)
		expect(baked.seconds('Running_A')).toBe(0.66)
		expect(baked.seconds('walk')).toBe(0.66)
		expect(baked.seconds('no-such-clip')).toBeUndefined()
	})

	it('blends the frame it leaves into the next over the model’s blend time', () => {
		const { baked, shown } = copy({ ...MODEL, blends: [{ seconds: 0.2 }] })
		baked.keep('idle')
		baked.update(0.5)
		const idleRow = shown.at(-1)!.row
		expect(shown.at(-1)!.weight).toBe(0)
		baked.keep('walk', 5.5)
		baked.update(0.05)
		expect(shown.at(-1)).toMatchObject({ from: idleRow, weight: 0.75 })
		expect(shown.at(-1)!.row).toBeGreaterThanOrEqual(31)
		baked.update(0.1)
		expect(shown.at(-1)!.weight).toBeCloseTo(0.25, 5)
		baked.update(0.1)
		expect(shown.at(-1)).toMatchObject({ from: shown.at(-1)!.row, weight: 0 })
	})

	it('snaps where a blend of no seconds is said', () => {
		const { baked, shown } = copy({ ...MODEL, blends: [{ from: 'idle', to: 'walk', seconds: 0 }] })
		baked.keep('idle')
		baked.update(0.5)
		baked.keep('walk', 5.5)
		baked.update(0.02)
		expect(shown.at(-1)!.weight).toBe(0)
	})

	it('tells the marks of what it does once', () => {
		const { baked, told } = copy()
		baked.keep('idle')
		baked.play('attack', 0.6, 0.2, undefined, { recovery: 0.4 })
		expect(baked.marking('hit')).toBe(true)
		for (let i = 0; i < 45; i++) baked.update(1 / 60)
		expect(told).toEqual(['hit', 'fx:sparks'])
		expect(baked.marking('hit')).toBe(false)
	})
})

describe('the marks still to come (clipMarks.test.ts: Animator.pendingMarks)', () => {
	it('are the seconds from now to each mark of what it plays once, falling as it plays, none after', () => {
		const { animator, run } = knight()
		expect(animator.pendingMarks()).toEqual({})
		animator.playClip('Melee_1H_Attack_Chop')
		expect(animator.pendingMarks()['hit']).toBeCloseTo(1)
		run(0.5)
		expect(animator.pendingMarks()['hit']).toBeCloseTo(0.5, 1)
		expect(animator.pendingMarks()['fx:sparks']).toBeCloseTo(1, 1)
		run(0.6)
		expect(animator.pendingMarks()).not.toHaveProperty('hit')
		run(2)
		expect(animator.pendingMarks()).toEqual({})
	})

	it('are timed about the blow of a swing fitted to its windup', () => {
		const { animator } = knight()
		animator.play('attack', 1, 0.5, 'Melee_1H_Attack_Chop')
		expect(animator.pendingMarks()['hit']).toBeCloseTo(0.5)
	})
})

describe('what a mark does on a unit (clipMarks.test.ts: playMark)', () => {
	function unit(look: object = {}) {
		const played: unknown[] = []
		const sounded: unknown[] = []
		const claimed = new Set<number>()
		const listeners = new Map<number, Set<(mark: string, clip: string) => void>>()
		const entity = { id: 7, pos: { x: 1, z: 2 } }
		const host: ClipMarkHost = {
			listeners,
			entity: (id) => (id === 7 ? (entity as never) : undefined),
			lookOf: () => look as never,
			audio: {
				takeBlow: (id) => claimed.delete(id),
				blowOf: () => 'clang',
				soundsOf: () => ({ foot: 'step' }),
				sounds: { play: (name, at, volume) => void sounded.push([name, at, volume]) }
			},
			fx: { play: (name, options) => void played.push([name, options]) }
		}
		const mark = (name: string, clip = 'attack') => playClipMark(host, 7, name, clip)
		return { host, mark, claimed, listeners, played, sounded }
	}

	it('sounds the blow of a swing that asked for it, once; leaves it to the clock where none did', () => {
		const { mark, claimed, sounded } = unit()
		mark('hit')
		expect(sounded).toEqual([])
		claimed.add(7)
		mark('hit')
		mark('hit')
		expect(sounded).toEqual([['clang', { x: 1, z: 2 }, 0.6]])
	})

	it('sounds a footstep, plays the game’s effect on the unit and its sound at it', () => {
		const { mark, played, sounded } = unit()
		mark('foot', 'walk')
		mark('fx:dust', 'walk')
		mark('sound:thud', 'walk')
		expect(sounded).toEqual([
			['step', { x: 1, z: 2 }, 0.35],
			['thud', { x: 1, z: 2 }, undefined]
		])
		expect(played).toEqual([['dust', { on: 7 }]])
	})

	it('tells those listening to the unit’s marks (kit.onMark) first, even one its look takes over, until they let go', () => {
		const heard: string[] = []
		const { mark, listeners } = unit({ onMark: () => true })
		const listener = (name: string, clip: string) => void heard.push(`${name}@${clip}`)
		listeners.set(7, new Set([listener]))
		mark('hit')
		listeners.get(7)!.delete(listener)
		mark('hit')
		expect(heard).toEqual(['hit@attack'])
	})

	it('leaves a mark of the game’s own name to its look, which can take over the rest', () => {
		const seen: unknown[] = []
		const { mark, sounded } = unit({
			onMark: (_entity: unknown, said: { name: string; clip: string }) => {
				seen.push(said)
				return said.name === 'foot'
			}
		})
		mark('roar', 'taunt')
		mark('foot', 'walk')
		expect(seen).toEqual([
			{ name: 'roar', clip: 'taunt' },
			{ name: 'foot', clip: 'walk' }
		])
		expect(sounded).toEqual([])
	})
})
