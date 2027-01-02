import { attackStarted, impact, missed, projectileRemoved, projectileSpawned, swingCancelled } from '#engine/engineEvents'
import { isDisarmed, isInvulnerable, isUntargetable, layerOf } from '#engine/abilities/buffs'
import { type AttackDef, at } from '#engine/defs'
import { distanceToEdge, edgeDistance, type Entity, type PlayerId } from '#engine/entity'
import { angleDiff, dist, type Vec2 } from '#engine/math'
import { type CanAttack, cancellable, type TargetScore } from '#engine/hooks'
import type { System } from '#engine/registry'
import { attackTiming, statsOf } from '#engine/stats'
import type { Projectile, World } from '#engine/world'
import { faceTowards, halt, moveTo, moveToEntity, setAnchored } from './movement'
import { engagedLike, engageWith, isShunned, release, roomFor, STRUCTURE_REACH } from '#engine/engagement'

// kept with the engagement rules, where an attacker's place by a building is worked out too
export { STRUCTURE_REACH }
import { atan2 } from '#engine/exactMath'
import { summoned, FOE_BONUS } from '#engine/summoned'
import { moving, fighting, type CombatState } from '../entity'
import { attackStat, farthestReach, groundAttack, pickAttack, rangeAgainst, reaches, tooNear } from '#engine/attacks'

/** Extra reach allowed once a swing has started, so targets stepping back slightly still get hit */
/**
 * How far past its range a swing already begun still lands (`engage`, and the stances pack, which lets go where the engine would chase)
 *
 * @internal
 */
export const SWING_SLACK = 0.75
const FACING_TOLERANCE = 0.4
/** The least a swing takes: a hit is never in the tick its swing began */
const MIN_SWING = 1e-6

/** What a swing is aimed at when it is aimed at the ground. No entity has this id */
const GROUND = -1
/**
 * How often an attack up a cliff goes wide
 *
 * @internal
 */
export const UPHILL_MISS = 0.25

export type EngageResult = 'invalid' | 'attacking' | 'chasing' | 'outOfRange'

/**
 * Handed to the `canAttack` handlers, again and again, so that asking allocates nothing: one for each question under
 * way, as a handler may ask again (could the target hit back?) while its caller's handlers are still being run
 */
const askings: CanAttack[] = []
/** How many questions are under way, one inside the other */
let asked = 0

/**
 * Whether an attacker may attack a target: its attack reaches it, it is an enemy, and the `canAttack` hook agrees.
 * `ordered`: a player told it to (an attack order), which a game may let it do to its own side (`CanAttack.ordered`)
 *
 * @beta
 */
export function canAttack(world: World, attacker: Entity, target: Entity, ordered = false): boolean {
	// what nothing can change: no attack, nothing there to hit
	if (
		!attacker.def.attacks?.length ||
		!target.alive ||
		target.hidden ||
		target === attacker ||
		target.def.invulnerable ||
		target.def.targetableBy ||
		target.isResource
	)
		return false
	// what a buff puts out of harm's or out of reach (AB9): Divine Shield, a hop out of reach
	if (target.buffs.length && (isInvulnerable(world, target) || isUntargetable(world, target))) return false
	// burrowed, or disarmed by a buff
	if (attacker.buffs.length && isDisarmed(world, attacker)) return false
	// an enemy first: the cheaper, and half of who is around is not
	const allowed = world.areEnemies(attacker.owner, target.owner) && world.settings.combat.pickAttack(world, attacker, target) >= 0
	if (!world.hooks.has('canAttack')) return allowed
	const asking = (askings[asked] ??= cancellable({ attacker: undefined!, target: undefined!, cancelled: true, ordered: false }))
	asking.attacker = attacker
	asking.target = target
	asking.cancelled = !allowed
	asking.ordered = ordered
	asked++
	try {
		return !world.hooks.run('canAttack', asking).cancelled
	} finally {
		asked--
	}
}

/**
 * Whether one of an attacker's attacks can hit a target where it is, whoever's it is: the ground, the air, the kinds it
 * names (`pickAttack`). For a `canAttack` handler that lets a unit attack what is not an enemy
 *
 * @beta
 */
export function attackReaches(world: World, attacker: Entity, target: Entity): boolean {
	return pickAttack(world, attacker, target) >= 0
}

