/**
 * Where things are on the prologue's map, in cells: said once, for the script that makes the land (`scripts/maps/prologue.ts`) and for
 * the film that plays on it. North is up the map (+z). The hill stands north of the field; the stream comes down from the mountains
 * in the north-east, round the hill's west foot and away to the coast in the south-west
 */
import type { Vec2 } from '@v12-engine/engine'

export const at = (x: number, z: number): Vec2 => ({ x, z })
/** A heading from degrees: 0 looks up the map, 90 to the east */
export const towards = (degrees: number): number => (degrees * Math.PI) / 180
/** A place so far from another, in a direction (degrees, as a compass has them) */
export const out = (from: Vec2, degrees: number, far: number): Vec2 => ({
	x: from.x + Math.sin(towards(degrees)) * far,
	z: from.z + Math.cos(towards(degrees)) * far
})
/** The heading from a place to another, in radians */
export const heading = (from: Vec2, to: Vec2): number => Math.atan2(to.x - from.x, to.z - from.z)

/** The hill that is taken again and again, and the one tree on it */
export const HILL = at(96, 108)
export const TREE = at(95.2, 108.6)
/** How far the hill reaches, and how high it stands over the field */
export const HILL_REACH = 18
export const HILL_HIGH = 6
/** The middle of the field under it, where they fight */
export const FIELD = at(96, 84)

/** The old stone at the field's edge: the camera passes behind it once a round, and comes out in another year */
export const STONE_LIES = 218
/** How far from the hill's middle the camera goes round, and how far inside its way the stone stands */
export const ROUND = 33
export const STONE = out(HILL, STONE_LIES, ROUND - 2.2)

/** The stream, from where it comes out of the fog to where it leaves into it */
export const STREAM = [at(124, 182), at(108, 156), at(84, 138), at(71, 120), at(66, 104), at(68, 90), at(66, 76), at(54, 60), at(38, 44), at(18, 26)]

/** The three ridges the three peoples come over, and where each of them stops in the field */
export const RIDGES = {
	salt: { crest: at(86, 49), stops: at(89, 76), lies: 196 },
	kiln: { crest: at(137, 112), stops: at(106, 88), lies: 62 },
	wind: { crest: at(133, 62), stops: at(104, 78), lies: 124 }
} as const

/** The mud by the stone where the two young ones fight at the end */
export const DUEL = out(STONE, 110, 6.5)

/** Where the cut through the earth stands, out in the fog behind the north ridge: nothing looks there until the camera goes under the grass */
export const EARTH = at(96, 168)
