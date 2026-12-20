import { abilityCast, castCancelled, castStarted, channelEnded, channelStarted, manaChanged } from '#engine/engineEvents'
import { refusalOf } from '#engine/hooks'
import { healthPerMana, isControlled, isGrounded, isInvulnerable, isSilenced, isSpellImmune, isStunned, isUntargetable, layerOf, pierces, removeBuff } from '#engine/abilities/buffs'
import { dashing } from '../dashing'
import { isCharged } from '#engine/abilities/effects'
import { run } from '#engine/abilities/land'
import { type AbilityDef, at, type EffectDef } from '#engine/defs'
import { type AbilityState, edgeDistance, type Entity, type ItemInstance } from '#engine/entity'
import { findItem, spendCharge } from '#engine/items'
import { dist, type Vec2 } from '#engine/math'
import type { OrderBehavior, OrderInits } from '#engine/registry'
import { canSee } from '#engine/systems/combat'
import { faceTowards, halt, moveTo, moveToEntity, setAnchored } from '#engine/systems/movement'
import { cooldownOf, statsOf } from '#engine/stats'
import type { World } from '#engine/world'
import { engineMessage, type Message, toMessage } from '#engine/messages'
import { clearOrders, createOrder } from './queue'
import { abilityReach, abilityRefusal, chargesLeft, targetRefusal, type TargetFacts } from '#engine/shared'
import { spendUse } from '#engine/abilities/charges'
import { abilityAsCast, markedBy, openRecast, recastMade } from '#engine/abilities/recast'
import { atan2 } from '#engine/exactMath'
import { heroState } from '#engine/hero'
import { moving } from '../entity'
import { aimKind, type CastAim, targetingOf } from '#engine/targeting'
import type { EffectContext } from '#engine/abilities/effects'

/**
 * Whether an ability may be used on a target: as its `targets` say, and the `canTarget` hook
 *
 * @beta
 */
export function validTarget(world: World, caster: Entity, ability: AbilityDef, target: Entity): boolean {
	if (!target.alive || target.hidden) return false
	const refusal = targetRefusal(ability, targetFacts(world, caster, target, ability))
	if (!world.hooks.has('canTarget')) return !refusal
	return !world.hooks.run('canTarget', { caster, ability, target, cancelled: !!refusal, reason: refusal }).cancelled
}

/**
 * What a target is to a caster, for `targetRefusal`
 *
 * @beta
 */
export function targetFacts(world: World, caster: Entity, target: Entity, ability?: AbilityDef): TargetFacts {
	const relation =
		target === caster
			? 'self'
			: world.areAllies(caster.owner, target.owner)
				? 'ally'
				: world.areEnemies(caster.owner, target.owner)
					? 'enemy'
					: 'neutral'
	return {
		kind: target.def.kind,
		layer: layerOf(world, target),
		hero: target.has(heroState),
		invulnerable: isInvulnerable(world, target),
		// out of everyone else's reach (AB9): said only where it is
		...(target !== caster && target.buffs.length && isUntargetable(world, target) && { untargetable: true }),
		...(target.def.targetableBy && { targetableBy: target.def.targetableBy }),
		...(target.def.tags && { tags: target.def.tags }),
		relation,
		// immune, unless this ability gets through, as its code may say for this target
		spellImmune: isSpellImmune(world, target) && !(ability && pierces(world, ability, target))
	}
}

/**
 * How far away the target of an ability may be: what it says, and for some as far as the caster's attacks reach on top
 *
 * @beta
 */
export function castRange(world: World, caster: Entity, ability: AbilityDef, level: number): number {
	if (ability.rangeOf) return ability.rangeOf(world, caster, level)
	return abilityReach(ability, level, ability.attackRange ? statsOf(world, caster).attackRange : 0)
}

/**
 * Seconds of the wind-up of an ability: in code, or as it says
 *
 * @beta
 */
export const castTimeOf = (world: World, caster: Entity, ability: AbilityDef, level: number): number =>
	ability.castTimeOf?.(world, caster, level) ?? ability.castTime ?? 0

