/**
 * The jungler: from camp to camp, those that leave something on their killer first, and now and then to a lane where one of theirs stands too far out.
 * There it waits beside the lane for the moment, and the laner goes in with it (`called`)
 */
import { campsOf, type Entity, type Vec2, type World } from '@v12-engine/engine'
import { CLOCK } from '../numbers'
import { holdLane } from './laning'
import { copy, far, type Lane, within } from './lanes'
import type { Mind } from './mind'
import { type CampNow, shareOf, type Sight } from './sight'
import { useSomething } from './spells'

/** The place of the jungler in a side */
const PLACE = 1
/** Whose kill leaves something */
const STRONG = new Set(['lampkeeper', 'goreram'])
/** From this level on it looks for ganks */
const GANKS_FROM = 3
/** Seconds it walks to one at the most, and waits beside the lane, and a gank goes on */
const [WALKS, WAITS, GOES] = [20, 7, 11]

export interface Ganking {
	target: number
	lane: Lane
	/** Where it waits for the moment: beside the lane, out of sight */
	from: Vec2
	phase: 'walks' | 'waits' | 'on'
	since: number
}

/** Open places beside the lanes, as the map has them: along the river, the camps and the pits */
const places = new WeakMap<World, Vec2[]>()
function placesOf(world: World): Vec2[] {
	const known = places.get(world)
	if (known) return known
	const named = (start: string) => world.map.points.filter(({ name }) => name?.startsWith(start)).map(copy)
	const [a, b] = named('river.')
	const river = a && b ? Array.from({ length: 21 }, (_, i) => ({ x: a.x + ((b.x - a.x) * i) / 20, z: a.z + ((b.z - a.z) * i) / 20 })) : []
	const found = [...river, ...named('pit.'), ...campsOf(world).map(copy)]
	places.set(world, found)
	return found
}

/** How far out from their own tower somebody of theirs stands on a lane, and who of ours is there */
function openingOn(mind: Mind, sight: Sight): { target: Entity; lane: Lane; score: number; from: Vec2 } | undefined {
	const { world, hero, skill } = mind
	let best: ReturnType<typeof openingOn>
	for (const { hero: target, at, time } of sight.seen.values()) {
		if (world.time - time > 4) continue
		for (const now of sight.on) {
			const { along, off } = now.lane.measure(at)
			if (off > 8) continue
			const wall = now.theirWalls.find(({ shoots }) => shoots)
			const out = (wall?.at ?? now.lane.length) - along
			const laner = sight.ours.find((ally) => ally !== hero && within(ally.pos, at, 15) && shareOf(ally) > 0.35)
			if (out < 8.5 || (!laner && shareOf(target) > 0.5)) continue
			const from = placesOf(world)
				.filter((place) => now.lane.measure(place).off > 7 && far(place, at) < 20 && far(place, at) > 7 && now.lane.measure(place).along > along - 6)
				.sort((a, b) => far(hero.pos, a) + 1.5 * far(a, at) - far(hero.pos, b) - 1.5 * far(b, at))[0]
			const way = from ? far(hero.pos, from) + far(from, at) : far(hero.pos, at)
			if (way / 4.4 > WALKS) continue
			const odds = sight.oddsAt(at, 12, hero)
			if (odds < skill.courage) continue
			const score = odds + out / 50 + (1 - shareOf(target)) * 0.8 - way / 120 + (laner ? 0.2 : 0)
			if (!best || score > best.score) best = { target, lane: now.lane, score, from: from ?? copy(at) }
		}
	}
	return best
}

/** Ends it, and says when it looks for another */
function done(mind: Mind, tried: boolean): void {
	mind.gank = undefined
	if (mind.sight.agreed.gank?.by === mind.player) delete mind.sight.agreed.gank
	mind.ready = mind.world.time + (tried ? mind.skill.ganks + mind.rng.range(0, 35) : 12)
}