export function canSee(world: World, viewer: Entity, target: Entity): boolean {
	return world.isVisibleTo(target, world.player(viewer.owner).team)
}

/**
 * Whether the target stands on higher ground than the attacker. Nothing is uphill from the air
 *
 * @beta
 */
export function shootsUphill(world: World, attacker: Entity, target: Entity): boolean {
	if (layerOf(world, attacker) === 'air') return false
	const { terrain } = world
	return terrain.levelAt(target.pos.x, target.pos.z) > terrain.levelAt(attacker.pos.x, attacker.pos.z)
}

/**
 * What one search goes through: the entities around, and what is handed to the `targetScore` handlers for every
 * candidate, again and again, so that no search allocates. One per search under way: a handler may search again (who
 * the target would go for) while its caller's list is being gone through
 */
interface Search {
	candidates: Entity[]
	scoring: TargetScore
	/** What it found, given back as it is (`searchTarget`): read before the next search at the same depth */
	found: TargetFound
}

/**
 * What a search for a target found: the best, and whether it passed over one it would have taken but for leaving it
 * alone for now (`shun`): what asking again with `shunned` would have found something for, without looking again
 */
export interface TargetFound {
	target: Entity | undefined
	passedOver: boolean
}
const searches: Search[] = []
/** How many searches are under way, one inside the other */
let searching = 0

/** What a target with no room left for an attacker loses in its score: a free one of the same kind comes first, however far */
const CROWDED = 1000

/**
 * Best enemy within `range` of the entity (its acquisition range by default), as the `targetScore` hook sees it. Those
 * it leaves alone for now (`shun`) are not, unless `shunned` says to count them too: to know whether a fight is still on
 */
export const acquireTarget = (world: World, entity: Entity, range?: number, shunned = false): Entity | undefined =>
	searchTarget(world, entity, range, shunned).target

/**
 * Best enemy it can hit from where it stands: within the range of the attack it would use against each (`pickAttack`),
 * and `slack` more. For one that holds its ground
 *
 * @beta
 */
export function acquireInRange(world: World, entity: Entity, slack = 0): Entity | undefined {
	const attacks = entity.def.attacks
	if (!attacks?.length) return undefined
	const stats = statsOf(world, entity)
	// one attack: its range is the reach. More: as far as the farthest, each target then by its own
	if (attacks.length === 1) return searchTarget(world, entity, attackStat(stats, attacks[0], 'range') + slack).target
	return searchTarget(world, entity, farthestReach(entity.def, stats) + slack, false, slack).target
}

/**
 * What the `targetScore` hook makes of a target for an attacker, the engine's own score under it: what a search would
 * weigh it at, or -Infinity for one a game's hook leaves out. For a rule that hands an attacker a target without
 * searching (an ally's help), so that the game weighs it as it weighs any
 */
export function scoreTarget(world: World, entity: Entity, other: Entity): number {
	const distance = edgeDistance(entity, other)
	const threat = other.def.threat ?? (other.def.attacks?.length ? 2 : other.isBuilding ? 0 : 1)
	const engaged = other.id === entity.get(fighting)?.engaged ? 0 : engagedLike(world, other, entity)
	const room = roomFor(world, other, entity)
	const score = threat * 1000 - distance - (engaged >= room ? CROWDED : 0)
	if (!world.hooks.has('targetScore')) return score
	return world.hooks.run('targetScore', { attacker: entity, target: other, distance, engaged, room, score }).score
}

/** Nothing found, by an entity that does not attack */
const NOTHING: Readonly<TargetFound> = Object.freeze({ target: undefined, passedOver: false })

/**
 * `acquireTarget`, and whether it passed over a target it leaves alone for now (`TargetFound`). What it gives back is
 * the search's own, used again by the next search: read it at once
 */
export function searchTarget(world: World, entity: Entity, range?: number, shunned = false, inRange?: number): Readonly<TargetFound> {
	if (!entity.def.attacks?.length) return NOTHING
	const reach = range ?? world.settings.combat.acquisitionRange(world, entity)
	// an acquisition range of 0 is a unit that does not look for enemies by itself: not one that takes whoever it overlaps,
	// as it would when another unit is pushed onto it
	if (range === undefined && reach <= 0) return NOTHING
	const search = (searches[searching] ??= {
		candidates: [],
		scoring: { attacker: undefined!, target: undefined!, distance: 0, engaged: 0, room: 0, score: 0 },
		found: { target: undefined, passedOver: false }
	})
	searching++
	try {
		return bestTarget(world, entity, reach, shunned, search, inRange)
	} finally {
		searching--
		search.candidates.length = 0
	}
}

