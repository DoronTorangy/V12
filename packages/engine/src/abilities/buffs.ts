import { buffApplied, buffRemoved } from '#engine/engineEvents'
import { type AbilityDef, at, type BuffCheck, type BuffDef, type Layer, type Scaled } from '#engine/defs'
import type { BuffInstance, Entity } from '#engine/entity'
import { buffEffects } from './land'
import { scaled } from './scaled'
import type { World } from '#engine/world'
import { replicateEvent } from '../replication'

/**
 * Auras keep their buff alive by renewing it. It wears off this long after leaving the aura
 *
 * @beta
 */
export const AURA_LINGER = 0.75

/**
 * The flags of buffs that the questions below ask about, one bit each (`buffFlags`). A bit says that a buff on the
 * entity declares the flag, as it is or as a function: maybe, ask the buffs. No bit, and none of them holds it
 *
 * @internal
 */
export const BuffFlag = {
	stun: 1 << 0,
	root: 1 << 1,
	disarm: 1 << 2,
	invulnerable: 1 << 3,
	untargetable: 1 << 4,
	phasing: 1 << 5,
	invisible: 1 << 6,
	grounds: 1 << 7,
	unstoppable: 1 << 8,
	spellImmune: 1 << 9,
	control: 1 << 10,
	grounded: 1 << 11,
	silence: 1 << 12
} as const

/** The flags a buff declares, whatever it makes of them for its carrier */
function flagsOf(def: BuffDef): number {
	return (
		(def.stun || def.airborne || def.suppress ? BuffFlag.stun : 0) |
		(def.root ? BuffFlag.root : 0) |
		(def.disarm ? BuffFlag.disarm : 0) |
		(def.invulnerable ? BuffFlag.invulnerable : 0) |
		(def.untargetable ? BuffFlag.untargetable : 0) |
		(def.phasing ? BuffFlag.phasing : 0) |
		(def.invisible ? BuffFlag.invisible : 0) |
		(def.grounds ? BuffFlag.grounds : 0) |
		(def.unstoppable ? BuffFlag.unstoppable : 0) |
		(def.spellImmune ? BuffFlag.spellImmune : 0) |
		(def.control ? BuffFlag.control : 0) |
		(def.grounded ? BuffFlag.grounded : 0) |
		(def.silence ? BuffFlag.silence : 0)
	)
}

/**
 * The flags the buffs on an entity declare (`BuffFlag`), all of them together. Whether a unit is stunned, rooted or
 * invisible is asked of every unit several times a tick, and almost always none of its buffs says anything of it: one
 * bit answers that, and only a unit whose buffs do declare it goes through them. Worked out again after its buffs
 * changed (the entity's writes of them put it back) or the buff definitions did (`world.redefine`, a hot reload)
 *
 * @internal
 */
export function buffFlags(world: World, entity: Entity): number {
	const version = world.registry.buffs.version
	if (entity.buffFlags >= 0 && entity.buffFlagsOf === version) return entity.buffFlags
	let flags = 0
	for (const instance of entity.buffs) flags |= flagsOf(world.registry.buff(instance.id))
	entity.buffFlags = flags
	entity.buffFlagsOf = version
	return flags
}

/** Whether a buff on an entity declares a flag (`BuffFlag`): where none does, none holds it, and the buffs need no asking */
const declares = (world: World, entity: Entity, flag: number): boolean => entity.buffs.length > 0 && (buffFlags(world, entity) & flag) !== 0

/**
 * Whether `entity` has a buff with the id `buff` on it now
 *
 * @beta
 */
export function hasBuff(entity: Entity, buff: string): boolean {
	return entity.buffs.some((instance) => instance.id === buff)
}

/**
 * Puts a buff on an entity. Buffs do not stack with themselves: a second one of the
 * same kind renews the first when it lasts longer (`BuffDef.stacking` says otherwise).
 * Returns the one of it this was about: the one put on, or the one there already that it
 * renewed, replaced or left as it was; none where it was refused (its carrier dead, an
 * unstoppable carrier, the `beforeBuff` hook). What stacks or shields the buff as it is put
 * on goes by that one: with `perSource`, the source's own; with `independent`, the new one
 *
 * @public
 */
