import { createEffect, createSignal, onCleanup } from 'solid-js'
import type { ClipDef, ClipMask, ModelDef, TimelineSelection } from '@v12-engine/client'
import { formatTime, isSelected } from '@v12-engine/client/common'
import type { TimelineEdit, TimelineInOut, TimelineLane, TimelineMarker } from '@v12-engine/client/kit'
import {
	type ClipEase,
	clipFromPose,
	clipLength,
	copyKeys,
	easeTracks,
	type KeyedClip,
	clipKeyTimes,
	type ClipPose,
	moveKeys,
	removeKeys,
	retimeClip,
	sampleTrack,
	setKey,
	trimClip,
	trimClipDef,
	withClipDef
} from '#editor/clipEdit'
import type { OwnStep } from '#editor/editor/history'
import type { BoneInfo, BonePose, ModelStage } from '#editor/editor/ModelStage'
import { readModel } from '#editor/gltfFiles'
import { writeClipsFile } from '#editor/retarget'

/*
 * The keys of a model's clips, as the Animation panel edits them (E2E plan AN2, its own panel since AN4, made simple by
 * AN7): a clip of the model as its keys on the kit's Timeline (a lane of every bone's key times, and a lane of the bone
 * picked), the playhead scrubbing the stage, keys moved, copied, taken away and eased, a bone posed by hand on the stage
 * with the gizmo and the pose written as a key at the playhead (the gizmo is on whenever a bone is picked: posing is
 * the panel's first thing), a new clip of one key grown by posing later in it (`newClip`), the clip trimmed to its in
 * and out, retimed, a clip made of the pose held; the clip's marks on the ruler and its loop as the in and out, written
 * into `looks.json` with the model (`ClipDef`), and the blends between clips (`BlendDef`); the clips edited written to
 * the model's file of clips (`writeClipsFile`). Every edit is a step of the editor's history where the host has one
 * (`KeyframesHost.step`): Ctrl+Z puts the keys back. It works on a subject (`KeyframesSubject`: a model on a stage,
 * whoever holds it: the Animation panel's model does). No JSX: `KeyframesTimeline` draws it
 */

/**
 * The names a mark is offered under: the client does `hit` (the blow is heard where the mark is, and the attack is timed
 * about it) and `foot` (the type's footstep); `fx:<effect>` plays the game's effect on the unit and `sound:<sound>` a
 * sound of the game's at it (any other name is told to the look's `onMark`)
 *
 * @internal
 */
export const MARK_NAMES: readonly { name: string; hint: string }[] = [
	{ name: 'hit', hint: 'Where the blow lands: the attack is timed about it, and its sound is heard here' },
	{ name: 'foot', hint: 'A foot comes down: the type’s footstep sounds' }
]

/**
 * What a mark is, by its name: the blow (`hit`), a footstep (`foot`), the game's effect (`fx:<effect>`), a sound
 * (`sound:<sound>`), or a word of the look's own (`UnitLook.onMark`)
 *
 * @internal
 */
export type MarkKind = 'hit' | 'foot' | 'fx' | 'sound' | 'other'

/** @internal */
export function markKind(name: string): MarkKind {
	if (name === 'hit' || name === 'foot') return name
	if (name.startsWith('fx:')) return 'fx'
	if (name.startsWith('sound:')) return 'sound'
	return 'other'
}

/**
 * What each kind of mark is called, does, and is drawn in, on the ruler and in the list of marks
 *
 * @internal
 */
export const MARK_KINDS: Record<MarkKind, { label: string; does: string; color: string }> = {
	hit: {
		label: 'Hit',
		does: 'Where the blow lands. An attack clip is fitted so this lands on the attack’s damagePoint, and the blow sound plays here. One per clip',
		color: '#ff6b6b'
	},
	foot: { label: 'Foot', does: 'A foot comes down: the unit type’s footstep sound plays', color: '#7fb4ff' },
	fx: { label: 'Effect', does: 'Plays one of the game’s effects on the unit (visual only)', color: '#c08bff' },
	sound: { label: 'Sound', does: 'Plays one of the game’s sounds at the unit', color: '#5fd39a' },
	other: { label: 'Custom', does: 'A name of your own: your unit look’s onMark hears it', color: '#e8c06a' }
}

/**
 * A bone's turn as degrees about x, y and z (Babylon's order, as its inspector shows it), from a quaternion
 *
 * @internal
 */
export function degreesOf(rotation: readonly number[]): [number, number, number] {
	// (Babylon's `Quaternion.toEulerAngles`, written out: the editor reads it on either renderer)
	const [qx, qy, qz, qw] = rotation
	const zAxisY = qy * qz - qx * qw
	const limit = 0.4999999
	let euler: { x: number; y: number; z: number }
	if (zAxisY < -limit) euler = { x: Math.PI / 2, y: 2 * Math.atan2(qy, qw), z: 0 }
	else if (zAxisY > limit) euler = { x: -Math.PI / 2, y: 2 * Math.atan2(qy, qw), z: 0 }
	else {
		const [sqw, sqz, sqx, sqy] = [qw * qw, qz * qz, qx * qx, qy * qy]
		euler = {
			z: Math.atan2(2 * (qx * qy + qz * qw), -sqz - sqx + sqy + sqw),
			x: Math.asin(-2 * zAxisY),
			y: Math.atan2(2 * (qz * qx + qy * qw), sqz - sqx - sqy + sqw)
		}
	}
	const deg = (radians: number) => Math.round(((radians * 180) / Math.PI) * 100) / 100
	return [deg(euler.x), deg(euler.y), deg(euler.z)]
}

