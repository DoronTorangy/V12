/**
 * The mountain's shape. It climbs from the bottom of the play camera's screen to the top in four steps, each a wall that nobody walks up
 * but where a way is cut: the foot, where the coast's camp stands; Ashfoot, where the kilns' people live; the yards, where they work; the
 * shelf, where the Black Furnace is. Three ways go up: the road through the middle, the frozen lake in the west, the old tunnels in the east
 */
import type { GameMap, Vec2 } from '@v12-engine/engine'
import {
	along,
	blob,
	both,
	disc,
	distanceToLine,
	ease,
	either,
	type Field,
	flatten,
	nearestOnLine,
	raise,
	ridges,
	rough,
	sculpt,
	wander
} from '../lib'

/** How high each step is */
export const HIGH = { foot: 5, ashfoot: 10, lake: 8.5, yards: 18, shelf: 25 }

/** Where everything is: whole-map cells, x to the right of the screen and z up it */
export const AT = {
	camp: { x: 112, z: 46 },
	westVein: { x: 56, z: 54 },
	eastVein: { x: 168, z: 52 },
	lowerGate: { x: 109, z: 80 },
	ashfoot: { x: 112, z: 101 },
	greatGate: { x: 112, z: 128 },
	cinderyard: { x: 140, z: 150 },
	court: { x: 100, z: 151 },
	mothcamp: { x: 60, z: 149 },
	lake: { x: 58, z: 99 },
	tunnelMouth: { x: 165, z: 76 },
	sleepers: { x: 166, z: 109 },
	tunnelVent: { x: 187, z: 106 },
	tunnelEnd: { x: 166, z: 141 },
	kiln: { x: 112, z: 183 },
	kilnMouth: { x: 112, z: 199 }
} satisfies Record<string, Vec2>

/** The ways, from the foot up */
export const WAYS = {
	road: [
		{ x: 112, z: 60 },
		{ x: 105, z: 71 },
		AT.lowerGate,
		{ x: 113, z: 92 },
		{ x: 106, z: 111 },
		{ x: 112, z: 120 },
		AT.greatGate,
		{ x: 112, z: 139 }
	],
	crown: [
		{ x: 112, z: 139 },
		{ x: 107, z: 154 },
		{ x: 112, z: 168 },
		{ x: 112, z: 182 }
	],
	lakeside: [
		{ x: 98, z: 56 },
		{ x: 78, z: 61 },
		{ x: 64, z: 70 },
		{ x: 60, z: 83 }
	],
	lakehead: [
		{ x: 56, z: 113 },
		{ x: 52, z: 124 },
		{ x: 58, z: 137 }
	],
	silkway: [
		{ x: 70, z: 154 },
		{ x: 82, z: 165 },
		{ x: 92, z: 173 },
		{ x: 102, z: 181 }
	],
	oldrail: [{ x: 126, z: 56 }, { x: 146, z: 62 }, { x: 160, z: 68 }, AT.tunnelMouth],
	tunnel: [AT.tunnelMouth, { x: 174, z: 88 }, { x: 162, z: 98 }, AT.sleepers, { x: 176, z: 120 }, { x: 166, z: 130 }, AT.tunnelEnd],
	tunnelSide: [AT.sleepers, { x: 178, z: 104 }, AT.tunnelVent],
	yardway: [AT.tunnelEnd, { x: 155, z: 146 }, AT.cinderyard],
	court: [{ x: 74, z: 150 }, AT.court, { x: 126, z: 150 }]
} satisfies Record<string, Vec2[]>

/** The lake's ice, 1 in its middle */
export const lake: Field = (x, z) => {
	const shore = lakeShore(x, z)
	return ease(1.08, 0.92, Math.hypot((x - AT.lake.x) / 28, (z - AT.lake.z) / 17) + (shore - 0.5) * 0.3)
}
const lakeShore = rough(41, 16, 3)
/** The way up its bank, from the lakeside road */
const SLIPWAY: Vec2[] = [
	{ x: 60, z: 76 },
	{ x: 59, z: 93 }
]

/** Where the ice does not bear many: it is seen by its colour, and hearts of it are open water already */
export const thinIce: { name: string; x: number; z: number; radius: number }[] = [
	{ name: 'thin1', x: 47, z: 94, radius: 6 },
	{ name: 'thin2', x: 63, z: 101, radius: 6.5 },
	{ name: 'thin3', x: 50, z: 106, radius: 5 },
	{ name: 'thin4', x: 74, z: 96, radius: 5 }
]

/** The rock the tunnels go through, over the ground round it */
export const massif: Field = blob(171, 109, 33, { ragged: 0.12, edge: 5, seed: 8 })

/** How much of a step's wall is climbed at a place, 0 under it and 1 on top: `lies` is where the wall runs */
function step(lies: number, seed: number, over: number): Field {
	const wanders = rough(seed, 30, 3)
	return (x, z) => ease(-over / 2, over / 2, z - lies - (wanders(x, 7) - 0.5) * 34)
}