/** What a cast order uses: an ability of the caster, or the one of an item it carries */
function source(
	world: World,
	entity: Entity,
	from: { ability?: string; item?: number }
): { ability: AbilityDef; state: AbilityState; item?: ItemInstance } | undefined {
	if (from.item !== undefined) {
		const item = findItem(entity, from.item)
		if (!item?.state || !world.registry.abilities.has(item.state.id)) return undefined
		return { ability: abilityAsCast(world.registry.ability(item.state.id), item.state), state: item.state, item }
	}
	if (!from.ability || !world.registry.abilities.has(from.ability)) return undefined
	const state = entity.abilities.find((a) => a.id === from.ability)
	// with its window open, the recast (`AbilityDef.recast`): aimed, reaching and paid as that is
	return state && { ability: abilityAsCast(world.registry.ability(from.ability), state), state }
}

/**
 * Whether the ability is one of the spells the hero brought along, as opposed to what it learned
 *
 * @beta
 */
export const isSpell = (entity: Entity, ability: AbilityDef) => entity.def.hero?.spells?.includes(ability.id) ?? false

/**
 * Why an ability cannot be used right now, or undefined when it can. Items ask for no mana, and silence does not stop them
 *
 * @beta
 */
export function notReady(world: World, entity: Entity, ability: AbilityDef, item?: ItemInstance): Message | undefined {
	let refusal = declaredRefusal(world, entity, ability, item)
	// a recast that goes to a mark, while nobody carries it
	const state = item ? item.state : entity.abilities.find((a) => a.id === ability.id)
	if (!refusal && state?.recast && ability.recast?.mark && !markedBy(world, entity, ability.recast.mark)) refusal = engineMessage('noMark')
	if (!world.hooks.has('canCast')) return refusal
	const level = state?.level ?? 0
	const decided = refusalOf(world.hooks.run('canCast', { caster: entity, ability, level, item, cancelled: !!refusal, reason: refusal }))
	return decided === undefined ? undefined : toMessage(decided)
}

/** Whether an ability rushes or jumps its caster of its own (a `dash`, a `blink`): what being grounded refuses */
const movesItself = (ability: AbilityDef) => ability.effects.some((effect) => effect.type === 'dash' || effect.type === 'blink')

/**
 * Why an ability cannot be used right now as its declared costs and the caster's state go: what the screen knows
 *
 * @internal
 */
export function declaredRefusal(world: World, entity: Entity, ability: AbilityDef, item?: ItemInstance): Message | undefined {
	// an item that refills, kept with none of its charges left (`ItemDef.refill`)
	if (item && item.charges <= 0 && world.registry.items.has(item.item) && world.registry.item(item.item).charges) return engineMessage('noCharges')
	const state = item ? item.state : entity.abilities.find((a) => a.id === ability.id)
	// with its window open, what the recast asks: no cooldown to wait for, no charges, its own cost
	ability = abilityAsCast(ability, state)
	return abilityRefusal(ability, {
		level: state?.level ?? 0,
		cooldown: state?.recast ? 0 : (state?.cooldown ?? 0),
		charges: state && chargesLeft(ability, state),
		mana: entity.mana,
		health: entity.health,
		maxHealth: entity.maxHealth,
		item: !!item,
		spell: isSpell(entity, ability),
		silenced: entity.buffs.length > 0 && isSilenced(world, entity, ability),
		grounded: entity.buffs.length > 0 && movesItself(ability) && isGrounded(world, entity),
		noManaCosts: world.cheats.noManaCosts,
		healthPerMana: entity.buffs.length > 0 ? healthPerMana(world, entity) : 0
	})
}

/**
 * Pays for an ability and lets it happen. In order:
 * 1. the `beforeCast` hook, which can change the mana cost and the cooldown, or call it off;
 * 2. the caster pays, the cooldown starts, and one of its charges is spent where it has them;
 * 3. the effects of the ability happen;
 * 4. the `afterCast` hook, for what follows: the caster's passives that react to its casts.
 *
 * `held`: for an ability held and let go (`AbilityDef.hold`), how full it was (`EffectContext.held`), and the effects that
 * go off in place of its own (a tap's)
 */
