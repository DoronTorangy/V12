/**
 * Skeletons and their clips on the CPU, with no Babylon: what its `Skeleton`, `AnimationGroup` and their runtime
 * did for the client's units, kept to what the client relies on, on typed arrays with nothing made per frame.
 *
 * A **rig** is a file's nodes that move a skin (its joints and what they hang from), parents first, with the pose
 * they rest in and each joint's inverse bind. A **clip** is the tracks of an animation of a file: for a node, the
 * keys of its place, its turn or its size; shared by every unit of the rig. Both are in the file's own right-handed
 * space, matrices by columns; a model stands in the left-handed world mirrored across x (as Babylon's loader stands
 * a file: `scenery/gltf.ts`), and the mirror is in the rig's `base` and its inverse binds, so a pose's matrices take
 * a mirrored vertex to where the mirrored model has it.
 *
 * A **skeleton** is one unit's: its pose (each node's place, turn and size, kept from frame to frame as Babylon's
 * nodes kept theirs) and the **players** of the clips it plays. A player is the client's `AnimationGroup` as its
 * `Animator` uses one:
 * - `start(loop, speedRatio, from, to)` over a range of frames (backwards where `from` is past `to`), `stop`,
 *   `pause`, `restart`, `goToFrame`, `speedRatio`, `isStarted`, `isPlaying`, `masterFrame`;
 * - **blending** (`enableBlending`, `blendingSpeed`): a player started keeps the pose it found (each node as it was
 *   when the player first wrote it: the frozen pose, not a clip still playing) and writes between it and its clip's
 *   by a factor that starts at 0 and grows by `blendingSpeed` every frame it writes, until it is past 1: Babylon's
 *   `RuntimeAnimation`, turns by `Quaternion.Slerp`, places and sizes straight;
 * - a **mask** (`mask`: which nodes it writes) and its `playOrder`: players write in that order, those started
 *   first first, so a clip on the upper body written after the loop has the last word on its bones;
 * - a clip played once holds its last frame and is no longer started; a loop wraps within its range.
 *
 * What differs from Babylon, knowingly: a player's frame goes on by each frame's time at the speed it has then
 * (Babylon works its frame out from all the time since it started times the speed now, so a walk whose speed
 * changes jumps in its stride); weights and additive clips, which the client never uses, are not here.
 */
import type { MaskBone } from '#client/client/clipMask'

/**
 * Floats of a node's pose: its place (3), its turn (4: x, y, z, w), its size (3)
 *
 * @beta
 */
export const POSE_FLOATS = 10
/**
 * Frames a second a file's keys are counted in (Babylon's loader's)
 *
 * @beta
 */
export const CLIP_FPS = 60

/**
 * A file's nodes that move a skin, parents first: their pose at rest and each joint's inverse bind
 *
 * @beta
 */
export interface Rig {
	/** The nodes, parents before their children */
	names: string[]
	/** Each node's parent among them, -1 for one at the top */
	parents: Int16Array
	/** Each node's pose at rest */
	rest: Float32Array
	/** The node each joint of the skin is */
	joints: Int16Array
	/** Each joint's inverse bind, by columns, the mirror in it (a mirrored vertex into the joint's own space) */
	inverseBind: Float32Array
	/** What the nodes at the top stand under: the mirror into the left-handed world */
	base: Float32Array
	/** The nodes with nothing in them that hang from these and move no skin (an empty where smoke comes from), by name: what each hangs from, and its place under that, by columns */
	empties?: ReadonlyMap<string, { node: number; place: number[] }>
}

/**
 * A track of a node's place (`Track.path`)
 *
 * @beta
 */
export const TRANSLATION = 0
/**
 * A track of a node's turn (`Track.path`)
 *
 * @beta
 */
export const ROTATION = 1
export const SCALE = 2
/** Where a path's floats are in a node's pose, and how many */
const PATH_AT = [0, 3, 7]
const PATH_SIZE = [3, 4, 3]

/**
 * Keys gone between straight (`Track.mode`): turns by slerp
 *
 * @beta
 */
export const LINEAR = 0
/**
 * Each key held until the next (`Track.mode`)
 *
 * @beta
 */
