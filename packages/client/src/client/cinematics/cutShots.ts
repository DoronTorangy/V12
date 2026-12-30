import type { Vec2 } from '@v12-engine/engine'
import type { CameraKey, Cut, RailOptions, ShotOptions } from '../cinematic'
import type { CinematicPose } from '../RtsCamera'
import { type Ease, ease as curves } from '../viewTimers'
import { fitDistance, Following, type FollowOptions, type HandheldOptions } from './following'
import { alongPath, between, type CameraShot, railLine } from './lanes/camera'
import { TRANSITION_SECONDS, type TransitionDef, type TransitionOptions } from './transitionDefs'

/** A shot as the camera takes it: a unit looked at is the lane's to find, so none is left here */
const staged = (pose: CameraShot): CinematicPose => ({ ...pose, lookAt: pose.lookAt && 'unit' in pose.lookAt ? undefined : pose.lookAt })

/**
 * The camera of a cut (`cut.shots`): shots to poses and views, the dolly, zoom, orbit, pan and tilt, a group framed,
 * a unit followed, focused or looked at, a handheld wander, a shake, and the transitions between shots. The cut's
 * `camera`, `shot`, `follow` and the rest are this, under the names the docs give them
 *
 * @beta
 */
export class CutShots {
	/** What keeps the camera on something frame by frame: the follow, the hand, a unit looked at (`following.ts`) */
	private readonly keeping: Following

	constructor(private readonly cut: Cut) {
		this.keeping = new Following(cut)
	}

	/** Lets go of what the camera keeps on: the cut is skipped */
	letGo(): void {
		this.keeping.setFollow(null)
		this.keeping.clear()
	}

	/** What keeps the camera on something, after the shots and the lanes have put it where they want: a frame of the cut */
	frame(step: number): void {
		this.keeping.frame(step)
	}

	/**
	 * A transition at a cut (B3): the last frame drawn is kept, and the new shot comes in over it for `seconds` (0.6
	 * when left out), as the transition's mask has it (a dissolve, a wipe, an iris opening on a unit, a fade through a
	 * colour). Called just before the camera cuts (or with `shot(..., { transition })`), and settles when it is over.
	 * By id among `transitions`, or a def; the hook `transition` hears it. A skip lets go of it at once
	 */
	transition(which: string | TransitionDef, options: TransitionOptions = {}): Promise<void> {
		const def = typeof which === 'string' ? this.cut.transitions.get(which) : which
		if (!def) {
			this.cut.log.warn('cinematic', `there is no transition "${which}" (client.transitions)`, { transition: String(which) })
			return this.cut.step((done) => (done(), () => {}))
		}
		const played = { ...def.defaults, ...options }
		// a live old shot where the call names none: the camera as it is now
		if (played.source === 'live' && !played.old) played.old = this.cut.stage.camera.pose()
		const seconds = played.seconds ?? TRANSITION_SECONDS
		const target = played.at
		const at =
			target &&
			(() => {
				if ('x' in target) return target
				const id = 'entity' in target ? target.entity : this.cut.entity(target.unit)
				return id === undefined ? undefined : this.cut.stage.where(id)
			})
		const pass = this.cut.stage.transition
		if (!this.cut.skipped) pass?.begin(def, played, at)
		this.cut.emit('transition', { name: def.id })
		const ease = this.cut.eases.of(played.ease ?? curves.linear)
		return this.cut.step((done) => {
			// linear on the clock: the seconds gone for the live old shot, the ease for how far along
			const id = this.cut.timers.tween(seconds, (t) => pass?.set(ease(t), t * seconds), {
				ease: curves.linear,
				onEnd: () => {
					pass?.end()
					done()
				}
			})
			return () => {
				this.cut.timers.cancel(id)
				pass?.end()
			}
		})
	}

	/**
	 * Moves the camera to a key in `seconds`, along a curve; at once with none. Stops following. A key leaves what it
	 * does not say as it is. A name is a view of the map saved under it in the editor: `cut.camera('gate', 2)`. The
	 * short form of `shot`
	 */
	camera(key: CameraKey | string, seconds = 0, ease: Ease | string = curves.inOutQuad): Promise<void> {
		return this.shot(key, { seconds, ease })
	}

