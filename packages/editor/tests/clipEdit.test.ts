/**
 * A clip's keys edited (E2E plan AN2): keys moved, copied and taken away, a pose written as a key, a clip trimmed to a
 * stretch of it with the pose at each cut, retimed, its bones eased, a clip made of a pose; what a trim does to the marks
 * and the loop a model says of the clip; and a clip written to a file of clips and read back equal, key for key, which is
 * what the Animation tab writes
 */
import { Document } from '@gltf-transform/core'
import { describe, expect, it } from 'vitest'
import {
	clipFromPose,
	clipLength,
	copyKeys,
	easeTracks,
	type KeyedClip,
	clipKeyTimes,
	moveKeys,
	removeKeys,
	retimeClip,
	sampleClip,
	sampleTrack,
	setKey,
	trimClip,
	trimClipDef
} from '#editor/clipEdit'
import { readModel } from '#editor/gltfFiles'
import { readClip, writeClipsFile } from '#editor/retarget'

/** A turn about y, as a key keeps it (to the sixth place) */
const turn = (angle: number): number[] => [0, Math.sin(angle / 2), 0, Math.cos(angle / 2)].map((value) => Math.round(value * 1e6) / 1e6)

/** A swing: the arm turning over two seconds in three keys, the hips rising and falling */
const swing = (): KeyedClip => ({
	name: 'Swing',
	tracks: [
		{
			bone: 'arm',
			path: 'rotation',
			ease: 'linear',
			keys: [
				{ at: 0, value: turn(0) },
				{ at: 1, value: turn(1) },
				{ at: 2, value: turn(0) }
			]
		},
		{
			bone: 'hips',
			path: 'translation',
			ease: 'linear',
			keys: [
				{ at: 0, value: [0, 1, 0] },
				{ at: 0.5, value: [0, 1.2, 0] },
				{ at: 2, value: [0, 1, 0] }
			]
		}
	]
})