export function fire(
	world: World,
	caster: Entity,
	ability: AbilityDef,
	target: Entity | undefined,
	item?: ItemInstance,
	held?: { share: number; effects?: EffectDef[] }
): void {
	const state = item?.state ?? caster.abilities.find((a) => a.id === ability.id)!
	const { level } = state
	// cast again in its window (`AbilityDef.recast`): the recast, to the marked where it goes to one, its cooldown left as it is
	ability = abilityAsCast(ability, state)
	const recasting = !!state.recast && !!ability.recast
	const mark = recasting ? ability.recast!.mark : undefined
	if (mark) {
		target = markedBy(world, caster, mark)
		if (!target) {
			world.message(caster.owner, engineMessage('noMark'))
			return
		}
	}
	const aimed = target?.pos ?? state.point ?? caster.pos
	const point = { x: aimed.x, z: aimed.z }
	// haste is for what the caster learned, not for what it carries or brought along
	const plain = !!item || isSpell(caster, ability)
	const cooldown = recasting
		? state.cooldown
		: world.cheats.noCooldowns
			? 0
			: plain
				? at(ability.cooldown, level)
				: cooldownOf(world, caster, at(ability.cooldown, level))
	const manaCost = item || world.cheats.noManaCosts ? 0 : at(ability.manaCost, level)
	const before = world.hooks.run('beforeCast', { caster, ability, level, target, point, item, manaCost, cooldown, cancelled: false })
	if (before.cancelled) {
		if (before.reason) world.message(caster.owner, before.reason)
		return
	}
	// one that pays with health (`BuffDef.paysWithHealth`): the mana in health, and never down to nothing
	const rate = !item && caster.buffs.length > 0 ? healthPerMana(world, caster) : 0
	const manaPaid = rate > 0 ? 0 : before.manaCost
	const healthPaid = before.manaCost * rate + (item ? 0 : at(ability.healthCost, level) * caster.maxHealth)
	if (manaPaid > caster.mana) {
		world.message(caster.owner, engineMessage('notEnoughMana'))
		return
	}
	if (rate > 0 && healthPaid >= caster.health) {
		world.message(caster.owner, engineMessage('notEnoughHealth'))
		return
	}
	if (!item) {
		caster.mana -= manaPaid
		caster.health -= healthPaid
		if (manaPaid > 0) world.events.emit(manaChanged, { entity: caster, amount: -manaPaid, ability: ability.id })
	}
	state.cooldown = before.cooldown
	if (!recasting) spendUse(world, caster, ability, state, plain)
	// its window to be cast again opens, the cooldown kept for its end where it waits for it
	if (!recasting && ability.recast) openRecast(ability, state)
	const charged = !item && isCharged(world, caster, ability)
	const context = aimedContext(world, { world, caster, ability, level, target, point, charged, ...(held && { held: held.share }) }, state)
	run(context, held?.effects ?? ability.effects)
	if (recasting) recastMade(ability, state)
	world.events.emit(abilityCast, { caster, ability, level, target: context.target, point: context.point, charged: charged || undefined })
	// what spends a charge does not count to the next one
	if (charged) removeBuff(world, caster, ability.charge!)
	if (item) spendCharge(world, caster, item)
	world.hooks.run('afterCast', { caster, ability, level, target, point, item, charged })
}

/**
 * Where an ability's effects go, as it was aimed: along two points (`vector`), from the first (the `origin`) the way
 * of the second (the `point`); and over that, what a game's own way of aiming says (`Targeting.aim`). The context as
 * it is for the rest
 */
