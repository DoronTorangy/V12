/**
 * Triggers and what uses a buff up (E2E-PLAN AB7): what the passives of a unit (its abilities', its items' and the buffs
 * it carries: `BuffDef.passive`) set off when its attacks land (`onHit`, every `every`th, using up `consumes`), it is
 * hurt (`onDamaged`), its abilities hit (`onAbilityHit`), it casts (`onCast`), it kills (`onKill`), its health falls low
 * (`onLowHealth`), each once in its `cooldown`; what takes a buff off (`removeBuff`, `BuffDef.breaksOn`), and what a buff
 * does at its most stacks (`onMaxStacks`) and where its carrier dies (`onCarrierDeath`)
 */
import { type AbilityDef, type AnyEffect, at, type BuffBreak, type BuffDef, type EffectDef, passiveEffects } from '#engine/defs'
import { defineComponent } from '#engine/components'
import type { AbilityState, BuffInstance, Entity } from '#engine/entity'
import { heroState } from '#engine/hero'
import { learnsOf } from '#engine/formState'
import { carriedPassives } from '#engine/inventory'
import type { World } from '#engine/world'
import type { AfterDamage } from '#engine/hooks'
import { buffEffects, run } from './land'
import { removeBuff } from './buffs'
import { byChance } from './chance'

/**
 * The kinds of trigger a passive has (`EffectTypes`): what sets each off is said by its type
 *
 * @beta
 */
export type TriggerType = 'onHit' | 'onKill' | 'onCast' | 'onDamaged' | 'onAbilityHit' | 'onLowHealth' | 'onFatal'

/**
 * What the triggers of a unit keep on it, by trigger (`<where>:<id>:<place>`): `n:` its attacks counted towards `every`,
 * `t:` the time it may go off again (an item's and a buff's `cooldown`; an ability's is its own). Saved with the unit
 *
 * @internal
 */
export const triggerState = defineComponent<Record<string, number>>({ id: 'core.triggers' })

/** One trigger of a unit, about to be asked: the effect, whose it is, at what level, and where its count and time are kept */
interface Trigger {
	effect: AnyEffect
	ability: AbilityDef
	level: number
	key: string
	/** The ability's own state, for one of an ability: its cooldown is the trigger's */
	state?: AbilityState
	/** The buff it comes from, for one of a buff's */
	buff?: BuffInstance
}

/** The places of a list's triggers of each type, worked out once a list */
const placesByList = new WeakMap<readonly EffectDef[], Partial<Record<string, number[]>>>()

function places(list: readonly EffectDef[], type: TriggerType): number[] | undefined {
	let found = placesByList.get(list)
	if (!found) {
		found = {}
		list.forEach((effect, index) => (found![effect.type] ??= []).push(index))
		placesByList.set(list, found)
	}
	return found[type]
}

/** The ability a buff's trigger goes by: the one that put the buff on, or the buff itself */
function abilityOfBuff(world: World, instance: BuffInstance, def: BuffDef): AbilityDef {
	return instance.ability && world.registry.abilities.has(instance.ability)
		? world.registry.ability(instance.ability)
		: ({ id: instance.id, name: def.name, target: 'passive', effects: [] } as AbilityDef)
}

/**
 * The triggers of a type a unit has now: those of its abilities (learned), of what it carries (an item's `passive`),
 * and of the buffs on it (`BuffDef.passive`), in that order. A list of its own, so that what they do (a buff used up)
 * changes nothing being walked
 */
function triggersOf(world: World, entity: Entity, type: TriggerType, abilitiesOnly = false): Trigger[] {
	const out: Trigger[] = []
	for (const state of entity.abilities) {
		if (state.level < 1) continue
		const ability = world.registry.ability(state.id)
		const list = passiveEffects(ability)
		for (const index of places(list, type) ?? []) out.push({ effect: list[index] as AnyEffect, ability, level: state.level, key: `a:${ability.id}:${index}`, state })
	}
	if (abilitiesOnly) return out
	for (const passive of carriedPassives(world, entity)) {
		const ability = world.registry.ability(passive)
		const list = passiveEffects(ability)
		for (const index of places(list, type) ?? []) out.push({ effect: list[index] as AnyEffect, ability, level: 1, key: `i:${ability.id}:${index}` })
	}
	for (const instance of entity.buffs) {
		const def = world.registry.buff(instance.id)
		if (!def.passive) continue
		for (const index of places(def.passive, type) ?? [])
			out.push({ effect: def.passive[index] as AnyEffect, ability: abilityOfBuff(world, instance, def), level: instance.level, key: `b:${instance.id}:${index}`, buff: instance })
	}
	return out
}

