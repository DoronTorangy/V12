/**
 * Creep camps: groups of neutral hostile creeps that guard a spot. They go for whoever comes close or attacks one of
 * them, all of them at once, keep a list of who hurt them (`Camp.aggro`) and fight it out to the end of their leash,
 * give up a chase that brings no blow (`CampSettings.chaseTime`), go home a while after the last blow (`resetAfter`), heal
 * on the way back, and sleep at night. A feature a game turns on by taking `campHooks` and `campListeners` (the heroes
 * pack has them); the engine itself knows only the player the creeps belong to. Without it, creeps are units like any
 * other, that stand where they are put and fight back. See docs/creeps.md
 */
import { campCleared as campClearedEvent, campReturned as campReturnedEvent, damaged } from '#engine/engineEvents'
import { engagedLike, engageWith, isBlocked, isShunned, roomFor, shun } from './engagement'
import { defineComponent } from './components'
import { at, declaredAt, lowerChain } from './defs'
import { edgeDistance, type Entity, type EntityId, type PlayerId, moving, fighting } from './entity'
import { defineListener, type ListenerDef } from './events'
import { defineHook, type HookDef, type TargetScore } from './hooks'
import { dist, type Vec2 } from './math'
import { createOrder, giveOrder } from './orders/queue'
import { freeToHelp } from './orders/idle'
import { acquireTarget, canAttack, canSee, disengage, engage } from './systems/combat'
import { halt, moveTo } from './systems/movement'
import type { System } from './registry'
import type { World } from './world'
import { cos, sin } from './exactMath'
import type { SessionView } from './replication'
import type { CampInfo } from './session/protocol'

/**
 * Someone a camp is fighting, on its list (`Camp.aggro`)
 *
 * @beta
 */
export interface CampAggro {
	/** Who it is */
	id: EntityId
	/** The damage it has done the camp's creeps: the most is gone for first, then the nearest (`campTarget`) */
	threat: number
	/** When it last hit one of the camp's creeps or was hit by one, in seconds of the game */
	lastHitAt: number
}

/**
 * A group of creeps guarding a spot
 *
 * @beta
 */
export interface Camp {
	/** The camp's number: its place in the world's camps, plus one */
	id: number
	/** Where the middle of the camp is, east-west in cells */
	x: number
	/** Where the middle of the camp is, north-south in cells */
	z: number
	/** Levels of its creeps added up, as it was set up */
	level: number
	/** How far from the camp's centre its creeps fight: what goes past it is let go of (`CampSettings.leash`) */
	leash: number
	/** The entity ids of its creeps */
	members: EntityId[]
	/**
	 * Who the camp is fighting, as its creeps pick (`campTarget`): fed by every hit on one of them (the damage done, as
	 * threat) and by their own hits, rid of the dead and of what is past the leash, emptied as the camp goes home
	 */
	aggro: CampAggro[]
	/** The last it went for: what wakes one of them wakes the rest */
	alarm: EntityId
	/** When one of its creeps last hit or was hit, in seconds of the game: it goes home `resetAfter` after. None at peace */
	foughtAt?: number
	/** Seconds a creep of it chases what it neither hits nor is hit by before it lets it go: the rules' `chaseTime` when left out */
	chaseTime?: number
	/** Seconds without a blow before it goes home: the rules' `resetAfter` when left out */
	resetAfter?: number
	/** Whether all of it answers a hit at once: the rules' `helpAtOnce` when left out */
	helpAtOnce?: boolean
	/** The name it was given on the map, for the rules to find it by (`campNamed`) */
	name?: string
	/** Who its creeps are, and of what types, for it to come back the same (see `respawn`). None in saves of before */
	owner?: PlayerId
	/** The unit type ids of its creeps, kept for it to come back the same after `respawn` */
	types?: string[]
	/**
	 * Seconds after it was cleared that it comes back, its creeps where they stood, as a hero arena game's jungle camps
	 * do. Never when left out, as in classic RTS games. Set it from code as the game goes (`campsOf`) to change it
	 */
	respawn?: number
	/** When it was found empty, in seconds of the game: it comes back `respawn` seconds after */
	clearedAt?: number
}