export function applyBuff(
	world: World,
	target: Entity,
	buff: string,
	duration?: number,
	source?: Entity,
	level = 1,
	ability?: string
): BuffInstance | undefined {
	if (!target.alive) return undefined
	const def = world.registry.buff(buff)
	// what holds a unit up does not take on one that nothing holds up (`unstoppable`)
	if (def.harmful && target.buffs.length && holdsUp(def) && isUnstoppable(world, target)) return undefined
	let remaining = duration ?? def.duration ?? Infinity
	if (world.hooks.has('beforeBuff')) {
		const before = world.hooks.run('beforeBuff', { target, buff: def, source, level, duration: remaining, cancelled: false })
		if (before.cancelled) return undefined
		level = before.level
		remaining = before.duration
	}
	const shield = def.shield === undefined ? undefined : fullShield(world, def, source ?? target, level)
	const from = source?.id ?? 0
	const policy = def.stacking ?? 'strongest'
	// the one of it there is already, that this one is about: none for those that are each of their own
	const existing =
		policy === 'independent'
			? undefined
			: target.buffs.find((instance) => instance.id === buff && (policy !== 'perSource' || instance.source === from))
	if (existing) {
		const decision =
			typeof policy === 'function'
				? policy(existing, { level, duration: remaining, source: from })
				: policy === 'refresh'
					? 'replace'
					: // the stronger one wins, the longer one among equals
						level > existing.level
						? 'replace'
						: level === existing.level && remaining > existing.remaining
							? 'renew'
							: 'keep'
		if (decision === 'keep') return existing
		const previousLevel = existing.level
		// put on again for a time of its own: an aura that keeps it up says so again after (`keptUp`)
		if (existing.kept) delete existing.kept
		if (decision === 'replace') {
			// only what the renewer brings: an aura renewing a cast buff keeps its `ability` (its `onEnd`)
			Object.assign(existing, { level, remaining, source: from })
			if (shield !== undefined) existing.shield = shield
			if (ability !== undefined) existing.ability = ability
		} else if (decision === 'renew') {
			existing.remaining = remaining
			// a shield that is put on again is as good as new
			if (shield !== undefined) existing.shield = Math.max(existing.shield ?? 0, shield)
		}
		if (decision !== 'add') {
			world.events.emit(buffApplied, { target, buff, level: existing.level, source, renewed: true, previousLevel })
			return existing
		}
	}
	// a buff runs out tick by tick, which scenery does not get
	world.wake(target)
	const instance: BuffInstance = { id: buff, level, remaining, elapsed: 0, source: from, shield, ability }
	target.addBuff(instance)
	world.events.emit(buffApplied, { target, buff, level, source, renewed: false })
	if (typeof def.onApply === 'function') def.onApply(world, target, instance)
	else if (def.onApply) buffEffects(world, target, instance, def.onApply)
	return instance
}

/** What the shield of a buff holds when it is new */
export function fullShield(world: World, def: BuffDef, source: Entity, level: number): number {
	return scaled(world, source, at(def.shield, level), def.shieldScaling, level) * world.settings.combat.healPower(world, source)
}

/**
 * Takes a buff off, before its time is up: the one of it `source` put on, for buffs each source has their own of, or
 * the first. The `buffEnd` hook hears of it, and the buff's `onRemove`
 *
 * @beta
 */
export function removeBuff(world: World, entity: Entity, buff: string, source?: Entity): void {
	const index = entity.buffs.findIndex((instance) => instance.id === buff && (!source || instance.source === source.id))
	if (index < 0) return
	const instance = entity.dropBuff(index)!
	world.registry.buff(instance.id).onRemove?.(world, entity, instance, false)
	world.hooks.run('buffEnd', { entity, buff: instance, expired: false })
	world.events.emit(buffRemoved, { entity, buff: instance.id, expired: false })
}

/**
 * Whether nothing of an ability happens to an entity: it carries a buff that keeps it out of the way of
 * that kind of thing, like someone up in the air when the ground shakes
 */
