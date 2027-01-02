import { valueOf } from './abilities/amounts'
import { applyBuff, hasBuff, removeBuff } from './abilities/buffs'
import { defineEffect, effectTargets } from './abilities/effects'
import { scaled } from './abilities/scaled'
import { defineComponent } from './components'
import { type AbilityDef, at, type PoolDef } from './defs'
import type { Entity } from './entity'
import { heroRevived } from './engineEvents'
import { defineListener } from './events'
import { hypot } from './exactMath'
import { defineHook } from './hooks'
import type { Vec2 } from './math'
import { engineMessage } from './messages'
import type { GamePack } from './packs/pack'
import type { System } from './registry'
import type { World } from './world'

/*
 * Unit resources, an opt-in pack (E2E-PLAN AB14): pools a unit has beside mana (energy, fury, heat, flow, ammo), what
 * abilities and attacks cost of them and give, how they fill and empty by themselves, and buffs at thresholds. A game
 * without it pays nothing for these
 */

/**
 * The resources pack's id
 *
 * @beta
 */
export const RESOURCES = 'core.resources'

/**
 * What a unit holds of its pools (`UnitTypeDef.pools`): how much of each (`values`), the seconds since each was last
 * spent or given (`quiet`, for its `decay`), the seconds each has been empty (`empty`, for its `reload`) and where the
 * unit stood a tick ago (`at`, for what fills by walking)
 *
 * @beta
 */
export interface UnitPools {
	/** How much it holds of each, by pool */
	values: Record<string, number>
	/** Seconds since each was last spent or given, by pool */
	quiet?: Record<string, number>
	/** Seconds each has been empty, for one that reloads */
	empty?: Record<string, number>
	/** Where it stood a tick ago, for a pool that fills by walking */
	at?: Vec2
}

/**
 * What a unit holds of its pools (`UnitPools`): on every unit whose type has `pools`, from the moment it is made. Its
 * players are told how much of each it holds (`values`, whole numbers), as they are of its mana
 *
 * @beta
 */
export const pools = /* @__PURE__ */ defineComponent<UnitPools, Record<string, number>>({
	id: 'core.pools',
	index: true,
	replicate: 'everyone',
	onSpawn: (entity) => {
		const defs = entity.def.pools
		if (!defs) return
		const values: Record<string, number> = {}
		for (const id in defs) values[id] = Math.min(Math.max(defs[id].start ?? defs[id].max, 0), defs[id].max)
		entity.set(pools, { values })
	},
	snapshot: (value) => {
		const sent: Record<string, number> = {}
		for (const id in value.values) sent[id] = Math.floor(value.values[id])
		return sent
	},
	same: (a, b) => {
		for (const id in a) if (a[id] !== b[id]) return false
		for (const id in b) if (!(id in a)) return false
		return true
	}
})

/**
 * How much a unit holds of one of its pools (`UnitTypeDef.pools`): 0 where it has none
 *
 * @beta
 */
export const poolOf = (entity: Entity, pool: string): number => entity.get(pools)?.values[pool] ?? 0

/** The threshold of a pool whose buff holds it still while it lasts, where it is on now */
function heldStill(entity: Entity, def: PoolDef): boolean {
	for (const threshold of def.thresholds ?? []) if (threshold.empties && !threshold.kept && hasBuff(entity, threshold.buff)) return true
	return false
}

/** Sets a pool to a value, as its bounds and thresholds go */
function setPool(world: World, entity: Entity, state: UnitPools, pool: string, def: PoolDef, value: number): void {
	const before = state.values[pool] ?? 0
	const after = Math.min(Math.max(value, 0), def.max)
	state.values[pool] = after
	for (const threshold of def.thresholds ?? []) {
		if (!world.registry.buffs.has(threshold.buff)) continue
		if (threshold.kept) {
			const on = hasBuff(entity, threshold.buff)
			if (after >= threshold.at && !on) applyBuff(world, entity, threshold.buff, undefined, entity)
			else if (after < threshold.at && on) removeBuff(world, entity, threshold.buff, entity)
		} else if (before < threshold.at && after >= threshold.at) applyBuff(world, entity, threshold.buff, undefined, entity)
	}
}

/**
 * Fills a pool of a unit by `amount` (empties it, under 0), as far as its bounds go, its thresholds' buffs put on and
 * taken off, the time it decays after started over: what the `gain` effect does, and an ability's `cost` and `gain`.
 * Nothing while a threshold's buff that `empties` it holds it still. How much it changed
 *
 * @beta
 */