/**
 * A quaternion from degrees about x, y and z (`degreesOf` the other way)
 *
 * @internal
 */
export function rotationOf(degrees: readonly number[]): number[] {
	// (Babylon's `Quaternion.FromEulerAngles`: its yaw about y, pitch about x, roll about z, written out)
	const half = (value: number) => (value * Math.PI) / 360
	const [pitch, yaw, roll] = [half(degrees[0]), half(degrees[1]), half(degrees[2])]
	const [sr, cr, sp, cp, sy, cy] = [Math.sin(roll), Math.cos(roll), Math.sin(pitch), Math.cos(pitch), Math.sin(yaw), Math.cos(yaw)]
	return [cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr, cy * cp * sr - sy * sp * cr, cy * cp * cr + sy * sp * sr]
}

/**
 * The times keys are at, of a clip (or of one bone of it), worked out once a clip: a clip is never changed, only made
 * anew, and the panel asks every frame while it plays (is the bone keyed here?). A Mixamo clip keys every bone every frame
 */
const KEY_TIMES = new WeakMap<KeyedClip, Map<string, number[]>>()
function keyTimesOf(clip: KeyedClip, bone?: string): number[] {
	let of = KEY_TIMES.get(clip)
	if (!of) KEY_TIMES.set(clip, (of = new Map()))
	const key = bone ?? '\0'
	let times = of.get(key)
	if (!times) of.set(key, (times = clipKeyTimes(clip, bone)))
	return times
}

/** Whether sorted times have one within `near` of a time: halved, not walked */
function hasTimeNear(times: readonly number[], at: number, near: number): boolean {
	let low = 0
	let high = times.length
	while (low < high) {
		const middle = (low + high) >> 1
		if (times[middle] < at - near) low = middle + 1
		else high = middle
	}
	return low < times.length && times[low] <= at + near
}

/** The times selected: the whole clip's (its lane of every bone) and each bone's */
type SelectedTimes = { all: number[]; bones: Record<string, number[]> }

/** The lane of every bone's key times */
const ALL = 'all'
/** The lane of one bone's keys: `bone:<name>` */
const BONE = 'bone:'
/** Seconds of room the timeline shows past the clip's last key, to put the next key in */
const ROOM = 1
/** The least the timeline shows, in seconds: a new clip of one key has somewhere to click */
const LEAST_SPAN = 2

/**
 * What the keys' editing reaches of the editor
 *
 * @internal
 */
export interface KeyframesHost {
	/** Writes the clips of a model into the file beside it (`src` is the model), and gives back the file's path */
	writeClips(src: string, data: Uint8Array): Promise<string>
	/** Reads the bytes of a model by its path */
	modelBytes(src: string): Promise<ArrayBuffer>
	/** An edit as a step of the editor's history, done now and undone by Ctrl+Z. Without one, edits are done and not undone */
	step?(step: OwnStep): void
}

/**
 * What the keys are edited on: a model on a stage, and what holds its def (the Animation panel's model, `createAnimationModel`)
 *
 * @internal
 */
export interface KeyframesSubject {
	/** The model's file: whose clips are written beside it */
	src: string
	/** The stage, once the holder has it: a signal, so the keys follow it coming */
	stage: () => ModelStage | undefined
	/** The clips the model has, as the stage found them */
	clips: () => readonly string[]
	/** The bones of the model on the stage */
	bones: () => readonly BoneInfo[]
	/** The model's def as it is now */
	model: () => ModelDef
	/** The model's def set, nothing shown again: what the keys say of the clips and the blends */
	patch: (next: ModelDef) => void
	/** The path of the file the model's clips are written in, or `undefined` when it has none */
	clipsFile: () => string | undefined
	/** Sets the path of the model's clips file */
	setClipsFile: (file: string) => void
	/** The model shown again, its clips laid on it anew */
	show: () => Promise<void>
	/** The bone picked (on the model, or by name), and picking one */
	bone: () => string | undefined
	/** Picks a bone by its name, or none with `undefined` */
	pickBone: (name: string | undefined) => void
	/** Shows a message to the person */
	say: (words: string) => void
}

/**
 * The model of the keys of a model's clips, as the Animation panel edits them
 *
 * @internal
 */
