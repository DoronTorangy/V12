/**
 * A clip's keys as data, and what the Animation tab of Model Setup does to them (E2E plan AN2): keys moved, copied and
 * taken away, a pose written as a key, a clip trimmed to a stretch of it, retimed, its bones' keys eased, a clip made of
 * a pose; and what a trim does to the marks and the loop a model says of the clip (`ClipDef`). No Babylon and no glTF
 * here: the stage reads and sets a `KeyedClip` on its model (`ModelStage.clipOf`, `setClip`), and `writeClipsFile` of
 * `@v12-engine/editor` writes one to the model's file of clips. Times are seconds; a turn is a quaternion `[x, y, z, w]`,
 * a place `[x, y, z]`, in the bone's own frame, as a glTF file keeps them
 */
import type { ClipDef, ModelDef } from '@v12-engine/client'

/**
 * What a track of a clip moves of its bone
 *
 * @beta
 */
export type ClipPath = 'rotation' | 'translation'

/**
 * How a bone's keys go from one to the next: straight (`linear`), held until the next (`hold`), or easing out of each
 * key and into the next (`smooth`: a cubic with flat tangents at every key, so the motion slows into a key and out of it).
 * One way for a track, as a glTF file keeps it
 *
 * @beta
 */
export type ClipEase = 'linear' | 'hold' | 'smooth'

/**
 * A key of a track: when, and the bone's turn or place then. A `smooth` track's keys may carry the tangents the file had
 * (per second, as glTF keeps them); a key without goes flat
 *
 * @beta
 */
export interface ClipKey {
	/** The time of the key, in seconds from the start of the clip */
	at: number
	/** The bone's turn `[x, y, z, w]` or place `[x, y, z]` at the key, in the bone's own frame */
	value: number[]
	/** Tangent that enters the key, of a `smooth` track, kept as the file had it; same components as `value` */
	inTangent?: number[]
	/** Tangent that leaves the key, of a `smooth` track, kept as the file had it; same components as `value` */
	outTangent?: number[]
}

/**
 * One bone's turns or places over a clip, its keys in order of time
 *
 * @beta
 */
export interface KeyedTrack {
	/** The name of the bone the track animates */
	bone: string
	/** What the track moves of its bone: `rotation` or `translation` */
	path: ClipPath
	/** How the track blends between two keys */
	ease: ClipEase
	/** The track's keys, in order of time */
	keys: ClipKey[]
}

/**
 * A clip as its keys: what the Animation tab edits, the stage plays and the file of clips keeps
 *
 * @beta
 */
export interface KeyedClip {
	/** The clip's name, as it is played by */
	name: string
	/** The clip's tracks, one per bone and path */
	tracks: KeyedTrack[]
}

/**
 * Where a model's bones are, each in its own frame: a pose, as the stage has it this frame (`ModelStage.poseOf`)
 *
 * @beta
 */
export type ClipPose = Record<string, { rotation: number[]; translation: number[] }>

/** Keys closer in time than this are the same key: a thousandth of a frame at 60 */
const SAME = 1e-5

/** Numbers as a key keeps them: no noise of the sums past the sixth place */
const tidy = (value: number) => Math.round(value * 1e6) / 1e6

const sameTime = (a: number, b: number) => Math.abs(a - b) < SAME

/**
 * How long a clip is: its last key
 *
 * @beta
 */
export function clipLength(clip: KeyedClip): number {
	let end = 0
	for (const track of clip.tracks) for (const key of track.keys) if (key.at > end) end = key.at
	return end
}

/**
 * The times a clip has keys at, in order, each once: of one bone where it is named, of every bone otherwise
 *
 * @beta
 */
export function clipKeyTimes(clip: KeyedClip, bone?: string): number[] {
	const times: number[] = []
	for (const track of clip.tracks) {
		if (bone !== undefined && track.bone !== bone) continue
		for (const key of track.keys) if (!times.some((at) => sameTime(at, key.at))) times.push(key.at)
	}
	return times.sort((a, b) => a - b)
}