export function changePool(world: World, entity: Entity, pool: string, amount: number): number {
	const state = entity.get(pools)
	const def = entity.def.pools?.[pool]
	if (!state || !def || !entity.alive || heldStill(entity, def)) return 0
	const before = state.values[pool] ?? 0
	setPool(world, entity, state, pool, def, before + amount)
	if (state.quiet) delete state.quiet[pool]
	return state.values[pool] - before
}

/** The factor an ability's costs are grown by, by the stacks of its `costGrowth` buff on the caster */
function growthOf(caster: Entity, ability: AbilityDef): number {
	const growth = ability.costGrowth
	if (!growth) return 1
	const instance = caster.buffs.find((buff) => buff.id === growth.buff)
	return instance ? 1 + growth.per * (instance.stacks ?? 1) : 1
}

/**
 * What an ability costs a caster of its pools now (`AbilityDef.cost`, grown by `costGrowth`), by pool: none for an ability
 * that costs nothing of them
 *
 * @beta
 */
export function poolCosts(caster: Entity, ability: AbilityDef, level: number): Record<string, number> | undefined {
	if (!ability.cost) return undefined
	const grown = growthOf(caster, ability)
	const costs: Record<string, number> = {}
	for (const pool in ability.cost) costs[pool] = at(ability.cost[pool], level) * grown
	return costs
}

/** The pool a caster has too little of for a cost, where there is one: its name */
function shortOf(caster: Entity, costs: Record<string, number> | undefined): string | undefined {
	for (const pool in costs) if (costs[pool] > 0 && poolOf(caster, pool) < costs[pool]) return caster.def.pools?.[pool]?.name ?? pool
	return undefined
}

/** Fills or empties a pool of what it reaches */
const gainEffect = /* @__PURE__ */ defineEffect({
	type: 'gain',
	run: (context, effect) => {
		const { world, caster, level } = context
		for (const entity of effectTargets(context, effect, 'allies')) {
			const amount = scaled(world, caster, valueOf(context, effect.amount, entity), effect.scaling, level) * (context.share ?? 1)
			changePool(world, entity, effect.pool, amount)
		}
	},
	fields: [
		{
			path: 'pool',
			kind: 'text',
			hint: 'Which of the pools of what it reaches it fills (energy, fury, heat…): it empties it with an amount under 0'
		},
		'amount',
		'scaling'
	]
})

/** Pools filling and emptying by themselves: back each second, decaying, filled by walking, reloaded */
function tickPools(world: World, entity: Entity, state: UnitPools, dt: number): void {
	const defs = entity.def.pools!
	const walked = state.at ? hypot(entity.pos.x - state.at.x, entity.pos.z - state.at.z) : 0
	state.at = { x: entity.pos.x, z: entity.pos.z }
	if (!entity.alive) return
	for (const pool in defs) {
		const def = defs[pool]
		const now = state.values[pool] ?? 0
		if (heldStill(entity, def)) continue
		// what held it still has ended: empty, as an overheat leaves it
		const over = def.thresholds?.find((threshold) => threshold.empties && !threshold.kept && now >= threshold.at && !hasBuff(entity, threshold.buff))
		if (over) {
			setPool(world, entity, state, pool, def, 0)
			continue
		}
		const quiet = (state.quiet ??= {})
		quiet[pool] = (quiet[pool] ?? 0) + dt
		let next = now + (def.regen ?? 0) * dt + (def.moving ?? 0) * walked
		if (def.decay && quiet[pool] >= (def.idle ?? 0)) next -= def.decay * dt
		if (def.reload !== undefined) {
			const empty = (state.empty ??= {})
			if (now <= 0) {
				empty[pool] = (empty[pool] ?? 0) + dt
				if (empty[pool] >= def.reload) {
					next = def.max
					delete empty[pool]
				}
			} else delete empty[pool]
		}
		if (next !== now) setPool(world, entity, state, pool, def, next)
	}
}

/** Whether a carrier has what a buff takes of it for a while (`BuffDef.drain`) */
function canPay(entity: Entity, drain: Record<string, number>, seconds: number): boolean {
	for (const pool in drain) if ((pool === 'mana' ? entity.mana : poolOf(entity, pool)) < drain[pool] * seconds) return false
	return true
}