/** By world, then by owner: whether another owner is on the owner's side, for the grid to leave out cells of theirs alone */
const sidesOf = new WeakMap<World, Map<PlayerId, (other: PlayerId) => boolean>>()

function sideTest(world: World, owner: PlayerId): (other: PlayerId) => boolean {
	let byOwner = sidesOf.get(world)
	if (!byOwner) sidesOf.set(world, (byOwner = new Map()))
	let side = byOwner.get(owner)
	// asked as the search goes, so that a change of sides this tick is what it goes by
	if (!side) byOwner.set(owner, (side = (other) => world.areAllies(owner, other)))
	return side
}

const hasDeadZone = (attack: AttackDef): boolean => !!attack.minRange
const firesOnTheMove = (attack: AttackDef): boolean => !!attack.onTheMove

/** `inRange`: only what the attack it would use reaches, and that much more (`acquireInRange`) */
function bestTarget(
	world: World,
	entity: Entity,
	reach: number,
	shunned: boolean,
	{ candidates, scoring, found }: Search,
	inRange?: number
): TargetFound {
	const hooked = world.hooks.has('targetScore')
	world.spatial.query(entity.pos.x, entity.pos.z, reach + entity.def.radius, candidates, sideTest(world, entity.owner))
	let best: Entity | undefined
	let bestScore = -Infinity
	let passed = false
	// its own side's are never what it picks by itself (`CanAttack.ordered`): passed over before anything is asked of
	// them, as most of what stands around a unit in a crowd is its own (EN1). Asked once for each owner in a row
	const { owner } = entity
	let sideOf = owner
	let ownSide = true
	// an attack with a dead zone (`AttackDef.minRange`): what is in it is not picked by itself
	const nearest = entity.def.attacks?.some(hasDeadZone) ?? false
	// a summon goes for whoever hit its master, ahead of what is nearer (`Summoned.aggro`)
	const brought = entity.get(summoned)
	const foe = brought?.foe && brought.foeUntil! > world.time ? brought.foe : 0
	for (const other of candidates) {
		if (other.def.ignored) continue
		if (other.owner !== sideOf) {
			sideOf = other.owner
			ownSide = world.areAllies(owner, sideOf)
		}
		if (ownSide) continue
		// the cheapest first: the grid gives the square around, much of it out of reach
		const distance = edgeDistance(entity, other)
		if (distance > reach || !canAttack(world, entity, other) || !canSee(world, entity, other)) continue
		if (inRange !== undefined && distance > rangeAgainst(world, entity, other) + inRange) continue
		if (nearest && tooNear(entity, other, Math.max(pickAttack(world, entity, other), 0))) continue
		if (!shunned && isShunned(world, entity, other)) {
			passed = true
			continue
		}
		// things that fight back first, then whatever is closest; one already surrounded by its like only when nothing
		// else is to be had
		const threat = other.def.threat ?? (other.def.attacks?.length ? 2 : other.isBuilding ? 0 : 1)
		const engaged = other.id === entity.get(fighting)?.engaged ? 0 : engagedLike(world, other, entity)
		const room = roomFor(world, other, entity)
		let score = threat * 1000 - distance - (engaged >= room ? CROWDED : 0)
		if (foe && other.id === foe) score += FOE_BONUS
		if (hooked) {
			scoring.attacker = entity
			scoring.target = other
			scoring.distance = distance
			scoring.engaged = engaged
			scoring.room = room
			scoring.score = score
			score = world.hooks.run('targetScore', scoring).score
		}
		if (score > bestScore) {
			bestScore = score
			best = other
		}
	}
	found.target = best
	found.passedOver = passed
	return found
}

/**
 * Calls off the swing under way, before its blow: said (`swingCancelled`) when there was one, for the screen to cut
 * the attack to the walk. What has been swung already is not given back: the cooldown runs as it did
 */
