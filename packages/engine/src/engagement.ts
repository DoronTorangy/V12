import { distanceToEdge, type Entity, type EntityId } from './entity'
import { closestPointOnRect, type Vec2 } from './math'
import { statsOf } from './stats'
import { rangeAgainst } from './attacks'
import type { World } from './world'
import { atan2, cos, hypot, sin } from './exactMath'
import { moving, fighting } from './entity'

/*
 * Who fights whom, and where around them: so that a crowd spreads around what it fights instead of queueing behind
 * the first to get there, picks another enemy when one is full, and does not stand still behind its own.
 *
 * An attacker fighting or closing in on a target is engaged with it (`CombatState.engaged`). Around every target there
 * is room for so many attackers at once (`RuleSettings.combat.engageRoom`), counted apart for each layer they fight from
 * (`RuleSettings.combat.engageLayer`: the ground, the air, the water, or a game's own) and for how far they reach: the melee in
 * one ring, short bows in a wider one, long guns in one wider still. Melee and the like take a spot of their own on
 * their ring (`CombatState.slot`), and walk there, which is what makes them surround it. A unit that picked a target
 * itself and cannot get at it for a while (`RuleSettings.combat.giveUpChase`) lets it go, and leaves it alone for a few seconds.
 *
 * All of it is the engine's way until a game says otherwise: the rules, the `targetScore` hook (which is told how full
 * a target is) and the `approach` hook (where an attacker goes to fight). And all of it can be asked about, from here.
 */

/**
 * Where an attacker fights from: `ground`, `air` and `water` for the engine, any other name for a game's own
 *
 * @beta
 */
export type EngageLayer = 'ground' | 'air' | 'water' | (string & {})

/** How wide one ring of reach is: attackers whose ranges are this close fight from the same ring */
const BAND = 1.5
/**
 * How much farther an attack reaches a structure, whose edge is its footprint's: the navmesh keeps units a little away
 * from walls (`engage`, the stances pack, and where an attacker stands by a building)
 *
 * @beta
 */
export const STRUCTURE_REACH = 0.4
/** Spots on a ring at most: past that, room is there for everyone */
const MOST_SLOTS = 48
/**
 * Seconds a target that could not be got at is left alone (see `shun`)
 *
 * @beta
 */
export const SHUN_TIME = 4

/**
 * The ring an attacker fights from, by its reach: 0 for the melee
 *
 * @beta
 */
export function bandOf(world: World, attacker: Entity): number {
	return Math.floor(statsOf(world, attacker).attackRange / BAND)
}

/**
 * The layer an attacker fights from, as the game's rules say (`RuleSettings.combat.engageLayer`)
 *
 * @beta
 */
export function engageLayer(world: World, attacker: Entity): EngageLayer {
	return world.settings.combat.engageLayer(world, attacker)
}

/**
 * The engine's: from the air for what flies, from the water for boats, from the ground for the rest
 *
 * @beta
 */
export function defaultEngageLayer(_world: World, attacker: Entity): EngageLayer {
	return attacker.flying ? 'air' : attacker.def.naval ? 'water' : 'ground'
}

/**
 * The engine's room around a target for attackers like this one: as many as stand side by side around it, on the ring
 * they fight from. Few for the melee around a footman, many around a town hall, all of them for long guns
 *
 * @beta
 */
export function defaultEngageRoom(world: World, target: Entity, attacker: Entity): number {
	const reach = rangeAgainst(world, attacker, target)
	const width = attacker.def.radius * 2 + 0.15
	const footprint = target.def.footprint
	const edge = footprint ? 2 * (footprint.w + footprint.d) : 2 * Math.PI * target.def.radius
	return Math.max(1, Math.floor((edge + 2 * Math.PI * (attacker.def.radius + reach)) / width))
}

/**
 * How many attackers like this one may fight the target at once, as the game's rules say (`RuleSettings.combat.engageRoom`)
 *
 * @beta
 */
export function roomFor(world: World, target: Entity, attacker: Entity): number {
	return world.settings.combat.engageRoom(world, target, attacker)
}

/**
 * Those engaged with one target: all of them, in the order they came, and by ring (`Ring`) once the target is asked
 * who holds what around it
 */
interface Engaged {
	all: Entity[]
	rings: Ring[] | undefined
}

