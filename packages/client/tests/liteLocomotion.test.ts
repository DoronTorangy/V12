/**
 * The lite twin of `locomotion.test.ts`: what a character moves and stands with (`locomotion`, a look's `UnitLook.loop`)
 * on the renderer of our own. The choice is the client's own module (no Babylon): the clip of the way it goes against
 * the way it faces, a run past its speed, its idles in turn; the lite units' view asks a look's `loop` every frame as
 * the client's does (`UnitsView`, walking and standing), and plays what it names. A flinch is played only where the
 * unit does nothing else (`ClipOptions.unlessBusy`) by the lite animator (`lite/units/Animator`).
 */
import { LocalSession } from '@v12-engine/engine'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { EntityView } from '#client/client/GameState'
import { GameState } from '#client/client/GameState'
import { locomotion } from '#client/client/locomotion'
import type { ModelDef } from '#client/client/looks'
import { Animator } from '#client/lite/units/Animator'
import type { UnitVisual } from '#client/lite/units/looks'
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
import { UnitsView } from '#client/lite/units/UnitsView'
import { PLAYER, testWorld } from './helpers'
import { keptRenderer } from './liteUnitsStage'

/** As much of a unit as the choice reads: where it was, where it is, which way it faces */
const unit = (from: [number, number], to: [number, number], facing = 0, id = 1) =>
	({ id, facing, prevPos: { x: from[0], z: from[1] }, pos: { x: to[0], z: to[1] } }) as unknown as EntityView

const clips = locomotion({
	walk: { forward: 'walk', back: 'walk_back', left: 'walk_left', right: 'walk_right' },
	run: { forward: 'run', back: 'run_back' },
	runFrom: 4,
	idle: ['idle', 'idle_2', 'idle_3'],
	idleFor: 5
})

afterEach(() => vi.restoreAllMocks())

describe('a character’s locomotion (locomotion.test.ts)', () => {
	it('walks the clip of the way it goes against the way it faces', () => {
		const walking = { speed: 2, walking: true }
		expect(clips(unit([0, 0], [0, 1]), walking)).toBe('walk')
		expect(clips(unit([0, 0], [0, -1]), walking)).toBe('walk_back')
		expect(clips(unit([0, 0], [1, 0]), walking)).toBe('walk_right')
		expect(clips(unit([0, 0], [-1, 0]), walking)).toBe('walk_left')
		expect(clips(unit([0, 0], [0, 1], Math.PI / 2), walking)).toBe('walk_left')
		expect(clips(unit([0, 0], [0.3, 1]), walking)).toBe('walk')
	})

	it('runs past its speed, the forward run where the run has no clip that way', () => {
		const running = { speed: 6, walking: true }
		expect(clips(unit([0, 0], [0, -1]), running)).toBe('run_back')
		expect(clips(unit([0, 0], [1, 0]), running)).toBe('run')
	})

	it('takes its idles in turn, each unit starting on one of its own', () => {
		const now = vi.spyOn(performance, 'now').mockReturnValue(1000)
		const still = { speed: 0, walking: false }
		const one = unit([0, 0], [0, 0], 0, 1)
		const other = unit([0, 0], [0, 0], 0, 2)
		expect(clips(one, still)).toBe('idle_2')
		expect(clips(other, still)).toBe('idle_3')
		now.mockReturnValue(4000)
		expect(clips(one, still)).toBe('idle_2')
		now.mockReturnValue(6500)
		expect(clips(one, still)).toBe('idle_3')
	})

	it('is what the lite units’ view plays: the look’s clip for the way it walks, its idle once it stands', async () => {
		const KNIGHT: ModelDef = { src: 'characters/knight.glb', scale: 1 }
		const asked: { speed: number; walking: boolean }[] = []
		const look: UnitVisual = {
			height: 1.8,
			shapes: [],
			model: KNIGHT,
			baked: false,
			loop: (_entity, motion) => {
				asked.push(motion)
				return motion.walking ? 'Walking_A' : 'Idle_B'
			}
		}
		const world = await testWorld()
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
		state.apply(session.snapshot())
		const view = new UnitsView(keptRenderer().renderer, {
			ground: session.terrain,
			state,
			visualOf: () => look,
			assets: { modelUrl: (src) => src },
			aspect: () => 1.5,
			baked: false
		})
		const tick = (dt = 1 / 20) => {
			for (const taken of session.update(dt)) view.sync(state.apply(taken))
			view.frame(session.alpha, dt)
		}
		const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
		tick()
		await view.prepare([KNIGHT])
		const animatorOf = () => (view as unknown as { records: Map<number, { body: { animator: Animator } }> }).records.get(soldier.id)!.body.animator
		for (let i = 0; i < 5; i++) tick()
		expect(animatorOf().state().loop).toMatchObject({ kind: 'idle', clip: 'Idle_B' })
		session.send({ type: 'order', entities: [soldier.id], order: { type: 'move', point: { x: 34, z: 20 } }, queue: false })
		for (let i = 0; i < 30; i++) tick()
		expect(asked.some((motion) => motion.walking && motion.speed > 0)).toBe(true)
		expect(animatorOf().state().loop).toMatchObject({ kind: 'walk', clip: 'Walking_A' })
	})
})

describe('a flinch (locomotion.test.ts: `unlessBusy`)', () => {
	/** An animator of a model with an idle, a swing and a flinch */
	function animator() {
		const names = ['Idle_A', 'Melee_1H_Attack_Chop', 'flinch']
		const rest = new Float32Array(names.length * POSE_FLOATS)
		for (let node = 0; node < names.length; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * POSE_FLOATS)
		const identity = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
		const rig: Rig = {
			names,
			parents: new Int16Array(names.length).fill(-1),
			rest,
			joints: Int16Array.from(names.map((_, node) => node)),
			inverseBind: new Float32Array(names.flatMap(() => identity)),
			base: new Float32Array(identity)
		}
		const skeleton = new Skeleton(rig)
		const players = new Map<string, ClipPlayer>()
		const clipOf = (name: string, node: number): Clip => ({
			name,
			from: 0,
			to: CLIP_FPS,
			timelines: [new Float32Array([0, CLIP_FPS])],
			tracks: [
				{
					node,
					path: ROTATION,
					timeline: 0,
					values: new Float32Array([0, 0, 0, 1, 0, Math.sin(0.5), 0, Math.cos(0.5)]),
					mode: LINEAR,
					constant: false
				}
			]
		})
		const made = new Animator(
			{ src: 'knight.glb', scale: 1 },
			{
				names,
				make: (name) => {
					let player = players.get(name)
					if (!player && names.includes(name)) players.set(name, (player = skeleton.player(clipOf(name, names.indexOf(name)))))
					return player
				},
				bones: maskBonesOf(rig),
				mask: (kept) => maskOf(rig, kept)
			}
		)
		made.keep('idle')
		return { made }
	}

	it('plays where the unit stands, and not over its swing', () => {
		const standing = animator()
		expect(standing.made.playClip('flinch', { unlessBusy: true })).toBe(true)
		const swinging = animator()
		swinging.made.play('attack', 1, 0.4)
		expect(swinging.made.playClip('flinch', { unlessBusy: true })).toBe(false)
		expect(swinging.made.swinging).toBe(true)
	})
})