	/**
	 * A shot: the camera moved to a pose in `seconds` (at once when none), along a curve (`ease`, gently when left out),
	 * and the hook `shot` as it gets there. The pose is a key (what it leaves out stays as it is: `{ at: { entity: id },
	 * distance: 15, fov: 50 }`), a view of the map by its name, or several of either: a move through them all, along a
	 * smooth curve (`path`), with the time shared out by the distance. Stops following. The code form of a key of the
	 * camera lane; `dolly`, `zoom`, `orbit`, `pan` and `tilt` make shots of their own
	 */
	shot(key: CameraKey | string | readonly (CameraKey | string)[], options: ShotOptions = {}): Promise<void> {
		this.keeping.setFollow(null)
		const { seconds = 0, path = 'smooth' } = options
		if (options.transition) {
			const { transition } = options
			const played = typeof transition === 'string' ? this.transition(transition) : this.transition(transition.id, transition)
			played.catch(() => {})
		}
		const ease = this.cut.eases.of(options.ease ?? curves.inOutQuad)
		const { camera } = this.cut.stage
		const from = camera.pose()
		const keys = Array.isArray(key) ? (key as readonly (CameraKey | string)[]) : [key as CameraKey | string]
		const poses: CameraShot[] = []
		let last: CameraShot = from
		for (const each of keys) {
			const view = typeof each === 'string' ? this.cut.stage.view(each) : undefined
			if (typeof each === 'string' && !view) this.cut.log.warn('cinematic', `the map has no camera called "${each}"`, { camera: each })
			last = typeof each === 'string' ? (view ?? last) : this.poseFor(each, last)
			poses.push(last)
		}
		// an entity looked at is where it is each frame: the look of the last key is found again as the shot goes
		const lastKey = keys[keys.length - 1]
		const watched = typeof lastKey === 'object' && lastKey.lookAt && 'entity' in lastKey.lookAt ? lastKey.lookAt.entity : undefined
		const watching = (pose: CameraShot): CinematicPose => {
			if (watched === undefined) return staged(pose)
			const at = this.cut.stage.where(watched)
			return { ...pose, lookAt: at ? { x: at.x, z: at.z, y: (pose.lookAt && 'y' in pose.lookAt && pose.lookAt.y) || 0 } : undefined }
		}
		if (seconds <= 0) {
			if (!this.cut.skipped) camera.setPose(watching(poses[poses.length - 1]), true)
			this.cut.emit('shot')
			return this.cut.step((done) => (done(), () => {}))
		}
		const line = [from, ...poses]
		return this.move(seconds, ease, (t) => camera.setPose(watching(line.length === 2 ? between(from, poses[0], t) : alongPath(line, t, path))))
	}

	/**
	 * A run along a path of the map by its name, as a camera on tracks: cut to `from` of its length, then on to `to` of
	 * it in `seconds`, facing the way it goes (or a yaw), straight from point to point or its bends rounded (`smooth`). What
	 * the options leave out of the pose is as the camera has it. Stops following. The code form of a rail key
	 */
	rail(name: string, options: RailOptions = {}): Promise<void> {
		this.keeping.setFollow(null)
		const points = this.cut.stage.path(name)
		if (!points?.length) {
			this.cut.log.warn('cinematic', `the map has no path called "${name}" to run along`, { path: name })
			return this.cut.step((done) => (done(), () => {}))
		}
		const line = railLine(points, options.smooth)
		const { camera } = this.cut.stage
		const now = camera.pose()
		const { from = 0, to = 1, yaw = 'along', seconds = 4 } = options
		const base: CinematicPose = { x: 0, z: 0, yaw: 0, distance: options.distance ?? now.distance, pitch: options.pitch ?? now.pitch }
		const fov = options.fov ?? now.fov
		const roll = options.roll ?? now.roll
		const height = options.height ?? now.height
		if (fov !== undefined) base.fov = fov
		if (roll !== undefined) base.roll = roll
		if (height !== undefined) base.height = height
		const on = (t: number): CinematicPose => {
			const spot = line.at((from + (to - from) * t) * line.length)
			return { ...base, x: spot.x, z: spot.z, yaw: yaw === 'along' ? spot.facing : yaw }
		}
		if (seconds <= 0) {
			if (!this.cut.skipped) camera.setPose(on(1), true)
			this.cut.emit('shot')
			return this.cut.step((done) => (done(), () => {}))
		}
		// on the tracks at once: the run starts where they do
		if (!this.cut.skipped) camera.setPose(on(0), true)
		return this.move(seconds, this.cut.eases.of(options.ease ?? curves.linear), (t) => camera.setPose(on(t)))
	}