/**
 * The bones a clip moves, in the order of its tracks
 *
 * @beta
 */
export function clipBoneNames(clip: KeyedClip): string[] {
	return [...new Set(clip.tracks.map((track) => track.bone))]
}

/** A track with its keys sorted, one a time: a key put at another's time takes its place */
function tidied(track: KeyedTrack, keys: ClipKey[]): KeyedTrack {
	const out: ClipKey[] = []
	for (const key of [...keys].sort((a, b) => a.at - b.at)) {
		const at = Math.max(0, tidy(key.at))
		const same = out.findIndex((each) => sameTime(each.at, at))
		if (same >= 0) out[same] = { ...key, at }
		else out.push({ ...key, at })
	}
	return { ...track, keys: out }
}

/** Whether a key is among the times named */
const among = (times: readonly number[], at: number) => times.some((time) => sameTime(time, at))

/**
 * The keys at these times moved `dt` seconds on (never before 0), of one bone where it is named: a key landing on
 * another's time takes its place
 *
 * @beta
 */
export function moveKeys(clip: KeyedClip, times: readonly number[], dt: number, bone?: string): KeyedClip {
	return {
		...clip,
		tracks: clip.tracks.map((track) => {
			if (bone !== undefined && track.bone !== bone) return track
			const moved = track.keys.filter((key) => among(times, key.at)).map((key) => ({ ...key, at: key.at + dt }))
			if (!moved.length) return track
			const kept = track.keys.filter((key) => !among(times, key.at))
			return tidied(track, [...kept, ...moved])
		})
	}
}

/**
 * The keys at these times copied `dt` seconds on, the originals staying, of one bone where it is named
 *
 * @beta
 */
export function copyKeys(clip: KeyedClip, times: readonly number[], dt: number, bone?: string): KeyedClip {
	return {
		...clip,
		tracks: clip.tracks.map((track) => {
			if (bone !== undefined && track.bone !== bone) return track
			const copies = track.keys.filter((key) => among(times, key.at)).map((key) => ({ ...key, at: key.at + dt }))
			return copies.length ? tidied(track, [...track.keys, ...copies]) : track
		})
	}
}

/**
 * The keys at these times taken away, of one bone where it is named. A track keeps its last key: a clip has a pose
 *
 * @beta
 */
export function removeKeys(clip: KeyedClip, times: readonly number[], bone?: string): KeyedClip {
	return {
		...clip,
		tracks: clip.tracks.map((track) => {
			if (bone !== undefined && track.bone !== bone) return track
			const kept = track.keys.filter((key) => !among(times, key.at))
			return kept.length ? { ...track, keys: kept } : track
		})
	}
}

/** The shortest turn between two quaternions, `t` of the way: the second's sign turned where the two face away */
function slerp(a: readonly number[], b: readonly number[], t: number): number[] {
	let dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]
	const sign = dot < 0 ? -1 : 1
	dot *= sign
	if (dot > 0.9995) {
		const out = a.map((value, i) => value + (sign * b[i] - value) * t)
		const length = Math.hypot(...out) || 1
		return out.map((value) => value / length)
	}
	const angle = Math.acos(Math.min(1, dot))
	const sa = Math.sin((1 - t) * angle) / Math.sin(angle)
	const sb = Math.sin(t * angle) / Math.sin(angle)
	return a.map((value, i) => value * sa + sign * b[i] * sb)
}

/**
 * Where a track has its bone at a time: its key there, or between the keys around it (a turn the shortest way, a place
 * straight; a `hold` track its last key); its first key before them all, its last after
 *
 * @beta
 */
export function sampleTrack(track: KeyedTrack, at: number): number[] | undefined {
	const keys = track.keys
	if (!keys.length) return undefined
	if (at <= keys[0].at) return [...keys[0].value]
	const last = keys[keys.length - 1]
	if (at >= last.at) return [...last.value]
	let i = 0
	while (i < keys.length - 1 && keys[i + 1].at <= at) i++
	const a = keys[i]
	const b = keys[i + 1]
	if (sameTime(a.at, at) || track.ease === 'hold') return [...a.value]
	const t = (at - a.at) / (b.at - a.at)
	return track.path === 'rotation' ? slerp(a.value, b.value, t) : a.value.map((value, k) => value + (b.value[k] - value) * t)
}