export const STEP = 1
/**
 * Keys on a cubic spline of the file's, a way in and a way out at each (`Track.mode`)
 *
 * @beta
 */
export const CUBIC = 2

/**
 * The keys of a clip for one node's place, turn or size
 *
 * @beta
 */
export interface Track {
	/** The node it moves, in the rig's nodes */
	node: number
	/** What of the node it keys: `TRANSLATION`, `ROTATION` or `SCALE` */
	path: number
	/** Which of the clip's `timelines` its keys are at */
	timeline: number
	/** The values at its keys (three times as many for a cubic spline: the way in, the value, the way out) */
	values: Float32Array
	/** How it goes between its keys: `LINEAR`, `STEP` or `CUBIC` */
	mode: number
	/** One value all along */
	constant: boolean
}

/**
 * The tracks of an animation of a file, shared by every unit of the rig
 *
 * @beta
 */
export interface Clip {
	/** Its name in the file */
	name: string
	/** The frames it spans, at `CLIP_FPS` */
	from: number
	/** The frame it ends at */
	to: number
	/** The keys' frames, each list once however many tracks are keyed at it */
	timelines: Float32Array[]
	/** Its tracks, a node's place, turn or size each */
	tracks: Track[]
}

/** Seconds a clip takes at normal speed */
export const clipSeconds = (clip: Clip): number => (clip.to - clip.from) / CLIP_FPS

/** Babylon's `Quaternion.Slerp`, from `a` at `ao` to `b` at `bo`, into `out` at `oo` */
export function slerpInto(a: ArrayLike<number>, ao: number, b: ArrayLike<number>, bo: number, amount: number, out: Float32Array, oo: number): void {
	let dot = a[ao] * b[bo] + a[ao + 1] * b[bo + 1] + a[ao + 2] * b[bo + 2] + a[ao + 3] * b[bo + 3]
	let flip = false
	if (dot < 0) {
		flip = true
		dot = -dot
	}
	let left: number
	let right: number
	if (dot > 0.999999) {
		left = 1 - amount
		right = flip ? -amount : amount
	} else {
		const angle = Math.acos(dot)
		const over = 1 / Math.sin(angle)
		left = Math.sin((1 - amount) * angle) * over
		right = flip ? -Math.sin(amount * angle) * over : Math.sin(amount * angle) * over
	}
	const x = left * a[ao] + right * b[bo]
	const y = left * a[ao + 1] + right * b[bo + 1]
	const z = left * a[ao + 2] + right * b[bo + 2]
	const w = left * a[ao + 3] + right * b[bo + 3]
	out[oo] = x
	out[oo + 1] = y
	out[oo + 2] = z
	out[oo + 3] = w
}

/** Where each timeline of the clip being sampled is at: the key before, and how far to the next */
let keyAt = new Int32Array(16)
let keyShare = new Float32Array(16)
const VALUE = new Float32Array(4)

/** The key of a timeline at or before a frame, and the share of the way to the next (0 at and past the last) */
function seek(keys: Float32Array, frame: number, timeline: number): void {
	const last = keys.length - 1
	if (last <= 0 || frame <= keys[0]) {
		keyAt[timeline] = 0
		keyShare[timeline] = 0
		return
	}
	if (frame >= keys[last]) {
		keyAt[timeline] = last
		keyShare[timeline] = 0
		return
	}
	let low = 0
	let high = last
	while (high - low > 1) {
		const middle = (low + high) >> 1
		if (keys[middle] <= frame) low = middle
		else high = middle
	}
	keyAt[timeline] = low
	keyShare[timeline] = (frame - keys[low]) / (keys[high] - keys[low])
}

