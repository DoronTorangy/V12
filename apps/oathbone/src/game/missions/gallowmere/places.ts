/**
 * Where everything of "The Black Accord" is, which its map, its rules and its films all read. Gallowmere stands across the only road north, and
 * one takes it from the south up, behind one wall after another:
 *
 *	camps       Coldforge's right of nothing: the road is between it and the Dreadmarrow, who have pitched theirs in the west
 *	field       what four hundred years of sieges have left before the wall: trenches, burnt farms, gallows
 *	outer wall  black stone from rock to rock, the gate in its middle, and two places where it was broken before and never mended well
 *	town        four quarters round a crossing, a tower in each
 *	inner wall  and its gate, over the town
 *	ward        the hall, the square, the chapel
 *
 * The south door is a small one, far in the east of the outer wall: behind it a path goes down to the lowlands
 */
import { type LineDef, type Vec2, type World } from '@v12-engine/engine'
import type { Speaker } from '../../../cast'
import { PLAYER } from '../../../ids'
import type { Word } from '../../../words/en'

export const MARGIN = 30
export const WIDTH = 216
export const DEPTH = 208
/** A place by its cells in the played part */
export const at = (x: number, z: number): Vec2 => ({ x: x + MARGIN, z: z + MARGIN })

export const FLOOR = 5
export const TOWN = 5.6
export const WARD = 9
/** How high the bank behind the outer wall is over the town: who stands on it looks over the merlons */
export const BANK = 3.9

/** The two camps, one on each side of the road */
export const CAMP = at(86, 28)
export const DREAD_CAMP = at(42, 32)
export const ROAD_X = 108 + MARGIN

/** The outer wall: a row of pieces six long on each side of the gate */
export const OUTER_Z = 84 + MARGIN
export const GATE = at(108, 84)
/** The leaves and half their towers, from the gate's middle */
export const GATE_HALF = 5.3
export const PIECE = 6
export const PIECES = 14
/** The middle of a piece of the outer wall: `w0` is beside the gate on its west, `e13` the last one in the east */
export const piece = (side: 'w' | 'e', k: number): Vec2 => ({
	x: GATE.x + (side === 'w' ? -1 : 1) * (GATE_HALF + PIECE * (k + 0.5)),
	z: OUTER_Z
})
export const WEST_END = GATE.x - GATE_HALF - PIECE * PIECES
export const EAST_END = GATE.x + GATE_HALF + PIECE * PIECES
/** Where it was broken once and only patched: the Dreadmarrow go in at the west one, the east one is the player's if they find it */
export const WEAK = { west: piece('w', 6), east: piece('e', 5) } as const
export const SOUTH_DOOR = piece('e', 10)

/** The four towers, in the order in which one comes to them, each with its quarter of the town */
export const TOWERS = [at(70, 109), at(146, 109), at(82, 137), at(134, 137)] as const
export const QUARTERS = [
	{ name: 'west', x0: 22, x1: 104, z0: 97, z1: 119 },
	{ name: 'east', x0: 112, x1: 194, z0: 97, z1: 119 },
	{ name: 'north-west', x0: 22, x1: 104, z0: 126, z1: 149 },
	{ name: 'north-east', x0: 112, x1: 194, z0: 126, z1: 149 }
].map(({ name, x0, x1, z0, z1 }) => ({ name, x0: x0 + MARGIN, x1: x1 + MARGIN, z0: z0 + MARGIN, z1: z1 + MARGIN }))

/** Where the two streets of the town cross, and its other gate, on the road to Lantern Harbor */
export const CROSSING = at(108, 122.5)
export const HARBOR_GATE = { x: EAST_END, z: 122.5 + MARGIN }
export const HARBOR_ROAD = at(209, 122.5)

/** The bell at the crossing: it is rung from the first sight of them until there is nobody to ring it */
export const BELL = at(100.6, 117)

/** The inner wall round the upper ward: its front, its sides, its back */
export const INNER_Z = 152 + MARGIN
export const GREAT_GATE = at(108, 152)
export const INNER_PIECES = 6
export const INNER_WEST = GREAT_GATE.x - GATE_HALF - PIECE * INNER_PIECES
export const INNER_EAST = GREAT_GATE.x + GATE_HALF + PIECE * INNER_PIECES
export const INNER_BACK = INNER_Z + PIECE * 8

export const HALL = at(84, 179)
export const SQUARE = at(108, 172)
export const CHAPEL = at(108, 190)

/** The way out of the south door, down to the lowlands */
export const WAY_OUT = [at(176.3, 88), at(176.3, 78), at(181, 66), at(192, 54), at(203, 46), at(212, 43)] as const
export const OUT = at(209, 44)

/** Set apart in the margin, for the films: the nursery, the furnaces under it, the graves behind the mountain */
export const NURSERY = { x: 130, z: 10 } as const
export const FURNACES = { x: 62, z: 11 } as const
/** What the chapel is within: for the film alone */
export const ALTAR = { x: 168, z: 11 }
export const GRAVES = { x: 206, z: 11 } as const

// ---- what everybody says

/** A line, by who says it; short ones are over sooner */
export const says = (speaker: Speaker, text: Word, seconds = 3): LineDef => ({ speaker, text, seconds })
/** One line on the field, for which nothing waits */
export const calls = (world: World, speaker: Speaker, text: Word, seconds = 3): void => void world.dialog.say(PLAYER, { speaker, text, seconds })
export const ashkaOf = (world: World) => world.named('ashka')
export const omaOf = (world: World) => world.named('oma')