/** Whether a flag of a buff holds for its carrier now: as it is declared, or as its function says */
const holds = (world: World, carrier: Entity, instance: BuffInstance, flag: boolean | BuffCheck | undefined) =>
	typeof flag === 'function' ? flag(world, carrier, instance) : !!flag

/** Whether an ability gets through a unit's immunity to spells: always, never, or as its function says for the unit */
export const pierces = (world: World, ability: AbilityDef, target: Entity): boolean =>
	typeof ability.piercesImmunity === 'function' ? ability.piercesImmunity(world, target) : !!ability.piercesImmunity

/** Whether a buff a unit carries keeps it from attacking now (`BuffDef.disarm`) */
export const isDisarmed = (world: World, entity: Entity): boolean =>
	declares(world, entity, BuffFlag.disarm) &&
	entity.buffs.some((instance) => {
		const def = world.registry.buff(instance.id)
		return holds(world, entity, instance, def.disarm) && !shrugged(world, entity, def)
	})

/**
 * Whether a unit takes no damage and no enemy's ability may be cast on it: by its type (`UnitTypeDef.invulnerable`) or
 * a buff it carries (`BuffDef.invulnerable`), as declared or as code decides
 *
 * @beta
 */
export function isInvulnerable(world: World, entity: Entity): boolean {
	if (entity.def.invulnerable) return true
	if (!declares(world, entity, BuffFlag.invulnerable)) return false
	return entity.buffs.some((instance) => holds(world, entity, instance, world.registry.buff(instance.id).invulnerable))
}

/**
 * Whether a unit is out of everyone else's reach: a buff it carries says so (`BuffDef.untargetable`), as declared or as
 * code decides
 *
 * @beta
 */
export function isUntargetable(world: World, entity: Entity): boolean {
	if (!declares(world, entity, BuffFlag.untargetable)) return false
	return entity.buffs.some((instance) => holds(world, entity, instance, world.registry.buff(instance.id).untargetable))
}

/**
 * The least health damage leaves a unit with, by the buffs it carries (`BuffDef.minHealth`): the highest of them, 0
 * where none says
 *
 * @beta
 */
export function healthFloor(world: World, entity: Entity): number {
	let floor = 0
	for (const instance of entity.buffs) {
		const least = world.registry.buff(instance.id).minHealth
		if (least === undefined) continue
		floor = Math.max(floor, typeof least === 'function' ? least(world, entity, instance) : at(least, instance.level))
	}
	return floor
}

/**
 * Whether a unit is immune to spells: by its type, or a buff it carries (an avatar), as declared or as code decides
 *
 * @beta
 */
export function isSpellImmune(world: World, entity: Entity): boolean {
	const own = entity.def.spellImmune
	if (typeof own === 'function' ? own(world, entity) : own) return true
	if (!declares(world, entity, BuffFlag.spellImmune)) return false
	return entity.buffs.some((instance) => holds(world, entity, instance, world.registry.buff(instance.id).spellImmune))
}

/**
 * Whether `ability` does nothing to `entity`: it is spell immune and the ability does not pierce that, or a buff on it avoids one of the ability's tags
 *
 * @beta
 */
export function avoids(world: World, entity: Entity, ability: AbilityDef): boolean {
	// immune to spells: nothing of one happens to it, unless it gets through
	if (!pierces(world, ability, entity) && isSpellImmune(world, entity)) return true
	const { tags } = ability
	if (!tags?.length || !entity.buffs.length) return false
	return entity.buffs.some((instance) => world.registry.buff(instance.id).avoids?.some((tag) => tags.includes(tag)))
}

/** Whether a buff keeps a unit from doing what it wants: stuns and slows. Tenacity cuts those short, but not a suppression */
export function isCrowdControl(def: BuffDef): boolean {
	if (!def.harmful || def.suppress) return false
	if (def.stun || def.airborne || def.grounds || def.root || def.silence || def.control || def.grounded) return true
	const slower = (value: Scaled | undefined) => value !== undefined && at(value, 1) < 0
	return slower(def.percent?.moveSpeed) || slower(def.percent?.attackSpeed)
}

/**
 * Whether a buff holds a unit up in any way (`unstoppable` is proof against these): stuns, roots, silences, disarms,
 * controls, suppressions and grounds. Not a slow
 *
 * @beta
 */