/** A track's value at the frame its timeline was sought at, into `VALUE` */
function valueOf(track: Track, timelines: Float32Array[]): void {
	const size = PATH_SIZE[track.path]
	const { values } = track
	if (track.constant) {
		const at = track.mode === CUBIC ? size : 0
		for (let k = 0; k < size; k++) VALUE[k] = values[at + k]
		return
	}
	const key = keyAt[track.timeline]
	const share = keyShare[track.timeline]
	if (track.mode === CUBIC) {
		// a cubic spline of the file's (the way out of a key and the way into the next, by the time between them)
		const stride = size * 3
		const a = key * stride + size
		if (share === 0) {
			for (let k = 0; k < size; k++) VALUE[k] = values[a + k]
		} else {
			const keys = timelines[track.timeline]
			const span = (keys[key + 1] - keys[key]) / CLIP_FPS
			const b = a + stride
			const t2 = share * share
			const t3 = t2 * share
			for (let k = 0; k < size; k++)
				VALUE[k] =
					(2 * t3 - 3 * t2 + 1) * values[a + k] +
					(t3 - 2 * t2 + share) * span * values[a + size + k] +
					(-2 * t3 + 3 * t2) * values[b + k] +
					(t3 - t2) * span * values[b - size + k]
		}
		if (track.path === ROTATION) {
			const length = Math.hypot(VALUE[0], VALUE[1], VALUE[2], VALUE[3]) || 1
			for (let k = 0; k < 4; k++) VALUE[k] /= length
		}
		return
	}
	const a = key * size
	if (share === 0 || track.mode === STEP) {
		for (let k = 0; k < size; k++) VALUE[k] = values[a + k]
	} else if (track.path === ROTATION) slerpInto(values, a, values, a + 4, share, VALUE, 0)
	else for (let k = 0; k < size; k++) VALUE[k] = values[a + k] + (values[a + size + k] - values[a + k]) * share
}

/**
 * A clip's pose at a frame written into a pose: every track's node, or those a mask keeps. With `from` (a pose kept)
 * each value is between that pose's and the clip's by `factor`
 */
export function sampleInto(clip: Clip, frame: number, pose: Float32Array, mask: Uint8Array | null, from?: Float32Array, factor = 1): void {
	const { timelines, tracks } = clip
	if (keyAt.length < timelines.length) {
		keyAt = new Int32Array(timelines.length)
		keyShare = new Float32Array(timelines.length)
	}
	for (let t = 0; t < timelines.length; t++) seek(timelines[t], frame, t)
	for (let i = 0; i < tracks.length; i++) {
		const track = tracks[i]
		if (mask && !mask[track.node]) continue
		valueOf(track, timelines)
		const at = track.node * POSE_FLOATS + PATH_AT[track.path]
		if (!from) {
			pose[at] = VALUE[0]
			pose[at + 1] = VALUE[1]
			pose[at + 2] = VALUE[2]
			if (track.path === ROTATION) pose[at + 3] = VALUE[3]
		} else if (track.path === ROTATION) slerpInto(from, at, VALUE, 0, factor, pose, at)
		else {
			pose[at] = from[at] + (VALUE[0] - from[at]) * factor
			pose[at + 1] = from[at + 1] + (VALUE[1] - from[at + 1]) * factor
			pose[at + 2] = from[at + 2] + (VALUE[2] - from[at + 2]) * factor
		}
	}
}

/** A clip as one skeleton plays it: the client's `AnimationGroup` */
export class ClipPlayer {
	speedRatio = 1
	loopAnimation = false
	isStarted = false
	isPlaying = false
	enableBlending = false
	/** How much of the way from the pose it found to its clip's it goes each frame it writes */
	blendingSpeed = 0.01
	/** The nodes it writes (1 each): all of them when null */
	mask: Uint8Array | null = null
	playOrder = 0
	/** The frame it is at */
	masterFrame: number
	private rangeFrom: number
	private rangeTo: number
	private factor = 0
	private readonly found: Float32Array
	private kept = false
	/** Started and not yet written once: its first frame takes no time (Babylon counts a clip's time from its first frame) */
	private fresh = false
	/** When it was started among its skeleton's players */
	order = 0

	constructor(
		readonly clip: Clip,
		private readonly skeleton: Skeleton
	) {
		this.masterFrame = this.rangeFrom = clip.from
		this.rangeTo = clip.to
		this.found = new Float32Array(skeleton.pose.length)
	}