/** Whether a trigger is waiting out its `cooldown` */
function cooling(world: World, entity: Entity, trigger: Trigger): boolean {
	if (trigger.effect.cooldown === undefined) return false
	if (trigger.state) return trigger.state.cooldown > 0
	return (entity.get(triggerState)?.[`t:${trigger.key}`] ?? -Infinity) > world.time
}

/** A trigger went off: its `cooldown` starts */
function cool(world: World, entity: Entity, trigger: Trigger): void {
	const seconds = at(trigger.effect.cooldown, trigger.level, 0)
	if (trigger.effect.cooldown === undefined || seconds <= 0) return
	if (trigger.state) {
		trigger.state.cooldown = seconds
		return
	}
	keep(entity)[`t:${trigger.key}`] = world.time + seconds
}

function keep(entity: Entity): Record<string, number> {
	let kept = entity.get(triggerState)
	if (!kept) entity.set(triggerState, (kept = {}))
	return kept
}

/** How deep in the effects of triggers the world is: what they do sets off no `onDamaged`, `onAbilityHit` (no echo) */
let triggering = 0

/**
 * Runs a trigger's effects, its cooldown started; what they do sets off no other trigger of damage. One that goes off by
 * `chance` does nothing, its cooldown not started, when the draw says no
 */
function fire(world: World, carrier: Entity, trigger: Trigger, target: Entity | undefined, damage?: number, first?: () => void): boolean {
	const where = target ?? carrier
	const context = { world, caster: carrier, ability: trigger.ability, level: trigger.level, target, point: { x: where.pos.x, z: where.pos.z }, ...(damage !== undefined && { damage }) }
	if (trigger.effect.chance !== undefined && !byChance(context, trigger.effect.chance, target)) return false
	cool(world, carrier, trigger)
	first?.()
	triggering++
	try {
		run(context, trigger.effect.effects)
	} finally {
		triggering--
	}
	return true
}

/**
 * Takes stacks of a buff off an entity: `count` of the first of it, the buff once none is left; all of it, every one of
 * it there is, when `count` is left out. What `removeBuff` does, and an attack that `consumes` its buff
 *
 * @beta
 */
export function removeStacks(world: World, entity: Entity, buff: string, count?: number): void {
	if (count === undefined) {
		while (entity.buffs.some((instance) => instance.id === buff)) removeOne(world, entity, buff)
		return
	}
	const instance = entity.buffs.find((carried) => carried.id === buff)
	if (!instance) return
	if ((instance.stacks ?? 0) > count) instance.stacks! -= count
	else removeOne(world, entity, buff)
}

/** Taking one buff off as `removeBuff` does, its hooks told */
const removeOne = (world: World, entity: Entity, buff: string) => removeBuff(world, entity, buff)

/**
 * One of what an attack of a unit sets off (an `onHit` of its abilities, items or buffs), as the rule of slots sees it
 * (`RuleSettings.combat.attackModifiers`): where it comes from, its slot and priority
 *
 * @beta
 */
export interface AttackModifier {
	/** The `onHit` effect */
	readonly effect: Readonly<AnyEffect>
	/** Where it comes from: an ability the unit learned, an item it carries, a buff on it */
	readonly from: 'ability' | 'item' | 'buff'
	/** The ability it goes by: the learned one, the item's passive, the ability that put the buff on (or the buff, as one) */
	readonly ability: AbilityDef
	/** The level it goes off at */
	readonly level: number
	/** Its slot (`EffectFields.slot`): none for one that always adds up */
	readonly slot?: string
	/** Its priority among those of its slot (`EffectFields.priority`): 0 when it says none */
	readonly priority: number
}

/**
 * The engine's rule of attack modifiers (`RuleSettings.combat.attackModifiers`): of those that share a slot, only the
 * one of the highest priority (the first among equals: abilities, then items, then buffs); those of different slots,
 * and those of none, all of them. In the order they came
 *
 * @beta
 */
export function bySlot(_world: World, _attacker: Entity, _target: Entity, modifiers: readonly AttackModifier[]): readonly AttackModifier[] {
	if (!modifiers.some((modifier) => modifier.slot !== undefined)) return modifiers
	const best = new Map<string, AttackModifier>()
	for (const modifier of modifiers) {
		if (modifier.slot === undefined) continue
		const held = best.get(modifier.slot)
		if (!held || modifier.priority > held.priority) best.set(modifier.slot, modifier)
	}
	return modifiers.filter((modifier) => modifier.slot === undefined || best.get(modifier.slot) === modifier)
}

