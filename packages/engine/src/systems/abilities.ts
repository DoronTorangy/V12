import { buffRemoved } from '#engine/engineEvents'
import { carriedPassives, inventorySlots, slotsOf } from '#engine/inventory'
import { constructionSite } from './construction'
import { AURA_LINGER, applyBuff, fullShield, hasBuff, isControlled, isRooted, isStunned } from '#engine/abilities/buffs'
import { expirePurchases, refillItems, shopStock } from '#engine/items'
import { updateDashes, updateLingering, updateMissiles } from '#engine/abilities/effects'
import { buffEffects, buffEnded } from '#engine/abilities/land'
import { refillUses } from '#engine/abilities/charges'
import { tickRecast } from '#engine/abilities/recast'
import { type AbilityDef, at, declaredAt, lowerChain, passiveEffects } from '#engine/defs'
import { valueOf } from '#engine/abilities/amounts'
import { type BuffInstance, edgeDistance, type Entity } from '#engine/entity'
import { castRange, notReady, validTarget } from '#engine/orders/cast'
import { createOrder, giveOrder } from '#engine/orders/queue'
import type { System } from '#engine/registry'
import { refreshVitals, statsOf } from '#engine/stats'
import type { World } from '#engine/world'
import { canSee } from './combat'
import { hasTag } from '#engine/abilities/chance'
import { heroState } from '#engine/hero'
import { moving, fighting } from '../entity'

/** Ticks between two rounds of upkeep: auras and autocast do not need to run every tick */
const UPKEEP_INTERVAL = 6
/** How far beyond the reach of an ability a unit looks for something to autocast on */
const AUTOCAST_SEARCH = 3

const found: Entity[] = []

/** Marks the buff a unit's ability keeps up on another (or itself) as kept, not timed: what a plate shows of it */
function keptUp(target: Entity, buff: string, source: Entity): void {
	for (const instance of target.buffs) if (instance.id === buff && instance.source === source.id && !instance.kept) instance.kept = true
}

/** What one ability does all the time, for one round */
function upkeep(world: World, entity: Entity, ability: AbilityDef, level: number, lasting: boolean): void {
	for (const effect of lowerChain(passiveEffects(ability))) {
		if (effect.type === 'buff') {
			// renewed rather than left alone, so that it follows the level of the ability. What an item gives goes with the item
			if (effect.buff) {
				applyBuff(world, entity, effect.buff, lasting ? Infinity : AURA_LINGER, entity, level)
				if (!lasting) keptUp(entity, effect.buff, entity)
			}
			continue
		}
		if (effect.type !== 'aura') {
			// whatever else a game came up with: it is asked every round. `onHit` has nothing to do here
			const point = { x: entity.pos.x, z: entity.pos.z }
			world.registry.effect(effect.type)({ world, caster: entity, ability, level, point, interval: UPKEEP_INTERVAL * world.dt }, effect)
			continue
		}
		const radius = typeof effect.radius === 'function' ? valueOf({ world, caster: entity, ability, level, point: entity.pos }, effect.radius) : at(effect.radius, level)
		if (!effect.buff || !radius) continue
		const affects = effect.affects ?? (world.registry.buff(effect.buff).harmful ? 'enemies' : 'allies')
		for (const other of world.spatial.query(entity.pos.x, entity.pos.z, radius, found)) {
			if (!other.alive || other.hidden || !other.isUnit) continue
			if (other !== entity && edgeDistance(entity, other) > radius) continue
			if (affects === 'enemies' && !world.areEnemies(entity.owner, other.owner)) continue
			if (affects === 'allies' && !world.areAllies(entity.owner, other.owner)) continue
			// who it is for, as any effect says it (`only`, `kinds`, `tags`): an aura for heroes alone keeps off the rest
			if (effect.only === 'heroes' && !other.has(heroState)) continue
			if ((effect.kinds && !effect.kinds.includes(other.def.kind)) || (effect.tags && !hasTag(other, effect.tags))) continue
			applyBuff(world, other, effect.buff, AURA_LINGER, entity, level)
			keptUp(other, effect.buff, entity)
		}
	}
}