export function createKeyframes(editor: KeyframesHost, subject: KeyframesSubject) {
	const [open, setOpen] = createSignal(false)
	const [clip, setClipName] = createSignal<string>()
	/** The clip picked, as its keys, with the edits made here */
	const [keyed, setKeyed] = createSignal<KeyedClip>()
	/** The clips edited and not yet written, by name; `originals` as the stage had each before the first edit */
	const [edits, setEdits] = createSignal<Record<string, KeyedClip>>({})
	const originals = new Map<string, KeyedClip | undefined>()
	/** Clips made here (of a pose), on offer with the model's */
	const [added, setAdded] = createSignal<string[]>([])
	const [selection, setSelection] = createSignal<TimelineSelection>({ items: [], markers: [] })
	const [playhead, setPlayhead] = createSignal(0)
	const [playing, setPlaying] = createSignal(false)
	const [zoom, setZoom] = createSignal<number>()
	const [view, setView] = createSignal({ left: 0, top: 0, width: 800, height: 200 })
	/** The gizmo on the bone picked, so a drag of it is a key: on unless put away (P) */
	const [posing, setPosing] = createSignal(true)
	const [how, setHow] = createSignal<'turn' | 'move'>('turn')
	const [markName, setMarkName] = createSignal('hit')
	const [working, setWorking] = createSignal(false)
	const [problem, setProblem] = createSignal('')
	/** The marks as they are dragged, shown before they are kept */
	const [liveMarks, setLiveMarks] = createSignal<ClipDef['marks']>()
	let stopFollowing: (() => void) | undefined
	let stopHearing: (() => void) | undefined
	/** What was grabbed, as the drag began, and the times then selected: put back on cancel, built on as it goes */
	let grabbed: { clip: KeyedClip; def: ClipDef | undefined; times: SelectedTimes } | undefined

	const stage = () => subject.stage()
	const length = () => {
		const now = keyed()
		return now ? clipLength(now) : 0
	}
	/** The seconds the timeline shows: the clip, a second of room past its last key for the next, and the playhead wherever it is */
	const span = () => Math.max(length() + ROOM, playhead() + ROOM / 2, LEAST_SPAN)
	/** Pixels a second: zoomed as the wheel says, else the clip fitted to the width */
	const pps = () => zoom() ?? Math.max(10, (view().width - 48) / span())
	const def = (): ClipDef | undefined => {
		const name = clip()
		return name ? subject.model().clips?.[name] : undefined
	}
	const clipNames = () => [...subject.clips(), ...added().filter((name) => !subject.clips().includes(name))]
	const dirty = () => {
		const name = clip()
		return !!name && name in edits()
	}
	const r = (value: number) => Math.round(value * 1e4) / 1e4

	// ---- the history: every edit a step, where the host keeps one

	/**
	 * A step done now, and undone by the editor's Ctrl+Z while the same model is shown: an undo that finds another model
	 * on the stage says so and does nothing, since the edits of the one before went with it
	 */
	const step = (own: Omit<OwnStep, 'undo'> & { undo: () => void }) => {
		const src = subject.src
		const here = (run: () => void) => () => {
			if (subject.src !== src) return subject.say(`${own.name}: show ${src} in the Animation panel to undo there`)
			run()
		}
		const guarded: OwnStep = { ...own, do: here(own.do), undo: here(own.undo) }
		if (editor.step) editor.step(guarded)
		else guarded.do()
	}

	// ---- what the timeline shows

	const lanesOf = (now: KeyedClip | undefined): TimelineLane[] => {
		if (!now) return []
		const made: TimelineLane[] = [{ id: ALL, items: keyTimesOf(now).map((at) => ({ at, tip: `Every bone's key at ${formatTime(at, 60)}` })) }]
		const bone = subject.bone()
		if (bone)
			made.push({
				id: `${BONE}${bone}`,
				items: keyTimesOf(now, bone).map((at) => ({ at, color: '#f0a04b', tip: `${bone} at ${formatTime(at, 60)}` }))
			})
		return made
	}
	const lanes = () => lanesOf(keyed())
	const markers = (): TimelineMarker[] => {
		const marks = liveMarks() ?? def()?.marks ?? []
		return marks.map((mark) => ({ at: mark.at * length(), name: mark.name, color: MARK_KINDS[markKind(mark.name)].color }))
	}
	const inOut = (): TimelineInOut | undefined => {
		const loop = def()?.loop
		return loop && { from: loop.from * length(), to: loop.to * length(), on: true }
	}
	/** The times selected, the whole clip's and each bone's, read against the clip the selection was made on */
	const selectedTimes = (on: KeyedClip | undefined = keyed()): SelectedTimes => {
		const all: number[] = []
		const bones: Record<string, number[]> = {}
		const rows = lanesOf(on)
		for (const ref of selection().items) {
			const lane = rows.find((each) => each.id === ref.lane)
			const at = lane?.items[ref.index]?.at
			if (at === undefined) continue
			if (ref.lane === ALL) all.push(at)
			else (bones[ref.lane.slice(BONE.length)] ??= []).push(at)
		}
		return { all, bones }
	}
	/** The bones whose keys are selected: every bone where the whole clip's lane is */
	const selectedBones = (): string[] | undefined => {
		const { all, bones } = selectedTimes()
		return all.length ? undefined : Object.keys(bones)
	}

	// ---- the clip picked, played, scrubbed

	const scrub = (at: number) => {
		const name = clip()
		const total = length()
		if (name && total > 0) stage()?.scrub(name, Math.min(Math.max(at / total, 0), 1))
	}
	const pause = () => {
		stopFollowing?.()
		stopFollowing = undefined
		if (playing()) {
			setPlaying(false)
			scrub(playhead())
		}
	}
	/** The playhead put at a time: past the clip's end too, where the next key goes (the stage holds the last pose there) */
	const seek = (at: number) => {
		pause()
		setPlayhead(r(Math.max(at, 0)))
		scrub(playhead())
	}
	const play = () => {
		const name = clip()
		const on = stage()
		if (!name || !on || !length()) return
		const loop = def()?.loop
		on.play(name, 1, 0, loop && { from: loop.from * length(), to: loop.to * length() })
		setPlaying(true)
		stopFollowing?.()
		stopFollowing = on.onFrame(
			() => {
				const at = on.timeOf(name)
				if (at !== undefined) setPlayhead(r(at))
			},
			{ hold: false }
		)
	}
	/** A clip picked: as the stage has it, with the edits made here, held at its start */
	const pick = (name: string) => {
		pause()
		if (layering()) {
			stage()?.actor()?.release()
			setLayering(false)
		}
		setClipName(name)
		setKeyed(edits()[name] ?? stage()?.clipOf(name))
		setSelection({ items: [], markers: [] })
		setPlayhead(0)
		setZoom(undefined)
		scrub(0)
	}
	/** A clip as it is now: kept as an edit, set on the stage, held where the playhead is when it is the one picked */
	const put = (name: string, next: KeyedClip) => {
		if (!originals.has(name)) originals.set(name, stage()?.clipOf(name))
		setEdits({ ...edits(), [name]: next })
		stage()?.setClip(next)
		if (clip() === name) {
			setKeyed(next)
			scrub(playhead())
		}
	}
	/** The clip picked changed, as a step of the history: from `before` (as it is now, unless a drag showed it moved) to `next` */
	const change = (next: KeyedClip, what = 'Change the keys', before = keyed()) => {
		const name = clip()
		if (!name || !before) return
		step({ name: `${what} of ${name}`, do: () => put(name, next), undo: () => put(name, before) })
	}
	/** What the model says of the clip picked (`ClipDef`), changed as a step of the history (written by Write the look) */
	const patchDef = (next: ClipDef | undefined, what = 'Change what the look says') => {
		const name = clip()
		if (!name) return
		const before = def()
		step({
			name: `${what} of ${name}`,
			do: () => subject.patch(withClipDef(subject.model(), name, next)),
			undo: () => subject.patch(withClipDef(subject.model(), name, before))
		})
	}
	/** The stage shown again (the model made anew): the edits put back on it, the gizmo on its bone */
	const shown = () => {
		const on = stage()
		if (!on) return
		for (const [name, each] of Object.entries(edits())) {
			// (edits restored from before the stage was made: the stage's own is what a revert goes back to)
			if (!originals.has(name)) originals.set(name, added().includes(name) ? undefined : on.clipOf(name))
			on.setClip(each)
		}
		if (clip() && !keyed()) setKeyed(on.clipOf(clip()!))
		if (posing() && keyed()) on.poseBone(subject.bone(), how())
		if (clip()) scrub(playhead())
	}

	// ---- shown: the stage heard of poses, the bone's gizmo

	/**
	 * A key of a bone's turn or place at a time: where the clip did not key that yet, a key at its start first, as the
	 * file rests the bone, so the bone goes from there to this rather than holding this from the start
	 */
	const keyed1 = (clip: KeyedClip, bone: string, path: 'rotation' | 'translation', at: number, value: readonly number[]): KeyedClip => {
		let next = clip
		const has = clip.tracks.some((track) => track.bone === bone && track.path === path)
		const rest = stage()?.restOf?.(bone)?.[path]
		if (!has && at > 1e-4 && rest) next = setKey(next, bone, path, 0, rest)
		return setKey(next, bone, path, at, value)
	}
	const posed = (bone: string, pose: BonePose) => {
		const now = keyed()
		if (!now || !posing()) return
		const at = r(playhead())
		const next = how() === 'move' ? keyed1(now, bone, 'translation', at, pose.translation) : keyed1(now, bone, 'rotation', at, pose.rotation)
		change(next, `${how() === 'move' ? 'Move' : 'Turn'} ${bone} at ${formatTime(at, 60)}`)
	}
	// (what each effect reads is read before it may stop: the stage comes after the model is made, and an effect that
	// read nothing on its first run never runs again)
	createEffect(() => {
		const shown = open()
		const on = stage()
		stopHearing?.()
		stopHearing = undefined
		if (!shown || !on) return
		stopHearing = on.onPosed(posed)
		if (!clip() && clipNames()[0]) pick(clipNames()[0])
	})
	// the gizmo is on the bone picked while a clip is there to key, and goes as the panel is put away or the gizmo is (P)
	createEffect(() => {
		const wanted = open() && posing() && keyed() ? subject.bone() : undefined
		const way = how()
		const on = stage()
		if (!on) return
		on.poseBone(wanted, way)
	})
	onCleanup(() => {
		stopFollowing?.()
		stopHearing?.()
	})

	// ---- the timeline's edits

	/** The clip with a drag's keys moved (or copied) from where they were grabbed */
	const dragged = (from: KeyedClip, { all, bones }: SelectedTimes, dt: number, copy: boolean) => {
		const by = copy ? copyKeys : moveKeys
		let out = all.length ? by(from, all, dt) : from
		for (const [bone, times] of Object.entries(bones)) out = by(out, times, dt, bone)
		return out
	}
	/** The marks with a drag's moved, as shares of the clip */
	const draggedMarks = (from: ClipDef | undefined, dt: number): ClipDef['marks'] => {
		const total = length()
		if (!from?.marks || !total) return from?.marks
		return from.marks.map((mark, index) =>
			selection().markers.includes(index) ? { ...mark, at: Math.min(Math.max(mark.at + dt / total, 0), 1) } : mark
		)
	}
	/** The selection again, on the keys moved: a move puts a key at another place among its lane's */
	const reselect = (next: KeyedClip, { all, bones }: SelectedTimes, dt: number) => {
		const items: TimelineSelection['items'] = []
		const where = (lane: string, times: number[], bone?: string) => {
			const after = keyTimesOf(next, bone)
			for (const at of times) {
				const index = after.findIndex((each) => Math.abs(each - Math.max(0, at + dt)) < 1e-5)
				if (index >= 0) items.push({ lane, index })
			}
		}
		where(ALL, all)
		for (const [bone, times] of Object.entries(bones)) where(`${BONE}${bone}`, times, bone)
		setSelection({ items, markers: selection().markers })
	}
	const edit = (asked: TimelineEdit): void => {
		const now = keyed()
		switch (asked.kind) {
			case 'select': {
				if (asked.selection === 'all') {
					const items = lanes().flatMap((lane) => lane.items.map((_, index) => ({ lane: lane.id, index })))
					setSelection({ items, markers: (def()?.marks ?? []).map((_, index) => index) })
				} else setSelection(asked.selection)
				return
			}
			case 'seek':
				return seek(asked.at)
			case 'move': {
				if (!now) return
				if (asked.phase === 'start') {
					grabbed = { clip: now, def: def(), times: selectedTimes(now) }
					return
				}
				const from = grabbed ?? { clip: now, def: def(), times: selectedTimes(now) }
				if (asked.phase === 'cancel') {
					if (grabbed) {
						setKeyed(grabbed.clip)
						stage()?.setClip(grabbed.clip)
					}
					setLiveMarks(undefined)
					grabbed = undefined
					return scrub(playhead())
				}
				const moved = asked.selection.items.length ? dragged(from.clip, from.times, asked.dt, asked.copy) : from.clip
				if (asked.phase === 'live') {
					if (asked.selection.items.length) {
						setKeyed(moved)
						stage()?.setClip(moved)
						scrub(playhead())
					}
					if (asked.selection.markers.length) setLiveMarks(draggedMarks(from.def, asked.dt))
					return
				}
				// done
				setLiveMarks(undefined)
				grabbed = undefined
				if (asked.selection.items.length) {
					change(moved, asked.copy ? 'Copy keys' : 'Move keys', from.clip)
					reselect(moved, from.times, asked.dt)
				}
				if (asked.selection.markers.length) patchDef({ ...from.def, marks: draggedMarks(from.def, asked.dt) }, 'Move a mark')
				return
			}
			case 'add': {
				// a key at the time, holding the pose there: of every bone on the clip's lane, of the one on its own
				if (!now) return
				const bone = asked.lane.startsWith(BONE) ? asked.lane.slice(BONE.length) : undefined
				let next = now
				for (const track of now.tracks) {
					if (bone !== undefined && track.bone !== bone) continue
					const value = sampleTrack(track, asked.at)
					if (value) next = setKey(next, track.bone, track.path, r(asked.at), value)
				}
				change(next, 'Add a key')
				return seek(asked.at)
			}
			case 'remove':
				return removeSelected()
			case 'zoom':
				return void setZoom(pps() * asked.by)
			case 'fit':
				return void setZoom(undefined)
			case 'split':
			case 'trim':
				return
		}
	}
	/** The keys selected taken away, and the marks selected: one step */
	const removeSelected = (): void => {
		const name = clip()
		const now = keyed()
		const { all, bones } = selectedTimes()
		const keysGo = !!now && (all.length > 0 || Object.keys(bones).length > 0)
		const marks = selection().markers
		if (!name || (!keysGo && !marks.length)) return void setSelection({ items: [], markers: [] })
		let next = now
		if (keysGo && now) {
			next = all.length ? removeKeys(now, all) : now
			for (const [bone, times] of Object.entries(bones)) next = removeKeys(next, times, bone)
		}
		const was = def()
		let after = was
		if (marks.length) {
			const left = (was?.marks ?? []).filter((_, index) => !marks.includes(index))
			const made: ClipDef = { ...was }
			if (left.length) made.marks = left
			else delete made.marks
			after = Object.keys(made).length ? made : undefined
		}
		step({
			name: `Remove ${keysGo ? 'keys' : 'marks'} of ${name}`,
			do: () => {
				if (keysGo && next) put(name, next)
				if (marks.length) subject.patch(withClipDef(subject.model(), name, after))
			},
			undo: () => {
				if (keysGo && now) put(name, now)
				if (marks.length) subject.patch(withClipDef(subject.model(), name, was))
			}
		})
		setSelection({ items: [], markers: [] })
	}
	/** How the keys of the bones selected go between: every bone's where the clip's lane is selected or nothing is */
	const ease = (kind: ClipEase) => {
		const now = keyed()
		if (!now) return
		const bones = selectedBones()
		change(easeTracks(now, bones?.length ? bones : undefined, kind), `Ease the keys`)
	}

	// ---- the loop, trimming, retiming, a clip of the pose, the marks, the blends

	const setLoop = (edge: 'from' | 'to') => {
		const total = length()
		if (!total) return
		const share = Math.min(Math.max(playhead() / total, 0), 1)
		const was = def()?.loop ?? { from: 0, to: 1 }
		const loop = { ...was, [edge]: share }
		if (loop.to <= loop.from) return subject.say(edge === 'from' ? 'The in point goes before the out point' : 'The out point goes after the in point')
		patchDef({ ...def(), loop }, 'Set the loop')
	}
	const clearLoop = () => {
		const { loop: _loop, ...rest } = def() ?? {}
		patchDef(Object.keys(rest).length ? rest : undefined, 'Clear the loop')
	}
	/** The clip cut to its in and out: what is outside goes, the marks and the loop with it. One step */
	const trim = () => {
		const name = clip()
		const now = keyed()
		const was = def()
		const loop = was?.loop
		const total = length()
		if (!name || !now || !loop || !total) return subject.say('Set the in and out points first: the clip is cut to them')
		const from = loop.from * total
		const to = loop.to * total
		const trimmedDef = trimClipDef(was, total, from, to)
		const trimmed = trimClip(now, from, to)
		step({
			name: `Trim ${name}`,
			do: () => {
				subject.patch(withClipDef(subject.model(), name, trimmedDef))
				put(name, trimmed)
				seek(0)
			},
			undo: () => {
				subject.patch(withClipDef(subject.model(), name, was))
				put(name, now)
			}
		})
	}
	const retime = (seconds: number) => {
		const now = keyed()
		if (!now || !(seconds > 0)) return
		change(retimeClip(now, seconds), `Make ${seconds} s`)
		seek(Math.min(playhead(), seconds))
	}
	/** A clip made here put on offer with the model's and picked; and taken away again (an undo, a revert) */
	const addClip = (made: KeyedClip) => {
		stage()?.setClip(made)
		setAdded([...added().filter((each) => each !== made.name), made.name])
		setEdits({ ...edits(), [made.name]: made })
		originals.set(made.name, undefined)
		pick(made.name)
	}
	const dropClip = (name: string) => {
		const { [name]: _gone, ...rest } = edits()
		setEdits(rest)
		originals.delete(name)
		setAdded(added().filter((each) => each !== name))
		if (clip() === name) {
			setKeyed(undefined)
			setClipName(undefined)
			setSelection({ items: [], markers: [] })
		}
	}
	/** A clip of the pose on the stage now, under a name not taken; nothing, said, where it cannot be made */
	const madeOfPose = (name: string, seconds: number): KeyedClip | undefined => {
		const on = stage()
		const trimmed = name.trim()
		if (!on || !trimmed) return undefined
		if (clipNames().includes(trimmed)) return void subject.say(`The model has a clip called ${trimmed}: another name`)
		const made = clipFromPose(trimmed, on.poseOf(), seconds)
		if (!made.tracks.length) return void subject.say('No skeleton to pose: the file has no bones')
		return made
	}
	/**
	 * **New**: a clip of one key, the pose on the stage now at 0, eased, picked with the playhead at its start. It grows
	 * to its last key as bones are posed later in it: the first thing a hand does in the panel
	 */
	const newClip = (name: string) => {
		const made = madeOfPose(name, 0)
		if (!made) return
		const eased = easeTracks(made, undefined, 'smooth')
		step({ name: `New animation ${made.name}`, do: () => addClip(eased), undo: () => dropClip(made.name) })
	}
	/** A clip of the pose on the stage now, held for a second, under this name: on offer with the model's clips, picked */
	const newFromPose = (name: string) => {
		const made = madeOfPose(name, 1)
		if (!made) return
		step({ name: `New clip ${made.name} of the pose`, do: () => addClip(made), undo: () => dropClip(made.name) })
	}
	/**
	 * A mark at the playhead. `hit` is the clip's one blow: a second moves it. Any other may come again (a walk's two
	 * footsteps), but not twice at one time. Selected on the ruler once made
	 */
	const markHere = (name = markName()) => {
		const total = length()
		const word = name.trim()
		if (!word) return
		if (!total) return subject.say('The clip has no length yet: pose a bone later on the timeline first, then mark it')
		const share = Math.min(Math.max(r(playhead() / total), 0), 1)
		const was = def()
		const kept = (was?.marks ?? []).filter((mark) => !(mark.name === word && (word === 'hit' || Math.abs(mark.at - share) < 1e-4)))
		const marks = [...kept, { name: word, at: share }].sort((a, b) => a.at - b.at)
		patchDef({ ...was, marks }, `Mark ${word}`)
		setSelection({ items: [], markers: [marks.findIndex((mark) => mark.name === word && mark.at === share)] })
	}
	/** The marks with one changed (or gone, with `undefined`), sorted by time: one step */
	const changeMark = (index: number, next: { name?: string; at?: number } | undefined, what: string) => {
		const was = def()
		const marks = was?.marks
		if (!marks?.[index]) return
		const changed = next && { name: next.name?.trim() || marks[index].name, at: Math.min(Math.max(next.at ?? marks[index].at, 0), 1) }
		const left = marks
			.map((mark, i) => (i !== index ? mark : changed))
			.filter((mark): mark is { name: string; at: number } => !!mark)
			.sort((a, b) => a.at - b.at)
		const made: ClipDef = { ...was }
		if (left.length) made.marks = left
		else delete made.marks
		patchDef(Object.keys(made).length ? made : undefined, what)
		// the mark changed stays selected where it went; one taken away leaves nothing selected
		setSelection({ items: selection().items, markers: changed ? [left.indexOf(changed)] : [] })
	}
	const renameMark = (index: number, name: string) => {
		if (!name.trim()) return
		changeMark(index, { name }, 'Rename a mark')
	}
	/** A mark put at a time of the clip, in seconds */
	const moveMark = (index: number, seconds: number) => {
		const total = length()
		if (total) changeMark(index, { at: r(seconds / total) }, 'Move a mark')
	}
	const removeMark = (index: number) => changeMark(index, undefined, 'Remove a mark')

	// ---- a bone by numbers, put back, the whole pose keyed, a pose copied and pasted, from key to key

	/** A bone's turn and place at the playhead: as the clip has it, else as the stage holds it, else as the file rests */
	const poseAt = (bone: string): BonePose | undefined => {
		const now = keyed()
		const at = playhead()
		const of = (path: 'rotation' | 'translation') => {
			const track = now?.tracks.find((each) => each.bone === bone && each.path === path)
			return track ? sampleTrack(track, at) : undefined
		}
		const held = stage()?.boneOf?.(bone)
		const rest = stage()?.restOf?.(bone)
		const rotation = of('rotation') ?? held?.rotation ?? rest?.rotation
		const translation = of('translation') ?? held?.translation ?? rest?.translation
		return rotation && translation ? { rotation, translation } : undefined
	}
	/** Keys a bone's turn, place or both at the playhead: one step */
	const keyBone = (bone: string, pose: Partial<BonePose>, what = `Pose ${bone}`) => {
		const now = keyed()
		if (!now) return subject.say('Press New, or pick a clip, to key a bone')
		const at = r(playhead())
		let next = now
		if (pose.rotation) next = keyed1(next, bone, 'rotation', at, pose.rotation)
		if (pose.translation) next = keyed1(next, bone, 'translation', at, pose.translation)
		change(next, `${what} at ${formatTime(at, 60)}`)
	}
	/** The bone keyed back to how the file rests it, at the playhead */
	const resetBone = (bone: string) => {
		const rest = stage()?.restOf?.(bone)
		if (!rest) return
		const now = keyed()
		const moves = !!now?.tracks.some((track) => track.bone === bone && track.path === 'translation')
		keyBone(bone, { rotation: rest.rotation, ...(moves && { translation: rest.translation }) }, `Put ${bone} back`)
	}
	/** Keys a pose (every bone of it) at the playhead: a bone's place only where the clip moves that bone already */
	const keyPoseOf = (pose: ClipPose, what: string) => {
		const now = keyed()
		if (!now) return subject.say('Press New, or pick a clip, to key a pose')
		const at = r(playhead())
		let next = now
		for (const [bone, each] of Object.entries(pose)) {
			next = keyed1(next, bone, 'rotation', at, each.rotation)
			if (now.tracks.some((track) => track.bone === bone && track.path === 'translation'))
				next = setKey(next, bone, 'translation', at, each.translation)
		}
		change(next, `${what} at ${formatTime(at, 60)}`)
	}
	/** Every bone keyed as it stands now, at the playhead */
	const keyPose = () => {
		const on = stage()
		if (on) keyPoseOf(on.poseOf(), 'Key the whole pose')
	}
	const [copied, setCopied] = createSignal<{ bone?: string; pose: ClipPose }>()
	/** The pose at the playhead copied: of one bone, or of every bone */
	const copyPose = (bone?: string) => {
		if (bone) {
			const pose = poseAt(bone)
			if (!pose) return
			setCopied({ bone, pose: { [bone]: pose } })
			return subject.say(`${bone}’s pose copied: move the playhead and paste it`)
		}
		const on = stage()
		if (!on) return
		setCopied({ pose: on.poseOf() })
		subject.say('The whole pose copied: move the playhead and paste it')
	}
	/** What was copied keyed at the playhead */
	const pastePose = () => {
		const was = copied()
		if (!was) return subject.say('Copy a pose first')
		if (was.bone) keyBone(was.bone, was.pose[was.bone], `Paste ${was.bone}’s pose`)
		else keyPoseOf(was.pose, 'Paste the pose')
	}
	/** The times keys are at: of the bone picked, or of every bone */
	const keyTimes = () => {
		const now = keyed()
		return now ? keyTimesOf(now, subject.bone() && now.tracks.some((track) => track.bone === subject.bone()) ? subject.bone() : undefined) : []
	}
	/** The playhead to the key before it, or the one after: of the bone picked, or of every bone */
	const seekKey = (way: -1 | 1) => {
		const at = playhead()
		const times = keyTimes()
		const found = way > 0 ? times.find((each) => each > at + 1e-4) : [...times].reverse().find((each) => each < at - 1e-4)
		if (found !== undefined) seek(found)
	}
	/** The key at the playhead (half a frame either side) taken away: of the bone picked, or of every bone */
	const removeKeyHere = (bone?: string) => {
		const now = keyed()
		if (!now) return
		const at = playhead()
		const here = keyTimesOf(now, bone).filter((each) => Math.abs(each - at) < 1 / 120)
		if (!here.length) return subject.say(bone ? `${bone} has no key here` : 'No key here')
		change(removeKeys(now, here, bone), bone ? `Remove ${bone}’s key` : 'Remove the keys here')
	}
	/** Whether the bone has a key at the playhead */
	const keyedHere = (bone?: string) => {
		const now = keyed()
		const at = playhead()
		return !!now && hasTimeNear(keyTimesOf(now, bone), at, 1 / 120)
	}
	// ---- the mask: the part of the body the clip plays on, and a preview of it layered over the walk

	const mask = (): ClipMask | undefined => def()?.mask
	/** The clip plays on a part of the body from now on (`ClipDef.mask`), or the whole of it with `undefined`: a step */
	const setMask = (next: ClipMask | undefined) => {
		const { mask: _was, ...rest } = def() ?? {}
		const made: ClipDef | undefined = next ? { ...rest, mask: next } : Object.keys(rest).length ? rest : undefined
		patchDef(made, next ? 'Set the part of the body' : 'Play on the whole body')
	}
	/** A bone added to the bones the clip plays on: the list begun with it where the mask was a part or none */
	const addMaskBone = (name: string) => {
		const was = mask()
		const bones = Array.isArray(was) ? was : []
		if (bones.includes(name)) return
		setMask([...bones, name])
	}
	/** Whether the clip is being previewed layered over the walk (`previewMask`) */
	const [layering, setLayering] = createSignal(false)
	/**
	 * The clip played over the walk on the part of the body it says, as a game plays it (`Animator.playClip` with the mask),
	 * the legs walking on under it; pressed again, or another clip picked, it stops. With no mask it is played whole, over nothing
	 */
	const previewMask = () => {
		const name = clip()
		const on = stage()
		const actor = on?.actor()
		if (layering()) {
			actor?.release()
			setLayering(false)
			scrub(playhead())
			return
		}
		if (!name || !on || !actor) return
		pause()
		const model = subject.model()
		// the walk at the speed it was made for, so the stride is as made; the idle where the model has no walk
		actor.keep('walk', (model.stride ?? 5.5) * model.scale)
		if (!actor.playClip(name, { loop: true, mask: mask() ?? null })) return subject.say(`${name} is not a clip the stage can play`)
		setLayering(true)
		on.invalidate()
	}

	const blends = () => subject.model().blends ?? []
	const setBlends = (next: ModelDef['blends']) => {
		const before = subject.model().blends
		const apply = (value: ModelDef['blends']) => {
			const model = { ...subject.model(), blends: value?.length ? value : undefined }
			if (!model.blends) delete model.blends
			subject.patch(model)
		}
		step({ name: 'Change the blends', do: () => apply(next), undo: () => apply(before) })
	}

	// ---- written, or let go of

	const mine = async (work: () => Promise<void>) => {
		setWorking(true)
		setProblem('')
		try {
			await work()
		} catch (error) {
			setProblem(error instanceof Error ? error.message : String(error))
		} finally {
			setWorking(false)
		}
	}
	/** The clips edited written to the model's file of clips, beside it; the look names the file as Write the look writes it */
	const write = () =>
		mine(async () => {
			const clips = Object.values(edits())
			if (!clips.length) throw new Error('Nothing is changed: the clips are as the files have them')
			pause()
			const model = await readModel(new Uint8Array(await editor.modelBytes(subject.src)))
			const file = subject.clipsFile()
			const existing = file ? new Uint8Array(await editor.modelBytes(file)) : undefined
			const { data, kept } = await writeClipsFile(model, { existing, clips })
			const written = await editor.writeClips(subject.src, data)
			await stage()?.setClips(subject.src, written)
			subject.setClipsFile(written)
			setEdits({})
			originals.clear()
			setAdded([])
			await subject.show()
			if (clip()) setKeyed(stage()?.clipOf(clip()!))
			scrub(playhead())
			subject.say(
				`${clips.length} ${clips.length === 1 ? 'clip' : 'clips'} in ${written}${kept.length ? `, with the ${kept.length} it had` : ''}. Write the look keeps the look naming it, with the marks`
			)
		})
	/** The clip's edits let go of: as the stage had it (a clip made here goes). A step: Ctrl+Z brings the edits back */
	const revert = () => {
		const name = clip()
		if (!name || !(name in edits())) return
		const before = edits()[name]
		const original = originals.get(name)
		step({
			name: `Revert ${name}`,
			do: () => {
				if (original) {
					const { [name]: _gone, ...rest } = edits()
					setEdits(rest)
					originals.delete(name)
					stage()?.setClip(original)
					if (clip() === name) setKeyed(original)
				} else dropClip(name)
				setSelection({ items: [], markers: [] })
				scrub(playhead())
			},
			undo: () => {
				if (original) put(name, before)
				else addClip(before)
			}
		})
	}
	/**
	 * The edits kept from before (the panel made anew, floated or docked): held again, put on the stage as it shows the
	 * model (`shown`), the clips made of a pose among them (`added`)
	 */
	const restore = (saved: { edits: Record<string, KeyedClip>; added: string[] }) => {
		setEdits({ ...saved.edits })
		setAdded([...saved.added])
		originals.clear()
	}
	/** Another model on the stage: every edit of the one before let go of, nothing picked (the stage is made anew for it) */
	const forget = () => {
		pause()
		setLayering(false)
		setEdits({})
		originals.clear()
		setAdded([])
		setKeyed(undefined)
		setClipName(undefined)
		setSelection({ items: [], markers: [] })
		setLiveMarks(undefined)
		setPlayhead(0)
		setZoom(undefined)
		setPosing(true)
	}

	return {
		open,
		/** Shown (the panel in front), or put away: its gizmo and what it hears go with it */
		setOpen: (on: boolean) => {
			if (!on) pause()
			setOpen(on)
		},
		clip,
		clipNames,
		keyed,
		dirty,
		edits,
		/** The clips made here, of a pose, not yet written */
		added,
		length,
		span,
		pps,
		setZoom,
		view,
		setView,
		lanes,
		markers,
		inOut,
		selection,
		setSelection,
		playhead,
		playing,
		posing,
		setPosing,
		how,
		setHow,
		markName,
		setMarkName,
		working,
		problem,
		def,
		blends,
		setBlends,
		mask,
		setMask,
		addMaskBone,
		layering,
		previewMask,
		/** The bone picked on the stage or by name, for the mask's bones */
		pickedBone: () => subject.bone(),
		isSelected: (lane: string, index: number) => isSelected(selection(), { lane, index }),
		pick,
		seek,
		play,
		pause,
		edit,
		removeSelected,
		ease,
		setLoop,
		clearLoop,
		trim,
		retime,
		newClip,
		newFromPose,
		markHere,
		renameMark,
		moveMark,
		removeMark,
		poseAt,
		keyBone,
		resetBone,
		keyPose,
		copied,
		copyPose,
		pastePose,
		seekKey,
		removeKeyHere,
		keyedHere,
		posed,
		shown,
		write,
		revert,
		restore,
		forget
	}
}

/**
 * The model of the keys of a model's clips (`createKeyframes`)
 *
 * @internal
 */
export type KeyframesModel = ReturnType<typeof createKeyframes>