export function cancelSwing(world: World, entity: Entity): void {
	const combat = entity.get(fighting)
	if (!combat) return
	if (combat.swing > 0) {
		const target = combat.swingTarget > 0 ? world.get(combat.swingTarget) : undefined
		combat.swing = 0
		combat.swingTarget = 0
		world.events.emit(swingCancelled, { attacker: entity, target, weapon: combat.weapon ?? 0 })
		return
	}
	combat.swing = 0
	combat.swingTarget = 0
}

/** What an attack arrives with */
type Hit = Pick<Projectile, 'damage' | 'type' | 'crit' | 'tags' | 'how' | 'weapon'>

const caught: Entity[] = []

/** What an attack that hits an area does where it comes down */
function explode(world: World, point: Vec2, hit: Hit, splash: NonNullable<Projectile['splash']>, owner: PlayerId, source?: Entity): void {
	const { radius, fells, targets } = splash
	// the list is copied: what dies in here may set off more of the same
	for (const other of [...world.spatial.query(point.x, point.z, radius, caught)]) {
		if (!other.alive || other.hidden) continue
		const distance = distanceToEdge(point, other)
		if (distance > radius) continue
		if (other.def.fellable) {
			if (fells) world.kill(other, source, false, 'felled')
			continue
		}
		if (other.def.invulnerable || other.def.targetableBy) continue
		if (other.buffs.length && isUntargetable(world, other)) continue
		if (!reaches(targets, other, other.flying ? layerOf(world, other) : 'ground')) continue
		// friend or foe, whoever stands there, as the rules share it out: by default all but the one who fired
		const share = world.settings.combat.splash(world, source, other, distance, radius)
		if (share <= 0) continue
		world.damage(other, hit.damage * share, source, {
			damageType: hit.type,
			crit: hit.crit,
			attack: true,
			tags: hit.tags,
			how: hit.how
		})
	}
	world.events.emit(impact, { x: point.x, z: point.z, radius, owner })
}

const splashOf = (attack: AttackDef, radius = attack.splash) =>
	radius ? { radius, fells: attack.fells ?? false, targets: attack.targets } : undefined

/** The attack of the entity at that place goes off: at the target, or at a spot on the ground */
function landHit(world: World, attacker: Entity, weapon: number, target: Entity | undefined, point: Vec2 = target!.pos): void {
	const attack = attacker.def.attacks?.[weapon]
	// (an attack that goes off is a type's that has one)
	if (!attack) return
	const stats = statsOf(world, attacker)
	// a critical strike, as the game has them (none in the engine's rules), then whether it goes wide
	const critical = world.settings.combat.critical(world, attacker, stats)
	let crit = critical !== undefined
	const chance = target ? world.settings.combat.missChance(world, attacker, target) : 0
	let miss = chance > 0 && world.rng.next() < chance
	let damage = attackStat(stats, attack, 'damage') * (critical ?? 1)
	let type = attack.damageType ?? 'physical'
	let splash = splashOf(attack)
	let speed = attack.projectileSpeed ?? 0
	let look: string | undefined
	let tags: string[] | undefined
	// how what it kills dies, for the screen: the attack's word, or one it decides for this blow
	let how = typeof attack.how === 'function' ? attack.how({ attacker, target, damage, type, crit, tags }) : attack.how
	// what the game makes of it, as it goes off: a bounce, a flaming arrow, a blow called off
	if (world.hooks.has('beforeAttack')) {
		const before = world.hooks.run('beforeAttack', {
			attacker,
			target,
			point,
			weapon,
			damage,
			type,
			crit,
			miss,
			splash: splash?.radius,
			projectileSpeed: speed,
			look,
			tags,
			how,
			cancelled: false
		})
		if (before.cancelled) return
		;({ damage, type, crit, miss, look, tags, how } = before)
		speed = before.projectileSpeed
		splash = splashOf(attack, before.splash)
	}
	if (speed > 0) {
		const projectile: Projectile = {
			id: world.newId(),
			source: attacker.id,
			owner: attacker.owner,
			// what hits an area lands where it was aimed
			target: splash || !target ? 0 : target.id,
			x: attacker.pos.x,
			z: attacker.pos.z,
			prevX: attacker.pos.x,
			prevZ: attacker.pos.z,
			sx: attacker.pos.x,
			sz: attacker.pos.z,
			tx: point.x,
			tz: point.z,
			speed,
			damage,
			type,
			crit,
			miss,
			splash,
			kind: attacker.def.id,
			look,
			tags,
			...(how && { how }),
			// a shot of the first attack says none
			...(weapon > 0 && { weapon })
		}
		world.projectiles.push(projectile)
		world.events.emit(projectileSpawned, projectile)
	} else if (miss) {
		world.events.emit(missed, { x: point.x, z: point.z, source: attacker, target })
	} else if (splash) {
		explode(world, point, { damage, type, crit, tags, how, weapon }, splash, attacker.owner, attacker)
	} else if (target && !(target.buffs.length && isUntargetable(world, target))) {
		world.damage(target, damage, attacker, { damageType: type, crit, attack: true, tags, how })
		// a blow from up close that cleaves: the enemies round the target take their part of it too
		const cleave = attacker.alive ? world.settings.combat.cleave(world, attacker, target, weapon) : undefined
		if (cleave) cleaveAround(world, attacker, target, attack, cleave, { damage, type, crit, tags, how, weapon })
	}
}