function aimedContext(world: World, context: EffectContext, state: AbilityState): EffectContext {
	const { ability, caster, level, target } = context
	const kind = aimKind(world.registry, ability)
	const targeting = targetingOf(world.registry, ability)
	if (kind !== 'vector' && !targeting?.aim) return context
	let aimed = context
	if (kind === 'vector' && state.point && state.to) aimed = { ...aimed, origin: { x: state.point.x, z: state.point.z }, point: { x: state.to.x, z: state.to.z } }
	const own = targeting?.aim?.(world, caster, ability, { level, target, point: state.point, to: state.to })
	return own ? { ...aimed, ...own, point: own.point ? { x: own.point.x, z: own.point.z } : aimed.point } : aimed
}

/** Why a game's own way of aiming will not have it aimed so (`Targeting.check`), or nothing */
function aimRefusal(world: World, caster: Entity, ability: AbilityDef, aim: CastAim): Message | undefined {
	const said = targetingOf(world.registry, ability)?.check?.(world, caster, ability, aim)
	return said === undefined ? undefined : toMessage(said)
}

/**
 * Casts what goes off on the spot without the caster dropping what it is doing: a hero drinks a potion while it walks,
 * and leaps in the middle of a run. `point` is where it is aimed, for what goes off towards somewhere.
 * False when it cannot be cast this way, and takes an order. What the rules refuse as an order (`beforeOrder`) they
 * refuse here too: it is not cast, and true is returned
 */
export function castAside(world: World, caster: Entity, from: { ability?: string; item?: number }, point?: Vec2): boolean {
	const used = source(world, caster, from)
	if (!used || used.state.level < 1) return false
	const { ability, item } = used
	const kind = aimKind(world.registry, ability)
	const aimed = kind === 'direction' && !!point
	// what is kept up (a channel) is an order the caster stands in, not something done on the side; a game's own way of aiming is an order
	if ((kind !== 'none' && !aimed) || targetingOf(world.registry, ability) || ability.castTime || ability.channel || isStunned(world, caster) || caster.get(dashing)) return false
	if (caster.buffs.length && isControlled(world, caster)) return false
	// asked as the order it stands for, which is made only for someone who asks: an id is taken from the world for it
	if (world.hooks.has('beforeOrder')) {
		const order = createOrder(world, { type: 'cast', ...(from.item === undefined ? { ability: ability.id } : { item: from.item }), ...(aimed && { point }) })
		if (world.hooks.run('beforeOrder', { entity: caster, order, queued: false, rejected: false }).rejected) return true
	}
	const problem = notReady(world, caster, ability, item)
	if (problem) {
		world.message(caster.owner, problem)
		return true
	}
	if (aimed && dist(caster.pos, point) > 0.05) caster.facing = atan2(point.x - caster.pos.x, point.z - caster.pos.z)
	used.state.point = aimed ? point : undefined
	world.events.emit(castStarted, { caster, ability, point: aimed ? point : undefined, duration: 0 })
	fire(world, caster, ability, undefined, item)
	return true
}

/**
 * What `cast` keeps in its order: the seconds of its wind-up left (from when it is in range), whether it walked to its
 * point already, whether it is past turning back (`isCommitted`), what it channels, and whether the ability carries the
 * caster off (a dash)
 *
 * @beta
 */
export interface CastState {
	/** Seconds of its wind-up left, from when it is in range */
	windup?: number
	/** It walked to its point already */
	walked?: boolean
	/** Past turning back (`isCommitted`) */
	locked?: boolean
	/** What it channels, once it fired */
	channel?: CastChannel
	/** The ability carries the caster off (a dash): the order is over when it lands */
	rushing?: boolean
}

