/**
 * Holding a lane: behind one's own wave, out of reach of their tower, in reach of who is about to fall. The last blow is what pays, so that is what a
 * computer waits for; in between it stands where it is safe
 */
import { type Entity, fighting, statsOf, type Vec2 } from '@v12-engine/engine'
import { LAST_HIT } from '../numbers'
import { far, type Lane, within } from './lanes'
import { type Mind, TOWER_REACH } from './mind'
import { aimsAt, type LaneNow, type Wall } from './sight'
import { useSomething } from './spells'

/** The one at the bottom, and who walks with them */
const [CARRY, HELPER] = [3, 4]
/** How near the two stay */
const TOGETHER = 13
/** Nobody of theirs seen about for so long, and it takes the wave with it */
const QUIET = 7

interface Holding {
	/** Not waiting for last hits: the wave is to go forward */
	push: boolean
	/** Stands by this, rather than with the wave */
	until?: Vec2
}

export function holdLane(mind: Mind, lane: Lane, { push, until }: Holding): void {
	const { hero, sight, world } = mind
	const now = sight.laneNow(lane)
	const me = lane.measure(hero.pos)
	const carry = mind.place === HELPER && !until ? carryOf(mind, lane) : undefined
	const wall = now.theirWalls.find(({ sheltered }) => !sheltered)
	const shielded = !!wall && shieldOf(now, wall) >= 2
	const quiet = ![...sight.seen.values()].some(({ at, time }) => world.time - time < QUIET && within(at, hero.pos, 17))
	// pressed against its own tower the wave is thinned at once, and with nobody about it is taken forward
	const clears = push || quiet || now.theirs.length > now.ours.length + 3

	if (me.off < 12 && hero.orders[0]?.type !== 'cast') {
		const last = carry ? undefined : lastHit(mind, now, shielded)
		if (last) return mind.strike(last)
		if (wall && takes(mind, wall, shielded)) return mind.strike(wall.one)
		if (clears && !carry) {
			if (now.theirs.length > 2 && !mind.underTower(hero.pos) && useSomething(mind, 'wave')) return
			const weakest = mind.hostile
				.filter(({ pos }) => within(pos, hero.pos, mind.reach + 1.5) && !mind.underTower(pos))
				.sort((a, b) => a.health - b.health)[0]
			if (weakest) return mind.strike(weakest)
		}
	}
	if (useSomething(mind, 'calm')) return
	mind.stands(until ?? spot(mind, now, wall, shielded, push, carry))
}

/** Who it walks with: the one at the bottom, while they are on the lane */
function carryOf({ sight, hero }: Mind, lane: Lane): Entity | undefined {
	return sight.ours.find(
		({ owner, pos }) => owner !== hero.owner && (owner - 1) % 5 === CARRY && lane.measure(pos).off < TOGETHER && !within(pos, sight.home, 26)
	)
}

/** How many of our wave are there to take its shots */
const shieldOf = (now: LaneNow, { one, shoots }: Wall): number => (shoots ? now.ours.filter(({ pos }) => within(pos, one.pos, 8.3)).length : 9)

/** Whether their tower, gate or core is to be struck now */
function takes(mind: Mind, wall: Wall, shielded: boolean): boolean {
	const { hero } = mind
	const { one } = wall
	if (!shielded || !within(one.pos, hero.pos, mind.reach + one.def.radius + 4)) return false
	if (wall.shoots && aimsAt(one) === hero.id) return false
	return mind.odds > 0.5 && !mind.underTower(hero.pos)
}

/** What a blow of the hero's takes off a minion */
function blowOn({ world, hero }: Mind, one: Entity): number {
	return (statsOf(world, hero).attackDamage + LAST_HIT.more) * (100 / (100 + statsOf(world, one).armor))
}

/** A minion that falls to its next blow, by when the blow lands. Now and then it strikes too early */
function lastHit(mind: Mind, now: LaneNow, shielded: boolean): Entity | undefined {
	const { hero, world, skill } = mind
	const combat = hero.get(fighting)
	if ((combat?.cooldown ?? 0) > 0.25) return undefined
	const stats = statsOf(world, hero)
	let best: Entity | undefined
	for (const one of now.theirs) {
		const gap = far(one.pos, hero.pos)
		if (gap > mind.reach + 2.5 || (!shielded && mind.underTower(one.pos))) continue
		const walk = Math.max(0, gap - mind.reach) / Math.max(1, stats.moveSpeed)
		const flight = mind.reach > 3 ? gap / 16 : 0
		const after = one.health - blowsOn(mind, now, one) * (0.35 + walk + flight)
		const blow = blowOn(mind, one) * (mind.roll(one.id, skill.lastHits) ? 0.97 : 1.6)
		if (after <= blow && (!best || one.maxHealth > best.maxHealth || (one.maxHealth === best.maxHealth && one.health < best.health))) best = one
	}
	return best
}

/** What our wave takes off one of theirs each second */
function blowsOn({ world }: Mind, now: LaneNow, one: Entity): number {
	let sum = 0
	for (const ours of now.ours)
		if (aimsAt(ours) === one.id) {
			const { attackDamage, attackSpeed } = statsOf(world, ours)
			sum += attackDamage * attackSpeed * 0.7
		}
	for (const { one: tower, shoots } of now.ourWalls) if (shoots && aimsAt(tower) === one.id) sum += 130
	return sum
}

/** Where to stand on the lane now */
function spot(mind: Mind, now: LaneNow, wall: Wall | undefined, shielded: boolean, push: boolean, carry: Entity | undefined): Vec2 {
	const { lane } = now
	const { world } = mind
	const ranged = mind.reach > 4
	const pace = mind.pace()
	const own = now.ourWalls.find(({ shoots }) => shoots)?.at ?? 6
	const wave = now.front !== undefined && now.front > Math.min(own, 12) ? now.front : undefined
	let along: number
	if (now.theirFront !== undefined && now.theirFront < (wave ?? own) + 14) {
		along = now.theirFront - (ranged ? mind.reach * 0.82 : 2.2)
		if (wave !== undefined) along = Math.min(along, wave + (ranged ? -0.8 : 0.8))
		// somebody is about to fall: nearer, so that the blow is hers in time
		const soon = now.theirs.find((one) => one.health < blowOn(mind, one) * 2.2 && within(one.pos, mind.hero.pos, 9))
		if (soon && mind.odds > 0.35) along = Math.max(along, lane.measure(soon.pos).along - mind.reach * 0.9)
		// careful of whom it cannot beat
		if (mind.odds < 0.42) along -= 3.5
	} else along = wave === undefined ? own - 1.5 : wave - 1.5
	if (wall?.shoots && !shielded) along = Math.min(along, wall.at - TOWER_REACH - 0.8)
	// with the others nowhere to be seen it does not go deep into their half by itself
	const missing = world.time > 120 && mind.sight.theirs.length < 2 && !push
	if (missing) along = Math.min(along, lane.length * 0.62)
	if (push && mind.sight.oursNear(mind.hero.pos, 16).length < 2 && !mind.lanesHold) along = Math.min(along, lane.length * 0.58)
	along = Math.max(along, Math.min(own - 3, 10))
	let beside = pace.beside + (mind.place === CARRY ? -1.4 : 0)
	if (carry) {
		along = Math.min(lane.measure(carry.pos).along + 0.8, wall?.shoots && !shielded ? wall.at - TOWER_REACH - 0.8 : Infinity)
		beside = pace.beside + 2.2
	} else if (push) beside = pace.beside + (mind.place - 2) * 0.9
	return lane.at(along + pace.along, beside)
}