export function shape(map: GameMap): void {
	const { foot, ashfoot, yards, shelf } = HIGH
	const hills = rough(5, 26, 4)
	const crests = ridges(9, 46, 5)
	const [first, second, third] = [step(79, 11, 6), step(127, 23, 6), step(170, 37, 6)]
	sculpt(
		map,
		() => 1,
		(x, z) => foot + (ashfoot - foot) * first(x, z) + (yards - ashfoot) * second(x, z) + (shelf - yards) * third(x, z) + (hills(x, z) - 0.5) * 2.2
	)
	// Ashfoot has its back to the lake: who comes over the ice does not come through the village, nor the other way round
	raise(
		map,
		along(
			[
				{ x: 90, z: 78 },
				{ x: 88, z: 100 },
				{ x: 90, z: 130 }
			],
			3,
			5
		),
		(x, z) => 7 + crests(x * 1.6, z * 1.6) * 7
	)
	// the sides close in: ridges past the last thing one plays for, higher the further up the mountain
	const aside: Field = (x, z) => either(ease2(40, 14), ease2(184, 212))(x, z) * ease(10, 60, z)
	raise(map, aside, (x, z) => 8 + crests(x, z) * 16)
	// behind the Black Furnace there is only the mountain
	const behind: Field = (x, z) => {
		const aside = Math.abs(x - AT.kiln.x)
		return ease(-3, 24, Math.max(z - 197 - aside * 0.1, Math.min(z - 166, aside - 27)))
	}
	raise(map, behind, (x, z) => 14 + crests(x * 1.2, z) * 30)
	// and past the camp the land falls away towards the coast it came from
	raise(
		map,
		(_x, z) => ease(24, 2, z),
		(x, z) => crests(x, z) * 6 - 2
	)

	sculpt(map, lake, HIGH.lake)
	// (its south bank is a step of its own: the one place an army gets up onto the ice)
	sculpt(map, along(SLIPWAY, 7, 3), (_x, z) => HIGH.foot + 0.5 + (HIGH.lake - HIGH.foot - 0.5) * ease(SLIPWAY[0].z, SLIPWAY[1].z, z))
	flatten(map, AT.ashfoot, 15, { edge: 8, height: ashfoot })
	flatten(map, AT.court, 11, { edge: 6, height: yards })
	flatten(map, AT.greatGate, 5, { edge: 3, height: (ashfoot + yards) / 2 })
	flatten(map, AT.kiln, 17, { edge: 5, height: shelf })
	flatten(map, { x: AT.kiln.x - 12, z: AT.kiln.z }, 11, { edge: 5, height: shelf })
	flatten(map, { x: AT.kiln.x + 12, z: AT.kiln.z }, 11, { edge: 5, height: shelf })
	// the ground goes up inside the Black Furnace's stair, a little under its steps: whoever climbs it stands on them
	const { x: middle, z: mouth } = AT.kilnMouth
	const stair: Field = (x, z) => (Math.abs(x - middle) < 2.5 && z > mouth - 8 && z < mouth - 0.9 ? 1 : 0)
	sculpt(map, stair, (_x, z) => shelf + Math.max(0, Math.min(1, (z - mouth + 7.8) / 4.8)) * 3.5)
}

/** East or west of a line, eased: 0 at `from`, 1 at `to` */
const ease2 =
	(from: number, to: number): Field =>
	(x) =>
		ease(from, to, x)

/** How wide a tunnel's floor is, and how far from its middle the rock over it has its full height */
const TUNNEL = { wide: 5.5, open: 11 }

/**
 * The tunnels: rifts through the massif, whose roofs came down long ago. The rock stands low beside them, for the play camera to see
 * in, and high a little further off. Gives their floor as a field
 */
export function cutTunnels(map: GameMap): { floor: Field; lines: Vec2[][] } {
	const { foot, yards } = HIGH
	const [main, side] = [wander(WAYS.tunnel, 0.8, 3), wander(WAYS.tunnelSide, 0.8, 4)]
	const length = lengthOf(main)
	const climbs = (at: Vec2) => foot + 0.5 + (yards - foot - 0.5) * (nearestOnLine(main, at).along / length)
	const bottom = climbs(AT.sleepers)
	const crests = ridges(14, 22, 4)
	const hollows = [AT.sleepers, AT.tunnelVent]
	sculpt(map, massif, (x, z) => {
		const [far, along] = [distanceToLine(main, { x, z }), climbs({ x, z })]
		const near = Math.min(far, distanceToLine(side, { x, z }), ...hollows.map((at) => Math.hypot(x - at.x, z - at.z) - 3))
		return along + 4.5 + ease(TUNNEL.wide / 2 + 2, TUNNEL.open, near) * (5 + crests(x, z) * 9)
	})
	const edge = TUNNEL.wide / 2
	sculpt(
		map,
		(x, z) => ease(edge + 2.5, edge, distanceToLine(main, { x, z })),
		(x, z) => climbs({ x, z })
	)
	sculpt(map, (x, z) => ease(edge + 2.5, edge, distanceToLine(side, { x, z })), bottom)
	for (const at of hollows) flatten(map, at, 5.5, { edge: 2.5, height: bottom })
	const lines = [main, side]
	return { floor: either(...lines.map((line) => along(line, 5, 1.5)), ...hollows.map((at) => disc(at.x, at.z, 6.5, 1.5))), lines }
}
const lengthOf = (line: readonly Vec2[]) => line.reduce((sum, at, i) => (i ? sum + Math.hypot(at.x - line[i - 1].x, at.z - line[i - 1].z) : 0), 0)

/** Within the massif and off its floors */
export const insideRock = (floor: Field): Field => both(massif, (x, z) => 1 - floor(x, z))
