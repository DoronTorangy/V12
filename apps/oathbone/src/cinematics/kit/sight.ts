/**
 * Nothing stands before the faces of a shot. For each shot the kit looks, before it begins, along the ways its camera will look at the
 * people it is of, all through the shot, and has whatever is on them out of the picture from its first frame to its last: scenery, trees and
 * buildings taken out (their shadows stay), high grass opened, the game's own units hidden, and those of the film's people who nobody named.
 * What only the maker can mend (a hill in the way, somebody out of the frame) it says to the film's check
 */
import type { SightThing, StageSight } from '@v12-engine/client'
import type { Vec2 } from '@v12-engine/engine'
import type { Actor } from './actor'
import { isBeast } from './looks'
import { clamp, RADIANS } from './sums'

/** Where a camera is and which way it looks, for a moment of a shot */
export interface Lens {
	eye: { x: number; y: number; z: number }
	/** The way it looks, of length 1, what is to its right and what is up in its picture */
	ahead: { x: number; y: number; z: number }
	right: { x: number; y: number; z: number }
	up: { x: number; y: number; z: number }
	/** Half of what it takes in, up and across, as the tangents of the angles */
	high: number
	wide: number
	distance: number
}

/** The screen the lens fills, and the picture the bars leave of it */
const [SCREEN, PICTURE] = [16 / 9, 2.39]

/** The lens of a camera that stands so far from a point, `yaw` round and `pitch` down (radians) */
export function lensOf(point: { x: number; y: number; z: number }, view: { distance: number; yaw: number; pitch: number; lens: number }): Lens {
	const [sin, cos, down, level] = [Math.sin(view.yaw), Math.cos(view.yaw), Math.sin(view.pitch), Math.cos(view.pitch)]
	const ahead = { x: sin * level, y: -down, z: cos * level }
	const high = Math.tan((view.lens * RADIANS) / 2)
	return {
		eye: { x: point.x - ahead.x * view.distance, y: point.y - ahead.y * view.distance, z: point.z - ahead.z * view.distance },
		ahead,
		right: { x: cos, y: 0, z: -sin },
		up: { x: sin * down, y: level, z: cos * down },
		high: (high * SCREEN) / PICTURE,
		wide: high * SCREEN,
		distance: view.distance
	}
}

/** Where a point is in a lens's picture: across and up from its middle (1 at its edges), and how far ahead. Behind it, `ahead` is under 0 */
export function seenAt(lens: Lens, at: { x: number; y: number; z: number }): { across: number; up: number; ahead: number } {
	const [x, y, z] = [at.x - lens.eye.x, at.y - lens.eye.y, at.z - lens.eye.z]
	const of = (way: { x: number; y: number; z: number }) => x * way.x + y * way.y + z * way.z
	const ahead = of(lens.ahead)
	const far = Math.max(Math.abs(ahead), 1e-3)
	return { across: of(lens.right) / far / lens.wide, up: of(lens.up) / far / lens.high, ahead }
}

/** What the kit does for a shot, and what it could not */
export interface Clearing {
	things: SightThing[]
	grass: (Vec2 & { radius: number })[]
	units: number[]
	actors: Actor[]
	/** For the film's check: how much of the shot a subject's face is out of the frame, and behind the ground */
	subjects: { who: string; actor: Actor; out: number; buried: number }[]
}

/** How much of a shot somebody has to stand in the way for to be left out of it */
const OFTEN = 0.25
/** Metres round a lens in which nobody else stands */
const IN_ITS_FACE = 0.9
/** Metres that what somebody holds reaches from them */
const HOLDS = 1.3
/** How high grass may grow */
const GRASS = 1.35
const MOST_GRASS = 7

const inPicture = (seen: { ahead: number; across: number; up: number }) => seen.ahead >= 0.2 && Math.abs(seen.across) <= 1 && Math.abs(seen.up) <= 1