export const holdsUp = (def: BuffDef): boolean =>
	!!(def.stun || def.airborne || def.root || def.silence || def.disarm || def.control || def.suppress || def.grounded)

/**
 * Nothing that holds a unit up does anything to it now: it carries a buff that is `unstoppable`
 *
 * @beta
 */
export const isUnstoppable = (world: World, entity: Entity): boolean =>
	// declared as it is, never a function: a buff that declares it holds it
	declares(world, entity, BuffFlag.unstoppable)

/** Whether what a harmful buff does is lost on its carrier now, which is unstoppable */
const shrugged = (world: World, entity: Entity, def: BuffDef) => !!def.harmful && isUnstoppable(world, entity)

/**
 * Whether `entity` is stunned now: a buff on it stuns it, or has it airborne
 *
 * @beta
 */
export const isStunned = (world: World, entity: Entity) =>
	declares(world, entity, BuffFlag.stun) &&
	entity.buffs.some((instance) => {
		const def = world.registry.buff(instance.id)
		return (def.airborne || def.suppress || holds(world, entity, instance, def.stun)) && !shrugged(world, entity, def)
	})

/**
 * Held to the spot: it can do everything but walk
 *
 * @beta
 */
export const isRooted = (world: World, entity: Entity) =>
	declares(world, entity, BuffFlag.root) &&
	entity.buffs.some((instance) => {
		const def = world.registry.buff(instance.id)
		return holds(world, entity, instance, def.root) && !shrugged(world, entity, def)
	})

/**
 * The buff that takes a unit's orders now (`BuffDef.control`): the last it carries of them, unless it is unstoppable
 *
 * @beta
 */
export function controlOf(world: World, entity: Entity): BuffInstance | undefined {
	if (!declares(world, entity, BuffFlag.control)) return undefined
	for (let i = entity.buffs.length - 1; i >= 0; i--) {
		const def = world.registry.buff(entity.buffs[i].id)
		if (def.control && !shrugged(world, entity, def)) return entity.buffs[i]
	}
	return undefined
}

/**
 * Whether a unit walks through other units now, and they through it: a buff it carries says so (`BuffDef.phasing`), as
 * declared or as code decides
 *
 * @beta
 */
export const isPhasing = (world: World, entity: Entity): boolean =>
	declares(world, entity, BuffFlag.phasing) &&
	entity.buffs.some((instance) => holds(world, entity, instance, world.registry.buff(instance.id).phasing))

/**
 * The buffs a unit carries that have a tag (`BuffDef.tags`): a `fire` on it, the `anti-heal` it is under
 *
 * @beta
 */
export function buffsTagged(world: World, entity: Entity, tag: string): BuffInstance[] {
	return entity.buffs.filter((instance) => world.registry.buff(instance.id).tags?.includes(tag))
}

/**
 * What a unit pays its abilities' mana costs with in health, for each point of mana, by the buffs it carries
 * (`BuffDef.paysWithHealth`): the highest of them; 0 where it pays with mana
 *
 * @beta
 */
export function healthPerMana(world: World, entity: Entity): number {
	let rate = 0
	for (const instance of entity.buffs) {
		const pays = world.registry.buff(instance.id).paysWithHealth
		if (pays) rate = Math.max(rate, pays === true ? 1 : pays)
	}
	return rate
}

/**
 * Whether a buff takes a unit's orders now (`BuffDef.control`): it refuses any new
 *
 * @beta
 */
export const isControlled = (world: World, entity: Entity): boolean => controlOf(world, entity) !== undefined

/**
 * Whether a unit cannot rush or jump of its own now (`BuffDef.grounded`)
 *
 * @beta
 */
export const isGrounded = (world: World, entity: Entity): boolean =>
	declares(world, entity, BuffFlag.grounded) &&
	entity.buffs.some((instance) => {
		const def = world.registry.buff(instance.id)
		return def.grounded && !shrugged(world, entity, def)
	})

/**
 * Whether a `cleanse` takes a buff off: harmful, and holding its carrier up (`holdsUp`) or slowing it, but neither a
 * suppression nor being thrown up
 *
 * @beta
 */