/**
 * Ties a creep to the camp it guards
 *
 * @beta
 */
export interface CampMember {
	/** The number of the camp the creep guards */
	camp: number
	/** Where the creep returns to when the camp gives up the fight */
	home: Vec2
	/** On its way back after the camp gave up the fight. Deaf to everything but a hit, and to that for `RETURN_GRACE` */
	returning: boolean
	/** When it turned for home, in seconds of the game */
	returningAt?: number
	/** Where it was attacked from by something it could not see, and is going to look */
	searching: Vec2 | null
	/** When it last traded a blow with what it goes for, or took it up: a chase with none for `chaseTime` is given up */
	blowAt?: number
}

/**
 * Seconds a creep on its way home is deaf even to a hit: so that one led to the end of its leash does not turn on the
 * first arrow in its back and come straight back out
 *
 * @beta
 */
export const RETURN_GRACE = 1.5

/** How far past the leash a creep may itself stand, fighting what is just inside it */
const LEASH_SLACK = 2

/**
 * On a creep: the camp it belongs to
 *
 * @beta
 */
export const campMember = defineComponent<CampMember>({ id: 'core.camp' })

/**
 * The camps of a world, by id less one
 *
 * @beta
 */
export const camps = defineComponent<Camp[]>({ id: 'core.camps', default: () => [] })

/**
 * Gives the camps of a world, the list `camps` holds
 *
 * @internal
 */
export const campsOf = (world: World): Camp[] => world.state(camps)

/**
 * The camp of this name, as it was given one on the map. It is there for as long as the game, with or without its creeps
 *
 * @beta
 */
export const campNamed = (world: World, name: string): Camp | undefined => campsOf(world).find((camp) => camp.name === name)

/**
 * Where the creeps of a camp stand: the first one in the middle, the rest in a ring around it, facing out
 *
 * @beta
 */
export function campLayout(point: Vec2, count: number): { x: number; z: number; facing: number }[] {
	return Array.from({ length: count }, (_, i) => {
		const angle = (i / Math.max(count - 1, 1)) * Math.PI * 2
		const spread = i === 0 ? 0 : 1.6
		return { x: point.x + sin(angle) * spread, z: point.z + cos(angle) * spread, facing: angle }
	})
}

/**
 * Puts a camp of creeps on the map. The creeps stand around the point and come back to it
 *
 * @beta
 */
export function spawnCamp(world: World, owner: PlayerId, point: Vec2, types: string[], leash = world.settings.camps.leash): Camp {
	const all = campsOf(world)
	const level = types.reduce((sum, type) => sum + (world.registry.unit(type).level ?? 1), 0)
	const camp: Camp = { id: all.length + 1, x: point.x, z: point.z, level, leash, members: [], aggro: [], alarm: 0, owner, types: [...types] }
	const { respawn } = world.settings.camps
	if (respawn !== undefined) camp.respawn = respawn
	all.push(camp)
	populate(world, camp, owner, types)
	return camp
}

/** Puts a camp's creeps where they stand, as its members */
function populate(world: World, camp: Camp, owner: PlayerId, types: string[]): void {
	const layout = campLayout(camp, types.length)
	camp.members = []
	types.forEach((type, i) => {
		const { x, z, facing } = layout[i]
		const creep = world.spawn(type, owner, { x, z }, { facing })
		creep.set(campMember, { camp: camp.id, home: { x: creep.pos.x, z: creep.pos.z }, returning: false, searching: null })
		camp.members.push(creep.id)
	})
}

/**
 * Brings a cleared camp back now, the same creeps where they stood (`campReturned`): from code, or when its time comes
 *
 * @beta
 */
export function respawnCamp(world: World, camp: Camp): void {
	if (!camp.types?.length || camp.owner === undefined) return
	populate(world, camp, camp.owner, camp.types)
	camp.alarm = 0
	camp.aggro = []
	camp.foughtAt = undefined
	camp.clearedAt = undefined
	world.events.emit(campReturnedEvent, { camp })
}