/**
 * Those of one layer and one band engaged with a target, worked out once a tick per target when first asked: an
 * attacker's band is its stats', and a crowd round one target asked that of every other, each of them, every tick.
 * And the spots they hold, by how many there are round it (`heldSlots`), worked out again once one of those engaged
 * with the target takes or lets go of one: the crowd that waits for room asks every tick, and the spots seldom change
 */
interface Ring {
	layer: EngageLayer
	band: number
	members: Entity[]
	held: Map<number, Set<number>>
}

/** Who is engaged with whom, worked out again once a tick, when first asked */
const index = new WeakMap<World, { tick: number; by: Map<EntityId, Engaged> }>()

function engagements(world: World): Map<EntityId, Engaged> {
	let cached = index.get(world)
	if (cached?.tick === world.tick) return cached.by
	if (!cached) index.set(world, (cached = { tick: world.tick, by: new Map() }))
	cached.tick = world.tick
	cached.by.clear()
	for (const entity of world.units.values()) {
		const target = entity.get(fighting)?.engaged
		if (!target || !entity.alive) continue
		const engaged = cached.by.get(target)
		if (engaged) engaged.all.push(entity)
		else cached.by.set(target, { all: [entity], rings: undefined })
	}
	return cached.by
}

/** Puts the attacker on the list of what it is engaged with now, in this tick's index: others picking in the same tick see it at once */
function enlist(world: World, attacker: Entity, target: Entity): void {
	const by = engagements(world)
	const engaged = by.get(target.id)
	if (!engaged) by.set(target.id, { all: [attacker], rings: undefined })
	else {
		engaged.all.push(attacker)
		if (engaged.rings) join(engaged.rings, attacker, engageLayer(world, attacker), bandOf(world, attacker))
		moved(world, target.id)
	}
}

/** Takes the attacker off the list of what it was engaged with, in this tick's index */
function unlist(world: World, attacker: Entity): void {
	const id = attacker.get(fighting)?.engaged
	const cached = index.get(world)
	if (!id || cached?.tick !== world.tick) return
	const engaged = cached.by.get(id)
	if (!engaged || !drop(engaged.all, attacker) || !engaged.rings) return
	for (const ring of engaged.rings) if (drop(ring.members, attacker)) break
	moved(world, id)
}

/** Takes the first of the attacker off the list: whether it was on it */
function drop(list: Entity[], attacker: Entity): boolean {
	const at = list.indexOf(attacker)
	if (at >= 0) list.splice(at, 1)
	return at >= 0
}

/** Adds the attacker to its ring of those round a target, making the ring when it is the first of it */
function join(rings: Ring[], attacker: Entity, layer: EngageLayer, band: number): void {
	for (const ring of rings) {
		if (ring.layer !== layer || ring.band !== band) continue
		ring.members.push(attacker)
		return
	}
	rings.push({ layer, band, members: [attacker], held: new Map() })
}

/** Forgets the spots held round a target as this tick's index has them: one engaged with it took or let go of one */
function moved(world: World, target: EntityId): void {
	const cached = index.get(world)
	if (cached?.tick !== world.tick) return
	for (const ring of cached.by.get(target)?.rings ?? []) ring.held.clear()
}

/** The ring of those engaged with the target of an attacker of that layer and band, the attacker in it if it is one */
function ringOf(world: World, target: Entity, layer: EngageLayer, band: number): Ring | undefined {
	const engaged = engagements(world).get(target.id)
	if (!engaged) return undefined
	if (!engaged.rings) {
		engaged.rings = []
		for (const other of engaged.all) join(engaged.rings, other, engageLayer(world, other), bandOf(world, other))
	}
	for (const ring of engaged.rings) if (ring.layer === layer && ring.band === band) return ring
	return undefined
}

/**
 * Everyone fighting the target or closing in on it: of one layer only, when one is named
 *
 * @beta
 */
export function attackersOf(world: World, target: Entity, layer?: EngageLayer): Entity[] {
	const all = engagements(world).get(target.id)?.all ?? []
	return layer === undefined ? [...all] : all.filter((attacker) => engageLayer(world, attacker) === layer)
}

/**
 * How many attackers like this one (the same layer, the same ring) the target has already, the attacker left out
 *
 * @beta
 */
export function engagedLike(world: World, target: Entity, attacker: Entity): number {
	const ring = ringOf(world, target, engageLayer(world, attacker), bandOf(world, attacker))
	let count = 0
	if (ring) for (const other of ring.members) if (other !== attacker) count++
	return count
}

