/**
 * Where a shot is drawn as it flies, and which way it points, with no renderer in it. A shot goes from where it left (a
 * muzzle, a bowstring, a hand: its launch point) to the middle of whom it is after, or to the ground it is lobbed
 * at, as far along that way as the simulation has it, and rises over it by its arc. Which way it points is the slope of
 * that same way, not the step from its last place: so it points right from its first frame, all along its arc and as it strikes.
 */
import { clamp, lerp } from '@v12-engine/engine'

/** How far a shot whose target nobody sees takes to come from the point it left to where the simulation has it */
export const ASIDE = 2
/** How high a shot that is lobbed rises, as a part of the distance it covers. One after somebody flies straight where its look says nothing */
export const ARC = 0.35
/** How big the ball is where its look does not say, and while its model loads */
export const BALL = 0.22
/** The ball's colour where its look says none */
export const BALL_COLOUR: readonly [number, number, number] = [1, 0.9, 0.5]
/** The most of the way to its target a shot starts at: the muzzle of a long barrel can be past someone who stands right before it */
const NEAREST = 0.6
/** A shot starts at its shooter's launch point where the simulation has it start this near it: one that goes on from somebody it struck does not */
const AT_HAND = 3

/** A place in the world */
interface Spot {
	x: number
	y: number
	z: number
}

/** A shot's flight: what `flyShot` reads and writes of it */
export interface ShotFlight {
	/** How high above the ground it flies when it is after nobody in particular */
	height: number
	/** How high it rises over its way, as a part of how far it goes: `ARC` for one that is lobbed, none for one after somebody, where left out */
	arc?: number
	/** Where it left from */
	left: Spot
	/** Where the simulation had it as it left, and where it had it last */
	first: { x: number; z: number }
	last: { x: number; z: number }
	/** How far it has flown, by the simulation */
	flown: number
	/** Whom it is after, where they were last seen: it goes on there once they are gone */
	aim?: Spot
	/** Where it is */
	x: number
	y: number
	z: number
	/** Which way it goes, in radians: round the up axis, and down from level */
	yaw: number
	pitch: number
}

/** The ground under a point */
export type GroundAt = (x: number, z: number) => number

/** Who shot it, as they are drawn */
export interface Shooter {
	/** How tall its look is (1.8 where there is none), and how high it flies */
	tall?: number
	altitude?: number
	/** How high it stands, where it is drawn */
	y?: number
	/** The place of its model the shot leaves from, where it has one: its launch point, a hand */
	point?: Spot
	/** Which way it faces */
	facing?: number
}

/** A shot as it leaves, `x`, `z` where the simulation has it */
export function launchShot(x: number, z: number, ground: GroundAt, shooter: Shooter, arc?: number): ShotFlight {
	const tall = shooter.tall ?? 1.8
	const point = shooter.point && Math.hypot(shooter.point.x - x, shooter.point.z - z) < AT_HAND ? shooter.point : undefined
	// from the hands of whoever shot it, wherever they are: up in the air too
	const y = point?.y ?? (shooter.y !== undefined ? shooter.y + tall * 0.6 : ground(x, z) + tall * 0.6 + (shooter.altitude ?? 0))
	const left = { x: point?.x ?? x, y, z: point?.z ?? z }
	return { height: y - ground(x, z), arc, left, first: { x, z }, last: { x, z }, flown: 0, ...left, yaw: shooter.facing ?? 0, pitch: 0 }
}

/**
 * A frame of a shot's flight: `x`, `z` where the simulation has it between its last two ticks, `lobbed` where it was
 * lobbed from and comes down, `aim` whom it is after where that one is drawn. Writes where it is and which way it goes
 */
export function flyShot(
	flight: ShotFlight,
	x: number,
	z: number,
	ground: GroundAt,
	lobbed?: { from: { x: number; z: number }; to: { x: number; z: number } },
	aim?: { x: number; y: number; z: number; tall: number }
): void {
	flight.flown += Math.hypot(x - flight.last.x, z - flight.last.z)
	flight.last.x = x
	flight.last.z = z
	if (lobbed) {
		const { from, to } = lobbed
		const length = Math.hypot(to.x - from.x, to.z - from.z) || 1
		const { left, first } = flight
		// (it is seen a little on its way already: where nothing says it left from elsewhere, it left from where it was thrown)
		if (flight.flown === 0 && left.x === first.x && left.z === first.z) Object.assign(left, from)
		aimAt(flight, to.x, ground(to.x, to.z), to.z)
		flyTo(flight, flight.aim!, Math.min(Math.hypot(x - from.x, z - from.z) / length, 1), flight.arc ?? ARC)
		return
	}
	if (aim) aimAt(flight, aim.x, aim.y + aim.tall * 0.5, aim.z)
	if (flight.aim) {
		const togo = Math.hypot(flight.aim.x - x, flight.aim.z - z)
		flyTo(flight, flight.aim, clamp(flight.flown / (flight.flown + togo || 1), 0, 1), flight.arc ?? 0)
		return
	}
	// after somebody nobody sees: where the simulation has it, from its launch point over the first stretch of the way
	const { left, first } = flight
	const aside = 1 - Math.min(Math.hypot(x - first.x, z - first.z) / ASIDE, 1)
	step(flight, x + (left.x - first.x) * aside, ground(x, z) + flight.height, z + (left.z - first.z) * aside)
}

/** Says where a shot goes (nothing made on the way: it is asked every frame) */
function aimAt(flight: ShotFlight, x: number, y: number, z: number): void {
	const aim = (flight.aim ??= { x: 0, y: 0, z: 0 })
	aim.x = x
	aim.y = y
	aim.z = z
}

/** Puts a shot `part` of the way from where it left to `to`, over the arc between them, and turns it the way that goes there */
function flyTo(flight: ShotFlight, to: Spot, part: number, arc: number): void {
	const { left, first } = flight
	if (flight.flown === 0) startShort(left, first, to)
	const dx = to.x - left.x
	const dy = to.y - left.y
	const dz = to.z - left.z
	const flat = Math.hypot(dx, dz)
	const high = flat * arc
	flight.x = left.x + dx * part
	flight.y = lerp(left.y, to.y, part) + Math.sin(part * Math.PI) * high
	flight.z = left.z + dz * part
	if (flat > 1e-4) flight.yaw = Math.atan2(dx, dz)
	flight.pitch = -Math.atan2(dy + Math.cos(part * Math.PI) * Math.PI * high, flat)
}

/** Where a shot leaves from, brought back towards its shooter where that is past whom it is for, or nearly: it would fly backwards */
function startShort(left: Spot, first: { x: number; z: number }, to: Spot): void {
	const wayX = to.x - first.x
	const wayZ = to.z - first.z
	const way = Math.hypot(wayX, wayZ)
	if (way < 1e-4) return
	const over = ((left.x - first.x) * wayX + (left.z - first.z) * wayZ) / way - way * NEAREST
	if (over <= 0) return
	left.x -= (wayX / way) * over
	left.z -= (wayZ / way) * over
}

/** Puts a shot at a place, turned the way it came there */
function step(flight: ShotFlight, x: number, y: number, z: number): void {
	const flat = Math.hypot(x - flight.x, z - flight.z)
	if (flat > 1e-4) {
		flight.yaw = Math.atan2(x - flight.x, z - flight.z)
		flight.pitch = -Math.atan2(y - flight.y, flat)
	}
	flight.x = x
	flight.y = y
	flight.z = z
}