/**
 * A cleave as it is for one blow: a part of its damage, how far round the target, how wide a cone from the attacker
 * through it (all round when none)
 *
 * @beta
 */
export interface CleaveNow {
	/** The part of the blow's damage each other enemy takes */
	part: number
	/** How far from the target's edge they stand */
	radius: number
	/** How wide the cone from the attacker through the target is, in radians: all round when left out */
	angle?: number
}

/**
 * What a blow from up close of the attacker's weapon at that place cleaves (`AttackDef.cleave`, `BuffDef.cleave`): the
 * attack's own, or a buff's at its level, whichever has the larger part. Nothing for none. The engine's
 * `RuleSettings.combat.cleave`
 *
 * @beta
 */
export function cleaveOf(world: World, attacker: Entity, _target: Entity, weapon: number): CleaveNow | undefined {
	const own = attacker.def.attacks?.[weapon]?.cleave
	let best: CleaveNow | undefined = own && { part: at(own.part, 1), radius: own.radius, angle: own.angle }
	for (const instance of attacker.buffs) {
		const cleave = world.registry.buff(instance.id).cleave
		if (!cleave) continue
		const part = at(cleave.part, instance.level)
		if (!best || part > best.part) best = { part, radius: cleave.radius, angle: cleave.angle }
	}
	return best && best.part > 0 && best.radius > 0 ? best : undefined
}

const cleft: Entity[] = []

/**
 * The enemies of the attacker round a target it struck from up close take their part of the blow: within `radius` of
 * the target's edge, and within the cone of `angle` from the attacker through the target where it says. Not the target,
 * nor what the attack cannot hit. Not an attack of theirs: nothing an attack sets off (`onHit`, life steal) goes off
 * for each, and its tags say `cleave`
 */
function cleaveAround(world: World, attacker: Entity, target: Entity, attack: AttackDef, cleave: CleaveNow, hit: Hit): void {
	const facing = atan2(target.pos.x - attacker.pos.x, target.pos.z - attacker.pos.z)
	const tags = hit.tags ? [...hit.tags, 'cleave'] : ['cleave']
	const reach = cleave.radius + target.def.radius + 2
	// the list is copied: what dies in here may set off more of the same
	for (const other of [...world.spatial.query(target.pos.x, target.pos.z, reach, cleft)]) {
		if (other === target || other === attacker || !other.alive || other.hidden || other.isResource) continue
		if (!world.areEnemies(attacker.owner, other.owner) || other.def.invulnerable || other.def.targetableBy) continue
		if (other.buffs.length && isUntargetable(world, other)) continue
		if (!reaches(attack.targets, other, other.flying ? layerOf(world, other) : 'ground')) continue
		if (edgeDistance(target, other) > cleave.radius) continue
		if (
			cleave.angle !== undefined &&
			Math.abs(angleDiff(atan2(other.pos.x - attacker.pos.x, other.pos.z - attacker.pos.z), facing)) > cleave.angle / 2
		)
			continue
		world.damage(other, hit.damage * cleave.part, attacker, { damageType: hit.type, crit: hit.crit, attack: false, tags, how: hit.how })
	}
}