/**
 * The pose a clip has at a time: every bone it moves, turned and placed as its tracks say there (a bone with one track
 * keeps nothing for the other)
 *
 * @beta
 */
export function sampleClip(clip: KeyedClip, at: number): ClipPose {
	const pose: ClipPose = {}
	for (const track of clip.tracks) {
		const value = sampleTrack(track, at)
		if (!value) continue
		const bone = (pose[track.bone] ??= { rotation: [], translation: [] })
		bone[track.path] = value
	}
	return pose
}

/**
 * A bone turned or placed at a time: the key there takes the value, else a key is put there. A bone the clip does not
 * move gains a track, eased as its others are
 *
 * @beta
 */
export function setKey(clip: KeyedClip, bone: string, path: ClipPath, at: number, value: readonly number[]): KeyedClip {
	const key: ClipKey = { at, value: value.map(tidy) }
	const has = clip.tracks.some((track) => track.bone === bone && track.path === path)
	if (!has) {
		const ease = clip.tracks.find((track) => track.bone === bone)?.ease ?? clip.tracks[0]?.ease ?? 'linear'
		return { ...clip, tracks: [...clip.tracks, tidied({ bone, path, ease, keys: [] }, [key])] }
	}
	return {
		...clip,
		tracks: clip.tracks.map((track) => (track.bone === bone && track.path === path ? tidied(track, [...track.keys, key]) : track))
	}
}

/**
 * The stretch of a clip from one time to another, made a clip of its own starting at 0: the keys between kept, a key
 * at each end where there is none (the pose there, as the clip has it), the rest dropped. A track that had no key in
 * the stretch keeps its pose at the start
 *
 * @beta
 */
export function trimClip(clip: KeyedClip, from: number, to: number): KeyedClip {
	const [start, end] = from <= to ? [from, to] : [to, from]
	return {
		...clip,
		tracks: clip.tracks.map((track) => {
			const inside = track.keys.filter((key) => key.at > start + SAME && key.at < end - SAME)
			const first = sampleTrack(track, start)
			const last = sampleTrack(track, end)
			const keys: ClipKey[] = []
			if (first) keys.push({ at: start, value: first })
			keys.push(...inside)
			if (last && end > start + SAME) keys.push({ at: end, value: last })
			return tidied(
				track,
				keys.map((key) => ({ ...key, at: key.at - start }))
			)
		})
	}
}

/**
 * A clip made to last so many seconds, every key moved in step: twice as long is twice as slow
 *
 * @beta
 */
export function retimeClip(clip: KeyedClip, seconds: number): KeyedClip {
	const length = clipLength(clip)
	if (length <= 0 || seconds <= 0) return clip
	const by = seconds / length
	return {
		...clip,
		tracks: clip.tracks.map((track) =>
			tidied(
				track,
				track.keys.map((key) => ({
					...key,
					at: key.at * by,
					...(key.inTangent && { inTangent: key.inTangent.map((value) => value / by) }),
					...(key.outTangent && { outTangent: key.outTangent.map((value) => value / by) })
				}))
			)
		)
	}
}

/**
 * How the keys of these bones go from one to the next (every bone's where none is named): straight, held, or eased.
 * A track made smooth goes flat at every key; the tangents a file had are kept only where it already was
 *
 * @beta
 */
export function easeTracks(clip: KeyedClip, bones: readonly string[] | undefined, ease: ClipEase): KeyedClip {
	return {
		...clip,
		tracks: clip.tracks.map((track) => {
			if (bones && !bones.includes(track.bone)) return track
			if (track.ease === ease) return track
			return { ...track, ease, keys: track.keys.map(({ inTangent: _in, outTangent: _out, ...key }) => key) }
		})
	}
}