/** Whether every creep of a camp is gone */
const emptied = (world: World, camp: Camp) => camp.members.every((id) => !world.get(id)?.alive)

/**
 * Camps that come back (`Camp.respawn`): told when one is found empty (`campCleared`), and brought back once its time is
 * up, when nobody but its own kind stands in it. Once a second, at the rate of 30 ticks
 *
 * @internal
 */
export const campRespawnSystem: System = {
	name: 'campRespawn',
	phase: 'cleanup',
	every: 30,
	update(world: World): void {
		for (const camp of campsOf(world)) {
			if (!emptied(world, camp)) continue
			if (camp.clearedAt === undefined) {
				camp.clearedAt = world.time
				world.events.emit(campClearedEvent, { camp })
			}
			if (camp.respawn === undefined || world.time - camp.clearedAt < camp.respawn) continue
			// not on top of whoever stands there: it waits for them to go
			const there = world.spatial.query(camp.x, camp.z, 3, found)
			if (there.some((entity) => entity.alive && entity.isUnit && entity.owner !== camp.owner)) continue
			respawnCamp(world, camp)
		}
	}
}

/** Part of their health creeps regain per second on the way home */
const RETREAT_HEALING = 0.1
const found: Entity[] = []

/** Uses an ability that hits what is around the creep, when that is worth it */
function lashOut(world: World, entity: Entity): boolean {
	for (const state of entity.abilities) {
		if (state.level < 1 || state.cooldown > 0) continue
		const ability = world.registry.ability(state.id)
		if (ability.target !== 'none' || at(ability.manaCost, state.level) > entity.mana) continue
		const radius = lowerChain(ability.effects).reduce(
			(max, effect) => Math.max(max, effect.type === 'damage' ? declaredAt(effect.radius, state.level) : 0),
			0
		)
		if (!radius) continue
		let caught = 0
		for (const other of world.spatial.query(entity.pos.x, entity.pos.z, radius, found)) {
			if (other.isUnit && canAttack(world, entity, other) && edgeDistance(entity, other) <= radius) caught++
		}
		if (caught < 2) continue
		giveOrder(world, entity, createOrder(world, { type: 'cast', ability: ability.id }))
		return true
	}
	return false
}

/** The camp's own `chaseTime`, or the rules' */
const chaseTimeOf = (world: World, camp: Camp) => camp.chaseTime ?? world.settings.camps.chaseTime
/** The camp's own `resetAfter`, or the rules' */
const resetAfterOf = (world: World, camp: Camp) => camp.resetAfter ?? world.settings.camps.resetAfter
/** The camp's own `helpAtOnce`, or the rules' */
const helpsAtOnce = (world: World, camp: Camp) => camp.helpAtOnce ?? world.settings.camps.helpAtOnce

/** Whether the creep may go for it: an enemy it sees, inside the camp's leash, and not one it leaves alone for now (`shun`) */
function mayChase(world: World, entity: Entity, camp: Camp, other: Entity | undefined): other is Entity {
	return (
		!!other &&
		other.alive &&
		canAttack(world, entity, other) &&
		canSee(world, entity, other) &&
		dist(other.pos, camp) <= camp.leash &&
		!isShunned(world, entity, other)
	)
}

/** The camp's list rid of the dead, the gone and what stands past the leash */
function prune(world: World, camp: Camp): void {
	let kept = 0
	for (const entry of camp.aggro) {
		const other = world.get(entry.id)
		if (other?.alive && dist(other.pos, camp) <= camp.leash) camp.aggro[kept++] = entry
	}
	camp.aggro.length = kept
}

/** What the `targetScore` hook is asked with for each on a camp's list: one, used again */
const scoring: TargetScore = { attacker: undefined!, target: undefined!, distance: 0, engaged: 0, room: 0, score: 0 }

/**
 * What a creep of the camp goes for of the camp's list (`Camp.aggro`): the most threat, then the nearest, the
 * `targetScore` hook having the last word; nothing it leaves alone for now (`shun`: it could not get at it, or chased it
 * too long), cannot see or attack, or that stands past the leash. None when the list has nothing for it
 *
 * @beta
 */