/**
 * A swing of the attack at that place begun: its time to the hit less how late in the tick the swing was due (the
 * cooldown run past 0), so that the attacks keep to the attack speed instead of each waiting out a part of a tick (bug
 * 17). At least a moment, so that the hit is the next tick's. Which attack swings is kept for a unit with more than one
 */
function startSwing(world: World, entity: Entity, combat: CombatState, weapon: number): void {
	combat.swing = Math.max(attackTiming(world, entity, weapon).swing + Math.min(combat.cooldown, 0), MIN_SWING)
	combat.cooldown = 0
	if (weapon > 0 || combat.weapon !== undefined) combat.weapon = weapon
}

/**
 * A swing landed: the time to the next, of whichever attack, is the period of the one that swung less its swing, less
 * how far past the hit this tick went; and where the attack has a recovery (`AttackDef.recovery`), what it is told is
 * held for so long. Gives the attack that swung, by place
 */
function endSwing(world: World, entity: Entity, combat: CombatState): number {
	const weapon = combat.weapon ?? 0
	const { swing, period, recovery } = attackTiming(world, entity, weapon)
	combat.cooldown = Math.max(period - swing + combat.swing, 0)
	// (none by default: the state of a unit that has none is as it always was)
	if (recovery > 0 && recovery + combat.swing > 0) combat.recovery = recovery + combat.swing
	combat.swing = 0
	combat.swingTarget = 0
	return weapon
}

export type BombardResult = 'attacking' | 'outOfRange'

/** One tick of attacking a spot on the ground, for attacks that can. Getting into range is up to the caller */
export function bombard(world: World, entity: Entity, point: Vec2, dt: number): BombardResult {
	const combat = entity.get(fighting)
	const weapon = groundAttack(entity.def)
	// (only a unit that can attack the ground is asked to bombard)
	if (!combat || weapon < 0) return 'outOfRange'
	const swinging = combat.swing > 0 && combat.swingTarget === GROUND
	const range = attackStat(statsOf(world, entity), entity.def.attacks![swinging ? (combat.weapon ?? 0) : weapon], 'range')
	if (dist(entity.pos, point) - entity.def.radius > range + (swinging ? SWING_SLACK : 0)) {
		cancelSwing(world, entity)
		return 'outOfRange'
	}
	const m = entity.get(moving)
	if (m) {
		if (m.status === 'moving') halt(world, entity)
		setAnchored(world, entity, true)
	}
	faceTowards(world, entity, point, dt)

	if (swinging) {
		combat.swing -= dt
		if (combat.swing <= 0) landHit(world, entity, endSwing(world, entity, combat), undefined, point)
		return 'attacking'
	}
	const facing = atan2(point.x - entity.pos.x, point.z - entity.pos.z)
	if (combat.cooldown <= 0 && Math.abs(angleDiff(entity.facing, facing)) < FACING_TOLERANCE) {
		startSwing(world, entity, combat, weapon)
		combat.swingTarget = GROUND
		world.events.emit(attackStarted, { attacker: entity, weapon })
	}
	return 'attacking'
}

/**
 * Drives one tick of fighting a target: close the distance, turn, swing, hit.
 * Every order that fights (attack, attack-move, hold, idle auto-attack) goes through here.
 */