function upkeepPassives(world: World, entity: Entity): void {
	for (const state of entity.abilities) {
		if (state.level > 0) upkeep(world, entity, world.registry.ability(state.id), state.level, true)
	}
	for (const passive of carriedPassives(world, entity)) upkeep(world, entity, world.registry.ability(passive), 1, false)
}

/** Whether casting the ability on the target would do it any good */
function useful(ability: AbilityDef, level: number, target: Entity): boolean {
	for (const effect of lowerChain(ability.effects)) {
		if (effect.type === 'heal' && target.health <= target.maxHealth - Math.min(declaredAt(effect.amount, level), target.maxHealth * 0.1)) return true
		if (effect.type === 'buff' && effect.buff && !hasBuff(target, effect.buff)) return true
		if (effect.type === 'damage') return true
	}
	return false
}

function autocast(world: World, entity: Entity): void {
	if (entity.orders.length > 0 || entity.hidden || entity.get(fighting)?.passive) return
	for (const state of entity.abilities) {
		if (!state.autocast || state.cooldown > 0 || state.charges === 0 || state.level < 1) continue
		const ability = world.registry.ability(state.id)
		// the game's own way: where to use it now, for any kind of ability
		if (ability.autoAim) {
			if (notReady(world, entity, ability)) continue
			const aim = ability.autoAim(world, entity, state)
			if (!aim) continue
			giveOrder(world, entity, createOrder(world, { type: 'cast', ability: ability.id, target: aim.target, point: aim.point }))
			return
		}
		if (ability.target !== 'unit' || (!world.cheats.noManaCosts && at(ability.manaCost, state.level) > entity.mana)) continue

		const reach = castRange(world, entity, ability, state.level) + AUTOCAST_SEARCH
		let best: Entity | undefined
		let bestScore = Infinity
		for (const other of world.spatial.query(entity.pos.x, entity.pos.z, reach, found)) {
			if (!validTarget(world, entity, ability, other) || !useful(ability, state.level, other)) continue
			if (other !== entity && (edgeDistance(entity, other) > reach || !canSee(world, entity, other))) continue
			// whoever is worst off first, the closest one among equals
			const score = other.health / other.maxHealth + edgeDistance(entity, other) * 0.01
			if (score < bestScore) {
				bestScore = score
				best = other
			}
		}
		if (best) {
			giveOrder(world, entity, createOrder(world, { type: 'cast', ability: ability.id, target: best.id }))
			return
		}
	}
}

/** Everything about abilities that happens on its own: regeneration, cooldowns, buffs running out, auras, autocast */
/**
 * Where the buff loop (which goes down the list) goes on from, once what a buff did took buffs off: at the highest of
 * those not yet gone through this tick that is still there, so that none is gone through twice and none skipped
 */
function resumeBelow(buffs: readonly BuffInstance[], below: readonly BuffInstance[]): number {
	for (let j = below.length - 1; j >= 0; j--) {
		const at = buffs.indexOf(below[j])
		if (at >= 0) return at + 1
	}
	return 0
}

