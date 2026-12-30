/**
 * A stage's camera: it stands at a shot, and is never quite still. It breathes (a slow drift from side to side and up and
 * down), leans a little after the pointer, and goes from one shot to another as somebody carrying it would, slowly out of rest
 * and into it. For who asked for less motion it stands, and a move is a cut
 */
import { clamp, ease, mix, type Point, soft } from './motion'
import type { Stage } from './stage'

/** A shot: where the camera stands and what it looks at, each so high over the ground there, through which lens */
export interface Shot {
	eye: { x: number; z: number; h: number }
	look: { x: number; z: number; h: number }
	/** The angle the view takes in from top to bottom on a screen 16 to 9, in degrees (`lensFor`) */
	lens: number
	/** Nothing nearer than this is drawn, in cells: 1 when left out */
	near?: number
}

/** How far the camera breathes from side to side and up and down, in cells, and how long a breath is, in seconds */
const BREATH = { aside: 0.22, up: 0.07, seconds: 17 }
/** How far it leans after the pointer, in cells */
const LEAN = { aside: 0.16, up: 0.07 }

/** The screen the menus' shots are set for */
const WIDE = 16 / 9
/**
 * The lens a shot has on a screen so many times as wide as it is high: on one narrower than 16 to 9 (a Mac's 16 to 10) it takes in
 * more above and below, so that what stands at the picture's sides is never cut off
 */
export const lensFor = (lens: number, wide: number): number =>
	wide >= WIDE || !(wide > 0) ? lens : (Math.atan((Math.tan((lens * Math.PI) / 360) * WIDE) / wide) * 360) / Math.PI

/** The shot between two, `t` of the way from the first */
export const blend = (a: Shot, b: Shot, t: number): Shot => ({
	eye: { x: mix(a.eye.x, b.eye.x, t), z: mix(a.eye.z, b.eye.z, t), h: mix(a.eye.h, b.eye.h, t) },
	look: { x: mix(a.look.x, b.look.x, t), z: mix(a.look.z, b.look.z, t), h: mix(a.look.h, b.look.h, t) },
	lens: mix(a.lens, b.lens, t),
	near: Math.min(a.near ?? 1, b.near ?? 1)
})

export class StageCamera {
	private shot: Shot | undefined
	private move: { from: Shot; to: Shot; seconds: number; age: number; done: () => void } | undefined
	private readonly lean = { x: 0, y: 0 }

	constructor(private readonly stage: Stage) {}

	/** Stands at a shot, at once */
	cut(shot: Shot): void {
		this.move?.done()
		this.move = undefined
		this.shot = shot
	}

	/** Goes to a shot over some seconds; settles when it stands there */
	to(shot: Shot, seconds: number): Promise<void> {
		if (!this.shot || this.stage.still || seconds <= 0) {
			this.cut(shot)
			return Promise.resolve()
		}
		this.move?.done()
		return new Promise((done) => (this.move = { from: this.now(), to: shot, seconds, age: 0, done }))
	}

	/** The shot as it is now, between two where it moves */
	now(): Shot {
		const { move } = this
		return move ? blend(move.from, move.to, soft(move.age / move.seconds)) : this.shot!
	}

	/** Where the camera stands in the world */
	eye(): Point | undefined {
		if (!this.shot) return undefined
		const { eye } = this.now()
		return { x: eye.x, y: this.stage.ground(eye.x, eye.z) + eye.h, z: eye.z }
	}

	frame(dt: number): void {
		const { stage, move } = this
		const client = stage.parts?.client
		if (!client || !this.shot) return
		if (move) {
			move.age += dt
			if (move.age >= move.seconds) {
				this.shot = move.to
				this.move = undefined
				move.done()
			}
		}
		const shot = this.now()
		const still = stage.still
		const { pointer, time } = stage
		this.lean.x = ease(this.lean.x, still || !pointer.inside ? 0 : pointer.x, 1.6, dt)
		this.lean.y = ease(this.lean.y, still || !pointer.inside ? 0 : pointer.y, 1.6, dt)
		const breath = still ? 0 : 1
		const turn = (time / BREATH.seconds) * Math.PI * 2
		const aside = Math.sin(turn) * BREATH.aside * breath + this.lean.x * LEAN.aside
		const up = Math.sin(turn * 1.7 + 1) * BREATH.up * breath - this.lean.y * LEAN.up
		// the way it looks, along the ground, and what is to its right
		const [dx, dz] = [shot.look.x - shot.eye.x, shot.look.z - shot.eye.z]
		const along = Math.hypot(dx, dz) || 1
		const eye = { x: shot.eye.x + (dz / along) * aside, z: shot.eye.z - (dx / along) * aside }
		const eyeY = stage.ground(shot.eye.x, shot.eye.z) + shot.eye.h + up
		const lookY = stage.ground(shot.look.x, shot.look.z) + shot.look.h
		const [fx, fz] = [shot.look.x - eye.x, shot.look.z - eye.z]
		const distance = Math.hypot(fx, eyeY - lookY, fz)
		client.camera.held = true
		client.camera.setPose({
			x: shot.look.x,
			z: shot.look.z,
			height: shot.look.h,
			distance,
			yaw: Math.atan2(fx, fz),
			pitch: Math.asin(clamp((eyeY - lookY) / distance, -1, 1)),
			fov: lensFor(shot.lens, stage.wide),
			near: shot.near
		})
	}
}
