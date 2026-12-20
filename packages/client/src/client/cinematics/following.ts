import { hashInts, type Vec2 } from '@v12-engine/engine'
import type { CameraKey, Cut } from '#client/client/cinematic'
import type { CinematicPose } from '#client/client/RtsCamera'
import { between, type CameraShot } from './lanes/camera'

/*
 * The camera kept on something while the cinematic plays (cinematic plan B2): following a unit or a group, the
 * camera's hand shaking, a point looked at whatever the shot does. These run every frame on the cut's clock, after
 * the shots and the lanes have put the camera where they want it (`Cut.frame`), so a script and a def drive them alike.
 *
 * A **follow** is a spring: the camera wants to be over the unit (and as far, as steep, turned as the follow says);
 * **lag** is how slowly it gets there (0 at once, 1 slowly), **lead** looks ahead along the way the unit goes (its
 * speed, from where it was over the last moments, times so many seconds), a **deadzone** is a ring around where the
 * camera aims inside which the unit may shuffle without the camera bothering, and **fit** keeps a whole group in the
 * picture, the camera backing off as they spread. **Handheld** is a camera held by a person: a small wander of where
 * it looks and which way, the same for the same seed (noise of the cut's clock, so a seek and the editor's preview
 * show what the game shows)
 */

/** The lens the RTS camera has, in degrees, for a shot that says none */
const REST_FOV = 34
/** How long the trail of where a followed group was is kept, in seconds of the cut: what its speed is worked from */
const TRAIL = 0.4
/** How fast a lag of 1 catches up: the share of the way it closes in a second is about this over the lag */
const CATCH_UP = 3

/**
 * How the camera follows (`cut.follow`): the shot's fields it keeps (distance, pitch, yaw, the lens...) and how it
 * moves (see the top of `following.ts`)
 *
 * @beta
 */
export interface FollowOptions extends Omit<CameraKey, 'at' | 'lookAt'> {
	/** Seconds ahead along the way the unit goes that the camera aims at: 0 (none) when left out */
	lead?: number
	/** How slowly it catches up, 0 (at once) to 1 (slowly): 0.5 when left out */
	lag?: number
	/** A ring, in units of the ground, where the unit moves without the camera moving: none when left out */
	deadzone?: number
	/** Where the camera aims from the unit, on the ground */
	offset?: Vec2
	/**
	 * Which way the camera faces: as the follow says, or as it is (`yaw`, when left out); or it swings round behind
	 * the unit as it goes (`free`), facing the way it goes
	 */
	keep?: 'yaw' | 'free'
	/** A group kept whole in the picture: the camera as far as it takes, with `padding` units round them (4 when left out) */
	fit?: boolean | { padding?: number }
	/** Put at once where it is to be, the first frame (a seek into a follow, as the editor scrubs) */
	snap?: boolean
}

/**
 * The camera's hand (`cut.handheld`): how far it wanders, in units of the ground (`amount`, 0.3 when left out), how
 * quickly (`speed`, 1), and the noise's seed (the cut's when left out)
 *
 * @beta
 */
export interface HandheldOptions {
	/** How far the camera wanders, in units of the ground; 0.3 when left out */
	amount?: number
	/** How quickly it wanders; 1 when left out */
	speed?: number
	/** The noise's seed, so that the same seed wanders the same way; the cut's when left out */
	seed?: number
}

/**
 * How far from their middle the camera must be for a group to be in the picture: the farthest of them from it, and
 * the padding, within half the lens. At least `least`
 *
 * @internal
 */
export function fitDistance(
	points: readonly Vec2[],
	options: { padding?: number; fov?: number; least?: number } = {}
): { center: Vec2; distance: number } {
	const { padding = 4, fov = REST_FOV, least = 8 } = options
	if (!points.length) return { center: { x: 0, z: 0 }, distance: least }
	let x = 0
	let z = 0
	for (const point of points) {
		x += point.x
		z += point.z
	}
	const center = { x: x / points.length, z: z / points.length }
	let radius = 0
	for (const point of points) radius = Math.max(radius, Math.hypot(point.x - center.x, point.z - center.z))
	return { center, distance: Math.max(least, (radius + padding) / Math.tan((fov * Math.PI) / 180 / 2)) }
}

/** A number in -1..1 for a whole number and a seed, the same each time */
const hash = (seed: number, n: number): number => hashInts(seed, n) * 2 - 1

/** Smooth noise of a time: values at whole steps, eased between (value noise), in -1..1 */
function noise(seed: number, t: number): number {
	const i = Math.floor(t)
	const f = t - i
	const u = f * f * (3 - 2 * f)
	return hash(seed, i) * (1 - u) + hash(seed, i + 1) * u
}

/**
 * Where a camera held by hand has wandered at a time: on the ground (`x`, `z`) and which way it faces (`yaw`), two
 * octaves of noise of the time, the same for the same seed
 *
 * @internal
 */
export function handheldAt(t: number, options: HandheldOptions & { seed: number }): { x: number; z: number; yaw: number } {
	const { amount = 0.3, speed = 1, seed } = options
	const at = t * speed
	const two = (channel: number) => noise(seed + channel * 101, at) * 0.7 + noise(seed + channel * 101 + 53, at * 2.3) * 0.3
	return { x: amount * two(1), z: amount * two(2), yaw: amount * 0.03 * two(3) }
}

/** A seed from a name: the cinematic's id, so that its handheld is the same on every screen */
export function seedOf(name: string): number {
	let h = 2166136261
	for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 16777619)
	return h >>> 0
}