	get name(): string {
		return this.clip.name
	}
	get from(): number {
		return this.clip.from
	}
	get to(): number {
		return this.clip.to
	}
	/** The frames it is being played from and to */
	get fromFrame(): number {
		return this.rangeFrom
	}
	get toFrame(): number {
		return this.rangeTo
	}
	/** Frames a second its frames are counted in */
	get fps(): number {
		return CLIP_FPS
	}

	/** Plays it from a frame to another (the clip's own where left out), over and over or once; backwards where `from` is past `to` */
	start(loop = false, speedRatio = 1, from = this.clip.from, to = this.clip.to): this {
		this.loopAnimation = loop
		this.speedRatio = speedRatio
		this.rangeFrom = from
		this.rangeTo = to
		this.masterFrame = from
		this.factor = 0
		this.kept = false
		this.fresh = true
		this.isStarted = true
		this.isPlaying = true
		this.skeleton.started(this)
		return this
	}

	stop(): this {
		this.isStarted = false
		this.isPlaying = false
		this.skeleton.stopped(this)
		return this
	}

	pause(): this {
		if (this.isStarted) this.isPlaying = false
		return this
	}

	restart(): this {
		if (this.isStarted) this.isPlaying = true
		return this
	}

	/** At a frame at once, written now (blended as it is being: the client turns blending off around it where it is not to be) */
	goToFrame(frame: number): this {
		if (!this.isStarted) return this
		this.masterFrame = frame
		this.skeleton.written(() => this.write())
		return this
	}

	/** A frame of it: on by `dt` seconds at its speed, and written. Called by its skeleton, in the players' order */
	animate(dt: number): boolean {
		if (!this.isStarted || !this.isPlaying) return false
		const { rangeFrom, rangeTo } = this
		if (this.fresh) this.fresh = false
		else {
			const backwards = rangeFrom > rangeTo
			const low = backwards ? rangeTo : rangeFrom
			const high = backwards ? rangeFrom : rangeTo
			let frame = this.masterFrame + (backwards ? -1 : 1) * dt * CLIP_FPS * this.speedRatio
			const span = high - low
			if (this.loopAnimation && span > 0) {
				if (frame >= high || frame < low) frame = low + ((((frame - low) % span) + span) % span)
			} else if (backwards ? frame <= low : frame >= high) {
				// played once: its last frame written, and it is over
				this.masterFrame = rangeTo
				this.write()
				this.isStarted = false
				this.isPlaying = false
				this.skeleton.stopped(this)
				return true
			}
			this.masterFrame = frame
		}
		this.write()
		return true
	}

	private write(): void {
		const { pose } = this.skeleton
		if (this.enableBlending && this.factor <= 1) {
			if (!this.kept) {
				this.found.set(pose)
				this.kept = true
			}
			sampleInto(this.clip, this.masterFrame, pose, this.mask, this.found, this.factor)
			this.factor += this.blendingSpeed
		} else sampleInto(this.clip, this.masterFrame, pose, this.mask)
		this.skeleton.changed = true
	}
}

const LOCAL = new Float32Array(16)
let worlds = new Float32Array(64 * 16)

/** A node's matrix by columns from its pose (place, turn, size) */
function localInto(pose: Float32Array, at: number, out: Float32Array): void {
	const x = pose[at + 3]
	const y = pose[at + 4]
	const z = pose[at + 5]
	const w = pose[at + 6]
	const sx = pose[at + 7]
	const sy = pose[at + 8]
	const sz = pose[at + 9]
	out[0] = (1 - 2 * (y * y + z * z)) * sx
	out[1] = 2 * (x * y + z * w) * sx
	out[2] = 2 * (x * z - y * w) * sx
	out[4] = 2 * (x * y - z * w) * sy
	out[5] = (1 - 2 * (x * x + z * z)) * sy
	out[6] = 2 * (y * z + x * w) * sy
	out[8] = 2 * (x * z + y * w) * sz
	out[9] = 2 * (y * z - x * w) * sz
	out[10] = (1 - 2 * (x * x + y * y)) * sz
	out[12] = pose[at]
	out[13] = pose[at + 1]
	out[14] = pose[at + 2]
}

