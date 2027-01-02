/** What a side does together once the lanes are broken: a push down one lane with the wave, or to where a tower of its own is falling */
import type { Entity } from '@v12-engine/engine'
import { CORE } from '../units'
import { far, placeOfSeat, within } from './lanes'
import { LANES_HOLD, type Mind } from './mind'
import { type LaneNow, might, type Plan, shareOf, type Sight } from './sight'

/** Seconds between two thoughts about it, and how long a push is kept up */
const [EVERY, PUSH] = [2, 50]
/** Of so many seconds, the last part is for the lanes and the camps: gold does not come to a side that walks about together */
const ROUND = 85
/** From here on a match is brought to its end */
const LATE = 21 * 60

export function planOf(mind: Mind): Plan | undefined {
	const { sight, world, player } = mind
	if (sight.lanes.length < 2) return undefined
	if (world.time - sight.agreed.thought >= EVERY || world.time < sight.agreed.thought) {
		sight.agreed.thought = world.time
		sight.agreed.plan = agree(sight, sight.agreed.plan)
	}
	const { plan } = sight.agreed
	return plan?.who.has(player) ? plan : undefined
}

const fit = (one: Entity) => shareOf(one) > 0.45

function agree(sight: Sight, was: Plan | undefined): Plan | undefined {
	const { world } = sight
	// a tower of its own with heroes of theirs at it: as many as they are, and one more
	for (const now of sight.on) {
		const [wall] = now.ourWalls.filter(({ sheltered }) => !sheltered)
		if (!wall || now.theirFront === undefined || now.theirFront > wall.at + 7) continue
		const foes = sight.foesNear(wall.one.pos, 15).length
		if (!foes && now.theirs.length < 7) continue
		// while the lanes hold each sees to its own, unless they come in numbers
		if (world.time < LANES_HOLD && foes < 3) continue
		const near = sight.ours.filter(fit).sort((a, b) => far(a.pos, wall.one.pos) - far(b.pos, wall.one.pos))
		const who = near.slice(0, Math.max(1, foes + 1))
		const strength = who.reduce((sum, hero) => sum + might(world, hero), 0)
		const theirs = sight.foesNear(wall.one.pos, 15).reduce((sum, hero) => sum + might(world, hero), 0)
		if (strength < theirs * 0.7 && wall.one.def.id !== CORE) continue
		return { what: 'defend', lane: now.lane, at: wall.one.pos, who: new Set(who.map(({ owner }) => owner)), until: world.time + 8 }
	}
	if (world.time < LANES_HOLD) return undefined
	const up = sight.ours.filter(fit)
	const ahead = up.length - (5 - fallenOf(sight))
	if (was?.what === 'push' && world.time < was.until && up.length >= 3 && ahead > -2) {
		const lane = sight.laneNow(was.lane)
		if (lane.theirWalls.length) return { ...was, who: whoPushes(up, ahead, world.time > LATE + 240) }
	}
	// more of its own up than of theirs: the time to take something. Else now and then all the same, and late in a match always
	const late = world.time > LATE
	if (up.length < 3 || ahead < 0 || (ahead < 2 && !late && world.time % ROUND > PUSH)) return undefined
	const best = [...sight.on].sort((a, b) => worth(sight, b, up) - worth(sight, a, up))[0]
	if (!best.theirWalls.length) return undefined
	return {
		what: 'push',
		lane: best.lane,
		at: best.theirWalls[0].one.pos,
		who: whoPushes(up, ahead, world.time > LATE + 240),
		until: world.time + PUSH
	}
}

/** Whoever is down is told to everybody: how many of theirs */
const fallenOf = (sight: Sight): number => {
	const { world, team } = sight
	let up = 0
	for (const player of world.players.values()) if (!player.neutral && player.team !== team && player.id <= 10 && sight.standing(player.id)) up++
	return 5 - up
}

/** All but the one at the top, who keeps a lane of their own busy; with two more than they are, everybody */
const whoPushes = (up: readonly Entity[], ahead: number, all: boolean): ReadonlySet<number> =>
	new Set(up.filter(({ owner }) => all || ahead >= 2 || placeOfSeat(owner) !== 0).map(({ owner }) => owner))

/** What a lane is worth pushing: few walls left on it, its wave far along, its own near */
function worth(sight: Sight, now: LaneNow, up: readonly Entity[]): number {
	const at = now.lane.at(now.front ?? 20)
	const walls = now.theirWalls.length
	const near = up.filter(({ pos }) => within(pos, at, 35)).length
	return (
		(now.front ?? 0) / now.lane.length -
		walls * 0.12 +
		near * 0.08 +
		(now.lane.length <= Math.min(...sight.lanes.map(({ length }) => length)) ? 0.12 : 0) -
		sight.foesNear(at, 14).length * 0.05
	)
}