/** What a shot the camera takes looks at: a unit's is found as it plays, so none is set here */
const staged = (pose: CameraShot): CinematicPose => ({ ...pose, lookAt: pose.lookAt && 'unit' in pose.lookAt ? undefined : pose.lookAt })

/**
 * What a cut keeps the camera on, frame by frame: the follow, the hand, the point looked at. A part of `Cut`; its
 * calls are `cut.follow`, `cut.handheld` and `cut.lookAt`
 */
export class Following {
	private follow: { ids: number[]; options: FollowOptions; aim: Vec2 | null; trail: { t: number; x: number; z: number }[]; snap: boolean } | null =
		null
	private hand: (HandheldOptions & { seed: number }) | null = null
	/** What the hand last added, and the pose it left: taken off again before the next is added, unless the pose was moved since */
	private handLeft: { pose: CinematicPose; offset: { x: number; z: number; yaw: number } } | null = null
	private looking: number | null = null

	constructor(private readonly cut: Cut) {}

	/** Whether the camera follows something now */
	get following(): boolean {
		return this.follow !== null
	}

	setFollow(ids: number[] | null, options: FollowOptions = {}): void {
		this.follow = ids && ids.length ? { ids, options, aim: null, trail: [], snap: !!options.snap } : null
	}

	setHand(options: (HandheldOptions & { seed: number }) | null): void {
		this.hand = options
		if (!options) this.handLeft = null
	}

	setLooking(id: number | null): void {
		this.looking = id
	}

	clear(): void {
		this.follow = null
		this.hand = null
		this.handLeft = null
		this.looking = null
	}

	/** A frame: `step` seconds of the cut gone by (0 when it stands still) */
	frame(step: number): void {
		if (this.follow && (step > 0 || this.follow.snap)) this.followStep(step)
		if (this.looking !== null) this.lookStep()
		if (this.hand && step > 0) this.handStep()
	}

	private followStep(step: number): void {
		const follow = this.follow!
		const { stage } = this.cut
		const points: Vec2[] = []
		for (const id of follow.ids) {
			const at = stage.where(id)
			if (at) points.push(at)
		}
		// all of them gone or out of sight: there is nothing to follow
		if (!points.length) {
			this.follow = null
			return
		}
		const { options } = follow
		const padding = typeof options.fit === 'object' ? options.fit.padding : undefined
		const camera = stage.camera
		const pose = camera.pose()
		const fitted = fitDistance(points, { padding, fov: options.fov ?? pose.fov ?? REST_FOV })
		const center = fitted.center
		// where it is going: its speed over the last moments of the cut
		const now = this.cut.clock.time
		const { trail } = follow
		trail.push({ t: now, x: center.x, z: center.z })
		while (trail.length > 2 && now - trail[0].t > TRAIL) trail.shift()
		const first = trail[0]
		const span = now - first.t
		const speed = span > 1e-3 ? { x: (center.x - first.x) / span, z: (center.z - first.z) / span } : { x: 0, z: 0 }
		const lead = options.lead ?? 0
		const target = { x: center.x + speed.x * lead + (options.offset?.x ?? 0), z: center.z + speed.z * lead + (options.offset?.z ?? 0) }
		// the deadzone: the aim moves only as far as keeps the target on its ring
		let aim = follow.aim ?? (follow.snap ? target : { x: pose.x, z: pose.z })
		const dz = options.deadzone ?? 0
		const off = Math.hypot(target.x - aim.x, target.z - aim.z)
		if (off > dz) aim = { x: target.x - ((target.x - aim.x) / off) * dz, z: target.z - ((target.z - aim.z) / off) * dz }
		follow.aim = aim
		const moving = Math.hypot(speed.x, speed.z)
		const yaw = options.keep === 'free' && moving > 0.5 ? Math.atan2(speed.x, speed.z) : (options.yaw ?? pose.yaw)
		const to: CameraShot = {
			x: aim.x,
			z: aim.z,
			distance: options.fit ? fitted.distance : (options.distance ?? pose.distance),
			yaw,
			pitch: options.pitch ?? pose.pitch
		}
		const fov = options.fov ?? pose.fov
		if (fov !== undefined) to.fov = fov
		if (options.roll ?? pose.roll) to.roll = options.roll ?? pose.roll
		if (options.height ?? pose.height) to.height = options.height ?? pose.height
		const lag = options.lag ?? 0.5
		const share = follow.snap || lag <= 0 ? 1 : 1 - Math.exp((-step * CATCH_UP) / lag)
		follow.snap = false
		camera.setPose(staged(between(pose, to, share)))
	}

	private lookStep(): void {
		const { stage } = this.cut
		const at = stage.where(this.looking!)
		if (!at) {
			this.looking = null
			return
		}
		const pose = stage.camera.pose()
		stage.camera.setPose({ ...pose, lookAt: { x: at.x, z: at.z, y: pose.height ?? 0 } })
	}

	private handStep(): void {
		const camera = this.cut.stage.camera
		const pose = camera.pose()
		const left = this.handLeft
		// the pose as nothing but the hand moved it: the hand's last wander taken off, unless something moved it since
		const still = left && Math.abs(left.pose.x - pose.x) < 1e-9 && Math.abs(left.pose.z - pose.z) < 1e-9 && Math.abs(left.pose.yaw - pose.yaw) < 1e-9
		const base = still ? { ...pose, x: pose.x - left.offset.x, z: pose.z - left.offset.z, yaw: pose.yaw - left.offset.yaw } : pose
		const offset = handheldAt(this.cut.clock.time, this.hand!)
		const moved = { ...base, x: base.x + offset.x, z: base.z + offset.z, yaw: base.yaw + offset.yaw }
		camera.setPose(moved)
		this.handLeft = { pose: moved, offset }
	}
}