/** `a` (at `ao`) times `b` (at `bo`) by columns, neither with perspective, into `out` at `oo`: `b` first, then `a` */
export function timesInto(a: Float32Array, ao: number, b: Float32Array, bo: number, out: Float32Array, oo: number): void {
	const a0 = a[ao]
	const a1 = a[ao + 1]
	const a2 = a[ao + 2]
	const a4 = a[ao + 4]
	const a5 = a[ao + 5]
	const a6 = a[ao + 6]
	const a8 = a[ao + 8]
	const a9 = a[ao + 9]
	const a10 = a[ao + 10]
	for (let column = 0; column < 4; column++) {
		const x = b[bo + column * 4]
		const y = b[bo + column * 4 + 1]
		const z = b[bo + column * 4 + 2]
		out[oo + column * 4] = a0 * x + a4 * y + a8 * z
		out[oo + column * 4 + 1] = a1 * x + a5 * y + a9 * z
		out[oo + column * 4 + 2] = a2 * x + a6 * y + a10 * z
		out[oo + column * 4 + 3] = 0
	}
	out[oo + 12] += a[ao + 12]
	out[oo + 13] += a[ao + 13]
	out[oo + 14] += a[ao + 14]
	out[oo + 15] = 1
}

/**
 * Every node's matrix in the model's space for a pose, into the shared `worlds` (16 floats a node): valid until the next call
 *
 * @beta
 */
export function posedWorlds(rig: Rig, pose: Float32Array): Float32Array {
	const count = rig.parents.length
	if (worlds.length < count * 16) worlds = new Float32Array(count * 16)
	LOCAL[3] = LOCAL[7] = LOCAL[11] = 0
	LOCAL[15] = 1
	for (let node = 0; node < count; node++) {
		localInto(pose, node * POSE_FLOATS, LOCAL)
		const parent = rig.parents[node]
		if (parent < 0) timesInto(rig.base, 0, LOCAL, 0, worlds, node * 16)
		else timesInto(worlds, parent * 16, LOCAL, 0, worlds, node * 16)
	}
	return worlds
}

/**
 * A pose's matrices for the skin, one a joint (16 floats, by columns: four texels of a row of the poses' texture),
 * into `out` from `at`: the joint's matrix in the model's space times its inverse bind
 */
export function paletteInto(rig: Rig, pose: Float32Array, out: Float32Array, at: number): void {
	const posed = posedWorlds(rig, pose)
	const { joints, inverseBind } = rig
	for (let joint = 0; joint < joints.length; joint++) timesInto(posed, joints[joint] * 16, inverseBind, joint * 16, out, at + joint * 16)
}

/**
 * One unit's skeleton: its pose, and the players of its clips
 *
 * @beta
 */
export class Skeleton {
	/** Each node's place, turn and size now (`POSE_FLOATS` a node), kept from frame to frame: the rig's rest at first */
	readonly pose: Float32Array
	/** The players started, in the order they write */
	private readonly playing: ClipPlayer[] = []
	private starts = 0
	/** Whether the pose was written since this was last set false: its matrices are to be worked out again */
	changed = true
	/** The nodes not drawn now (1 each, a node under one not drawn among them): none when null */
	private hidden: Uint8Array | null = null
	/** The pose as the clips left it this frame, while a game turns bones over it (`turning`): none when it turns none */
	private clipPose: Float32Array | null = null

	constructor(
		/** The rig it poses */
		readonly rig: Rig
	) {
		this.pose = rig.rest.slice()
	}

	/** A player of a clip on this skeleton */
	player(clip: Clip): ClipPlayer {
		return new ClipPlayer(clip, this)
	}

	/** @internal A player was started: it writes after those of its order and under started before it */
	started(player: ClipPlayer): void {
		this.stopped(player)
		player.order = this.starts++
		const { playing } = this
		let at = playing.length
		while (at > 0 && playing[at - 1].playOrder > player.playOrder) at--
		playing.splice(at, 0, player)
	}

	/** @internal A player was stopped: it writes no more */
	stopped(player: ClipPlayer): void {
		const at = this.playing.indexOf(player)
		if (at >= 0) this.playing.splice(at, 1)
	}