/** Use an ability: walk into range, turn towards the target, wind up, fire */
export const castOrder: OrderBehavior<CastState, OrderInits['cast']> = {
	type: 'cast',
	committed: (order) => order.state.locked === true,
	channelling: (order) => !!order.state.channel,
	accepts(world, entity, init) {
		const used = source(world, entity, init)
		if (!used || used.state.level < 1) return false
		const { ability } = used
		// what a game's own way of aiming refuses (`Targeting.check`) is refused as the order starts, the player told why
		switch (aimKind(world.registry, ability)) {
			case 'passive':
				return false
			case 'unit': {
				const target = world.get(init.target)
				return !!target && validTarget(world, entity, ability, target)
			}
			case 'point':
			case 'direction':
				return !!init.point
			case 'vector':
				return !!init.point && !!init.to
			default:
				return true
		}
	},
	start(world, entity, order) {
		// taken up again mid wind-up (a fear, a charm let go of it: `putOff`): what is left of it told anew, as its shape
		// went when it was called off (B46)
		const { windup, channel, rushing } = order.state
		if (windup === undefined || windup <= 0 || channel || rushing) return
		const used = source(world, entity, order.init)
		if (!used) return
		const target = aimKind(world.registry, used.ability) === 'unit' ? world.get(order.init.target) : undefined
		world.events.emit(castStarted, { caster: entity, ability: used.ability, point: target?.pos ?? order.init.point, duration: windup })
	},
	update(world, entity, order, dt) {
		// it went off and carries the caster somewhere: the order is over when it gets there
		if (order.state.rushing) return entity.get(dashing) ? 'running' : 'done'
		if (order.state.channel) return channelling(world, entity, order.state.channel, dt)
		const used = source(world, entity, order.init)
		// the item was used up, dropped or handed over in the meantime
		if (!used) return 'done'
		const { ability, item } = used
		const { state } = order
		const kind = aimKind(world.registry, ability)
		const target = kind === 'unit' ? world.get(order.init.target) : undefined

		if (kind === 'unit') {
			if (!target || !validTarget(world, entity, ability, target) || !canSee(world, entity, target)) return 'done'
		}

		if (state.windup === undefined) {
			const problem =
				notReady(world, entity, ability, item) ??
				aimRefusal(world, entity, ability, { level: used.state.level, target, point: order.init.point, to: order.init.to })
			if (problem) {
				world.message(entity.owner, problem)
				return 'failed'
			}

			const range = castRange(world, entity, ability, used.state.level)
			const m = entity.get(moving)
			if (target && target !== entity && edgeDistance(entity, target) > range) {
				if (!m) return 'failed'
				moveToEntity(world, entity, target, Math.max(range - 0.25, 0.1))
				return 'running'
			}
			if ((kind === 'point' || kind === 'vector') && dist(entity.pos, order.init.point!) > range) {
				if (!m) return 'failed'
				if (m.status !== 'moving') {
					if (state.walked && m.status === 'failed') return 'failed'
					state.walked = true
					moveTo(world, entity, order.init.point!, { range: Math.max(range - 0.25, 0.1) })
				}
				return 'running'
			}

			if (m) {
				if (m.status === 'moving') halt(world, entity)
				setAnchored(world, entity, true)
			}
			state.windup = castTimeOf(world, entity, ability, used.state.level)
			// from here on there is no turning back
			state.locked = state.windup > 0
			world.events.emit(castStarted, { caster: entity, ability, point: target?.pos ?? order.init.point, duration: state.windup })
		}

		const aim = target?.pos ?? order.init.point
		if (aim && target !== entity) faceTowards(world, entity, aim, dt)
		state.windup -= dt
		if (state.windup > 0) return 'running'

		// paid at the moment of casting: a lot can happen during the wind-up
		const problem =
			notReady(world, entity, ability, item) ??
			aimRefusal(world, entity, ability, { level: used.state.level, target, point: order.init.point, to: order.init.to })
		if (problem) {
			world.message(entity.owner, problem)
			return 'failed'
		}
		used.state.point = order.init.point
		if (order.init.to) used.state.to = { x: order.init.to.x, z: order.init.to.z }
		else delete used.state.to
		fire(world, entity, ability, target, item)
		// one kept up as the caster walks is the holds pack's (`holdsPack`), not the order's
		if (ability.channel && !ability.channel.walks && !entity.get(dashing) && entity.alive) {
			const { level } = used.state
			const { duration } = ability.channel
			const seconds = typeof duration === 'function' ? duration(world, entity, level) : duration
			const point = target?.pos ?? order.init.point ?? entity.pos
			state.locked = false
			state.channel = { ability: ability.id, level, target: target?.id, point: { x: point.x, z: point.z }, left: seconds, elapsed: 0 }
			world.events.emit(channelStarted, { caster: entity, ability, duration: seconds })
			return 'running'
		}
		if (!entity.get(dashing)) return 'done'
		state.rushing = true
		state.locked = true
		return 'running'
	},
	end(world, entity, order) {
		setAnchored(world, entity, false)
		const { channel, windup } = order.state
		// called off mid wind-up (dead, its orders dropped, a fear taking it): told, so that its shape on the ground goes at once (B46)
		if (windup !== undefined && windup > 0 && !channel && !order.state.rushing)
			world.events.emit(castCancelled, { caster: entity, ability: source(world, entity, order.init)?.ability })
		// called away, stunned, or dead before it was done
		if (channel && !channel.done && world.registry.abilities.has(channel.ability)) {
			channel.done = true
			const ability = world.registry.ability(channel.ability)
			ability.channel?.interrupted?.(world, entity, channel.level)
			world.events.emit(channelEnded, { caster: entity, ability, interrupted: true })
		}
	}
}