	/**
	 * Dollies: the camera closer by `by` units of its distance (farther when more than 0, as a dolly out), in
	 * `seconds`. It keeps looking where it looks
	 */
	dolly(by: number, seconds = 1, ease?: Ease | string): Promise<void> {
		const from = this.cut.stage.camera.pose()
		return this.shot({ distance: Math.max(from.distance + by, 0.1) }, { seconds, ease })
	}

	/**
	 * Zooms: to a lens (`fov`, degrees: a long lens is a small angle) and, or, a distance, in `seconds`. A zoom of the
	 * lens flattens the picture as a real one does; a dolly does not
	 */
	zoom(to: { fov?: number; distance?: number }, seconds = 1, ease?: Ease | string): Promise<void> {
		return this.shot({ fov: to.fov, distance: to.distance }, { seconds, ease })
	}

	/**
	 * Orbits: the camera turned by `radians` around a spot or an entity (where it is then), in `seconds`, at the
	 * distance and the pitch given, or as it looks now. A full turn is 2π; the way round is the sign's
	 */
	orbit(
		center: Vec2 | { entity: number },
		options: { radians: number; seconds?: number; distance?: number; pitch?: number; ease?: Ease | string }
	): Promise<void> {
		this.keeping.setFollow(null)
		const { camera } = this.cut.stage
		const from = camera.pose()
		const at = 'entity' in center ? (this.cut.stage.where(center.entity) ?? { x: from.x, z: from.z }) : center
		const to: CameraShot = { ...from, x: at.x, z: at.z, distance: options.distance ?? from.distance, pitch: options.pitch ?? from.pitch }
		const yaw = from.yaw
		return this.move(options.seconds ?? 2, this.cut.eases.of(options.ease ?? curves.inOutQuad), (t) => {
			// the long way round when asked for: not `between`, which turns the short way
			camera.setPose(staged({ ...between(from, to, Math.min(t * 4, 1)), yaw: yaw + options.radians * t }))
		})
	}

	/** Pans: the point looked at moved by `by` on the ground, in `seconds`; the rest as it is */
	pan(by: Vec2, seconds = 1, ease?: Ease | string): Promise<void> {
		const from = this.cut.stage.camera.pose()
		return this.shot({ at: { x: from.x + by.x, z: from.z + by.z } }, { seconds, ease })
	}

	/** Tilts: the pitch changed by `radians` (down towards the ground when more than 0), in `seconds` */
	tilt(radians: number, seconds = 1, ease?: Ease | string): Promise<void> {
		const from = this.cut.stage.camera.pose()
		return this.shot({ pitch: from.pitch + radians }, { seconds, ease })
	}

	/** A move of the camera over `seconds` along `ease`: `step` every frame with how far it is, the hook `shot` at the end */
	private move(seconds: number, ease: Ease, step: (t: number) => void): Promise<void> {
		const { timers } = this.cut
		return this.cut.step((done) => {
			const id = timers.tween(seconds, step, {
				ease,
				onEnd: () => {
					this.cut.emit('shot')
					done()
				}
			})
			return () => timers.cancel(id)
		})
	}

	/**
	 * Keeps the camera on an entity (an id, or a unit's name) or a group from now on, catching up with it as `options`
	 * say (`FollowOptions`: distance, pitch, yaw, the lens; `lag`, `lead`, `deadzone`, `offset`, `keep`, `fit` for a
	 * group kept whole in the picture); until told to follow something else, moved by a shot, or all of it is gone. Null
	 * stops following. The code form of a follow clip of the camera lane
	 */
	follow(target: number | string | readonly (number | string)[] | null, options: FollowOptions = {}): void {
		if (target === null) return this.keeping.setFollow(null)
		this.keeping.setFollow(this.idsOf(target), options)
	}