export const isCleansable = (def: BuffDef): boolean => !!def.harmful && !def.suppress && !def.airborne && (holdsUp(def) || isCrowdControl(def))

/**
 * Kept from using its abilities: from this one, when it says which (a silence of fire spells only). Without an
 * ability, whether anything keeps it from using some
 *
 * @beta
 */
export const isSilenced = (world: World, entity: Entity, ability?: AbilityDef) =>
	declares(world, entity, BuffFlag.silence) &&
	entity.buffs.some((instance) => {
		const def = world.registry.buff(instance.id)
		return silences(def.silence, ability) && !shrugged(world, entity, def)
	})

/**
 * Whether a buff's `silence` keeps its carrier from an ability, or from any when none is said. For both ends
 *
 * @beta
 */
export const silences = (silence: BuffDef['silence'], ability?: AbilityDef): boolean =>
	typeof silence === 'function' ? (ability ? silence(ability) : true) : !!silence

/**
 * Where an entity is right now. What flies is in the air, unless something holds it down
 *
 * @beta
 */
export function layerOf(world: World, entity: Entity): Layer {
	if (!entity.flying) return 'ground'
	// `grounds` is declared as it is, never a function: a buff that declares it holds it
	return declares(world, entity, BuffFlag.grounds) ? 'ground' : 'air'
}

/** The part of the healed one's max health an overheal's shield holds at the most, where its buff does not say */
const OVERHEAL_MOST = 1 / 3

/**
 * Healing past full health, `over` of it, becomes a shield on whoever was healed, where the healer carries a buff that
 * says so of what it gives (`BuffDef.overheal`, `of: 'given'`) or the healed one of what it gets (`of: 'taken'`): its
 * buff put on the healed one, its shield what spilled over (by `part`), up to `most` of its max health. What
 * `World.heal` does with what it could not give
 *
 * @beta
 */
export function overheal(world: World, target: Entity, source: Entity | undefined, over: number): void {
	if (over <= 0 || !target.alive) return
	const shields = (carrier: Entity, of: 'given' | 'taken') => {
		for (const instance of carrier.buffs.slice()) {
			const rule = world.registry.buff(instance.id).overheal
			if (!rule || (rule.of ?? 'given') !== of) continue
			const amount = over * at(rule.part ?? 1, instance.level)
			if (amount <= 0) continue
			// the one it put on, or renewed: with `perSource`, the healer's own
			const shield = applyBuff(world, target, rule.buff, undefined, source ?? carrier, instance.level)
			if (shield)
				shield.shield = Math.min((shield.shield ?? 0) + amount, Math.max((rule.most ?? OVERHEAL_MOST) * target.maxHealth, shield.shield ?? 0))
		}
	}
	if (source?.buffs.length) shields(source, 'given')
	if (target.buffs.length) shields(target, 'taken')
}

/**
 * What is left of the shields on an entity
 *
 * @beta
 */
export function shieldOf(entity: Entity): number {
	let total = 0
	for (const instance of entity.buffs) total += instance.shield ?? 0
	return total
}

/** Lets the shields of an entity take damage. Returns what they could not hold */
export function absorb(entity: Entity, amount: number): number {
	let left = amount
	for (const instance of entity.buffs) {
		if (!instance.shield || left <= 0) continue
		const taken = Math.min(instance.shield, left)
		instance.shield -= taken
		left -= taken
	}
	return left
}

/**
 * A buff put on, to those who see who has it. Put on again, only where its level changed: an aura renews its buff
 * every round, and what is left of it is the snapshot's (`EntityState.buffTimes`)
 */
export const toldBuffOn = replicateEvent(buffApplied, 'buff', ({ target, buff, level, source, renewed, previousLevel }, view) =>
	view.knows(target) && !(renewed && previousLevel === level)
		? { type: 'buff', id: target.id, buff, on: true, level, renewed, source: source && view.knows(source) ? source.id : undefined }
		: undefined
)

/** A buff gone, to those who see who had it */
export const toldBuffOff = replicateEvent(buffRemoved, 'buff', ({ entity, buff }, view) =>
	view.knows(entity) ? { type: 'buff', id: entity.id, buff, on: false } : undefined
)