/** A channelled ability being kept up: plain data, in the order's state, so that a save has it */
/**
 * An ability being channelled, kept in the cast order (`CastState.channel`)
 *
 * @beta
 */
export interface CastChannel {
	/** The ability, and its level */
	ability: string
	/** The level of the ability being channelled */
	level: number
	/** What it is aimed at, and where */
	target?: number
	/** The world point the channel is aimed at (the target's position, or the point cast at) */
	point: Vec2
	/** Seconds still to go, and gone */
	left: number
	/** Seconds the channel has already gone on */
	elapsed: number
	/** Over: kept up to its end, or broken off */
	done?: boolean
}

/**
 * A tick of keeping a channelled ability up: what it does every so often, and the end of it; broken off (`interrupted`
 * run, the end told) where it is tied to a target gone or out of its `leash`
 *
 * @internal
 */
export function channelling(world: World, caster: Entity, channel: CastChannel, dt: number): 'running' | 'done' {
	if (!world.registry.abilities.has(channel.ability)) return 'done'
	const ability = world.registry.ability(channel.ability)
	const kept = ability.channel!
	const target = world.get(channel.target)
	// a tether: it breaks as the one it is tied to dies, hides or gets too far away
	if (kept.leash !== undefined && channel.target !== undefined && (!target?.alive || target.hidden || edgeDistance(caster, target) > kept.leash)) {
		channel.done = true
		kept.interrupted?.(world, caster, channel.level)
		world.events.emit(channelEnded, { caster, ability, interrupted: true })
		return 'done'
	}
	// how many times `every` went by in this tick, from the time before it: worked out back from after it, rounding
	// could lose one
	const before = channel.elapsed
	channel.elapsed += dt
	channel.left -= dt
	const every = kept.every ?? 0
	const times = every > 0 ? Math.floor(channel.elapsed / every) - Math.floor(before / every) : 0
	for (let n = 0; n < times && caster.alive; n++) {
		const context = { world, caster, ability, level: channel.level, target, point: channel.point }
		run(context, kept.effects)
		kept.run?.(world, caster, channel.level, target, channel.point)
	}
	if (channel.left > 0) return 'running'
	channel.done = true
	// kept up to the end: what it does then, and only then
	if (kept.finished?.length && caster.alive) {
		const context = { world, caster, ability, level: channel.level, target, point: channel.point }
		run(context, kept.finished)
	}
	world.events.emit(channelEnded, { caster, ability, interrupted: false })
	return 'done'
}

/**
 * A caster was hurt: a channelled ability it keeps up that breaks on damage (`channel.breaksOnDamage`, a recall) is
 * broken off, as another order would
 */
export function hurtWhileChannelling(world: World, caster: Entity): void {
	const order = caster.orders[0]
	const channel = order?.type === 'cast' ? (order.state.channel as CastChannel | undefined) : undefined
	if (!channel || channel.done || !world.registry.abilities.has(channel.ability)) return
	if (world.registry.ability(channel.ability).channel?.breaksOnDamage) clearOrders(world, caster)
}