export const jungle = {
	/** The one of theirs a gank is on, for whoever of the side is near enough to go in too */
	called(mind: Mind): number | undefined {
		const { gank } = mind.sight.agreed
		if (!gank?.on || mind.world.time > gank.until) return undefined
		if (gank.by === mind.player) return gank.target
		const target = mind.world.entities.get(gank.target)
		return target && within(target.pos, mind.hero.pos, 14) && shareOf(mind.hero) > 0.3 ? gank.target : undefined
	},

	/** A gank looked for, walked to, waited for and made. False when there is none about */
	joins(mind: Mind): boolean {
		const { sight, world, hero } = mind
		if (mind.place !== PLACE) return false
		if (!mind.gank) {
			if (world.time < mind.ready || mind.level < GANKS_FROM || shareOf(hero) < 0.6) return false
			const opening = openingOn(mind, sight)
			if (!opening || opening.score < 0.6) return false
			mind.gank = { target: opening.target.id, lane: opening.lane, from: opening.from, phase: 'walks', since: world.time }
		}
		const { gank } = mind
		const target = world.entities.get(gank.target)
		const seen = target && sight.seen.get(target.owner)
		const since = world.time - gank.since
		if (!target?.alive || !seen || world.time - seen.time > 6 || shareOf(hero) < 0.4) {
			done(mind, gank.phase === 'on')
			return false
		}
		mind.doing = `ganks ${gank.lane.name}: ${gank.phase}`
		const now = sight.laneNow(gank.lane)
		const wall = now.theirWalls.find(({ shoots }) => shoots)
		const out = (wall?.at ?? gank.lane.length) - gank.lane.measure(seen.at).along
		const gap = far(hero.pos, seen.at)
		if (gank.phase === 'on') {
			if (since > GOES || out < 6) {
				done(mind, true)
				return false
			}
			if (useSomething(mind, 'kill', target)) return true
			mind.walk(seen.at, 0.5)
			return true
		}
		// near enough, and they are still out: now
		if (gap < 9 || (gank.phase === 'waits' && gap < 14 && out > 9.5) || (gank.phase === 'waits' && since > WAITS && gap < 18 && out > 8)) {
			if (sight.oddsAt(seen.at, 12, hero) < mind.skill.courage - 0.05 || out < 7) {
				done(mind, false)
				return false
			}
			mind.gank = { ...gank, phase: 'on', since: world.time }
			sight.agreed.gank = { by: mind.player, target: gank.target, lane: gank.lane, on: true, until: world.time + GOES }
			mind.walk(seen.at, 0.5)
			return true
		}
		if (since > (gank.phase === 'walks' ? WALKS + 4 : WAITS + 2)) {
			done(mind, false)
			return false
		}
		if (mind.stands(gank.from, 1.5)) {
			if (gank.phase === 'walks') mind.gank = { ...gank, phase: 'waits', since: world.time }
			useSomething(mind, 'calm')
		}
		return true
	},

	/** From camp to camp */
	works(mind: Mind): void {
		const { sight, world, hero } = mind
		const camp = pick(mind)
		if (!camp) {
			// nothing to hunt: to the lane that needs somebody, or where it wakes next
			const empty = sight.on.find(
				({ lane, ours, theirs }) =>
					theirs.length > 1 &&
					!ours.some(({ def }) => def.hero) &&
					!sight.ours.some((ally) => ally !== hero && lane.measure(ally.pos).off < 9 && !within(ally.pos, sight.home, 26))
			)
			if (empty && mind.level > 2) {
				mind.doing = `minds ${empty.lane.name}`
				return holdLane(mind, empty.lane, { push: true })
			}
			const next = sight.camps.filter(({ ours }) => ours).sort((a, b) => (a.empty ?? 0) - (b.empty ?? 0))[0]
			mind.doing = 'waits for a camp'
			if (next) mind.stands(besides(next, sight), 2)
			return
		}
		if (world.time < CLOCK.camps - 1) {
			mind.doing = 'waits for the first camp'
			if (!useSomething(mind, 'calm')) mind.stands(besides(camp, sight), 2)
			return
		}
		mind.camp = camp.id
		mind.doing = `hunts ${camp.kinds[0]}`
		const beasts = sight.membersOf(camp).filter(({ pos }) => within(pos, camp.at, 14))
		if (!beasts.length || !within(hero.pos, camp.at, 9)) return mind.walk(camp.at, 1)
		mind.camped = beasts
		const target = [...beasts].sort((a, b) => a.health - b.health)[0]
		if (useSomething(mind, 'camp', [...beasts].sort((a, b) => b.health - a.health)[0])) return
		mind.strike(target)
	}
}

/** Where to wait for a camp: a few steps off, on the side of home */
const besides = ({ at }: CampNow, sight: Sight): Vec2 => {
	const length = far(at, sight.home) || 1
	return { x: at.x + ((sight.home.x - at.x) / length) * 3, z: at.z + ((sight.home.z - at.z) / length) * 3 }
}

/** The camp it is at, or the next: those that leave something first, then whatever is near */
function pick(mind: Mind): CampNow | undefined {
	const { sight, world, hero } = mind
	// before they wake it stands by the first, and the two that leave something come first
	const wakes = world.time < CLOCK.camps
	const full = sight.camps.filter(({ empty, ours }) => (wakes ? ours : empty === undefined))
	const at = full.find(({ id }) => id === mind.camp)
	if (at && within(hero.pos, at.at, 12)) return at
	let best: { camp: CampNow; cost: number } | undefined
	for (const camp of full) {
		// theirs only when it is strong enough to be caught there
		if (!camp.ours && !camp.kinds.includes('marrowhand')) continue
		if (sight.foesNear(camp.at, 12, 8).length) continue
		const strong = camp.kinds.some((kind) => STRONG.has(kind))
		const cost = far(hero.pos, camp.at) - (strong ? (world.time < CLOCK.camps + 75 ? 70 : 22) : 0)
		if (!best || cost < best.cost) best = { camp, cost }
	}
	return best?.camp
}