describe('a clip’s keys', () => {
	it('knows its length and the times it has keys at, of every bone or of one', () => {
		expect(clipLength(swing())).toBe(2)
		expect(clipKeyTimes(swing())).toEqual([0, 0.5, 1, 2])
		expect(clipKeyTimes(swing(), 'arm')).toEqual([0, 1, 2])
	})

	it('moves keys on, never before 0, a key landing on another taking its place; of one bone alone where named', () => {
		const moved = moveKeys(swing(), [1], 0.5)
		expect(clipKeyTimes(moved, 'arm')).toEqual([0, 1.5, 2])
		expect(moveKeys(swing(), [0, 0.5], -1).tracks[1].keys.map((key) => key.at)).toEqual([0, 2])
		const landed = moveKeys(swing(), [1], 1)
		expect(landed.tracks[0].keys.map((key) => key.at)).toEqual([0, 2])
		expect(landed.tracks[0].keys[1].value).toEqual(turn(1))
		const hips = moveKeys(swing(), [0.5], 0.25, 'hips')
		expect(clipKeyTimes(hips, 'hips')).toEqual([0, 0.75, 2])
		expect(clipKeyTimes(hips, 'arm')).toEqual([0, 1, 2])
	})

	it('copies keys on, the originals staying, and takes keys away but a track’s last', () => {
		const copied = copyKeys(swing(), [1], 0.5)
		expect(clipKeyTimes(copied, 'arm')).toEqual([0, 1, 1.5, 2])
		expect(copied.tracks[0].keys[2].value).toEqual(turn(1))
		const fewer = removeKeys(swing(), [1, 0.5])
		expect(clipKeyTimes(fewer)).toEqual([0, 2])
		const alone = removeKeys(removeKeys(swing(), [0, 2]), [1, 0.5])
		expect(alone.tracks[0].keys).toHaveLength(1)
	})

	it('samples a track between its keys the shortest way, straight for a place, held on a hold track', () => {
		const clip = swing()
		expect(sampleTrack(clip.tracks[1], 0.25)).toEqual([0, 1.1, 0])
		expect(sampleTrack(clip.tracks[1], -1)).toEqual([0, 1, 0])
		expect(sampleTrack(clip.tracks[1], 5)).toEqual([0, 1, 0])
		const half = sampleTrack(clip.tracks[0], 0.5)!
		const expected = turn(0.5)
		half.forEach((value, i) => expect(value).toBeCloseTo(expected[i], 5))
		expect(sampleTrack({ ...clip.tracks[1], ease: 'hold' }, 0.25)).toEqual([0, 1, 0])
		expect(sampleClip(clip, 0.5)).toEqual({ arm: { rotation: half, translation: [] }, hips: { rotation: [], translation: [0, 1.2, 0] } })
	})

	it('writes a pose as a key: at a key its value, between keys a new key, on a bone it did not move a new track', () => {
		const at = setKey(swing(), 'arm', 'rotation', 1, turn(2))
		expect(at.tracks[0].keys).toHaveLength(3)
		expect(at.tracks[0].keys[1].value.map((value) => Math.round(value * 1e6) / 1e6)).toEqual(turn(2).map((value) => Math.round(value * 1e6) / 1e6))
		const between = setKey(swing(), 'arm', 'rotation', 1.5, turn(2))
		expect(clipKeyTimes(between, 'arm')).toEqual([0, 1, 1.5, 2])
		const head = setKey(swing(), 'head', 'rotation', 1, turn(0.3))
		expect(head.tracks).toHaveLength(3)
		expect(head.tracks[2]).toMatchObject({ bone: 'head', path: 'rotation', ease: 'linear' })
	})

	it('trims a clip to a stretch of it, the pose at each cut a key, starting at 0', () => {
		const cut = trimClip(swing(), 0.5, 1.5)
		expect(clipLength(cut)).toBe(1)
		expect(clipKeyTimes(cut, 'arm')).toEqual([0, 0.5, 1])
		const start = turn(0.5)
		cut.tracks[0].keys[0].value.forEach((value, i) => expect(value).toBeCloseTo(start[i], 5))
		expect(cut.tracks[0].keys[1].value).toEqual(turn(1))
		expect(clipKeyTimes(cut, 'hips')).toEqual([0, 1])
		expect(cut.tracks[1].keys[0].value).toEqual([0, 1.2, 0])
		// the ends the other way round are the same cut
		expect(trimClip(swing(), 1.5, 0.5)).toEqual(cut)
	})

	it('retimes a clip, every key in step, and eases its bones', () => {
		const slow = retimeClip(swing(), 4)
		expect(clipLength(slow)).toBe(4)
		expect(clipKeyTimes(slow, 'hips')).toEqual([0, 1, 4])
		expect(retimeClip(swing(), 0)).toEqual(swing())
		const smooth = easeTracks(swing(), ['arm'], 'smooth')
		expect(smooth.tracks.map((track) => track.ease)).toEqual(['smooth', 'linear'])
		expect(easeTracks(swing(), undefined, 'hold').tracks.every((track) => track.ease === 'hold')).toBe(true)
		// a file's tangents go as the ease changes
		const tangents: KeyedClip = {
			name: 'T',
			tracks: [{ bone: 'a', path: 'translation', ease: 'smooth', keys: [{ at: 0, value: [0, 0, 0], inTangent: [1, 0, 0], outTangent: [1, 0, 0] }] }]
		}
		expect(easeTracks(tangents, undefined, 'linear').tracks[0].keys[0]).toEqual({ at: 0, value: [0, 0, 0] })
		expect(
			retimeClip({ ...tangents, tracks: [{ ...tangents.tracks[0], keys: [...tangents.tracks[0].keys, { at: 1, value: [1, 0, 0] }] }] }, 2).tracks[0]
				.keys[0].inTangent
		).toEqual([0.5, 0, 0])
	})

	it('makes a clip of a pose, held: a key at its start and its end for every bone', () => {
		const clip = clipFromPose('Pose', { arm: { rotation: turn(1), translation: [] }, hips: { rotation: turn(0), translation: [0, 1, 0] } }, 0.5)
		expect(clip.name).toBe('Pose')
		expect(clip.tracks.map((track) => `${track.bone}.${track.path}`)).toEqual(['arm.rotation', 'hips.rotation', 'hips.translation'])
		expect(clipLength(clip)).toBe(0.5)
		expect(clip.tracks[2].keys.map((key) => key.value)).toEqual([
			[0, 1, 0],
			[0, 1, 0]
		])
	})

	it('moves what a model says of a clip with a trim: a mark inside at its new share, one outside dropped, the loop kept where it stays', () => {
		const def = {
			marks: [
				{ name: 'hit', at: 0.5 },
				{ name: 'foot', at: 0.1 }
			],
			loop: { from: 0.25, to: 1 }
		}
		// a 2 s clip cut to 0.5..1.5: the hit at 1 s is half way, the foot at 0.2 s is out, the loop from 0.5 s is at the start
		expect(trimClipDef(def, 2, 0.5, 1.5)).toEqual({ marks: [{ name: 'hit', at: 0.5 }] })
		// cut to its first second: the foot at 0.2 s is a fifth in, the hit at 1 s is the end, the loop from 0.5 s is half way
		expect(trimClipDef(def, 2, 0, 1)).toEqual({
			marks: [
				{ name: 'foot', at: 0.2 },
				{ name: 'hit', at: 1 }
			],
			loop: { from: 0.5, to: 1 }
		})
		expect(trimClipDef(def, 2, 1.2, 1.8)).toBeUndefined()
		expect(trimClipDef(undefined, 2, 0, 1)).toBeUndefined()
	})
})