const FROM: Record<string, AttackModifier['from']> = { a: 'ability', i: 'item', b: 'buff' }

/**
 * Of the `onHit` triggers that can go off (their buff there, not cooling), those the game's rule of slots lets
 * (`RuleSettings.combat.attackModifiers`): all of them where none has a slot and the rule is the engine's
 */
function modifiersOf(world: World, attacker: Entity, target: Entity, ready: Trigger[]): Trigger[] {
	const rule = world.settings.combat.attackModifiers
	if (!ready.length || (rule === bySlot && !ready.some((trigger) => trigger.effect.slot !== undefined))) return ready
	const byModifier = new Map<AttackModifier, Trigger>()
	const modifiers = ready.map((trigger) => {
		const { effect } = trigger
		const modifier: AttackModifier = {
			effect,
			from: FROM[trigger.key[0]],
			ability: trigger.ability,
			level: trigger.level,
			...(effect.slot !== undefined && { slot: effect.slot }),
			priority: effect.priority ?? 0
		}
		byModifier.set(modifier, trigger)
		return modifier
	})
	return rule(world, attacker, target, modifiers).flatMap((modifier) => byModifier.get(modifier) ?? [])
}

/**
 * An attack of `attacker` landed on `target` (dead of it or not): its `onHit` triggers are asked. Of those that can go
 * off (while their buff, not cooling), the game's rule of slots picks (`RuleSettings.combat.attackModifiers`: one a
 * slot, by priority); each of those counts the attack towards its `every`, those due do what they do to a target
 * still alive, and use up a stack of their `whileBuff` (`consumes`) either way. One a slot passed over counts nothing
 */
export function attackLanded(world: World, attacker: Entity, target: Entity, damage: number): void {
	const ready = triggersOf(world, attacker, 'onHit').filter(
		(trigger) => !(trigger.effect.whileBuff && !attacker.buffs.some((instance) => instance.id === trigger.effect.whileBuff)) && !cooling(world, attacker, trigger)
	)
	for (const trigger of modifiersOf(world, attacker, target, ready)) {
		const { effect } = trigger
		if (effect.every !== undefined && effect.every > 1) {
			const kept = keep(attacker)
			const count = (kept[`n:${trigger.key}`] ?? 0) + 1
			if (count < effect.every) {
				kept[`n:${trigger.key}`] = count
				continue
			}
			delete kept[`n:${trigger.key}`]
		}
		if (target.alive) fire(world, attacker, trigger, target, damage)
		else cool(world, attacker, trigger)
		if (effect.consumes && effect.whileBuff && attacker.alive) removeStacks(world, attacker, effect.whileBuff, 1)
	}
}

/**
 * How many of a unit's attacks are counted towards an `onHit` that goes off every so many (`EffectFields.every`): the one
 * of an ability's passive at `place` in its list, of an item's (`item: true`) or of a buff's (`buff: true`). 0 when none
 * are: for a screen to show, a test to check
 *
 * @beta
 */
export function attacksCounted(entity: Entity, id: string, place = 0, from: 'ability' | 'item' | 'buff' = 'ability'): number {
	return entity.get(triggerState)?.[`n:${from[0]}:${id}:${place}`] ?? 0
}

/** What a unit's casting sets off (`onCast`): for a hero, only one of the abilities it learns */
export function castTriggers(world: World, caster: Entity, cast: AbilityDef): void {
	if (caster.def.hero && !learnsOf(caster).includes(cast.id)) return
	for (const trigger of triggersOf(world, caster, 'onCast')) {
		if (cooling(world, caster, trigger)) continue
		fire(world, caster, trigger, undefined)
	}
}

/** What killing someone sets off (`onKill`); `attack`, whether one of its attacks did */
export function killTriggers(world: World, killer: Entity, victim: Entity, attack: boolean, carried?: readonly BuffInstance[]): void {
	for (const trigger of triggersOf(world, killer, 'onKill')) {
		const { effect } = trigger
		if ((effect.attack && !attack) || (effect.only === 'heroes' && !victim.has(heroState))) continue
		if (effect.whileBuff && !killer.buffs.some((instance) => instance.id === effect.whileBuff)) continue
		if (cooling(world, killer, trigger)) continue
		if (!carried?.length) {
			fire(world, killer, trigger, victim)
			continue
		}
		// the one killed carries what it did as it fell while the effects ask it (a hunter's mark, B44), and not after
		const buffs = victim.buffs as BuffInstance[]
		buffs.unshift(...carried)
		victim.buffsChanged()
		try {
			fire(world, killer, trigger, victim)
		} finally {
			for (let i = buffs.length - 1; i >= 0; i--) if (carried.includes(buffs[i])) buffs.splice(i, 1)
			victim.buffsChanged()
		}
	}
}