	/** @internal A clip writes its pose between two frames (`ClipPlayer.goToFrame`): under a game's turns of the bones, not over them */
	written(write: () => void): void {
		const { clipPose, pose } = this
		if (clipPose) pose.set(clipPose)
		write()
		clipPose?.set(pose)
	}

	/** A frame: every player that plays goes on by `dt` seconds and writes the pose, in their order */
	update(dt: number): void {
		const { playing } = this
		// (a game's turns of the frame before taken off: the clips go on from their own pose, and are turned again after)
		if (this.clipPose) this.pose.set(this.clipPose)
		// (a player over at this frame leaves the list as it writes its last: gone through from its end)
		for (let i = 0; i < playing.length; i++) {
			const player = playing[i]
			player.animate(dt)
			if (playing[i] !== player) i--
		}
	}

	/**
	 * A game turns bones over the clips' pose of this frame (`bones.ts`), or no longer (`false`): the pose as the clips
	 * left it is kept, to start the next frame from, so what is turned is not turned again on top of it; let go, the
	 * clips' pose is drawn again
	 */
	turning(on: boolean): void {
		if (on) (this.clipPose ??= new Float32Array(this.pose.length)).set(this.pose)
		else if (this.clipPose) {
			this.pose.set(this.clipPose)
			this.clipPose = null
		}
		this.changed = true
	}

	/** The pose's matrices for the skin, into `out` from `at`: nothing but zeros for a joint that is not drawn (`show`) */
	palette(out: Float32Array, at: number): void {
		paletteInto(this.rig, this.pose, out, at)
		const { hidden } = this
		if (hidden) {
			const { joints } = this.rig
			for (let joint = 0; joint < joints.length; joint++) if (hidden[joints[joint]]) out.fill(0, at + joint * 16, at + joint * 16 + 16)
		}
		this.changed = false
	}

	/**
	 * Which of its nodes are drawn, by name (a building's as the stages of its going up have them): one said false is
	 * not, with everything under it; one not said is. What is bound to a node not drawn is drawn nowhere
	 */
	show(shown: ReadonlyMap<string, boolean> | undefined): void {
		const { names, parents } = this.rig
		let any = false
		const hidden = (this.hidden ??= new Uint8Array(names.length))
		for (let node = 0; node < names.length; node++) {
			const parent = parents[node]
			hidden[node] = (parent >= 0 && hidden[parent]) || shown?.get(names[node]) === false ? 1 : 0
			if (hidden[node]) any = true
		}
		if (!any) this.hidden = null
		this.changed = true
	}

	/**
	 * The box around its joints as posed, in the world under `unit` (a unit's matrix, 16 floats, a point a row), each
	 * joint reaching `margin` round it: into `out` (its lowest corner, then its highest)
	 */
	box(unit: Float32Array, margin: number, out: Float32Array): void {
		const posed = posedWorlds(this.rig, this.pose)
		out[0] = out[1] = out[2] = Infinity
		out[3] = out[4] = out[5] = -Infinity
		const { joints } = this.rig
		for (let joint = 0; joint < joints.length; joint++) {
			const m = joints[joint] * 16
			const x = posed[m + 12]
			const y = posed[m + 13]
			const z = posed[m + 14]
			for (let axis = 0; axis < 3; axis++) {
				const value = x * unit[axis] + y * unit[4 + axis] + z * unit[8 + axis] + unit[12 + axis]
				if (value - margin < out[axis]) out[axis] = value - margin
				if (value + margin > out[3 + axis]) out[3 + axis] = value + margin
			}
		}
	}
}

/** A rig as the masks read it (`clipMask.ts`): its nodes by name, each with its parent's */
export function maskBonesOf(rig: Rig): MaskBone[] {
	return rig.names.map((name, node) => ({ name, parent: rig.parents[node] < 0 ? null : rig.names[rig.parents[node]] }))
}

/**
 * A mask as a player takes it: 1 for each node of the rig whose name is kept
 *
 * @beta
 */
export function maskOf(rig: Rig, kept: ReadonlySet<string>): Uint8Array {
	const mask = new Uint8Array(rig.names.length)
	rig.names.forEach((name, node) => {
		if (kept.has(name)) mask[node] = 1
	})
	return mask
}