/** A model of a chain of bones by these names, as a glTF document */
function rig(names: string[]): Document {
	const document = new Document()
	document.createBuffer()
	const nodes = names.map((name) => document.createNode(name))
	document.createScene().addChild(nodes[0])
	for (let i = 1; i < nodes.length; i++) nodes[i - 1].addChild(nodes[i])
	const skin = document.createSkin()
	for (const node of nodes) skin.addJoint(node)
	return document
}

describe('a clip written to the file of clips and read back', () => {
	it('comes back equal, key for key, straight, held and smooth alike, with the file’s other clips kept', async () => {
		const model = rig(['hips', 'arm', 'head'])
		const first = await writeClipsFile(model, { clips: [swing()] })
		expect(readClip(await readModel(first.data), 'Swing')).toEqual(swing())
		// edited: a key moved, the clip trimmed, the arm smooth and the hips held; written after the first, which it replaces
		const edited = easeTracks(easeTracks(trimClip(moveKeys(swing(), [1], 0.25), 0.5, 1.5), ['arm'], 'smooth'), ['hips'], 'hold')
		const pose = clipFromPose('Pose', { head: { rotation: turn(0.2), translation: [0, 0.5, 0] } })
		const second = await writeClipsFile(model, { existing: first.data, clips: [edited, pose] })
		expect(second.kept).toEqual([])
		const read = await readModel(second.data)
		expect(
			read
				.getRoot()
				.listAnimations()
				.map((clip) => clip.getName())
		).toEqual(['Swing', 'Pose'])
		expect(read.getRoot().listMeshes()).toEqual([])
		const back = readClip(read, 'Swing')!
		expect(back.tracks.map((track) => [track.bone, track.path, track.ease])).toEqual(
			edited.tracks.map((track) => [track.bone, track.path, track.ease])
		)
		back.tracks.forEach((track, t) => {
			expect(track.keys.map((key) => key.at)).toEqual(edited.tracks[t].keys.map((key) => key.at))
			track.keys.forEach((key, k) => {
				key.value.forEach((value, i) => expect(value).toBeCloseTo(edited.tracks[t].keys[k].value[i], 6))
				// a smooth key with no tangent of its own goes flat, and comes back so
				if (track.ease === 'smooth') expect(key.inTangent).toEqual([0, 0, 0, 0])
			})
		})
		expect(readClip(read, 'Pose')).toEqual(pose)
		// a third write keeps the two but the one written again
		const third = await writeClipsFile(model, { existing: second.data, clips: [swing()] })
		expect(third.kept).toEqual(['Pose'])
		expect(readClip(await readModel(third.data), 'Swing')).toEqual(swing())
		expect(readClip(await readModel(third.data), 'Nothing')).toBeUndefined()
		// the bytes are a GLB
		expect(new TextDecoder().decode(third.data.slice(0, 4))).toBe('glTF')
	})
})