export const abilitySystem: System = {
	name: 'abilities',
	phase: 'decide',
	update(world, dt) {
		updateMissiles(world, dt)
		updateLingering(world, dt)
		updateDashes(world, dt)
		for (const entity of world.units.values()) {
			if (!entity.alive) continue

			// with no cooldowns, the ones that were running when that was switched on are over too
			const pass = world.cheats.noCooldowns ? Infinity : dt
			for (const state of entity.abilities) {
				if (state.cooldown > 0) state.cooldown = Math.max(state.cooldown - pass, 0)
				if (state.charges !== undefined) refillUses(world, entity, state, pass)
				if (state.recast) tickRecast(state, dt)
			}

			for (let i = entity.buffs.length - 1; i >= 0; i--) {
				const buff = entity.buffs[i]
				const before = buff.elapsed
				buff.remaining -= dt
				buff.elapsed += dt
				const def = world.registry.buff(buff.id)
				// every so often while it lasts: as many times as `every` went by in this tick
				const tick = def.onTick
				if (tick && tick.every > 0) {
					// from the time before this tick: worked out back from after it, rounding could lose one
					const times = Math.floor(buff.elapsed / tick.every) - Math.floor(before / tick.every)
					// those still to be gone through this tick, to go on from if this one is taken off (only where it ticks)
					const below = times > 0 ? entity.buffs.slice(0, i) : undefined
					for (let n = 0; n < times && entity.alive; n++) {
						tick.run?.(world, entity, buff)
						if (tick.effects) buffEffects(world, entity, buff, tick.effects)
					}
					if (!entity.alive) break
					// what the tick did may have taken buffs off (a purge of a poison, this buff itself): it is found again
					// where it now is, and one taken off is over, ended once by what took it off
					const now = entity.buffs.indexOf(buff)
					if (now < 0) {
						i = below ? resumeBelow(entity.buffs, below) : Math.min(i, entity.buffs.length)
						continue
					}
					i = now
				}
				if (buff.remaining <= 0) {
					// those still to be gone through this tick: what its end does may take some of them off too (a cleanse)
					const below = entity.buffs.slice(0, i)
					entity.dropBuff(i)
					buffEnded(world, entity, buff)
					def.onRemove?.(world, entity, buff, true)
					world.hooks.run('buffEnd', { entity, buff, expired: true })
					world.events.emit(buffRemoved, { entity, buff: buff.id, expired: true })
					// what its end did may have taken its carrier's other buffs with it: killed it (a time bomb), or taken
					// some off (a cleanse). The dead carry none; the rest are gone on from where the list now ends
					if (!entity.alive) break
					i = resumeBelow(entity.buffs, below)
					continue
				}
				// a shield that grows back, once its owner has been left alone for long enough
				if (def.recharge !== undefined && world.time - entity.hurtAt >= def.recharge) {
					buff.shield = fullShield(world, def, world.get(buff.source) ?? entity, buff.level)
				}
			}

			// (no empty lists made for what carries nothing and sells nothing: most units, every tick)
			const slots = slotsOf(entity)
			if (slots) {
				refillItems(world, entity, dt)
				expirePurchases(world, entity)
				for (const instance of slots) {
					if (instance?.state && instance.state.cooldown > 0) instance.state.cooldown = Math.max(instance.state.cooldown - pass, 0)
					if (instance?.state?.charges !== undefined) refillUses(world, entity, instance.state, pass, true)
					if (instance?.state?.recast) tickRecast(instance.state, dt)
				}
			}
			const stocks = entity.get(shopStock)
			if (stocks) {
				for (const stock of stocks) {
					const max = world.registry.item(stock.item).stock?.max ?? 0
					if (stock.count >= max || !entity.operational) continue
					stock.restock -= dt
					if (stock.restock <= 0) {
						stock.count++
						stock.restock = world.registry.item(stock.item).stock?.restock ?? 60
					}
				}
			}

			const stats = statsOf(world, entity)
			// what changed the stats may have changed how much health and mana there is room for
			if (stats.health !== entity.maxHealth || stats.mana !== entity.maxMana) refreshVitals(world, entity)
			if (entity.maxMana > 0 && stats.manaRegen !== 0) entity.mana = Math.min(entity.mana + stats.manaRegen * dt, entity.maxMana)
			if (stats.healthRegen !== 0 && !(entity.isStructure && entity.has(constructionSite)))
				entity.health = Math.min(entity.health + stats.healthRegen * dt, entity.maxHealth)
			// left alone for long enough, it is whole again
			const { recovers } = entity.def
			if (recovers !== undefined && entity.health < entity.maxHealth && world.time - entity.hurtAt >= recovers) entity.health = entity.maxHealth
			if (entity.health <= 0) {
				world.kill(entity)
				continue
			}

			// slowed or hasted units have to be told to the navigation
			const m = entity.get(moving)
			if (m && !entity.hidden) {
				const speed =
					entity.buffs.length && (isStunned(world, entity) || isRooted(world, entity))
						? 0
						: Math.min(world.settings.movement.moveSpeed(world, entity, stats.moveSpeed), m.cap ?? Infinity)
				if (Math.abs(speed - m.speed) > 1e-6) {
					m.speed = speed
					world.nav.setSpeed(entity.id, speed)
				}
			}

			if ((entity.abilities.length === 0 && !entity.has(inventorySlots)) || (world.tick + entity.id) % UPKEEP_INTERVAL !== 0) continue
			upkeepPassives(world, entity)
			if (!isStunned(world, entity) && !entity.asleep && !isControlled(world, entity)) autocast(world, entity)
		}
	}
}