export function campTarget(world: World, entity: Entity, camp: Camp): Entity | undefined {
	prune(world, camp)
	const hooked = world.hooks.has('targetScore')
	let best: Entity | undefined
	let bestScore = -Infinity
	for (const entry of camp.aggro) {
		const other = world.get(entry.id)
		if (!mayChase(world, entity, camp, other)) continue
		const distance = edgeDistance(entity, other)
		let score = entry.threat * 1000 - distance
		if (hooked) {
			scoring.attacker = entity
			scoring.target = other
			scoring.distance = distance
			scoring.engaged = engagedLike(world, other, entity)
			scoring.room = roomFor(world, other, entity)
			scoring.score = score
			score = world.hooks.run('targetScore', scoring).score
		}
		if (score > bestScore) {
			bestScore = score
			best = other
		}
	}
	return best
}

/** Its entry on the camp's list, put on it with no threat if it was not */
function entryOf(world: World, camp: Camp, other: Entity): CampAggro {
	let entry = camp.aggro.find((each) => each.id === other.id)
	if (!entry) camp.aggro.push((entry = { id: other.id, threat: 0, lastHitAt: world.time }))
	return entry
}

/** The creep goes for it now: put on the camp's list, the camp's alarm, the chase timed from now */
function take(world: World, entity: Entity, member: CampMember, camp: Camp, target: Entity): void {
	engageWith(world, entity, target)
	entity.get(fighting)!.autoTarget = target.id
	member.searching = null
	member.blowAt = world.time
	camp.alarm = target.id
	entryOf(world, camp, target)
}

/** Whether a creep of the camp on its way home takes a fight again: once it has been on the way `RETURN_GRACE` seconds */
const pastGrace = (world: World, member: CampMember) => world.time - (member.returningAt ?? -Infinity) >= RETURN_GRACE

/**
 * Every creep of the camp free to fight goes for the best of the camp's list now, not at its next look round: those
 * asleep woken, those fighting left to it, those on their way home only past `RETURN_GRACE`, those with an order of their
 * player's (a hold) or standing down (`CombatState.passive`) not at all
 */
function rally(world: World, camp: Camp): void {
	for (const id of camp.members) {
		const creep = world.get(id)
		const member = creep?.get(campMember)
		if (!creep?.alive || !member || !freeToHelp(creep)) continue
		if (member.returning && !pastGrace(world, member)) continue
		const combat = creep.get(fighting)!
		if (combat.autoTarget && world.get(combat.autoTarget)?.alive) continue
		const next = campTarget(world, creep, camp)
		if (!next) continue
		creep.asleep = false
		member.returning = false
		take(world, creep, member, camp, next)
	}
}

/**
 * Puts someone on a camp's list as if it had done the camp `threat` damage (`Camp.aggro`): a taunt, or a game's own
 * reason for the creeps to come. The camp comes at once, as for a hit, where it helps at once (`CampSettings.helpAtOnce`)
 *
 * @beta
 */
export function aggroCamp(world: World, camp: Camp, entity: Entity, threat = 0): void {
	const entry = entryOf(world, camp, entity)
	entry.threat += threat
	entry.lastHitAt = world.time
	camp.foughtAt = world.time
	if (!world.get(camp.alarm)) camp.alarm = entity.id
	if (helpsAtOnce(world, camp)) rally(world, camp)
}

/**
 * The camp gives up the fight now, as it does `resetAfter` after the last blow: its list emptied, every creep of it on
 * the way home
 *
 * @beta
 */
export function resetCamp(world: World, camp: Camp): void {
	camp.aggro.length = 0
	camp.foughtAt = undefined
	camp.alarm = 0
	for (const id of camp.members) {
		const creep = world.get(id)
		const member = creep?.get(campMember)
		if (creep?.alive && member && !member.returning) goHome(world, creep, member)
	}
}