/** What buffs take of their carriers each second, the buff taken off where there is not enough for the next second */
function drainBuffs(world: World, dt: number): void {
	for (const entity of world.units.values()) {
		if (!entity.alive || !entity.buffs.length) continue
		for (const buff of [...entity.buffs]) {
			const drain = world.registry.buffs.find(buff.id)?.drain
			if (!drain) continue
			if (!canPay(entity, drain, 1)) {
				removeBuff(world, entity, buff.id)
				continue
			}
			for (const pool in drain) {
				if (pool === 'mana') entity.mana = Math.max(entity.mana - drain[pool] * dt, 0)
				else changePool(world, entity, pool, -drain[pool] * dt)
			}
		}
	}
}

/** A hero back in the world has what a new one has of each pool, as its health and mana are whole again */
const backAnew = defineListener({
	id: 'core.resources.revived',
	event: heroRevived,
	run(world, hero) {
		const state = hero.get(pools)
		const defs = hero.def.pools
		if (!state || !defs) return
		delete state.quiet
		delete state.empty
		for (const pool in defs) setPool(world, hero, state, pool, defs[pool], defs[pool].start ?? defs[pool].max)
	}
})

/** Pools by themselves, and what buffs drain: after the abilities have gone off this tick */
const poolsSystem: System = {
	name: 'pools',
	phase: 'decide',
	after: ['abilities'],
	update(world, dt) {
		for (const entity of [...world.index.with(pools)]) {
			const state = entity.get(pools)
			if (state && entity.def.pools) tickPools(world, entity, state, dt)
		}
		drainBuffs(world, dt)
	}
}

/**
 * Unit resources: what a game with it (`Rules.packs`) gets for pools beside mana. A unit type's `pools` (`PoolDef`: energy
 * back each second, fury that decays when unused, heat that overheats at a threshold, flow filled by walking, ammo that
 * reloads), an ability's `cost` of them (not ready with less, paid as it goes off) and `gain` (given as it goes off), costs
 * that grow by a buff's stacks (`costGrowth`, mana too), an attack's cost (`attackCost`: no attack with less), buffs
 * that drain a pool or mana each second while they last (`BuffDef.drain`), and the `gain` effect. `changePool`, `poolOf`
 * and `poolCosts` in code
 *
 * @beta
 */
export function resourcesPack(): GamePack {
	const ready = defineHook({
		hook: 'canCast',
		id: 'resources',
		run(world, event) {
			const { caster, ability, level, item } = event
			if (event.cancelled || item || world.cheats.noManaCosts) return
			const short = shortOf(caster, poolCosts(caster, ability, level))
			if (short !== undefined) return event.cancel(engineMessage('notEnough', { resource: short }))
			// mana grown by stacks: the screen's own check had the cost as it is declared
			if (ability.costGrowth && ability.manaCost !== undefined && at(ability.manaCost, level) * growthOf(caster, ability) > caster.mana)
				event.cancel(engineMessage('notEnoughMana'))
		}
	})
	const grown = defineHook({
		hook: 'beforeCast',
		id: 'resources',
		run(_world, event) {
			if (!event.item && event.ability.costGrowth) event.manaCost *= growthOf(event.caster, event.ability)
		}
	})
	const paid = defineHook({
		hook: 'afterCast',
		id: 'resources',
		run(world, event) {
			const { caster, ability, level, item } = event
			if (item) return
			if (!world.cheats.noManaCosts) {
				const costs = poolCosts(caster, ability, level)
				for (const pool in costs) changePool(world, caster, pool, -costs[pool])
			}
			for (const pool in ability.gain) changePool(world, caster, pool, at(ability.gain[pool], level))
		}
	})
	const shot = defineHook({
		hook: 'beforeAttack',
		id: 'resources',
		run(world, event) {
			const cost = event.attacker.def.attackCost
			if (!cost || event.cancelled) return
			for (const pool in cost) if (poolOf(event.attacker, pool) < cost[pool]) return event.cancel()
			for (const pool in cost) changePool(world, event.attacker, pool, -cost[pool])
		}
	})
	return {
		id: RESOURCES,
		components: [pools],
		effects: [gainEffect],
		systems: [poolsSystem],
		listeners: [backAnew],
		hooks: [ready, grown, paid, shot]
	}
}