/**
 * Whether the target has no room left for another attacker like this one
 *
 * @beta
 */
export function isCrowded(world: World, target: Entity, attacker: Entity): boolean {
	// (one that goes straight in asks nobody for room)
	if (world.settings.combat.straightIn(world, attacker)) return false
	return engagedLike(world, target, attacker) >= roomFor(world, target, attacker)
}

/**
 * What the attacker is fighting or closing in on, if anything
 *
 * @beta
 */
export function engagedWith(world: World, attacker: Entity): Entity | undefined {
	const id = attacker.get(fighting)?.engaged
	return id ? world.get(id) : undefined
}

/**
 * Marks the attacker engaged with the target, giving it a spot around it when it fights from close by (and has none
 * there yet). The engine does this as a unit fights or closes in; a game's own fighting can too
 *
 * @beta
 */
export function engageWith(world: World, attacker: Entity, target: Entity): void {
	const combat = attacker.get(fighting)
	if (!combat) return
	if (combat.engaged === target.id && combat.slot !== null) return
	if (combat.engaged !== target.id) {
		unlist(world, attacker)
		enlist(world, attacker, target)
	}
	const had = combat.slot
	combat.engaged = target.id
	combat.slot = null
	// what flies goes over, what hits a building goes to its nearest side: no spot to keep. None either when the ring is
	// full: it waits (`holdOff`) rather than take a place that is held. Nor for one that goes straight in
	if (!attacker.flying && !target.def.footprint && !world.settings.combat.straightIn(world, attacker))
		combat.slot = chooseSlot(world, attacker, target)
	if (combat.slot !== had) moved(world, target.id)
}

/**
 * Gives the attacker engaged with the target the spot round it at that angle, seen from it: where one that waited for
 * room goes in to (`holdOff`)
 *
 * @internal
 */
export function takeSpot(world: World, attacker: Entity, target: Entity, angle: number): void {
	const combat = attacker.get(fighting)
	if (!combat) return
	combat.slot = angle
	moved(world, target.id)
}

/**
 * Lets go of whatever the attacker was engaged with, and of its spot there. Without the world, the rest of the tick
 * still counts it there, with its spot
 *
 * @beta
 */
export function release(attacker: Entity, world?: World): void {
	const combat = attacker.get(fighting)
	if (!combat) return
	if (world && combat.engaged) unlist(world, attacker)
	combat.engaged = 0
	combat.slot = null
}

/** The spots others hold on the ring of an attacker that holds one there too: filled again for each such ask */
const others = new Set<number>()
const nowhere: ReadonlySet<number> = new Set()

/**
 * The spots of the attacker's ring around the target that others like it hold, by number: `count` of them round it, the
 * first straight down the z axis from the target
 *
 * @internal
 */
export function heldSlots(world: World, attacker: Entity, target: Entity, count: number): ReadonlySet<number> {
	const ring = ringOf(world, target, engageLayer(world, attacker), bandOf(world, attacker))
	if (!ring) return nowhere
	// one with no spot of its own (one asking for one, `engageWith`) has nothing of its own to leave out: what the ring
	// holds, as worked out already
	const own = attacker.get(fighting)?.slot
	if (own !== null && own !== undefined) return spotsHeld(ring.members, attacker, count, others)
	let held = ring.held.get(count)
	if (!held) ring.held.set(count, (held = spotsHeld(ring.members, attacker, count, new Set())))
	return held
}

/** The spots, of `count` round a target, that those on a ring hold, the attacker left out: into `into`, emptied first */
function spotsHeld(members: readonly Entity[], attacker: Entity, count: number, into: Set<number>): Set<number> {
	const step = (Math.PI * 2) / count
	into.clear()
	for (const other of members) {
		const slot = other.get(fighting)?.slot
		if (other === attacker || slot === null || slot === undefined) continue
		into.add(((Math.round(slot / step) % count) + count) % count)
	}
	return into
}

/** The direction the attacker is in, seen from the target: an angle about the up axis */
function angleFrom(attacker: Entity, target: Entity): number {
	// `+ 0` makes a -0 (the round of a small negative, an angle of nothing below the axis) 0: a save writes -0 as 0, and a
	// loaded game must hold what the game it was saved from holds
	return atan2(attacker.pos.x - target.pos.x, attacker.pos.z - target.pos.z) + 0
}