export function engage(world: World, entity: Entity, target: Entity | undefined, dt: number, chase: boolean, ordered = false): EngageResult {
	const combat = entity.get(fighting)
	const attacks = entity.def.attacks
	if (!combat || !attacks?.length || !target || !canAttack(world, entity, target, ordered) || !canSee(world, entity, target)) {
		cancelSwing(world, entity)
		release(entity, world)
		return 'invalid'
	}
	engageWith(world, entity, target)

	const distance = edgeDistance(entity, target)
	const swinging = combat.swing > 0 && combat.swingTarget === target.id
	// the attack it uses against it (its first, where a game lets it attack what none reaches); a swing begun goes on as it began
	const weapon = attacks.length === 1 ? 0 : swinging ? (combat.weapon ?? 0) : Math.max(world.settings.combat.pickAttack(world, entity, target), 0)
	const range = attackStat(statsOf(world, entity), attacks[weapon], 'range') + (target.isStructure ? STRUCTURE_REACH : 0)
	// too near for the attack it has against it (`AttackDef.minRange`): told to, it steps back out of its dead zone;
	// by itself it lets it be
	const near = !swinging ? attacks[weapon].minRange : undefined
	if (near && distance < near) {
		cancelSwing(world, entity)
		if (!ordered || !chase || !entity.get(moving)) {
			release(entity, world)
			return 'outOfRange'
		}
		const away = dist(entity.pos, target.pos) || 1
		// to the middle of the band it can hit from, straight away from the target
		const to = Math.min(near + 0.5, (near + range) / 2) + entity.def.radius + target.def.radius
		const step = { x: target.pos.x + ((entity.pos.x - target.pos.x) / away) * to, z: target.pos.z + ((entity.pos.z - target.pos.z) / away) * to }
		const m = entity.get(moving)!
		if (m.status !== 'moving' || m.goalEntity || dist(m.goal, step) > 0.5) moveTo(world, entity, step)
		return 'chasing'
	}
	if (distance > range + (swinging ? world.settings.combat.swingSlack(world, entity) : 0)) {
		cancelSwing(world, entity)
		if (!chase || !entity.get(moving)) {
			release(entity, world)
			return 'outOfRange'
		}
		moveToEntity(world, entity, target, Math.max(range - 0.15, 0.05))
		return 'chasing'
	}

	const m = entity.get(moving)
	if (m) {
		if (m.status === 'moving') halt(world, entity)
		setAnchored(world, entity, true)
	}
	faceTowards(world, entity, target.pos, dt)

	if (swinging) {
		combat.swing -= dt
		if (combat.swing <= 0) landHit(world, entity, endSwing(world, entity, combat), target)
		return 'attacking'
	}

	const facing = atan2(target.pos.x - entity.pos.x, target.pos.z - entity.pos.z)
	if (combat.cooldown <= 0 && Math.abs(angleDiff(entity.facing, facing)) < FACING_TOLERANCE) {
		startSwing(world, entity, combat, weapon)
		combat.swingTarget = target.id
		world.events.emit(attackStarted, { attacker: entity, target, weapon })
	}
	return 'attacking'
}

/**
 * Whether the swing under way is past the moment it can be called off (`RuleSettings.combat.swingCommit`): what the unit
 * is told waits for the blow
 */
export function isSwingCommitted(world: World, entity: Entity): boolean {
	const combat = entity.get(fighting)
	if (!combat || !(combat.swing > 0) || combat.swingTarget <= 0) return false
	const weapon = combat.weapon ?? 0
	const attack = entity.def.attacks?.[weapon]
	if (!attack || attack.onTheMove) return false
	// (a hair over, or the last bit of a sum of ticks says whether a tick more is given)
	return combat.swing <= world.settings.combat.swingCommit(world, entity, attackTiming(world, entity, weapon).swing) + 1e-6
}

/**
 * One tick of a swing past the moment it can be called off: it stands and strikes, wherever its target has got to, before
 * its orders go on. True while the blow is still to come; false once it landed, or there is nobody left to strike: what
 * it was told meanwhile is carried out at once
 */
export function landSwing(world: World, entity: Entity, dt: number): boolean {
	if (!isSwingCommitted(world, entity)) return false
	const combat = entity.get(fighting)!
	const target = world.get(combat.swingTarget)
	if (!target?.alive || target.hidden || !canAttack(world, entity, target, true)) {
		cancelSwing(world, entity)
		return false
	}
	setAnchored(world, entity, true)
	faceTowards(world, entity, target.pos, dt)
	combat.swing -= dt
	if (combat.swing > 0) return true
	landHit(world, entity, endSwing(world, entity, combat), target)
	setAnchored(world, entity, false)
	return false
}

/**
 * One tick of an attack that fires as the unit walks (`AttackDef.onTheMove`): what it shot at last tick while it can
 * still be hit from where the unit is, else the best in range (looked for every fourth tick), swung at without a stop
 * or a turn. Gives back what it is shooting at, none for nothing
 *
 * @beta
 */
