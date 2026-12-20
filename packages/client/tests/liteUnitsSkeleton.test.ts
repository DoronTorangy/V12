/**
 * The units' skeletons on the renderer (`lite/units`), where their logic is pure: a model with a skeleton read from
 * its file, its clips played as their keys say (looped, faster, backwards, blended, masked, held), each frame the pose
 * its clip has at the frame it stands at, the matrices of a pose as its nodes compose under the mirroring root, the
 * rows of the poses' texture, the rows of a bake and what a copy is shown of them
 */
import type { Renderer } from '@v12-engine/render'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { maskedBones } from '#client/client/clipMask'
import { mat4, Quat, Vec3 } from '#client/lite/maths/index'
import { parseGlb } from '#client/lite/scenery/gltf'
import { Animator } from '#client/lite/units/Animator'
import { bakeClips, bakedFrameCount, bakedNames, bakedRow, BakedAnimator, MOST_FRAMES, rowsOf, showInto } from '#client/lite/units/bake'
import { bakedNear, nearView } from '#client/lite/units/bodies'
import { boundTo, clipsOnto, parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import { jointOffset, MOST_JOINTS, MOST_TEXELS, PoseRows, rowOffset } from '#client/lite/units/pose'
import {
	CLIP_FPS,
	clipSeconds,
	type ClipPlayer,
	maskBonesOf,
	maskOf,
	paletteInto,
	POSE_FLOATS,
	posedWorlds,
	type Rig,
	sampleInto,
	Skeleton
} from '#client/lite/units/skeleton'

const art = (path: string): ArrayBuffer => {
	const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path}`, import.meta.url)))
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const knight = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
const { rig } = knight
const clips = new Map(clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).map((clip) => [clip.name, clip]))

/** How far one pose is from another: the worst of every node's place, turn (either sign) and size */
function apart(pose: ArrayLike<number>, other: ArrayLike<number>): number {
	let worst = 0
	for (let at = 0; at < pose.length; at += POSE_FLOATS) {
		const sign = pose[at + 3] * other[at + 3] + pose[at + 4] * other[at + 4] + pose[at + 5] * other[at + 5] + pose[at + 6] * other[at + 6] < 0 ? -1 : 1
		for (let k = 0; k < POSE_FLOATS; k++) worst = Math.max(worst, Math.abs(pose[at + k] * (k >= 3 && k < 7 ? sign : 1) - other[at + k]))
	}
	return worst
}

/** The pose a clip alone has at a frame, from the rest */
function sampled(clip: string, frame: number): Float32Array {
	const pose = rig.rest.slice()
	sampleInto(clips.get(clip)!, frame, pose, null)
	return pose
}

/** A skeleton of the knight and its clips' players, stepped by `dt` seconds */
function played() {
	const skeleton = new Skeleton(rig)
	const players = new Map<string, ClipPlayer>()
	const of = (name: string) => {
		if (!players.has(name)) players.set(name, skeleton.player(clips.get(name)!))
		return players.get(name)!
	}
	const step = (dt = 1 / 60) => skeleton.update(dt)
	return { skeleton, of, step }
}

describe('a model with a skeleton read from its file', () => {
	it('reads the rig: the joints and what they hang from, parents first, each with its inverse bind', () => {
		expect(rig.joints.length).toBe(23)
		expect(rig.names).toContain('hips')
		expect(rig.names).toContain('handslot.r')
		rig.parents.forEach((parent, node) => expect(parent).toBeLessThan(node))
		expect(rig.inverseBind.length).toBe(23 * 16)
		expect(knight.clipFiles).toEqual(['rig_medium_clips.glb'])
	})

	it('reads the skin: the parts of one material one piece, four joints a vertex whose weights sum to one', () => {
		expect(knight.pieces.length).toBe(1)
		const [piece] = knight.pieces
		const count = piece.positions.length / 3
		expect(piece.joints.length).toBe(count * 4)
		expect(piece.weights.length).toBe(count * 4)
		for (let i = 0; i < count; i++) {
			expect(piece.weights[i * 4] + piece.weights[i * 4 + 1] + piece.weights[i * 4 + 2] + piece.weights[i * 4 + 3]).toBeCloseTo(1, 4)
			for (let k = 0; k < 4; k++) expect(piece.joints[i * 4 + k]).toBeLessThan(23)
		}
		// as tall as a KayKit character, standing on the ground, its faces towards their normals
		expect(knight.min[1]).toBeGreaterThan(-0.05)
		expect(knight.max[1]).toBeGreaterThan(1.5)
		let agree = 0
		const { positions: p, normals: n, indices } = piece
		for (let t = 0; t < indices.length; t += 3) {
			const [a, b, c] = [indices[t] * 3, indices[t + 1] * 3, indices[t + 2] * 3]
			const e1 = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]]
			const e2 = [p[c] - p[a], p[c + 1] - p[a + 1], p[c + 2] - p[a + 2]]
			agree += Math.sign((e1[1] * e2[2] - e1[2] * e2[1]) * n[a] + (e1[2] * e2[0] - e1[0] * e2[2]) * n[a + 1] + (e1[0] * e2[1] - e1[1] * e2[0]) * n[a + 2])
		}
		// wound as the renderer takes a front face: (b - a) x (c - a) away from the normal in the left-handed world (the
		// mirror in the vertices, not in a matrix whose determinant turns the culled side, as Babylon has it)
		expect(-agree).toBeGreaterThan(indices.length / 3 / 2)
	})

	it("lays a rig's file of clips on the model's nodes by their names", () => {
		expect(clips.size).toBe(38)
		const idle = clips.get('Idle_A')!
		expect(idle.from).toBe(0)
		expect(clipSeconds(idle)).toBeCloseTo(1.0667, 3)
		expect(idle.tracks.length).toBe(69)
		for (const track of idle.tracks) expect(track.node).toBeLessThan(rig.names.length)
	})

	it('at rest, in the pose it was bound in, moves no vertex: every joint leaves a mirrored vertex where it is', () => {
		const out = new Float32Array(23 * 16)
		paletteInto(rig, rig.rest, out, 0)
		for (let joint = 0; joint < 23; joint++)
			for (let k = 0; k < 16; k++) expect(out[joint * 16 + k], `joint ${joint}, ${k}`).toBeCloseTo(k % 5 === 0 ? 1 : 0, 3)
	})

	it("works out a pose's matrices as its nodes compose, under the loader's mirroring root", () => {
		const pose = sampled('Running_A', 17.3)
		const ours = posedWorlds(rig, pose)
		const root = mat4.scalingToRef(-1, 1, 1, new Float32Array(16))
		const worlds: Float32Array[] = []
		rig.names.forEach((name, node) => {
			const at = node * POSE_FLOATS
			const local = mat4.compose(
				new Vec3(pose[at + 7], pose[at + 8], pose[at + 9]),
				new Quat(pose[at + 3], pose[at + 4], pose[at + 5], pose[at + 6]),
				new Vec3(pose[at], pose[at + 1], pose[at + 2])
			)
			worlds[node] = mat4.multiply(local, rig.parents[node] < 0 ? root : worlds[rig.parents[node]])
			for (let k = 0; k < 16; k++) expect(ours[node * 16 + k], `${name} ${k}`).toBeCloseTo(worlds[node][k], 4)
		})
	})

	it('binds what a hand holds to the hand: a sword stays in its slot as the arm moves', () => {
		const sword = parseGlb(art('gear/models/gear/sword_1handed.glb'))
		const bound = boundTo(rig, 'handslot.r', sword.pieces)!
		expect(bound.length).toBe(sword.pieces.length)
		const joint = bound[0].joints[0]
		expect(rig.names[rig.joints[joint]]).toBe('handslot.r')
		expect(boundTo(rig, 'no such node', sword.pieces)).toBeUndefined()
		// a point of the sword, through the skin at a pose, is where the hand's node has it: under the mirroring root
		// and the sword's own (Babylon hangs a held file's mirrored root under the hand)
		const pose = rig.rest.slice()
		sampleInto(clips.get('Melee_1H_Attack_Chop')!, 20, pose, null)
		const palette = new Float32Array(23 * 16)
		paletteInto(rig, pose, palette, 0)
		const hand = posedWorlds(rig, pose).slice(rig.joints[joint] * 16, rig.joints[joint] * 16 + 16)
		for (const at of [0, 30, 60]) {
			const [x, y, z] = bound[0].positions.subarray(at, at + 3)
			const m = palette.subarray(joint * 16, joint * 16 + 16)
			const skinned = [m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]]
			// (the hand's matrix has the model's mirror in it; the sword's piece is mirrored by its own reader: back first)
			const [sx, sy, sz] = sword.pieces[0].positions.subarray(at, at + 3)
			const held = [hand[0] * sx + hand[4] * sy + hand[8] * sz + hand[12], hand[1] * sx + hand[5] * sy + hand[9] * sz + hand[13], hand[2] * sx + hand[6] * sy + hand[10] * sz + hand[14]]
			skinned.forEach((value, axis) => expect(value).toBeCloseTo(held[axis], 4))
		}
	})
})

describe('clips played as their keys say', () => {
	it('a loop: each frame the pose its clip has where it stands, round after round', () => {
		const { of, step, skeleton } = played()
		const idle = of('Idle_A')
		idle.start(true, 1)
		const { from, to } = clips.get('Idle_A')!
		let worst = 0
		let moved = 0
		let was = idle.masterFrame
		let rounds = 0
		for (let frame = 0; frame < 150; frame++) {
			step()
			worst = Math.max(worst, apart(skeleton.pose, sampled('Idle_A', idle.masterFrame)))
			moved = Math.max(moved, apart(rig.rest, skeleton.pose))
			if (idle.masterFrame < was) rounds++
			was = idle.masterFrame
			expect(idle.masterFrame).toBeGreaterThanOrEqual(from)
			expect(idle.masterFrame).toBeLessThanOrEqual(to)
		}
		// the nodes move, far from where they rest, and it goes round more than once (1.07 s a round, 2.5 s played)
		expect(moved).toBeGreaterThan(0.05)
		expect(rounds).toBe(2)
		expect(worst).toBeLessThan(2e-4)
	})

	it('a part of a clip looped faster, and a clip played once backwards to its start', () => {
		const { of, step, skeleton } = played()
		const walk = of('Running_A')
		walk.start(true, 1.7, 12, 40)
		let worst = 0
		let last = walk.masterFrame
		for (let frame = 0; frame < 90; frame++) {
			step()
			const now = walk.masterFrame
			expect(now).toBeGreaterThanOrEqual(12)
			expect(now).toBeLessThanOrEqual(40)
			// 1.7 times the clip's pace, round within its part
			if (now > last) expect(now - last).toBeCloseTo((1.7 * CLIP_FPS) / 60, 4)
			last = now
			worst = Math.max(worst, apart(skeleton.pose, sampled('Running_A', now)))
		}
		walk.stop()
		const death = of('Death_A')
		death.start(false, 0.8, death.to, death.from)
		last = death.masterFrame
		for (let frame = 0; frame < 80; frame++) {
			step()
			expect(death.masterFrame).toBeLessThanOrEqual(last)
			last = death.masterFrame
			worst = Math.max(worst, apart(skeleton.pose, sampled('Death_A', death.masterFrame)))
		}
		expect(worst).toBeLessThan(2e-4)
		// over: no longer started, at its first frame
		expect(death.isStarted).toBe(false)
		expect(death.masterFrame).toBe(death.from)
	})

	it('a clip giving way to another: blended from the pose it found, a part more every frame', () => {
		const { of, step, skeleton } = played()
		const walk = of('Running_A')
		walk.start(true, 1)
		for (let frame = 0; frame < 25; frame++) step()
		const found = skeleton.pose.slice()
		walk.stop()
		const swing = of('Melee_1H_Attack_Chop')
		swing.enableBlending = true
		swing.blendingSpeed = 0.1
		swing.start(false, 1.3)
		const moved: number[] = []
		const fromFound: number[] = []
		for (let frame = 0; frame < 40; frame++) {
			step()
			moved.push(swing.masterFrame)
			fromFound.push(apart(skeleton.pose, found))
			// blended in by a tenth a frame: whole after ten
			if (frame >= 10) expect(apart(skeleton.pose, sampled('Melee_1H_Attack_Chop', swing.masterFrame))).toBeLessThan(2e-4)
		}
		// its first frame takes no time, and is near the pose it found; it leaves it a part more every frame
		expect(moved[0]).toBe(0)
		expect(moved[1]).toBeCloseTo(1.3, 4)
		expect(fromFound[0]).toBeLessThan(fromFound[8])
	})

	it('a clip on the upper body over the loop: its bones alone, written after the loop', () => {
		const { of, step, skeleton } = played()
		const walk = of('Running_A')
		walk.start(true, 1)
		for (let frame = 0; frame < 10; frame++) step()
		const upper = maskedBones(maskBonesOf(rig), 'upper')
		expect(upper.has('chest')).toBe(true)
		expect(upper.has('hips')).toBe(false)
		const swing = of('Melee_1H_Attack_Chop')
		swing.enableBlending = true
		swing.blendingSpeed = 0.08
		swing.mask = maskOf(rig, upper)
		swing.playOrder = 1
		swing.start(false, 1)
		for (let frame = 0; frame < 45; frame++) step()
		// the legs are the walk's still: the pose of the walk alone has them where they are
		const alone = sampled('Running_A', walk.masterFrame)
		const leg = rig.names.indexOf('upperleg.l') * POSE_FLOATS
		for (let k = 0; k < POSE_FLOATS; k++) expect(skeleton.pose[leg + k]).toBeCloseTo(alone[leg + k], 5)
		// and the chest the swing's, blended in whole
		const chopped = sampled('Melee_1H_Attack_Chop', swing.masterFrame)
		const chest = rig.names.indexOf('chest') * POSE_FLOATS
		expect(apart(skeleton.pose.subarray(chest, chest + POSE_FLOATS), chopped.subarray(chest, chest + POSE_FLOATS))).toBeLessThan(2e-4)
	})

	it('held still, gone to a frame and on again', () => {
		const { of, step, skeleton } = played()
		const idle = of('Idle_B')
		idle.start(true, 1)
		for (let frame = 0; frame < 5; frame++) step()
		idle.pause()
		const held = idle.masterFrame
		const still = skeleton.pose.slice()
		for (let frame = 0; frame < 5; frame++) step()
		expect(idle.masterFrame).toBe(held)
		expect(idle.isPlaying).toBe(false)
		expect(apart(skeleton.pose, still)).toBeLessThan(1e-6)
		idle.goToFrame(40)
		step()
		expect(apart(skeleton.pose, sampled('Idle_B', 40))).toBeLessThan(2e-4)
		idle.restart()
		let worst = 0
		for (let frame = 0; frame < 20; frame++) {
			step()
			worst = Math.max(worst, apart(skeleton.pose, sampled('Idle_B', idle.masterFrame)))
		}
		expect(idle.masterFrame).toBeGreaterThan(40)
		expect(worst).toBeLessThan(2e-4)
	})

	it("the client's animator on them: a walk gives way to standing over the blend's seconds, an attack on the upper body leaves the legs walking", () => {
		const skeleton = new Skeleton(rig)
		const model = { src: 'characters/knight.glb', scale: 1, clips: { Melee_1H_Attack_Chop: { mask: 'upper' as const } } }
		const animator = new Animator(model, {
			names: [...clips.keys()],
			make: (name) => clips.get(name) && skeleton.player(clips.get(name)!),
			bones: maskBonesOf(rig),
			mask: (kept) => maskOf(rig, kept)
		})
		const frame = (dt = 1 / 60) => {
			animator.update(dt)
			skeleton.update(dt)
		}
		animator.keep('walk', 5.5)
		for (let i = 0; i < 30; i++) frame()
		const walking = skeleton.pose.slice()
		animator.keep('idle')
		frame()
		// the first frame of the blend is the pose it found
		const arm = rig.names.indexOf('upperarm.l') * POSE_FLOATS + 3
		for (let k = 0; k < 4; k++) expect(skeleton.pose[arm + k]).toBeCloseTo(walking[arm + k], 5)
		// 0.16 s on, it stands as the idle has it
		for (let i = 0; i < 12; i++) frame()
		const idle = rig.rest.slice()
		sampleInto(clips.get('Idle_A')!, (13 / 60) * CLIP_FPS - 1, idle, null)
		for (let k = 0; k < 4; k++) expect(Math.abs(skeleton.pose[arm + k] - idle[arm + k])).toBeLessThan(0.02)
		// an attack while it walks: the legs go on with the walk
		animator.keep('walk', 5.5)
		for (let i = 0; i < 20; i++) frame()
		animator.play('attack', 1, 0.4)
		expect(animator.swinging).toBe(true)
		for (let i = 0; i < 10; i++) {
			animator.keep('walk', 5.5)
			frame()
		}
		const state = animator.state()
		expect(state.loop?.clip).toBe('Running_A')
		const leg = rig.names.indexOf('upperleg.r') * POSE_FLOATS + 3
		const legs = rig.rest.slice()
		const player = (animator as unknown as { loop: { group: ClipPlayer } }).loop.group
		sampleInto(clips.get('Running_A')!, player.masterFrame, legs, null)
		for (let k = 0; k < 4; k++) expect(skeleton.pose[leg + k]).toBeCloseTo(legs[leg + k], 5)
		const armNow = skeleton.pose.slice(arm, arm + 4)
		expect(Math.hypot(...armNow.map((value, k) => value - legs[arm + k]))).toBeGreaterThan(0.05)
	})
})

/** A rig of a chain of so many nodes, each a joint, at rest where it was bound (each joint's matrix the identity) */
function chainRig(count: number): Rig {
	const rest = new Float32Array(count * 10)
	for (let node = 0; node < count; node++) rest.set([0, 0, 0, 0, 0, 0, 1, 1, 1, 1], node * 10)
	const inverseBind = new Float32Array(count * 16)
	for (let joint = 0; joint < count; joint++) inverseBind.set([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], joint * 16)
	return {
		names: Array.from({ length: count }, (_, node) => `bone${node}`),
		parents: Int16Array.from({ length: count }, (_, node) => node - 1),
		rest,
		joints: Int16Array.from({ length: count }, (_, node) => node),
		inverseBind,
		base: Float32Array.from([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
	}
}

describe("the rows of the poses' texture", () => {
	const fake = () => {
		const writes: { length: number; width?: number; height?: number }[] = []
		const made: { width: number; height: number }[] = []
		const renderer = {
			texture: async (options: { width: number; height: number }) => {
				made.push(options)
				return { write: (data: Float32Array, region?: { width?: number; height?: number }) => writes.push({ length: data.length, ...region }), dispose() {} }
			}
		} as unknown as Renderer
		return { renderer, writes, made }
	}

	it('a row a unit, a joint four texels of it: sixteen floats, by columns', () => {
		expect(rowOffset(0, 128)).toBe(0)
		expect(rowOffset(3, 128)).toBe(3 * 128 * 4)
		expect(jointOffset(5)).toBe(80)
		// texel x of a joint's column: joint * 4 + column, as the shader loads it
		expect((rowOffset(2, 128) + jointOffset(5) + 2 * 4) / 4 - 2 * 128).toBe(5 * 4 + 2)
	})

	it('sizes a rig’s rows from its own joints: a dragon of 232 joints in rows 256 joints wide, a texture of their own, one write a frame each', async () => {
		const { renderer, writes, made } = fake()
		const rows = new PoseRows(renderer, 32, 512)
		expect(rows.for(23)).toBe(rows)
		expect(rows.for(32)).toBe(rows)
		const hero = rows.for(70)
		const dragon = rows.for(232)
		expect([hero.joints, dragon.joints]).toEqual([128, 256])
		// as many rows as hold the same floats; the same rows for the next rig of that size
		expect([hero.rows, dragon.rows]).toEqual([128, 64])
		expect(rows.for(200)).toBe(dragon)
		expect(rows.sizes).toEqual([rows, hero, dragon])
		await dragon.ready
		// a texture as wide as two poses of 256 joints: 2048 texels, under the least width every card takes
		expect(made.at(-1)).toMatchObject({ width: 2048, height: 64 })
		expect(dragon.across).toBe(2048)
		expect(dragon.across).toBeLessThanOrEqual(MOST_TEXELS)
		// a 232-joint rig's pose in a row of them: each joint's sixteen floats in its row, none in the next
		const skeleton = new Skeleton(chainRig(232))
		const a = dragon.add()
		const b = dragon.add()
		dragon.data.fill(-1)
		skeleton.palette(dragon.data, dragon.offsetOf(a))
		dragon.wrote(a)
		const last = dragon.offsetOf(a) + jointOffset(231)
		expect(dragon.data[last]).toBeCloseTo(1)
		expect(dragon.data[last + 15]).toBeCloseTo(1)
		expect(dragon.data[dragon.offsetOf(b)]).toBe(-1)
		await rows.ready
		writes.length = 0
		// one flush sends each size's rows in use once
		rows.flush()
		expect(writes).toEqual([{ length: 2 * 2048 * 4, width: 2048, height: 2 }])
		// past what a texture's width holds on every card: refused by name
		expect(() => rows.for(MOST_JOINTS + 1)).toThrow(/joints/)
		expect(rows.for(MOST_JOINTS).across).toBe(MOST_TEXELS)
	})

	it('keeps the rows in use first, moves the last into a row let go of, and sends the rows in use in one write', async () => {
		const { renderer, writes } = fake()
		const rows = new PoseRows(renderer, 32, 8)
		await rows.ready
		const a = rows.add()
		const b = rows.add()
		const c = rows.add()
		rows.data.fill(1, rows.offsetOf(a), rows.offsetOf(a) + 512)
		rows.data.fill(2, rows.offsetOf(b), rows.offsetOf(b) + 512)
		rows.data.fill(3, rows.offsetOf(c), rows.offsetOf(c) + 512)
		for (const each of [a, b, c]) rows.wrote(each)
		rows.flush()
		// (a row is its pose and its pose of the frame before, side by side)
		expect(writes).toEqual([{ length: 3 * 1024, width: 256, height: 3 }])
		// nothing written: nothing sent
		rows.flush()
		expect(writes.length).toBe(1)
		const version = rows.version
		rows.remove(a)
		expect(rows.version).toBe(version + 1)
		expect(rows.rowOf(c)).toBe(0)
		expect(rows.rowOf(b)).toBe(1)
		expect(rows.data[rows.offsetOf(c)]).toBe(3)
		expect(rows.data[rows.offsetOf(b)]).toBe(2)
		rows.flush()
		expect(writes[1]).toEqual({ length: 2 * 1024, width: 256, height: 2 })
		// full: no row to take
		for (let i = 0; i < 6; i++) expect(rows.add()).toBeGreaterThanOrEqual(0)
		expect(rows.add()).toBe(-1)
	})

	it('keeps each row\'s pose of the frame before beside it: a row just taken was nowhere else, a row written is its own past a frame on, a row moved takes its past with it', async () => {
		const { renderer, writes } = fake()
		const rows = new PoseRows(renderer, 32, 8)
		await rows.ready
		const a = rows.add()
		const b = rows.add()
		const pose = (handle: number): number => rows.data[rows.offsetOf(handle)]
		const before = (handle: number): number => rows.data[rows.beforeOf(handle)]
		const write = (handle: number, value: number): void => {
			rows.data.fill(value, rows.offsetOf(handle), rows.offsetOf(handle) + 512)
			rows.wrote(handle)
		}
		expect(rows.beforeOf(a) - rows.offsetOf(a)).toBe(512)
		// frame 1: both posed for the first time: each was where it is
		write(a, 1)
		write(b, 10)
		rows.flush()
		expect(writes.length).toBe(1)
		expect([pose(a), before(a), pose(b), before(b)]).toEqual([1, 1, 10, 10])
		// frame 2: one moves on: what is sent has its pose now and its pose of frame 1
		write(a, 2)
		let sent: number[] = []
		const texture = await rows.ready
		const own = texture.write.bind(texture)
		texture.write = (data, region) => {
			sent = [data[0], data[512], data[1024], data[1024 + 512]]
			own(data, region)
		}
		rows.flush()
		expect(sent).toEqual([2, 1, 10, 10])
		// frame 3: nothing posed, yet sent once more: it was, a frame ago, where it is now
		rows.flush()
		expect(writes.length).toBe(3)
		expect(sent).toEqual([2, 2, 10, 10])
		// frame 4: nothing owed
		rows.flush()
		expect(writes.length).toBe(3)
		// a row moved into another's place takes its past with it
		write(b, 11)
		rows.flush()
		write(b, 12)
		rows.remove(a)
		expect(rows.rowOf(b)).toBe(0)
		rows.flush()
		expect(sent.slice(0, 2)).toEqual([12, 11])
		// a row taken again after another's use starts from its own first pose
		const c = rows.add()
		write(c, 30)
		rows.flush()
		expect([pose(c), before(c)]).toEqual([30, 30])
	})
})

describe('baked clips and what a copy is shown of them', () => {
	const model = { src: 'characters/knight.glb', scale: 1 }
	const frames = bakeClips(rig, clips, bakedNames(model))!

	it('bakes thirty frames a second, ninety at most a clip, a row a frame, one clip after another', () => {
		expect(bakedFrameCount(clips.get('Idle_A')!)).toEqual({ frames: 33, length: clipSeconds(clips.get('Idle_A')!) })
		expect(bakedFrameCount(clips.get('Chop')!).frames).toBe(MOST_FRAMES)
		expect(bakedFrameCount({ ...clips.get('Idle_A')!, to: 0 }).frames).toBe(2)
		expect(bakedNames(model)).toEqual(['Idle_A', 'Running_A', 'Melee_1H_Attack_Chop', 'Ranged_Magic_Shoot', 'Ranged_Magic_Spellcasting_Long', 'Chop', 'Death_A', 'Idle_B'])
		expect(bakedNames({ ...model, animations: { walk: 'Walking_A' } }, ['Idle_A', 'Hit_A'])).toContain('Hit_A')
		expect(frames.floats).toBe(23 * 16)
		let row = 0
		for (const name of bakedNames(model)) {
			const baked = frames.clips.get(name)!
			expect(baked.start).toBe(row)
			row += baked.frames
		}
		expect(frames.rows).toBe(row)
		expect(frames.data.length).toBe(row * 23 * 16)
		expect(frames.joints.length).toBe(row * 6)
	})

	it("a row is the pose's matrices at its frame, as a skeleton's row would be", () => {
		const walk = frames.clips.get('Running_A')!
		const clip = clips.get('Running_A')!
		const pose = rig.rest.slice()
		const at = 7
		sampleInto(clip, clip.from + ((clip.to - clip.from) * at) / (walk.frames - 1), pose, null)
		const palette = new Float32Array(23 * 16)
		paletteInto(rig, pose, palette, 0)
		const row = frames.data.subarray((walk.start + at) * frames.floats, (walk.start + at + 1) * frames.floats)
		for (let k = 0; k < palette.length; k++) expect(row[k]).toBeCloseTo(palette[k], 5)
		// the box round its joints in that row: the hips within it, off the ground
		const box = frames.joints.subarray((walk.start + at) * 6, (walk.start + at) * 6 + 6)
		expect(box[1]).toBeGreaterThanOrEqual(-0.05)
		expect(box[4]).toBeGreaterThan(1)
	})

	it('shows a row with the fraction of the way to the next, never past the last of its clip', () => {
		const clip = { start: 40, frames: 11, length: 1 }
		expect(bakedRow(clip, 0)).toBe(40)
		expect(bakedRow(clip, 0.25)).toBe(42.5)
		expect(bakedRow(clip, 1)).toBe(50)
		expect(bakedRow(clip, 1.4)).toBe(50)
		expect(bakedRow(clip, -1)).toBe(40)
		expect(rowsOf(42.5)).toEqual({ row: 42, next: 43 })
		expect(rowsOf(50)).toEqual({ row: 50, next: 50 })
	})

	it("writes a copy's four settings: the row twice, the row left and its weight in sixteenths, and says when nothing changed", () => {
		const settings = new Float32Array(8)
		expect(showInto(settings, 4, 42.5)).toBe(true)
		expect([...settings.subarray(4)]).toEqual([42.5, 42.5, 0, 0])
		expect(showInto(settings, 4, 42.5)).toBe(false)
		expect(showInto(settings, 4, 43, 12.25, 0.53)).toBe(true)
		expect([...settings.subarray(4)]).toEqual([43, 43, 12.25, 0.5])
		// a weight under a thirty-second is none: the row left is not read
		expect(showInto(settings, 4, 43, 12.25, 0.02)).toBe(true)
		expect([...settings.subarray(4)]).toEqual([43, 43, 0, 0])
		expect([...settings.subarray(0, 4)]).toEqual([0, 0, 0, 0])
	})

	it('a baked animator loops within its clip, blends the clip it leaves over the seconds between them, and hands on where it is', () => {
		const shown: [number, number | undefined, number | undefined][] = []
		const animator = new BakedAnimator(frames, (row, from, weight) => shown.push([row, from, weight]), model)
		animator.keep('idle')
		const idle = frames.clips.get('Idle_A')!
		for (let i = 0; i < 200; i++) animator.update(1 / 60)
		for (const [row, from] of shown) {
			expect(row).toBeGreaterThanOrEqual(idle.start)
			expect(row).toBeLessThanOrEqual(idle.start + idle.frames - 1)
			expect(from).toBeUndefined()
		}
		shown.length = 0
		animator.keep('walk', 5.5)
		const walk = frames.clips.get('Running_A')!
		for (let i = 0; i < 20; i++) animator.update(1 / 60)
		// the first frames blend from the idle's last row shown, less of it each frame; after 0.16 s none
		expect(shown[0][1]).toBeGreaterThanOrEqual(idle.start)
		expect(shown[0][1]).toBeLessThanOrEqual(idle.start + idle.frames - 1)
		expect(shown[0][2]).toBeCloseTo(1 - 1 / 60 / 0.16, 5)
		expect(shown[5][2]!).toBeLessThan(shown[0][2]!)
		expect(shown[15][1]).toBeUndefined()
		for (const [row] of shown) {
			expect(row).toBeGreaterThanOrEqual(walk.start)
			expect(row).toBeLessThanOrEqual(walk.start + walk.frames - 1)
		}
		// a skeleton goes on from the same clip at the same moment
		const state = animator.state()
		expect(state.now?.clip).toBe('Running_A')
		const skeleton = new Skeleton(rig)
		const own = new Animator(model, {
			names: [...clips.keys()],
			make: (name) => clips.get(name) && skeleton.player(clips.get(name)!),
			bones: maskBonesOf(rig),
			mask: (kept) => maskOf(rig, kept)
		})
		own.resume(state)
		const expected = rig.rest.slice()
		sampleInto(clips.get('Running_A')!, state.now!.at * CLIP_FPS, expected, null)
		for (let k = 0; k < expected.length; k++) expect(skeleton.pose[k]).toBeCloseTo(expected[k], 5)
	})
})

describe('which units have skeletons of their own', () => {
	it("goes by the look, then the game: a copy always, within a distance, or never", () => {
		expect(bakedNear(true, undefined)).toBe(0)
		expect(bakedNear({ near: 18 }, false)).toBe(18)
		expect(bakedNear(false, { near: 30 })).toBeUndefined()
		expect(bakedNear(undefined, false)).toBeUndefined()
		expect(bakedNear(undefined, undefined)).toBe(25)
		expect(bakedNear(undefined, { near: 40 })).toBe(40)
	})

	it('takes a ball as near a view by its planes and a margin', () => {
		// two planes: x >= 0 and x <= 10
		const planes = new Float32Array([1, 0, 0, 0, -1, 0, 0, 10])
		expect(nearView(planes, 5, 0, 0, 1, 0)).toBe(true)
		expect(nearView(planes, -0.5, 0, 0, 1, 0)).toBe(true)
		expect(nearView(planes, -3, 0, 0, 1, 0)).toBe(false)
		expect(nearView(planes, -3, 0, 0, 1, 3)).toBe(true)
		expect(nearView(planes, 14.5, 0, 0, 1, 3)).toBe(false)
	})
})