/**
 * The k-th spot by number out from the nearest, one side and then the other: the nearest, the one past it, the one
 * before it, two past it, and so on (the nearest as it is: a -0 stays one, as an angle of it did)
 */
const outFrom = (nearest: number, k: number): number => (k % 2 ? nearest + (k + 1) / 2 : nearest - k / 2)

/**
 * A free spot around the target for the attacker, as an angle seen from the target: the one nearest the side it comes
 * from, of those on its ring that no one like it holds. None when every one is held: never one held already
 */
function chooseSlot(world: World, attacker: Entity, target: Entity): number | null {
	const from = angleFrom(attacker, target)
	const count = Math.min(roomFor(world, target, attacker), MOST_SLOTS)
	const held = heldSlots(world, attacker, target, Math.max(count, 1))
	if (count <= 1) return held.size ? null : from
	const step = (Math.PI * 2) / count
	const nearest = Math.round(from / step)
	for (let k = 0; k <= 2 * Math.floor(count / 2); k++) {
		const at = outFrom(nearest, k)
		if (!held.has(((at % count) + count) % count)) return at * step + 0
	}
	return null
}

/**
 * Where the attacker goes to fight the target from: its spot around it, out where its weapon reaches, or the target
 * itself without one. The game's `approach` hook has the last word
 *
 * @beta
 */
export function spotFor(world: World, attacker: Entity, target: Entity): Vec2 {
	const slot = attacker.get(fighting)?.engaged === target.id ? attacker.get(fighting)!.slot : null
	let point: Vec2 = target.pos
	if (slot !== null && slot !== undefined) {
		// on its side of the target and well inside its reach, so that it walks on until it is in reach: units keep a
		// little more apart than they are wide, and a spot right at the edge of its reach is one it may never get to
		const reach = rangeAgainst(world, attacker, target)
		const out = Math.max(target.def.radius + attacker.def.radius + reach * 0.5 - 0.5, target.def.radius * 0.5)
		point = { x: target.pos.x + sin(slot) * out, z: target.pos.z + cos(slot) * out }
	}
	if (!world.hooks.has('approach')) return point
	return world.hooks.run('approach', { attacker, target, point }).point
}

/**
 * Whether the attacker has been closing in on the target for longer than the game lets it (`RuleSettings.combat.giveUpChase`) without getting closer
 *
 * @beta
 */
export function isBlocked(world: World, attacker: Entity, target: Entity): boolean {
	const m = attacker.get(moving)
	if (!m || m.goalEntity !== target.id) return false
	const stalled = m.status === 'failed' ? Infinity : m.status === 'moving' ? m.stalledTime : 0
	return stalled > world.settings.combat.giveUpChase(world, attacker, target)
}

/**
 * Has the attacker leave the target alone for a while: not picked by itself again until then
 *
 * @beta
 */
export function shun(world: World, attacker: Entity, target: Entity, seconds = SHUN_TIME): void {
	const combat = attacker.get(fighting)
	if (!combat) return
	const until = world.time + seconds
	combat.shunned = (combat.shunned ?? []).filter(([id, end]) => id !== target.id && end > world.time)
	combat.shunned.push([target.id, until])
}

/**
 * Whether the attacker leaves the target alone for now (see `shun`)
 *
 * @beta
 */
export function isShunned(world: World, attacker: Entity, target: Entity): boolean {
	const shunned = attacker.get(fighting)?.shunned
	if (!shunned?.length) return false
	for (let i = 0; i < shunned.length; i++) if (shunned[i][0] === target.id && shunned[i][1] > world.time) return true
	return false
}

/**
 * The engine's distance from the middle of a target at which an attacker waits for room there
 * (`RuleSettings.combat.queueDistance`): just behind those fighting it, the target's size, two of the attacker, its reach
 * and half a cell out
 *
 * @beta
 */
export function defaultQueueDistance(world: World, attacker: Entity, target: Entity): number {
	const footprint = target.def.footprint
	const size = footprint ? hypot(footprint.w, footprint.d) / 2 : target.def.radius
	return size + 2 * attacker.def.radius + rangeAgainst(world, attacker, target) + 0.5
}

/**
 * Where an attacker waits for room at a target (`holdOff`): out at the game's queue distance
 * (`RuleSettings.combat.queueDistance`) on its own side of it, or at `angle` (seen from the target, about the up axis), on
 * ground it can stand on
 *
 * @beta
 */
