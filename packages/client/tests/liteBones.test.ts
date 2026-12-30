/**
 * Bones turned by a game after the clips on the renderer of our own (`lite/units/bones.ts`, `Skeleton.turning`,
 * `UnitsView.afterClips`): the examples' look and reach (`custom-animation-look-at`, `-reach`), which on Babylon turn
 * the model's nodes after the scene's animations (`TransformNode.rotate(axis, angle, Space.WORLD)`). A node turned
 * about a way of the world turns what hangs from it about itself, through the model's mirror and the unit's matrix; a
 * turn is laid over the clips' pose of each frame, not over the last frame's turns; let go of, the clips' pose is all.
 */
import { describe, expect, it } from 'vitest'
import { BoneHandle } from '#client/lite/units/bones'
import { CLIP_FPS, LINEAR, POSE_FLOATS, type Rig, Skeleton, TRANSLATION } from '#client/lite/units/skeleton'

/** A pose of a node: its place, no turn, its size 1 */
const rest = (x: number, y: number, z: number) => [x, y, z, 0, 0, 0, 1, 1, 1, 1]

/** A rig of three nodes, a root, an arm a cell up, a hand a cell along the arm's x; mirrored across x into the world, as a file is */
function rig(): Rig {
	return {
		names: ['Rig_root', 'Rig_arm', 'Rig_hand'],
		parents: new Int16Array([-1, 0, 1]),
		rest: new Float32Array([...rest(0, 0, 0), ...rest(0, 1, 0), ...rest(1, 0, 0)]),
		joints: new Int16Array([0, 1, 2]),
		inverseBind: new Float32Array(48),
		base: new Float32Array([-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
	}
}

/** The unit: five cells along x */
const UNIT = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 5, 0, 0, 1])

const near = (point: { x: number; y: number; z: number }, x: number, y: number, z: number) => {
	expect(point.x).toBeCloseTo(x, 5)
	expect(point.y).toBeCloseTo(y, 5)
	expect(point.z).toBeCloseTo(z, 5)
}

describe('bones turned after the clips on lite', () => {
	it('finds a node by its name or what it ends with, and says where it is in the world', () => {
		const bones = new BoneHandle(new Skeleton(rig()), UNIT)
		expect(bones.find('Rig_arm')).toBe(1)
		expect(bones.find('hand')).toBe(2)
		expect(bones.find('foot')).toBe(-1)
		// the hand mirrored across x: a cell to the world's -x of the arm
		near(bones.worldOf(bones.find('hand')), 4, 1, 0)
	})

	it('says which way a node’s own axes point, through the mirror and the turns', () => {
		const skeleton = new Skeleton(rig())
		const bones = new BoneHandle(skeleton, UNIT)
		near(bones.wayOf(1, 'across'), -1, 0, 0)
		near(bones.wayOf(1, 'up'), 0, 1, 0)
		skeleton.turning(true)
		bones.rotate(1, { x: 0, y: 1, z: 0 }, Math.PI / 2)
		near(bones.wayOf(2, 'across'), 0, 0, 1)
		near(bones.wayOf(2, 'up'), 0, 1, 0)
	})

	it('turns a node about a way of the world, through the mirror: what hangs from it turns about it', () => {
		const skeleton = new Skeleton(rig())
		const bones = new BoneHandle(skeleton, UNIT)
		skeleton.turning(true)
		skeleton.changed = false
		bones.rotate(bones.find('arm'), { x: 0, y: 1, z: 0 }, Math.PI / 2)
		expect(skeleton.changed).toBe(true)
		// the arm stays where it is; the hand, a cell to -x of it, goes a quarter turn about the world's up: to +z
		// (Babylon's `RotationAxis(up, a)` takes x to (cos a, 0, -sin a))
		near(bones.worldOf(1), 5, 1, 0)
		near(bones.worldOf(2), 5, 1, 1)
		// a node at the top, about the world's z: the arm a cell up goes to -x
		bones.rotate(0, { x: 0, y: 0, z: 1 }, Math.PI / 2)
		near(bones.worldOf(1), 4, 0, 0)
	})

	it('turns a node about where it rests: how far a clip has moved it from there turns with it', () => {
		const skeleton = new Skeleton(rig())
		const bones = new BoneHandle(skeleton, UNIT)
		// the arm kicked two cells to the world's -x of where it rests
		skeleton.pose[POSE_FLOATS] = 2
		near(bones.worldOf(1), 3, 1, 0)
		bones.rotateAboutRest(1, { x: 0, y: 1, z: 0 }, Math.PI / 2)
		near(bones.worldOf(1), 5, 1, 2)
		near(bones.worldOf(2), 5, 1, 3)
	})

	it('lays a turn over the clips’ pose of each frame, and lets the pose go back to the clips’ when let go of', () => {
		const skeleton = new Skeleton(rig())
		const bones = new BoneHandle(skeleton, UNIT)
		const arm = bones.find('arm')
		for (let frame = 0; frame < 3; frame++) {
			// a frame: the clips (none here), then the game's turn of the same angle
			skeleton.update(1 / 60)
			skeleton.turning(true)
			bones.rotate(arm, { x: 0, y: 1, z: 0 }, Math.PI / 2)
			// turned by a quarter, not by a quarter more each frame
			near(bones.worldOf(2), 5, 1, 1)
		}
		skeleton.turning(false)
		near(bones.worldOf(2), 4, 1, 0)
		expect(Array.from(skeleton.pose.subarray(POSE_FLOATS, POSE_FLOATS * 2))).toEqual(rest(0, 1, 0))
	})

	it('lets a clip be put at a moment of it between two frames, under the turns: a unit posed by code moves, its head turned', () => {
		const skeleton = new Skeleton(rig())
		const bones = new BoneHandle(skeleton, UNIT)
		// the arm raised from a cell up to three over a second
		const clip = {
			name: 'raise',
			from: 0,
			to: CLIP_FPS,
			timelines: [new Float32Array([0, CLIP_FPS])],
			tracks: [{ node: 1, path: TRANSLATION, timeline: 0, values: new Float32Array([0, 1, 0, 0, 3, 0]), mode: LINEAR, constant: false }]
		}
		const player = skeleton.player(clip).start(false)
		player.pause()
		for (const share of [0.25, 0.5, 1]) {
			player.goToFrame(share * CLIP_FPS)
			skeleton.update(1 / 60)
			skeleton.turning(true)
			bones.rotate(1, { x: 0, y: 1, z: 0 }, Math.PI / 2)
			near(bones.worldOf(2), 5, 1 + 2 * share, 1)
		}
	})
})
