/**
 * A flood as it is seen: a wall of brown water that goes along a way over whatever lies lower than it, and settles behind its
 * front, or a tide that creeps (`front: 0`). It only draws: the rules' own is `game/lib/tide.ts`, which it follows in play
 * (`followTide`); films lay it by their second (`cinematics/flood.ts`)
 */
import type { Vec2 } from '@v12-engine/engine'
import type { Rgb } from './settings'

export interface FloodLook {
	/** The way it goes, over the map: from where it comes in to where it ends */
	path: readonly Vec2[]
	/** How far across the ground it reaches, both sides together, in cells */
	width: number
	/** Where it bursts through something narrower: how wide it is there, and how far on it has its whole width */
	mouth?: { width: number; opens: number }
	/** How high it stands where it comes in from, while it still pours: higher than `surface`. None when left out */
	pours?: number
	/** How high it stands once it has settled, as the ground's own heights are */
	surface: number
	/** How high its front stands over the ground it runs on, in cells: 0 is a tide that creeps in */
	front: number
	/** Its colour low down, where it takes the ground with it: the brown of the fields when left out. Above that it is the sea's */
	color?: Rgb
	/** How much of a wreck floats on it, 0..1: 1 when left out */
	wreck?: number
	/** What stands in its way, houses and piers: its front bursts upon each as it comes to it */
	strikes?: readonly { x: number; z: number; radius: number }[]
	/** A gap it first shoots out of, before it is a front: its middle at its sill, how wide and how high it is */
	jet?: Vec2 & { width: number; height: number }
}
export const MUD: Rgb = [0.19, 0.155, 0.11]

/** How far along a way a place lies, straight on past both its ends, and how far beside it */
export function alongPath(path: readonly Vec2[], x: number, z: number): { along: number; aside: number } {
	const { along, side } = sideOf(path, x, z)
	return { along, aside: Math.abs(side) }
}

/** The same, with which side of the way it is on: over 0 where the way's right hand is, for a way towards +x */
function sideOf(path: readonly Vec2[], x: number, z: number): { along: number; side: number } {
	let best = { along: 0, side: Infinity }
	let [from, nearest] = [0, Infinity]
	for (let i = 1; i < path.length; i++) {
		const [a, b] = [path[i - 1], path[i]]
		const long = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6
		const [wayX, wayZ] = [(b.x - a.x) / long, (b.z - a.z) / long]
		const on = (x - a.x) * wayX + (z - a.z) * wayZ
		const held = Math.min(Math.max(on, 0), long)
		const away = Math.hypot(x - a.x - wayX * held, z - a.z - wayZ * held)
		if (away < nearest) {
			nearest = away
			const past = (i === 1 && on < 0) || (i === path.length - 1 && on > long)
			const beside = (z - a.z) * wayX - (x - a.x) * wayZ
			best = past ? { along: from + on, side: beside } : { along: from + held, side: beside < 0 ? -away : away }
		}
		from += long
	}
	return best
}

/** Where a way is so far along it, and which way it goes there; straight on past both its ends */
export function pathPoint(path: readonly Vec2[], along: number): Vec2 & { wayX: number; wayZ: number } {
	let left = along
	for (let i = 1; ; i++) {
		const [a, b] = [path[i - 1], path[i]]
		const long = Math.hypot(b.x - a.x, b.z - a.z) || 1e-6
		if (left > long && i < path.length - 1) {
			left -= long
			continue
		}
		const [wayX, wayZ] = [(b.x - a.x) / long, (b.z - a.z) / long]
		return { x: a.x + wayX * left, z: a.z + wayZ * left, wayX, wayZ }
	}
}

const smooth = (from: number, to: number, x: number) => {
	const t = Math.min(Math.max((x - from) / (to - from), 0), 1)
	return t * t * (3 - 2 * t)
}

/** How far across a flood reaches so far along its way */
function widthOf({ width, mouth }: FloodLook, along: number): number {
	if (!mouth) return width
	return mouth.width + (width - mouth.width) * smooth(0, 1, along / mouth.opens)
}

/** Its front is no line: how far ahead tongues of it run at a place, and bays hang back (under 0) */
export function tongues(along: number, side: number): number {
	const wander = side * 0.16 + 1.3 * Math.sin(along * 0.06 + 0.7)
	const all = 2.6 * Math.sin(wander) + 1.7 * Math.sin(side * 0.37 - along * 0.05 + 2) + 0.7 * Math.sin(side * 0.93 + along * 0.13 + 4)
	return all * smooth(0, 22, along)
}