/** A creep of the camp lets go of what it fought and walks home, healing as it goes */
function goHome(world: World, entity: Entity, member: CampMember): void {
	const combat = entity.get(fighting)
	if (combat) combat.autoTarget = 0
	disengage(world, entity)
	member.searching = null
	if (entity.get(moving) && dist(entity.pos, member.home) > 1.5) {
		member.returning = true
		member.returningAt = world.time
		moveTo(world, entity, member.home)
	}
}

/**
 * A hit on a creep of a camp, or by one: the camp's list fed (the damage done, as threat), its fight kept up, a chase of
 * the one hit or hitting timed anew, and the camp brought at once (`helpAtOnce`). A creep on its way home turns when hit
 * past `RETURN_GRACE`
 */
function hit(world: World, target: Entity, source: Entity | undefined, amount: number): void {
	if (!source || !world.areEnemies(source.owner, target.owner)) return
	const struck = target.get(campMember)
	const camp = struck && campsOf(world)[struck.camp - 1]
	if (struck && camp) {
		const entry = entryOf(world, camp, source)
		entry.threat += amount
		entry.lastHitAt = world.time
		camp.foughtAt = world.time
		if (!world.get(camp.alarm)) camp.alarm = source.id
		if (target.get(fighting)?.autoTarget === source.id) struck.blowAt = world.time
		if (target.alive && struck.returning && pastGrace(world, struck)) struck.returning = false
		if (helpsAtOnce(world, camp)) rally(world, camp)
	}
	const striker = source.get(campMember)
	const own = striker && campsOf(world)[striker.camp - 1]
	if (striker && own) {
		entryOf(world, own, target).lastHitAt = world.time
		own.foughtAt = world.time
		if (source.get(fighting)?.autoTarget === target.id) striker.blowAt = world.time
	}
}

/**
 * What creeps do: guard their camp. They go for whoever comes close or attacks one of them, the most threat on the
 * camp's list first; give up a chase that brings no blow for `chaseTime`, and what goes past the leash from the camp's
 * centre; wait where they stand while the camp's fight is on, and go home `resetAfter` after its last blow, healing on
 * the way. At night they sleep at home
 */
function guardCamp(world: World, entity: Entity, dt: number): void {
	const member = entity.get(campMember)!
	const combat = entity.get(fighting)!
	const camp = campsOf(world)[member.camp - 1]
	const m = entity.get(moving)

	if (entity.asleep) {
		// what wakes one of them sounds the alarm for the rest
		if (world.night && !combat.lastAttacker && !world.get(camp.alarm)) return
		entity.asleep = false
	}

	if (member.returning) {
		entity.health = Math.min(entity.health + entity.maxHealth * RETREAT_HEALING * dt, entity.maxHealth)
		if (m && m.status === 'moving') return
		if (m && dist(entity.pos, member.home) > 1.5 && m.status !== 'failed') {
			moveTo(world, entity, member.home)
			return
		}
		member.returning = false
		member.returningAt = undefined
		combat.lastAttacker = 0
		if (camp.alarm && !world.get(camp.alarm)) camp.alarm = 0
		return
	}

	let dropped = false
	if (combat.autoTarget) {
		const target = world.get(combat.autoTarget)
		// what went past the leash from the camp's centre, or led this one past it
		const tooFar = !target || dist(target.pos, camp) > camp.leash || dist(entity.pos, camp) > camp.leash + LEASH_SLACK
		if (!tooFar && lashOut(world, entity)) return
		let result = tooFar ? 'invalid' : engage(world, entity, target, dt, !!m)
		// held up on the way, or after it too long without a blow either way: the next of the list then
		const stale = world.time - (member.blowAt ?? world.time) > chaseTimeOf(world, camp)
		if (result === 'chasing' && target && (stale || isBlocked(world, entity, target))) {
			shun(world, entity, target)
			result = 'invalid'
		}
		if (result === 'attacking' || result === 'chasing') return
		combat.autoTarget = 0
		disengage(world, entity)
		dropped = true
	}

	// the next at once when it let one go, else at its look round, every fourth tick
	if (!dropped && (world.tick + entity.id) % 4 !== 0) return
	let next = campTarget(world, entity, camp)
	if (!next) {
		const seen = acquireTarget(world, entity)
		if (mayChase(world, entity, camp, seen)) next = seen
	}
	const hitter = world.get(combat.lastAttacker)
	if (!next && mayChase(world, entity, camp, hitter)) next = hitter
	const alarm = world.get(camp.alarm)
	if (!next && mayChase(world, entity, camp, alarm)) next = alarm
	// hit by something it cannot see: go and look where that came from
	if (!next && m && hitter && canAttack(world, entity, hitter) && !isShunned(world, entity, hitter) && dist(hitter.pos, camp) <= camp.leash) {
		member.searching = { x: hitter.pos.x, z: hitter.pos.z }
		moveTo(world, entity, member.searching)
	}
	combat.lastAttacker = 0
	if (next) {
		take(world, entity, member, camp, next)
		return
	}
	if (member.searching && m?.status === 'moving' && dist(entity.pos, camp) <= camp.leash) return
	member.searching = null
	// the camp's fight is on while one of it trades blows: it waits where it stands, for what comes next
	if (camp.foughtAt !== undefined && world.time - camp.foughtAt < resetAfterOf(world, camp)) {
		if (m?.status === 'moving') halt(world, entity)
		return
	}
	if (camp.foughtAt !== undefined || camp.aggro.length) {
		camp.aggro.length = 0
		camp.foughtAt = undefined
	}
	const intruder = world.get(camp.alarm)
	if (camp.alarm && (!intruder || dist(intruder.pos, camp) > camp.leash)) camp.alarm = 0
	goHome(world, entity, member)
	if (world.night && world.settings.camps.sleep && !member.returning && !camp.alarm) entity.asleep = true
}

