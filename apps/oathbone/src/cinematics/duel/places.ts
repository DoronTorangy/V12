/**
 * Where everything of the duel is (`design/duel.md`): one hill, its top bare and flat, and two ways down from it into the fog. Read by the map's
 * script (`scripts/maps/duel.ts`), the storm, the loose things and the shots: a number changed here is changed for all of them
 */
import type { Vec2 } from '@v12-engine/engine'

/** The middle of the hill's top: what two bodies do together is played on it (the stage) */
export const C: Vec2 = { x: 100, z: 100 }
/** Metres of the map to one of the stage: how much larger the fighters are drawn than they are made */
export const K = 1.7

/** How far round C the top is flat, how much further the slope goes, and how high it all is over the land round it */
export const TOP = 18
export const SLOPE = 22
export const HIGH = 9
/** The height of the land at the hill's foot, and of the top */
export const LAND = 5
export const GROUND = LAND + HIGH

/** Whose colours are worn on the hill: the four peoples on one side, and what came against all of them on the other */
export const SIDES = { salt: 1, kiln: 2, wind: 3, moth: 4, dread: 5 } as const

/** Within this of C nothing lies higher than `LOW`: they fight there */
export const CLEAR = 9
export const LOW = 0.35

/** The armies' ways, straight out from the top: his to the east, theirs to the west. So wide, and with nothing on them that stands */
export const WAY = 14
/** Where the first line of each stands at the end, and where they come out of the fog from, along x from C */
export const FRONT = 13
export const HIDDEN = 50

/** A point of the stage (metres of the rigs, C its middle, x to the east, z to the north) on the map */
export const staged = (x: number, z: number): Vec2 => ({ x: C.x + x * K, z: C.z + z * K })
/** A place from C: so many degrees round (0 north, 90 east), so far */
export const round = (degrees: number, far: number): Vec2 => ({
	x: C.x + Math.sin((degrees * Math.PI) / 180) * far,
	z: C.z + Math.cos((degrees * Math.PI) / 180) * far
})
/** How far a place is from C */
export const fromC = (at: Vec2): number => Math.hypot(at.x - C.x, at.z - C.z)
/** Whether a place is on one of the two ways (within `edge` of it, below 0 for well inside) */
export const onWay = (at: Vec2, edge = 0): boolean => Math.abs(at.z - C.z) < WAY / 2 + edge && Math.abs(at.x - C.x) > CLEAR

/** Where standing water lies on the top, from C: where, how long, how wide (half of each), turned so far. The map hollows the ground there, the storm fills it */
export const PUDDLES: readonly { x: number; z: number; long: number; wide: number; turned: number }[] = [
	{ x: -2.6, z: 3.1, long: 2.5, wide: 1.2, turned: 0.4 },
	{ x: 3.4, z: 1.2, long: 1.9, wide: 1, turned: -0.5 },
	{ x: 0.6, z: -3.6, long: 2.8, wide: 1.1, turned: 0.15 },
	{ x: -6.1, z: -1.8, long: 1.8, wide: 1.3, turned: 1.1 },
	{ x: 6.9, z: -4.2, long: 2.4, wide: 1.2, turned: 0.7 },
	{ x: 1.8, z: 7.4, long: 3, wide: 1.3, turned: -0.2 },
	{ x: -7.6, z: 6.6, long: 2, wide: 1.1, turned: 0.9 },
	{ x: 8.8, z: 5.4, long: 2.2, wide: 1.4, turned: 0.3 },
	{ x: -4.2, z: -8.4, long: 2.6, wide: 1.2, turned: -0.6 },
	{ x: 11.8, z: 0.6, long: 2.6, wide: 1.5, turned: 1.4 },
	{ x: -12.2, z: 1, long: 2.8, wide: 1.4, turned: 1.5 },
	{ x: 4.6, z: 12.4, long: 2.4, wide: 1.4, turned: 0.6 },
	{ x: -3, z: 13.2, long: 2, wide: 1.1, turned: -0.8 },
	{ x: 5.2, z: -11.8, long: 2.6, wide: 1.2, turned: 0.2 }
]