/** How far a flood's front has to have come (`at`) to reach a place */
export function reaches(look: FloodLook, x: number, z: number): number {
	const { along, side } = sideOf(look.path, x, z)
	const aside = Math.abs(side)
	// (a tide that creeps is stiller at its edge)
	return along + aside ** 2 * 0.0012 + Math.max(aside - widthOf(look, along) / 2, 0) * 6 - tongues(along, side) * (look.front > 0 ? 1 : 0.6)
}

/** How high its front stands so far across it, of what it is said to: highest in the middle, and nowhere even. `CREST` in the shader */
export function crest(side: number, width: number, at: number): number {
	const middle = 1.16 - 0.66 * smooth(0.08, 0.95, Math.abs(side) / Math.max(width / 2, 1))
	return (
		middle *
		(1 + 0.18 * Math.sin(side * 0.21 + at * 0.07 + 1) + 0.1 * Math.sin(side * 0.47 - at * 0.11 + 2.4) + 0.03 * Math.sin(side * 1.07 + at * 0.19))
	)
}
export const CREST = /* wgsl */ `
fn crestAt(side: f32) -> f32 {
	let at = far.flood.y;
	let middle = 1.16 - 0.66 * smoothstep(0.08, 0.95, abs(side) / max(far.front.z * 0.5, 1.0));
	return middle * (1.0 + 0.18 * sin(side * 0.21 + at * 0.07 + 1.0) + 0.1 * sin(side * 0.47 - at * 0.11 + 2.4) + 0.03 * sin(side * 1.07 + at * 0.19));
}
`

/** The flood there is just now, told by whoever has one and read each frame by the water */
export class Flood {
	look?: FloodLook
	/** How far its front has come along its way, and how much at rest it is: 1 is a lake */
	at = 0
	rest = 0
	/** How fast its front goes, in cells a second */
	speed = 0
	/** The seconds its waves and its spray go by, where they are not the sea's: a film's, which may go slowly */
	clock?: number
	/** The rules' own water is rising behind it: it is drawn as this alone until that stands still */
	rising = false
	/** What stands in the sea, for the spray it throws up */
	rocks: readonly { x: number; z: number; radius: number }[] = []
	/** Counted up with each other look */
	version = 0

	/** How far across it reaches so far along its way */
	widthAt(along: number): number {
		return this.look ? widthOf(this.look, along) : 0
	}

	/**
	 * How high its water stands at a place whose ground is so high, for whoever is carried by it: nothing where it has not come
	 * (or goes round). Near enough what is drawn (`floodAt` of `seaShader.ts`), less its small waves
	 */
	heightAt(x: number, z: number, ground: number): number | undefined {
		const { look, at, rest } = this
		if (!look) return undefined
		const { along } = alongPath(look.path, x, z)
		const behind = at - reaches(look, x, z)
		if (behind < 0 || (along < 0 && look.pours !== undefined)) return undefined
		const settled = smooth(4, 34, behind)
		const front = pathPoint(look.path, at)
		const side = (z - front.z) * front.wayX - (x - front.x) * front.wayZ
		const wall = Math.min(ground, look.surface) + look.front * (1 - rest) * crest(side, this.widthAt(at), at)
		const pouring = look.pours === undefined ? -Infinity : look.pours + (look.surface - look.pours) * smooth(0, 26, along)
		const level = Math.max(wall + (look.surface - wall) * settled, pouring * (1 - rest) + look.surface * rest)
		return level > ground ? level : undefined
	}

	/** Lays it (or the same again), its front so far along. None: it is gone, at once */
	lay(look?: FloodLook, at = 0, rest = 0, speed = 0, clock?: number): void {
		if (look !== this.look) this.version++
		Object.assign(this, { look, at, rest, speed, clock })
	}

	/** For each vertex of the map: how far its front has to come to be there */
	field(vertsX: number, vertsZ: number): Float32Array {
		const out = new Float32Array(vertsX * vertsZ)
		const { look } = this
		if (!look) return out
		for (let z = 0; z < vertsZ; z++) {
			for (let x = 0; x < vertsX; x++) out[z * vertsX + x] = reaches(look, x, z)
		}
		return out
	}
}

/** The one flood of the game: there is one client a page */
export const flood = new Flood()
