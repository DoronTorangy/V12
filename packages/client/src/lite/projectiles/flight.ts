/**
 * Where a shot is drawn as it flies, with no renderer in it: the sums of the client's `Projectiles.frame`
 * (`client/render/projectiles.ts`) on plain numbers. A shot after someone goes from the height it left at to the
 * middle of its target; one lobbed at a spot rises over the way and comes down on the ground there; one that left
 * from a point of its shooter's model (a hand, a tower's top) flies back to where the simulation has it over the
 * first stretch of the way; and it is turned the way it goes.
 */
import { clamp, lerp } from '@v12-engine/engine'

/** How far a shot that left from a point to the side of where the simulation has it flies to come back to it */
export const ASIDE = 2
/** How high a shot that is lobbed rises, as a part of the distance it covers */
export const ARC = 0.35
/** How big the ball is where its look does not say, and while its model loads */
export const BALL = 0.22
/** The ball's colour where its look says none */
export const BALL_COLOUR: readonly [number, number, number] = [1, 0.9, 0.5]

/** A shot's flight: what `flyShot` reads and writes of it */
export interface ShotFlight {
	/** How high above the ground it flies when it is after nobody in particular */
	height: number
	arc: number
	/** How high it was when it left */
	startY: number
	/** How far it had to go when it was first seen on its way to someone */
	whole?: number
	/** Where it is */
	x: number
	y: number
	z: number
	/** How far to the side of where the simulation has it it left, and where the simulation had it then */
	aside?: { x: number; z: number; fromX: number; fromZ: number }
	/** Which way it goes, in radians */
	yaw: number
	pitch: number
}

/** The ground under a point */
export type GroundAt = (x: number, z: number) => number

/**
 * A shot as it leaves: `point` is the place of its shooter's model it leaves from (its launch point, a hand) where
 * the shooter is drawn and has one, `shooterY` where the shooter stands where it is drawn. `tall` and `altitude` are
 * its shooter's look's (1.8 and 0 where there is none)
 */
export function launchShot(
	x: number,
	z: number,
	ground: GroundAt,
	shooter: { tall?: number; altitude?: number; y?: number; point?: { x: number; y: number; z: number } },
	arc = ARC
): ShotFlight {
	const tall = shooter.tall ?? 1.8
	let height = tall * 0.6 + (shooter.altitude ?? 0)
	const { point } = shooter
	// from the hands of whoever shot it, wherever they are: up in the air too
	const y = point?.y ?? (shooter.y !== undefined ? shooter.y + tall * 0.6 : ground(x, z) + height)
	if (point) height = point.y - ground(x, z)
	const flight: ShotFlight = { height, arc, startY: y, x: point?.x ?? x, y, z: point?.z ?? z, yaw: 0, pitch: 0 }
	if (point) flight.aside = { x: point.x - x, z: point.z - z, fromX: x, fromZ: z }
	return flight
}

/**
 * A frame of a shot's flight: `x`, `z` where the simulation has it between its last two ticks, `from` and `to`
 * where it was lobbed from and comes down, `aim` the middle of whom it is after where that one is drawn. Writes
 * where it is and which way it goes
 */
export function flyShot(
	flight: ShotFlight,
	x: number,
	z: number,
	ground: GroundAt,
	lobbed?: { from: { x: number; z: number }; to: { x: number; z: number } },
	aim?: { x: number; y: number; z: number; tall: number }
): void {
	let y = ground(x, z) + flight.height
	if (lobbed) {
		// lobbed: up from where it left to the ground where it lands
		const { from, to } = lobbed
		const length = Math.hypot(to.x - from.x, to.z - from.z) || 1
		const t = Math.min(Math.hypot(x - from.x, z - from.z) / length, 1)
		const start = ground(from.x, from.z) + flight.height
		y = lerp(start, ground(to.x, to.z), t) + Math.sin(t * Math.PI) * length * flight.arc
	} else if (aim) {
		// after someone: from the height it left at to the middle of its target, wherever that is by now, in the air too
		const left = Math.hypot(aim.x - x, aim.z - z)
		flight.whole = Math.max(flight.whole ?? left, 0.01)
		y = lerp(flight.startY, aim.y + aim.tall * 0.5, clamp(1 - left / flight.whole, 0, 1))
	}
	if (flight.aside) {
		// less and less to the side over the first stretch of the way
		const { x: ax, z: az, fromX, fromZ } = flight.aside
		const left = 1 - Math.min(Math.hypot(x - fromX, z - fromZ) / ASIDE, 1)
		x += ax * left
		z += az * left
	}
	// turned the way it goes
	const dx = x - flight.x
	const dy = y - flight.y
	const dz = z - flight.z
	const flat = Math.hypot(dx, dz)
	if (flat > 1e-4) {
		flight.yaw = Math.atan2(dx, dz)
		flight.pitch = -Math.atan2(dy, flat)
	}
	flight.x = x
	flight.y = y
	flight.z = z
}