/** Works out what is in the way of a shot: `lenses` its camera at some of its moments, with the world's seconds of them */
/** What of the map stands before a lens at some moments, nearer than what it looks at, and reaches higher in the picture than `over` (-1 to 1) */
export function standingBefore(sight: StageSight, lenses: readonly Lens[], over: number): SightThing[] {
	const found = new Map<string, SightThing>()
	for (const { eye, ahead, right, up, wide, high, distance } of lenses)
		for (const across of [-0.9, -0.6, -0.3, 0, 0.3, 0.6, 0.9])
			for (let level = over; level < 1; level += 0.25) {
				const to = (axis: 'x' | 'y' | 'z') => eye[axis] + (ahead[axis] + right[axis] * across * wide + up[axis] * level * high) * distance * 0.8
				const known = (each: SightThing) => found.has(each.kind + each.id) || each.kind === 'unit'
				for (const thing of sight.between(eye, { x: to('x'), y: to('y'), z: to('z') }, known)) found.set(thing.kind + thing.id, thing)
			}
	return [...found.values()]
}

export function clearingFor(
	sight: StageSight | undefined,
	moments: readonly { world: number; lens: Lens }[],
	subjects: readonly Actor[],
	everyone: readonly Actor[],
	keep: ReadonlySet<Actor>,
	/** Nobody else is before them at all, not at the picture's edge either: a close shot */
	alone = false
): Clearing {
	const things = new Map<string, SightThing>()
	const units = new Set<number>()
	const grass: Clearing['grass'] = []
	const stands = new Map<Actor, number>()
	/** Who stands beside the picture at some moment, nearer than the subject; and who is in it at any */
	const beside = new Set<Actor>()
	const within = new Set<Actor>()
	const told = new Map(subjects.map((actor) => [actor, { out: 0, buried: 0 }]))
	const ground = (x: number, z: number) => sight?.ground(x, z) ?? 0
	const found = (from: Lens['eye'], to: Lens['eye']) => {
		if (!sight) return
		for (const thing of sight.between(
			from,
			to,
			(each) => things.has(each.kind + each.id) || (each.kind === 'unit' && (each.id < 0 || units.has(each.id)))
		)) {
			if (thing.kind === 'unit') units.add(thing.id)
			else things.set(thing.kind + thing.id, thing)
		}
	}
	const opened = (at: Vec2, radius: number) => {
		if (grass.length < MOST_GRASS && grass.every((one) => Math.hypot(one.x - at.x, one.z - at.z) > radius * 0.8))
			grass.push({ x: at.x, z: at.z, radius })
	}
	for (const { world, lens } of moments) {
		const { eye } = lens
		const blocking = new Set<Actor>()
		for (const subject of subjects) {
			if (!subject.seen(world)) continue
			const place = subject.place(world)
			const foot = ground(place.x, place.z) + subject.high(world)
			const lies = subject.down(world)
			const face = { ...place, y: foot + subject.eyesAt(world) }
			const seen = seenAt(lens, face)
			const record = told.get(subject)!
			// (a beast is seen by its body, not by a face)
			const broad = isBeast(subject.type) && inPicture(seenAt(lens, { ...place, y: foot + subject.tall * 0.5 }))
			if (!inPicture(seen) && !broad) {
				record.out++
				continue
			}
			const far = Math.hypot(face.x - eye.x, face.y - eye.y, face.z - eye.z)
			// (short of them: what they hold and stand against is not in their way)
			const near = (at: typeof face, short = 0.45) => {
				const t = Math.max(1 - short / far, 0.2)
				return { x: eye.x + (at.x - eye.x) * t, y: eye.y + (at.y - eye.y) * t, z: eye.z + (at.z - eye.z) * t }
			}
			const aside = subject.round * 0.6
			const points = [
				face,
				{ ...face, x: face.x + lens.right.x * aside, z: face.z + lens.right.z * aside },
				{ ...face, x: face.x - lens.right.x * aside, z: face.z - lens.right.z * aside },
				{ ...place, y: foot + subject.eyesAt(world) * 0.6 },
				// (a fence before their legs, where the picture has them)
				...(lies || seenAt(lens, { ...place, y: foot + subject.tall * 0.3 }).up < -1 ? [] : [{ ...place, y: foot + subject.tall * 0.3 }])
			]
			for (const point of points) found(eye, near(point))
			// the ground itself, and the grass on it
			const breast = near(points[3])
			let buried = false
			for (let step = 1; step <= 12; step++) {
				const t = step / 12
				const at = { x: eye.x + (breast.x - eye.x) * t, z: eye.z + (breast.z - eye.z) * t }
				const over = ground(at.x, at.z)
				if (eye.y + (face.y - eye.y) * t < over) buried = true
				if (eye.y + (breast.y - eye.y) * t < over + GRASS && far * (1 - t) > 0.8) opened(at, 1.7)
			}
			if (buried) record.buried++
			for (const other of everyone) {
				if (other === subject || keep.has(other) || blocking.has(other) || !other.seen(world)) continue
				if (points.some((point) => stoodBefore(other, world, eye, point, ground))) blocking.add(other)
			}
		}
		// who is not in the picture, and holds what is: a hammer before a face
		const first = subjects.find((each) => each.seen(world))
		if (first) {
			const there = first.place(world)
			const far = seenAt(lens, { ...there, y: eye.y }).ahead
			for (const other of everyone) {
				if (keep.has(other) || subjects.includes(other) || !other.seen(world)) continue
				const seen = seenAt(lens, { ...other.place(world), y: eye.y })
				// (how far the middle of them is over the picture's edge: half of a body before the lens is no more wanted there than its hammer)
				const edge = (Math.abs(seen.across) - 1) * lens.wide * seen.ahead
				if (seen.ahead > 0 && edge < 0) within.add(other)
				else if (seen.ahead > 0 && seen.ahead < far * 0.7 && edge < other.round + HOLDS) beside.add(other)
			}
		}
		if (alone && subjects[0]?.seen(world)) {
			const there = subjects[0].place(world)
			const far = seenAt(lens, { ...there, y: eye.y }).ahead
			for (const other of everyone) {
				if (keep.has(other) || !other.seen(world)) continue
				const at = other.place(world)
				const seen = seenAt(lens, { ...at, y: eye.y })
				// (what they hold reaches a metre and more)
				if (
					seen.ahead > -1 &&
					seen.ahead < far - 0.4 &&
					Math.abs(seen.across) * lens.wide * Math.max(seen.ahead, 0) < lens.wide * Math.max(seen.ahead, 0) + other.round + 1.2
				)
					blocking.add(other)
			}
		}
		// what hangs right before the glass, wherever in the picture it is
		if (subjects.length) {
			const reach = Math.min(lens.distance * 0.3, 3.5)
			for (const across of [-0.8, -0.4, 0, 0.4, 0.8])
				for (const up of [-0.7, 0, 0.7]) {
					const way = (axis: 'x' | 'y' | 'z') =>
						eye[axis] + (lens.ahead[axis] + lens.right[axis] * across * lens.wide + lens.up[axis] * up * lens.high) * reach
					found(eye, { x: way('x'), y: way('y'), z: way('z') })
				}
			for (const other of everyone) {
				if (keep.has(other) || !other.seen(world)) continue
				const at = other.place(world)
				const foot = ground(at.x, at.z) + other.high(world)
				if (eye.y > foot - 0.2 && eye.y < foot + other.tall + 0.3 && Math.hypot(at.x - eye.x, at.z - eye.z) < IN_ITS_FACE + other.round)
					blocking.add(other)
			}
		}
		for (const other of blocking) stands.set(other, (stands.get(other) ?? 0) + 1)
	}
	const count = Math.max(moments.length, 1)
	return {
		things: [...things.values()],
		grass,
		units: [...units],
		actors: [
			...new Set([
				...[...stands].filter(([, times]) => times / count >= OFTEN).map(([actor]) => actor),
				...[...beside].filter((actor) => !within.has(actor))
			])
		],
		subjects: [...told].map(([actor, { out, buried }]) => ({ who: actor.type ?? 'somebody', actor, out: out / count, buried: buried / count }))
	}
}

/** Whether somebody stands on the way from an eye to a point, short of it */
function stoodBefore(other: Actor, world: number, eye: Lens['eye'], point: Lens['eye'], ground: (x: number, z: number) => number): boolean {
	const at = other.place(world)
	const [x, z] = [point.x - eye.x, point.z - eye.z]
	const long = Math.hypot(x, z)
	if (long < 1e-3) return false
	const along = clamp(((at.x - eye.x) * x + (at.z - eye.z) * z) / (long * long))
	// (whoever stands against them is with them, not before them)
	if (along <= 0 || along * long > long - 0.5) return false
	if (Math.hypot(eye.x + x * along - at.x, eye.z + z * along - at.z) > other.round * 0.8) return false
	const height = eye.y + (point.y - eye.y) * along - ground(at.x, at.z) - other.high(world)
	return height > 0 && height < (other.down(world) ? 0.5 : other.tall)
}