	/**
	 * Frames a group: the camera moved over their middle, as far as it takes to have all of them in the picture with
	 * `padding` units round them, in `seconds` (1 when left out). Stops following. For a group kept framed as it moves,
	 * `follow(group, { fit: true })`
	 */
	fit(
		targets: readonly (number | string)[],
		options: { padding?: number; seconds?: number; ease?: Ease | string; pitch?: number; yaw?: number; fov?: number } = {}
	): Promise<void> {
		const points = this.idsOf(targets)
			.map((id) => this.cut.stage.where(id))
			.filter((at): at is Vec2 => !!at)
		const pose = this.cut.stage.camera.pose()
		const { center, distance } = fitDistance(points, { padding: options.padding, fov: options.fov ?? pose.fov })
		return this.shot(
			{ at: center, distance, pitch: options.pitch, yaw: options.yaw, fov: options.fov },
			{ seconds: options.seconds ?? 1, ease: options.ease }
		)
	}

	/** Pushes in on a unit: the camera over it, `distance` from it (12 when left out), in `seconds` (1 when left out) */
	focus(
		target: number | string,
		options: { distance?: number; seconds?: number; ease?: Ease | string; pitch?: number; fov?: number } = {}
	): Promise<void> {
		const [id] = this.idsOf([target])
		const at = id === undefined ? undefined : this.cut.stage.where(id)
		if (!at) {
			this.cut.log.warn('cinematic', `nothing to focus on: "${target}" is not here`, { target: String(target) })
			return this.cut.step((done) => (done(), () => {}))
		}
		return this.shot(
			{ at, distance: options.distance ?? 12, pitch: options.pitch, fov: options.fov },
			{ seconds: options.seconds ?? 1, ease: options.ease }
		)
	}

	/**
	 * Keeps the camera turned to a unit wherever it stands or goes, whatever the shots do, until `lookAt(null)`. The
	 * camera stays where the shots put it; only what it looks at is the unit
	 */
	lookAt(target: number | string | null): void {
		if (target === null) return this.keeping.setLooking(null)
		const [id] = this.idsOf([target])
		this.keeping.setLooking(id ?? null)
	}

	/**
	 * A camera held by hand: where it looks and which way wander a little (`amount` units, at `speed`), noise of the
	 * cut's clock, the same for the same seed (the cut's, `seed`, when left out). Null steadies it
	 */
	handheld(options: HandheldOptions | null = {}): void {
		this.keeping.setHand(options && { ...options, seed: options.seed ?? this.cut.seed })
	}

	/** Shakes the camera, so hard (as a blast nearby does): it settles by itself. Nothing on a stage that cannot */
	shake(strength = 1): void {
		this.cut.stage.camera.shake(strength)
	}

	/** The entities of ids and names: a name the cut gave, or the map's; one nobody knows is left out */
	private idsOf(targets: number | string | readonly (number | string)[]): number[] {
		const list = (Array.isArray(targets) ? targets : [targets]) as readonly (number | string)[]
		const out: number[] = []
		for (const each of list) {
			const id = typeof each === 'number' ? each : this.cut.entity(each)
			if (id === undefined) this.cut.log.warn('cinematic', `no unit is called "${each}" here`, { unit: String(each) })
			else out.push(id)
		}
		return out
	}

	/** The pose a key gives, from where the camera is: what the key leaves out stays as it is */
	private poseFor(key: CameraKey, from: CameraShot): CameraShot {
		let { x, z } = from
		if (key.at) {
			const at = 'entity' in key.at ? this.cut.stage.where(key.at.entity) : key.at
			if (at) ({ x, z } = at)
		}
		const pose: CameraShot = { x, z, distance: key.distance ?? from.distance, yaw: key.yaw ?? from.yaw, pitch: key.pitch ?? from.pitch }
		const fov = key.fov ?? from.fov
		const roll = key.roll ?? from.roll
		const height = key.height ?? from.height
		if (fov !== undefined) pose.fov = fov
		if (roll !== undefined) pose.roll = roll
		if (height !== undefined) pose.height = height
		if (key.lookAt && !('entity' in key.lookAt)) pose.lookAt = key.lookAt
		// an entity looked at is found as the shot goes; the look of the pose before is let go of
		else if (!key.lookAt && from.lookAt && !('unit' in from.lookAt)) pose.lookAt = from.lookAt
		return pose
	}
}