/**
 * What turns camps on: creeps of a camp guard it instead of doing what idle units do
 *
 * @internal
 */
export const campHooks: HookDef[] = [
	defineHook({
		hook: 'idle',
		id: 'guardCamp',
		run(world, event) {
			if (event.handled || !event.fights || !event.entity.has(campMember)) return
			guardCamp(world, event.entity, event.dt)
			event.handled = true
		}
	})
]

/**
 * What feeds the camps' lists (`Camp.aggro`): every hit on a creep of a camp, or by one, as it is told (`damaged`). The
 * heroes pack's, with `campHooks`
 *
 * @internal
 */
export const campListeners: ListenerDef[] = [
	defineListener({
		event: damaged,
		id: 'campAggro',
		run: (world, { target, source, amount }) => hit(world, target, source, amount)
	})
]

/** What a seat says of the camps, kept up to date once a tick (`campsFor`) */
const CAMPS = {}

/**
 * The camps as a seat's player knows them (`GameSession.camps`): where they are and how strong, and which their team
 * has seen empty. Worked out once a tick, as the minimap asks every frame: the same list and objects every time, kept
 * up to date, so it is to read, not to keep
 *
 * @beta
 */
export function campsFor(view: SessionView): readonly CampInfo[] {
	const kept = view.keep(CAMPS, () => ({ at: -1, infos: [] as CampInfo[] }))
	const { world } = view
	if (kept.at === world.tick) return kept.infos
	kept.at = world.tick
	const all = campsOf(world)
	const { cleared } = view.memory
	const occupied = (members: readonly number[]) => members.some((id) => !!world.get(id))
	for (let i = 0; i < all.length; i++) {
		const camp = all[i]
		const known = cleared.indexOf(camp.id)
		// an empty camp is only known to be empty once someone has looked
		if (known < 0 && view.sees(camp.x, camp.z) && !occupied(camp.members)) cleared.push(camp.id)
		else if (known >= 0 && view.sees(camp.x, camp.z) && occupied(camp.members)) {
			// back, as camps that come back do: known once someone looks again
			cleared.splice(known, 1)
		}
		const info = (kept.infos[i] ??= { id: camp.id, x: camp.x, z: camp.z, level: camp.level, cleared: false })
		info.cleared = cleared.includes(camp.id)
	}
	kept.infos.length = all.length
	return kept.infos
}