/** Whether an attack is made from up close: one with no missile (`AttackDef.projectileSpeed`) */
const melee = (entity: Entity) => !entity.def.attacks?.[0]?.projectileSpeed

/**
 * What damage sets off besides an attack's own triggers: the target's `onDamaged` (not for what a trigger's effects did)
 * and `onLowHealth`, the source's `onAbilityHit`, and the buffs it breaks (`breaksOn`): the target's that break on damage,
 * the attacker's that break on its attack
 */
export function damageTriggers(world: World, event: AfterDamage): void {
	const { target, source, dealt, attack, ability } = event
	if (!triggering && target.alive && source && source !== target) {
		for (const trigger of triggersOf(world, target, 'onDamaged')) {
			const { effect } = trigger
			if ((effect.attack || effect.melee) && !attack) continue
			if (effect.melee && !melee(source)) continue
			if (cooling(world, target, trigger) || !source.alive) continue
			fire(world, target, trigger, source, dealt)
		}
	}
	if (!triggering && source?.alive && !attack && ability !== undefined && world.areEnemies(source.owner, target.owner))
		for (const trigger of triggersOf(world, source, 'onAbilityHit')) if (!cooling(world, source, trigger)) fire(world, source, trigger, target, dealt)
	if (target.alive && dealt > 0)
		for (const trigger of triggersOf(world, target, 'onLowHealth')) {
			const line = (trigger.effect.below ?? 0) * target.maxHealth
			if (target.health >= line || target.health + dealt < line || cooling(world, target, trigger)) continue
			fire(world, target, trigger, undefined)
		}
	if (dealt > 0 && target.alive && target.buffs.length) breakBuffs(world, target, 'damage')
	if (attack && source?.alive && source.buffs.length) breakBuffs(world, source, 'attack')
}

/**
 * Takes off what a unit carries that breaks on what it just did or had done to it (`BuffDef.breaksOn`); `ability`, for
 * a cast, the ability whose buffs stay (what it put on itself)
 *
 * @beta
 */
export function breakBuffs(world: World, entity: Entity, by: BuffBreak, ability?: string): void {
	for (let i = entity.buffs.length - 1; i >= 0; i--) {
		const instance = entity.buffs[i]
		if (!instance || (ability !== undefined && instance.ability === ability)) continue
		if (world.registry.buff(instance.id).breaksOn?.includes(by)) removeOne(world, entity, instance.id)
	}
}

/** What the buffs of one dying do where it dies (`onCarrierDeath`), while it still stands there */
export function carrierDied(world: World, entity: Entity): void {
	for (const instance of [...entity.buffs]) {
		const def = world.registry.buff(instance.id)
		if (def.onCarrierDeath) buffEffects(world, entity, instance, def.onCarrierDeath)
	}
}

/** A stack was added to a buff: what it does at its most (`onMaxStacks`), as it gets there */
export function stacked(world: World, carrier: Entity, instance: BuffInstance, before: number): void {
	const def = world.registry.buff(instance.id)
	if (!def.onMaxStacks || def.maxStacks === undefined) return
	if (before < def.maxStacks && (instance.stacks ?? 0) >= def.maxStacks) buffEffects(world, carrier, instance, def.onMaxStacks)
}

/**
 * A unit about to die of a blow or a kill (`onFatal`): the first of its `onFatal` triggers not cooling down (and whose
 * `chance` draws yes) keeps it alive, with `health` of its max (all of it when left out), and does its effects in its
 * name, its cooldown started. True when one did: it does not die
 */
export function cheatDeath(world: World, entity: Entity): boolean {
	if (!entity.isUnit) return false
	for (const trigger of triggersOf(world, entity, 'onFatal')) {
		if (cooling(world, entity, trigger)) continue
		const share = trigger.effect.health ?? 1
		if (fire(world, entity, trigger, undefined, undefined, () => (entity.health = Math.max(Math.min(share, 1) * entity.maxHealth, 1)))) return true
	}
	return false
}

/** Every trigger type, for the rules' check and the Data panel */
export const TRIGGER_TYPES: readonly TriggerType[] = ['onHit', 'onKill', 'onCast', 'onDamaged', 'onAbilityHit', 'onLowHealth', 'onFatal']

/** Every way a buff breaks (`BuffBreak`), for the rules' check */
export const BUFF_BREAKS: readonly BuffBreak[] = ['damage', 'attack', 'cast']
