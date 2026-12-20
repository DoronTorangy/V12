/**
 * The lite twin of `bakeFrames.test.ts`: a crowd's bake on the renderer of our own (`lite/units/bake.ts` `bakeClips`,
 * the knight's rig and the shared clips of its rig). The bake samples each clip's keys into its rows, so it is the
 * same whoever else plays the clips: skeletons playing them blended (B21) leave it as it is, and the clips are as they
 * were after it; baked again, it is the same frames, row for row; every clip in its rows one after another, its middle
 * frame not its first where the clip moves. (A row is the pose a skeleton has at its frame: `liteUnitsSkeleton`; the
 * units of every owner's colour drawn from one model's batches and bake: `liteUnitsLooks`.)
 *
 * Obsolete on lite: the bake stepped a clip at a time to be spread over frames (`bakeFrames`' steps, Babylon's
 * `goToFrame` on a skeleton and its matrices read back for each frame): lite bakes a model's clips as its file is
 * read, sampling the keys with no skeleton posed (`UnitModels` `bakeClips`); and a model of another colour made from
 * the frames baked already (`BakedModel` given `frames`): on lite the owner's colour is a copy's, there is one model
 * and one bake for every colour.
 */
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { bakeClips, bakedNames } from '#client/lite/units/bake'
import { clipsOnto, parseSkinnedGlb } from '#client/lite/units/gltfSkin'
import { Skeleton } from '#client/lite/units/skeleton'

const art = (path: string): ArrayBuffer => {
	const bytes = readFileSync(fileURLToPath(new URL(`../../assets/groups/${path}`, import.meta.url)))
	return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer
}
const { rig } = parseSkinnedGlb(art('characters/models/characters/knight.glb'))
const clips = new Map(clipsOnto(art('characters/models/characters/rig_medium_clips.glb'), rig).map((clip) => [clip.name, clip]))
const model = { src: 'characters/knight.glb', scale: 1 }

describe('a crowd’s bake on lite (bakeFrames.test.ts)', () => {
	it('is the same frames baked again, every clip in its rows one after another', () => {
		const names = bakedNames(model)
		const first = bakeClips(rig, clips, names)!
		const again = bakeClips(rig, clips, names)!
		expect(Array.from(again.data)).toEqual(Array.from(first.data))
		expect([...first.clips.keys()]).toEqual(names.filter((name) => clips.has(name)))
		// the walk moves: its middle frame is not its first (a loop's last is its first)
		const walk = first.clips.get('Running_A')!
		const row = (at: number) => Array.from(first.data.subarray(at * first.floats, (at + 1) * first.floats))
		expect(row(walk.start + (walk.frames >> 1))).not.toEqual(row(walk.start))
	})

	it('bakes a clip’s own frames, though skeletons playing the same clips have blending on (B21), and leaves the clips as they were', () => {
		const names = bakedNames(model)
		const plain = bakeClips(rig, clips, names)!
		const before = new Map([...clips].map(([name, clip]) => [name, clip.tracks.map((track) => Array.from(track.values))]))
		// units on skeletons of their own playing the clips, blended, a way in
		const skeleton = new Skeleton(rig)
		for (const name of ['Idle_A', 'Running_A']) {
			const player = skeleton.player(clips.get(name)!)
			player.enableBlending = true
			player.blendingSpeed = 0.1
			player.start(true, 1)
		}
		for (let frame = 0; frame < 20; frame++) skeleton.update(1 / 60)
		expect(Array.from(bakeClips(rig, clips, names)!.data)).toEqual(Array.from(plain.data))
		for (const [name, clip] of clips) expect(clip.tracks.map((track) => Array.from(track.values))).toEqual(before.get(name))
	})
})