/**
 * A clip of one pose, held: a key at 0 and at `seconds` for every bone of the pose. What "A clip holding this pose" makes.
 * With `seconds` 0, one key at 0 alone: what **New** in the Animation panel starts from, a clip that grows to its last
 * key as bones are posed later in it
 *
 * @beta
 */
export function clipFromPose(name: string, pose: ClipPose, seconds = 1): KeyedClip {
	const tracks: KeyedTrack[] = []
	const end = seconds > 0 ? Math.max(seconds, 1 / 60) : 0
	for (const [bone, { rotation, translation }] of Object.entries(pose)) {
		for (const [path, value] of [
			['rotation', rotation],
			['translation', translation]
		] as const) {
			if (!value.length) continue
			const kept = value.map(tidy)
			tracks.push({
				bone,
				path,
				ease: 'linear',
				keys:
					end > 0
						? [
								{ at: 0, value: kept },
								{ at: end, value: [...kept] }
							]
						: [{ at: 0, value: kept }]
			})
		}
	}
	return { name, tracks }
}

/**
 * What a model says of a clip (`ClipDef`) once the clip is trimmed to a stretch of it: a mark inside the stretch at its
 * share of the new clip, one outside dropped; the loop the same, gone where it would be empty. `length` is the clip's
 * before the trim
 *
 * @beta
 */
export function trimClipDef(def: ClipDef | undefined, length: number, from: number, to: number): ClipDef | undefined {
	if (!def) return undefined
	const [start, end] = from <= to ? [from, to] : [to, from]
	const span = end - start
	if (length <= 0 || span <= 0) return def
	const shareOf = (at: number) => (at * length - start) / span
	const out: ClipDef = {}
	const marks = (def.marks ?? [])
		.flatMap((mark) => {
			const at = shareOf(mark.at)
			return at >= -SAME && at <= 1 + SAME ? [{ ...mark, at: tidy(Math.min(Math.max(at, 0), 1)) }] : []
		})
		.sort((a, b) => a.at - b.at)
	if (marks.length) out.marks = marks
	if (def.loop) {
		const loopFrom = Math.min(Math.max(shareOf(def.loop.from), 0), 1)
		const loopTo = Math.min(Math.max(shareOf(def.loop.to), 0), 1)
		if (loopTo > loopFrom + SAME && (loopFrom > SAME || loopTo < 1 - SAME)) out.loop = { from: tidy(loopFrom), to: tidy(loopTo) }
	}
	return Object.keys(out).length ? out : undefined
}

/**
 * What a model says of a clip with a mark put at a share of it: the mark of that name moved where there is one, a new one
 * otherwise, in order of time
 *
 * @beta
 */
export function withMark(def: ClipDef | undefined, name: string, at: number): ClipDef {
	const share = Math.min(Math.max(tidy(at), 0), 1)
	const marks = [...(def?.marks ?? []).filter((mark) => mark.name !== name), { name, at: share }].sort((a, b) => a.at - b.at)
	return { ...def, marks }
}

/**
 * What a model says of a clip without the mark of that name; nothing where nothing is left
 *
 * @beta
 */
export function withoutMark(def: ClipDef | undefined, name: string): ClipDef | undefined {
	if (!def) return undefined
	const marks = (def.marks ?? []).filter((mark) => mark.name !== name)
	const out: ClipDef = { ...def }
	if (marks.length) out.marks = marks
	else delete out.marks
	return Object.keys(out).length ? out : undefined
}

/**
 * A model with what it says of one clip changed (`ModelDef.clips`): nothing said of the clip takes its entry out, and
 * `clips` with it where none is left
 *
 * @beta
 */
export function withClipDef(model: ModelDef, clip: string, def: ClipDef | undefined): ModelDef {
	const { [clip]: _was, ...rest } = model.clips ?? {}
	const clips = def && Object.keys(def).length ? { ...rest, [clip]: def } : rest
	const out: ModelDef = { ...model, clips }
	if (!Object.keys(clips).length) delete out.clips
	return out
}