export function fireOnTheMove(world: World, entity: Entity, current: number | undefined, dt: number): number | undefined {
	const combat = entity.get(fighting)
	const attacks = entity.def.attacks
	if (!combat || !attacks?.some(firesOnTheMove)) return undefined
	if (attacks.length && entity.buffs.length && isDisarmed(world, entity)) return undefined
	const usable = (target: Entity | undefined): target is Entity => {
		if (!target || !canAttack(world, entity, target) || !canSee(world, entity, target)) return false
		const weapon = attacks.length === 1 ? 0 : Math.max(pickAttack(world, entity, target), 0)
		if (!attacks[weapon].onTheMove || tooNear(entity, target, weapon)) return false
		return edgeDistance(entity, target) <= attackStat(statsOf(world, entity), attacks[weapon], 'range')
	}
	let target = current === undefined ? undefined : world.get(current)
	if (!usable(target)) {
		if (combat.swing > 0 && combat.swingTarget === current) cancelSwing(world, entity)
		target = (world.tick + entity.id) % 4 === 0 ? acquireInRange(world, entity) : undefined
		if (!usable(target)) return undefined
	}
	if (combat.swing > 0 && combat.swingTarget === target.id) {
		combat.swing -= dt
		if (combat.swing <= 0) landHit(world, entity, endSwing(world, entity, combat), target)
		return target.id
	}
	if (combat.cooldown <= 0) {
		const weapon = attacks.length === 1 ? 0 : Math.max(pickAttack(world, entity, target), 0)
		startSwing(world, entity, combat, weapon)
		combat.swingTarget = target.id
		world.events.emit(attackStarted, { attacker: entity, target, weapon })
	}
	return target.id
}

/** Stops fighting: aborts the swing and lets the unit be pushed around again. */
export function disengage(world: World, entity: Entity): void {
	cancelSwing(world, entity)
	release(entity, world)
	setAnchored(world, entity, false)
}

export const combatSystem: System = {
	name: 'combat',
	phase: 'resolve',
	update(world, dt) {
		for (const entity of world.index.with(fighting)) {
			const combat = entity.get(fighting)
			if (!combat) continue
			// what is left over past 0 is the part of this tick the next swing was already due in: kept for the next tick's
			// swing, dropped where no swing took it
			if (combat.cooldown > 0) combat.cooldown -= dt
			else if (combat.cooldown < 0) combat.cooldown = 0
			if (combat.recovery !== undefined && (combat.recovery -= dt) <= 0) delete combat.recovery
		}

		const { projectiles } = world
		// those that land are taken out in one pass after, not one splice each (O(P) a tick, not O(P²)); made only in a
		// tick where some land
		let landed: Set<Projectile> | undefined
		for (let i = projectiles.length - 1; i >= 0; i--) {
			const p = projectiles[i]
			const target = world.get(p.target)
			if (target && !target.hidden) {
				p.tx = target.pos.x
				p.tz = target.pos.z
			}
			p.prevX = p.x
			p.prevZ = p.z
			const dx = p.x - p.tx
			const dz = p.z - p.tz
			const remaining = Math.sqrt(dx * dx + dz * dz)
			const step = p.speed * dt
			if (remaining <= step + (target ? target.def.radius * 0.5 : 0)) {
				if (p.miss) world.events.emit(missed, { x: p.tx, z: p.tz, source: world.get(p.source), target })
				else if (p.splash) explode(world, { x: p.tx, z: p.tz }, p, p.splash, p.owner, world.get(p.source))
				// one out of reach as it arrives is not struck (AB9): it flies past
				// nor is one hidden while it flew (gone into a mine, a transport, a mount): it lands where it last was
				else if (target && target.alive && !target.hidden && !(target.buffs.length && isUntargetable(world, target))) {
					const source = world.get(p.source)
					world.damage(target, p.damage, source, {
						damageType: p.type,
						crit: p.crit,
						attack: true,
						tags: p.tags,
						how: p.how
					})
				}
				;(landed ??= new Set()).add(p)
				world.events.emit(projectileRemoved, p)
				continue
			}
			p.x += ((p.tx - p.x) / remaining) * step
			p.z += ((p.tz - p.z) / remaining) * step
		}
		if (landed) {
			let kept = 0
			for (let i = 0; i < projectiles.length; i++) if (!landed.has(projectiles[i])) projectiles[kept++] = projectiles[i]
			projectiles.length = kept
		}
	}
}