export function queuePoint(world: World, attacker: Entity, target: Entity, angle = angleFrom(attacker, target)): Vec2 {
	const out = world.settings.combat.queueDistance(world, attacker, target)
	const point = { x: target.pos.x + sin(angle) * out, z: target.pos.z + cos(angle) * out }
	return world.navFor(attacker).closestPoint(point, 2) ?? point
}

/** What stands around a spot, asked of the grid again and again */
const around: Entity[] = []

/**
 * Whether no one stands on the point for the attacker to stand there: no one but itself and its target, nor an ally that
 * would step aside for it (`RuleSettings.movement.makesWay`: standing about, or waiting as it does)
 */
function standsFree(world: World, attacker: Entity, target: Entity, point: Vec2): boolean {
	const radius = attacker.def.radius
	for (const other of world.spatial.query(point.x, point.z, radius, around)) {
		if (other === attacker || other === target || !other.alive || other.hidden || other.flying) continue
		const apart = other.def.footprint ? distanceToEdge(point, other) : hypot(other.pos.x - point.x, other.pos.z - point.z) - other.def.radius
		// anyone it would more than touch there stands in its place: a crowd's agents give a little
		if (apart >= radius * 0.85) continue
		if (!world.areAllies(attacker.owner, other.owner) || !world.settings.movement.makesWay(world, attacker, other)) return false
	}
	return true
}

/**
 * Whether the attacker can walk straight to a point by a unit it fights: not through it, nor through anyone who would not
 * step aside for it on the way. (Round a building, the way round is the navigation's, and a walk held up is given up)
 */
function clearWay(world: World, attacker: Entity, target: Entity, point: Vec2, origin: Vec2 = attacker.pos): boolean {
	if (target.def.footprint) return true
	const radius = attacker.def.radius
	const dx = point.x - origin.x
	const dz = point.z - origin.z
	const length = hypot(dx, dz)
	const steps = Math.ceil(length / 0.5)
	// from a step off where it stands (what it stands among is no matter: it walks off) to the place itself
	for (let i = 1; i <= steps; i++) {
		const x = origin.x + (dx * i) / steps
		const z = origin.z + (dz * i) / steps
		if (hypot(target.pos.x - x, target.pos.z - z) < target.def.radius + radius - 0.1) return false
		for (const other of world.spatial.query(x, z, radius, around)) {
			if (other === attacker || other === target || !other.alive || other.hidden || other.flying || other.def.footprint) continue
			if (hypot(other.pos.x - x, other.pos.z - z) >= other.def.radius + radius - 0.1) continue
			if (!world.areAllies(attacker.owner, other.owner) || !world.settings.movement.makesWay(world, attacker, other)) return false
		}
	}
	return true
}

/** The queue point in the direction (x, z), of unit length, from the target */
function queueAt(world: World, attacker: Entity, target: Entity, x: number, z: number): Vec2 {
	const out = world.settings.combat.queueDistance(world, attacker, target)
	return { x: target.pos.x + x * out, z: target.pos.z + z * out }
}

/**
 * Which way from the target the spots are that others like the attacker are on their way to (`spotFor`'s), as x, z
 * pairs of unit length: filled again by every `findSpot`
 */
const heading: number[] = []

/** Whether a place out at `out` in the direction (x, z) from the target is less than `width` from a spot in `heading` */
function headedFor(x: number, z: number, out: number, width: number): boolean {
	for (let i = 0; i < heading.length; i += 2) if (hypot(heading[i] - x, heading[i + 1] - z) * out < width) return true
	return false
}

/** The place `findSpot` tries, made again for each: copied when it is the one */
const trying: Vec2 = { x: 0, z: 0 }

/**
 * Where the attacker could fight the target from now: a place with room for it (`isCrowded`) where no one stands, nor
 * is on the way to: round a unit on its ring, round a building by its sides, the nearest its own side first. `straight`
 * (the default): only one it can walk straight to without pushing through those fighting a unit (round a building, the
 * way round is the navigation's); false: any, however far round. None when there is no room for it or every place is
 * taken; the target's own place for what flies. What an attacker waiting for room (`holdOff`) asks before it goes in
 *
 * @beta
 */
export function freeSpot(world: World, attacker: Entity, target: Entity, straight = true): Vec2 | undefined {
	return findSpot(world, attacker, target, straight ? 'straight' : 'any')
}

/**
 * The nearest place by angle from the attacker's side, of those with room for it, that it can go in to from outside
 * those fighting the target (from the queue point at its angle): where an attacker whose own side is held goes round the
 * ring to (`holdOff`). Whether it can walk straight there from where it stands is not asked
 *
 * @internal
 */
export function ringSpot(world: World, attacker: Entity, target: Entity): Vec2 | undefined {
	return findSpot(world, attacker, target, 'ring')
}

/**
 * Whether an ally anchored in a fight stands on the straight way from the attacker to the place it would fight its unit
 * target from (`spotFor`, the `approach` hook's point): what an attacker coming in on a held side finds out before it
 * walks into their backs
 *
 * @internal
 */
export function anchoredInWay(world: World, attacker: Entity, target: Entity): boolean {
	const slot = attacker.get(fighting)?.slot
	if (slot === null || slot === undefined || target.def.footprint || attacker.flying) return false
	const spot = spotFor(world, attacker, target)
	const dx = spot.x - attacker.pos.x
	const dz = spot.z - attacker.pos.z
	const length = hypot(dx, dz)
	// far off, the way is for the navigation to find
	if (length > 12) return false
	const radius = attacker.def.radius
	const steps = Math.ceil(length / 0.5)
	for (let i = 1; i <= steps; i++) {
		const x = attacker.pos.x + (dx * i) / steps
		const z = attacker.pos.z + (dz * i) / steps
		for (const other of world.spatial.query(x, z, radius, around)) {
			if (other === attacker || other === target || !other.alive || other.hidden || other.flying || other.def.footprint) continue
			if (!other.get(moving)?.anchored || !world.areAllies(attacker.owner, other.owner)) continue
			if (hypot(other.pos.x - x, other.pos.z - z) < other.def.radius + radius - 0.1) return true
		}
	}
	return false
}

function findSpot(world: World, attacker: Entity, target: Entity, way: 'any' | 'straight' | 'ring'): Vec2 | undefined {
	if (isCrowded(world, target, attacker)) return undefined
	if (attacker.flying) return target.pos
	const reach = rangeAgainst(world, attacker, target)
	const footprint = target.def.footprint
	// where it stands to hit it: out from a building's sides, or from a unit's edge, by its size and most of the way it
	// stops at (`engage`: a little inside its reach, the more for a building's edge)
	const margin = attacker.def.radius + Math.max(reach + (footprint ? STRUCTURE_REACH : 0) - 0.15, 0.05)
	const out = target.def.radius + margin
	const width = attacker.def.radius * 2 + 0.15
	// places a quarter of a unit's width apart all the way round: those fighting stand where they got in reach, not on a grid
	const count = Math.max(8, Math.floor((footprint ? 2 * (footprint.w + footprint.d) + 2 * Math.PI * margin : 2 * Math.PI * out) / (width / 4)))
	const step = (Math.PI * 2) / count
	// those like it on their way to their spots round a unit: their places are taken
	heading.length = 0
	if (!footprint) {
		for (const other of ringOf(world, target, engageLayer(world, attacker), bandOf(world, attacker))?.members ?? []) {
			const slot = other.get(fighting)?.slot
			if (other === attacker || slot === null || slot === undefined || other.get(moving)?.status !== 'moving') continue
			heading.push(sin(slot), cos(slot))
		}
	}
	const hooked = world.hooks.has('approach')
	const nearest = Math.round(angleFrom(attacker, target) / step)
	for (let k = 0; k <= 2 * Math.floor(count / 2); k++) {
		const angle = outFrom(nearest, k) * step
		const x = sin(angle)
		const z = cos(angle)
		if (headedFor(x, z, out, width)) continue
		trying.x = target.pos.x + x * out
		trying.z = target.pos.z + z * out
		let point = footprint ? closestPointOnRect(trying, target.rect, margin) : trying
		// the game's `approach` hook sees the place as it would take it, so that a flank it asks for is the one tried
		if (!footprint && hooked) point = world.hooks.run('approach', { attacker, target, point: { x: trying.x, z: trying.z } }).point
		if (!standsFree(world, attacker, target, point)) continue
		if (way !== 'any' && !clearWay(world, attacker, target, point, way === 'straight' ? attacker.pos : queueAt(world, attacker, target, x, z)))
			continue
		return point === trying ? { x: trying.x, z: trying.z } : point
	}
	return undefined
}
