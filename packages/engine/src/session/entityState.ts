/**
 * What a player is told of an entity (design review E7): what everyone in sight of it is, worked out once a tick for
 * every seat of a host (`commonEntityState`), and on it what is one player's own (`playerEntityState`). A seat
 * (`LocalSession`) puts them in its snapshots.
 *
 * Most of what stands in sight stands as it was told last tick, so what was told is kept (`Entity.told` for
 * everyone's part, the seat's own memory for the player's) and handed back as the very same object while it still
 * says the truth (`commonStillTold`, the own part's checks): the screen and a host's delta tell by the object that
 * nothing changed, and go no further. Each check mirrors its builder field by field; `checkTold` (`debugChecks.snapshots`)
 * catches a field the one tells and the other forgets
 */
import { orderSays } from '#engine/orders/facts'
import { dashing } from '#engine/dashing'
import { illusion } from '#engine/summons'
import type { SnapshotView } from '#engine/components'
import type { Entity } from '#engine/entity'
import type { Vec2 } from '#engine/math'
import { declaredRefusal, notReady } from '#engine/orders/cast'
import { shieldOf } from '#engine/abilities/buffs'
import { recastsLeft } from '#engine/abilities/recast'
import { baseStats } from '#engine/defs'
import { assertPlainData } from '#engine/debug'
import { changedStats } from '#engine/stats'
import type { World } from '#engine/world'
import type { HudShareRule } from '#engine/rules'
import type { SessionView } from '#engine/replication'
import { deposit, fighting, moving } from '#engine/entity'
import { same } from './delta'
import type { AbilityInfo, EntityState, OwnEntityState, SharedAbility } from './protocol'

/** A rule of `RuleSettings.hud` for one unit: its value, or what its function decides */
const ruleOf = <T>(world: World, entity: Entity, rule: HudShareRule<T>): T =>
	typeof rule === 'function' ? (rule as (world: World, entity: Entity) => T)(world, entity) : rule

/** The seconds left of one buff as told: -1 for one with no end, or kept up by an aura or a passive */
const buffTimeOf = (buff: Entity['buffs'][number]): number => (Number.isFinite(buff.remaining) && !buff.kept ? Math.max(buff.remaining, 0) : -1)

/** The seconds left of a unit's buffs, in their order (`buffTimeOf`) */
function buffTimesOf(entity: Entity): number[] {
	const times = new Array<number>(entity.buffs.length)
	for (let i = 0; i < entity.buffs.length; i++) times[i] = buffTimeOf(entity.buffs[i])
	return times
}

/** Whether the buff times told are those of the unit's buffs now */
function sameBuffTimes(entity: Entity, times: number[]): boolean {
	if (times.length !== entity.buffs.length) return false
	for (let i = 0; i < times.length; i++) if (times[i] !== buffTimeOf(entity.buffs[i])) return false
	return true
}

/** Whether a unit is camouflaged (`BuffDef.camouflage`, the vision pack: its enemies see it only from near) */
function camouflaged(world: World, entity: Entity): boolean {
	if (!entity.buffs.length) return false
	for (const buff of entity.buffs) if (world.registry.buff(buff.id).camouflage !== undefined) return true
	return false
}

/**
 * Whether an entity is one its enemies do not see where it stands: invisible, or camouflaged (`EntityState.unseen`)
 *
 * @internal
 */
export function unseenByFoes(world: World, entity: Entity): boolean {
	return world.sight.isInvisible(entity) || camouflaged(world, entity)
}

/**
 * What everyone in sight of an entity is told of it this tick, the same for every seat (`EntityState`): where it is,
 * its health and mana, its stats where they changed, its buffs, what the rules share for the plates over it. `name`
 * is what the map calls it, where it has a name. `commonStillTold` mirrors it: a field told here is checked there
 *
 * @internal
 */
export function commonEntityState(world: World, entity: Entity, name: string | undefined): EntityState {
	const state: EntityState = {
		id: entity.id,
		type: entity.def.id,
		owner: entity.owner,
		x: entity.pos.x,
		z: entity.pos.z,
		facing: entity.facing,
		health: entity.health,
		stats: changedStats(world, entity),
		visible: true
	}
	const base = baseStats(entity.def, world.registry)
	if (entity.maxHealth !== base.health) state.maxHealth = entity.maxHealth
	if (entity.buffs.length) state.shield = shieldOf(entity) || undefined
	const dash = entity.get(dashing)
	if (dash?.height) state.leap = { from: dash.from, to: { x: dash.x, z: dash.z }, height: dash.height }
	if (entity.maxMana > 0) {
		state.mana = entity.mana
		if (entity.maxMana !== base.mana) state.maxMana = entity.maxMana
	}
	if (entity.buffs.length) state.buffs = entity.buffs.map((buff) => buff.id)
	for (const buff of entity.buffs) if (buff.stacks) (state.stacks ??= {})[buff.id] = buff.stacks
	// what the game's rules share besides, for the plates over it (indicators-plan U3)
	const { hud } = world.settings
	if (hud.shareBuffTimes !== undefined && entity.buffs.length && ruleOf(world, entity, hud.shareBuffTimes) === true)
		state.buffTimes = buffTimesOf(entity)
	if (hud.shareAbilities !== undefined && entity.abilities.length) {
		const share = ruleOf(world, entity, hud.shareAbilities)
		if (share === 'icons' || share === 'cooldowns') {
			const abilities: SharedAbility[] = []
			for (const { id, level, cooldown } of entity.abilities) {
				if (level >= 1) abilities.push(share === 'cooldowns' ? { id, level, cooldown } : { id, level })
			}
			if (abilities.length) state.abilities = abilities
		}
	}
	if (entity.get(deposit)) state.resource = entity.get(deposit)!.amount
	if (entity.on !== undefined) state.on = entity.on
	if (entity.asleep) state.asleep = true
	if (entity.orders.length) state.busy = true
	if (entity.scale !== 1) state.scale = entity.scale
	if (entity.look) state.look = entity.look
	if (entity.likeness) state.likeness = entity.likeness
	// invisible, or camouflaged
	if (unseenByFoes(world, entity)) state.unseen = true
	if (name !== undefined) state.name = name
	// how long an illusion lasts would give it away: its side alone is told (`describe`)
	if (entity.expires !== null && !entity.has(illusion)) state.lifetime = { left: entity.expires, total: entity.lifetime }
	return state
}

/**
 * Whether what everyone was told of an entity (`state`, made by `commonEntityState`) is still what it would be told
 * now: each field against where the builder reads it, those that change most often first. A field left out here
 * would leave a screen stale: `checkTold` catches that
 *
 * @internal
 */
export function commonStillTold(world: World, entity: Entity, state: EntityState, name: string | undefined): boolean {
	if (state.x !== entity.pos.x || state.z !== entity.pos.z || state.facing !== entity.facing || state.health !== entity.health) return false
	if (state.type !== entity.def.id || state.owner !== entity.owner || state.name !== name) return false
	// the same stats are the same object (`changedStats`)
	if (state.stats !== changedStats(world, entity)) return false
	const base = baseStats(entity.def, world.registry)
	if (state.maxHealth !== (entity.maxHealth !== base.health ? entity.maxHealth : undefined)) return false
	if (entity.maxMana > 0) {
		if (state.mana !== entity.mana || state.maxMana !== (entity.maxMana !== base.mana ? entity.maxMana : undefined)) return false
	} else if (state.mana !== undefined) return false
	const { buffs } = entity
	if (state.shield !== (buffs.length ? shieldOf(entity) || undefined : undefined)) return false
	const dash = entity.get(dashing)
	if (dash?.height) {
		const { leap } = state
		if (
			!leap ||
			leap.from.x !== dash.from.x ||
			leap.from.z !== dash.from.z ||
			leap.to.x !== dash.x ||
			leap.to.z !== dash.z ||
			leap.height !== dash.height
		)
			return false
	} else if (state.leap) return false
	if (buffs.length) {
		const ids = state.buffs
		if (!ids || ids.length !== buffs.length) return false
		let stacked = 0
		for (let i = 0; i < buffs.length; i++) {
			const buff = buffs[i]
			if (ids[i] !== buff.id) return false
			if (buff.stacks) {
				stacked++
				if (state.stacks?.[buff.id] !== buff.stacks) return false
			}
		}
		// a stack count that fell to nothing leaves its key behind: it would be told still
		if (stacked === 0 ? state.stacks !== undefined : !state.stacks || Object.keys(state.stacks).length > stacked) return false
	} else if (state.buffs || state.stacks) return false
	const { hud } = world.settings
	if (hud.shareBuffTimes !== undefined && buffs.length && ruleOf(world, entity, hud.shareBuffTimes) === true) {
		if (!state.buffTimes || !sameBuffTimes(entity, state.buffTimes)) return false
	} else if (state.buffTimes) return false
	const share = hud.shareAbilities !== undefined && entity.abilities.length ? ruleOf(world, entity, hud.shareAbilities) : undefined
	if (share === 'icons' || share === 'cooldowns') {
		const told = state.abilities
		let n = 0
		for (const { id, level, cooldown } of entity.abilities) {
			if (level < 1) continue
			const ability = told?.[n++]
			if (!ability || ability.id !== id || ability.level !== level || ability.cooldown !== (share === 'cooldowns' ? cooldown : undefined))
				return false
		}
		if ((told?.length ?? 0) !== n) return false
	} else if (state.abilities) return false
	if (state.resource !== entity.get(deposit)?.amount) return false
	if (state.on !== entity.on || state.asleep !== (entity.asleep || undefined) || state.busy !== (entity.orders.length ? true : undefined))
		return false
	if (
		state.scale !== (entity.scale !== 1 ? entity.scale : undefined) ||
		state.look !== (entity.look || undefined) ||
		state.likeness !== (entity.likeness || undefined)
	)
		return false
	if (state.unseen !== (unseenByFoes(world, entity) || undefined)) return false
	if (entity.expires !== null && !entity.has(illusion)) {
		if (!state.lifetime || state.lifetime.left !== entity.expires || state.lifetime.total !== entity.lifetime) return false
	} else if (state.lifetime) return false
	return true
}

/**
 * Whether an entity has a component replicated to its owner, or shaping itself for each player (`Component.snapshot`)
 *
 * @internal
 */
export function hasOnePlayersPart(world: World, entity: Entity): boolean {
	for (const held of entity.heldComponents()) {
		const component = world.registry.component(held.id)
		if (component?.replicate === 'owner' || (component?.replicate && component.snapshot)) return true
	}
	return false
}

/**
 * What a player was told of an entity last (`playerEntityState`): the whole of it, and what everyone was told that
 * it was made on. A seat keeps one per entity it described
 *
 * @internal
 */
export interface Told {
	shared: EntityState
	state: EntityState
}

/** Whether the control of another's unit is shared with the player: its owner lets them command it */
const commands = (view: SessionView, entity: Entity): boolean =>
	entity.owner !== view.player && !view.observer && view.world.mayCommand(view.player, entity)

/** Where the orders queued after the first go: a known target's place, or the point given. None for the orders of no place */
function eachWaypoint(view: SessionView, entity: Entity, each: (point: Readonly<Vec2>) => void): void {
	for (let i = 1; i < entity.orders.length; i++) {
		const order = entity.orders[i]
		const target = view.world.get(order.init.target)
		const point = target && view.knows(target) ? target.pos : order.init.point
		if (point) each(point)
	}
}

/**
 * What its side is told of a unit of theirs (`OwnEntityState`): its orders, where it goes, its abilities for the
 * command card. `ownStillTold` mirrors it
 */
function ownEntityState(view: SessionView, entity: Entity): OwnEntityState {
	const { world } = view
	const m = entity.get(moving)
	// the places of the orders queued after the first: none made for a unit with nothing queued, most of them (RV87)
	let waypoints: Vec2[] | undefined
	eachWaypoint(view, entity, (point) => (waypoints ??= []).push({ x: point.x, z: point.z }))
	const own: OwnEntityState = {
		// another's that this player may command: its owner shares control with them
		...(commands(view, entity) && { shared: true }),
		hidden: entity.hidden,
		order: entity.orders[0]?.type ?? null,
		// on its way to build it: once the site is down, what it builds is there to be counted itself
		build: entity.orders[0]?.type === 'build' && !orderSays(world, entity, 'building') ? entity.orders[0].init.unitType : undefined,
		orders: entity.orders.length,
		passive: entity.get(fighting)?.passive ?? false,
		fighting: !!entity.get(fighting)?.autoTarget,
		goal: m?.status === 'moving' ? { x: m.navGoal.x, z: m.navGoal.z } : undefined,
		...(waypoints && { waypoints })
	}
	if (entity.abilities.length) {
		const hooked = world.hooks.has('canCast')
		own.abilities = entity.abilities.map(({ id, level, cooldown, charges, refill, autocast, data, recast }) => {
			const info: AbilityInfo = { id, level, cooldown, autocast }
			if (charges !== undefined) Object.assign(info, { charges, refill })
			// its window to be cast again (AB8): what is left of it, and of its recasts
			if (recast) info.recast = { left: recast.left, total: recast.total, count: recastsLeft(world.registry.ability(id), recast) }
			if (data) {
				if (world.checks.events) assertPlainData(data, `Ability "${id}" of ${entity.def.id}#${entity.id}: its data`)
				// a copy: the game changes its own in place, and what was told before is kept to be told only what changed
				info.data = structuredClone(data)
			}
			if (!hooked || level < 1) return info
			// what the game's hook decides, where the screen could not work it out from what is declared
			const ability = world.registry.ability(id)
			const declared = declaredRefusal(world, entity, ability)
			const decided = notReady(world, entity, ability)
			if (declared?.key !== decided?.key) info.decided = decided ?? null
			return info
		})
	}
	return own
}

/** Whether the abilities a side was told of its unit (`ownEntityState`) are still what it would be told */
function abilitiesStillTold(view: SessionView, entity: Entity, told: AbilityInfo[] | undefined): boolean {
	const { world } = view
	if (!entity.abilities.length) return told === undefined
	if (!told || told.length !== entity.abilities.length) return false
	const hooked = world.hooks.has('canCast')
	for (let i = 0; i < told.length; i++) {
		const info = told[i]
		const { id, level, cooldown, charges, refill, autocast, data, recast } = entity.abilities[i]
		if (info.id !== id || info.level !== level || info.cooldown !== cooldown || info.autocast !== autocast) return false
		if (charges !== undefined ? info.charges !== charges || info.refill !== refill : info.charges !== undefined) return false
		if (recast) {
			const r = info.recast
			if (!r || r.left !== recast.left || r.total !== recast.total || r.count !== recastsLeft(world.registry.ability(id), recast)) return false
		} else if (info.recast) return false
		if (data ? !info.data || !same(info.data, data) : info.data) return false
		if (hooked && level >= 1) {
			const ability = world.registry.ability(id)
			const declared = declaredRefusal(world, entity, ability)
			const decided = notReady(world, entity, ability)
			if (!same(info.decided, declared?.key !== decided?.key ? (decided ?? null) : undefined)) return false
		} else if (info.decided !== undefined) return false
	}
	return true
}

/** Whether what a side was told of its unit (`ownEntityState`) is still what it would be told: each field against where the builder reads it */
function ownStillTold(view: SessionView, entity: Entity, own: OwnEntityState): boolean {
	const { world } = view
	const first = entity.orders[0]
	if (own.orders !== entity.orders.length || own.order !== (first?.type ?? null) || own.hidden !== entity.hidden) return false
	if (own.shared !== (commands(view, entity) || undefined)) return false
	if (own.build !== (first?.type === 'build' && !orderSays(world, entity, 'building') ? first.init.unitType : undefined)) return false
	const fight = entity.get(fighting)
	if (own.passive !== (fight?.passive ?? false) || own.fighting !== !!fight?.autoTarget) return false
	const m = entity.get(moving)
	if (m?.status === 'moving') {
		if (!own.goal || own.goal.x !== m.navGoal.x || own.goal.z !== m.navGoal.z) return false
	} else if (own.goal) return false
	let n = 0
	let waypointsHold = true
	eachWaypoint(view, entity, (point) => {
		const way = own.waypoints?.[n++]
		if (!way || way.x !== point.x || way.z !== point.z) waypointsHold = false
	})
	if (!waypointsHold || (own.waypoints?.length ?? 0) !== n) return false
	return abilitiesStillTold(view, entity, own.abilities)
}

/**
 * Whether what was told of a structure's components (`state.components`) is what they hold now: what lets a tree's or
 * a mine's description be said again as it is (`LocalSession.see`). Components told to everyone as they are are
 * compared; one shaped for each player (`snapshot`), or told to some alone, has it described anew. True for what holds
 * none told, which is nearly every tree
 *
 * @internal
 */
export function sharedStillTold(entity: Entity, state: EntityState): boolean {
	const told = state.components
	let count = 0
	for (const held of entity.heldComponents()) {
		if (!held.replicate) continue
		if (held.replicate !== 'everyone' || held.snapshot) return false
		const was = told?.[held.id]
		if (was === undefined || !same(was, entity.get(held))) return false
		count++
	}
	return !told || Object.keys(told).length === count
}

/** Whether two sets of components' parts are the very same objects under the same ids */
function sameParts(a: Record<string, unknown> | undefined, b: Record<string, unknown> | undefined): boolean {
	if (a === b) return true
	if (!a || !b) return false
	for (const id in a) if (a[id] !== b[id]) return false
	for (const id in b) if (!(id in a)) return false
	return true
}

/**
 * What one player is told of an entity, on what everyone is (`shared`, `commonEntityState`): an illusion's lifetime on
 * its own side, the components replicated to the player and what they make of themselves for them, and its own part
 * (`own`: its orders, where it goes, its abilities) for one of the player's side. `shared` itself where there is
 * nothing more.
 *
 * With what the player was told last (`before`), each part is last time's object where it still says the same, and
 * the whole is last time's where every part is and `shared` is what it was made on: the very objects tell the screen
 * and the delta that nothing changed
 *
 * @internal
 */
export function playerEntityState(view: SessionView, entity: Entity, shared: EntityState, before?: Told): EntityState {
	const { world, player, observer } = view
	const was = before?.state
	const ally = view.isAlly(entity.owner)
	let lifetime: EntityState['lifetime']
	if (entity.expires !== null && entity.has(illusion) && ally) {
		const kept = was?.lifetime
		lifetime = kept && kept.left === entity.expires && kept.total === entity.lifetime ? kept : { left: entity.expires, total: entity.lifetime }
	}
	let components: Record<string, unknown> | undefined
	let seen: SnapshotView | undefined
	for (const held of entity.heldComponents()) {
		const { id } = held
		const component = world.registry.component(id)
		const audience = component?.replicate
		if (!audience) continue
		if (!(audience === 'everyone' || (audience === 'allies' ? ally : entity.owner === player))) continue
		// what the component makes of it for this player, or a copy: what is sent must not change with the world, nor change it
		const value = entity.get(held)
		const kept = was?.components?.[id]
		let sent: unknown
		if (component!.snapshot) {
			sent = component!.snapshot(
				value,
				entity,
				(seen ??= {
					world,
					player: observer ? undefined : player,
					own: entity.owner === player,
					ally,
					observer: observer,
					knows: view.knows,
					isAlly: view.isAlly,
					sees: view.sees
				})
			)
			// what it made is what it made last time: last time's. As data, not as the component's `same` sees it, which is
			// the wire's coarser judgment (a progress to hundredths): a screen in the page is told what a fresh one would be
			if (sent !== undefined && kept !== undefined && same(kept, sent)) sent = kept
		} else sent = kept !== undefined && same(kept, value) ? kept : structuredClone(value)
		if (sent !== undefined) (components ??= {})[id] = sent
	}
	let buffTimes: number[] | undefined
	let own: OwnEntityState | undefined
	if (ally) {
		const shareBuffTimes = world.settings.hud.shareBuffTimes
		if (shareBuffTimes !== undefined && entity.buffs.length && !shared.buffTimes && ruleOf(world, entity, shareBuffTimes) === 'allies')
			buffTimes = was?.buffTimes && sameBuffTimes(entity, was.buffTimes) ? was.buffTimes : buffTimesOf(entity)
		own = was?.own && ownStillTold(view, entity, was.own) ? was.own : ownEntityState(view, entity)
	}
	if (!lifetime && !components && !buffTimes && !own) return shared
	// (a part not the player's is `shared`'s own, copied: last time's copy has the same)
	if (
		was &&
		was !== shared &&
		before!.shared === shared &&
		(lifetime ?? shared.lifetime) === was.lifetime &&
		(buffTimes ?? shared.buffTimes) === was.buffTimes &&
		own === was.own &&
		sameParts(components, was.components)
	)
		return was
	const state: EntityState = { ...shared }
	if (lifetime) state.lifetime = lifetime
	if (components) state.components = components
	if (buffTimes) state.buffTimes = buffTimes
	if (own) state.own = own
	return state
}

/**
 * Throws when what a player is told of an entity (`state`, kept from before in whole or in part) is not what
 * describing it anew says: a field one of the builders tells and its check forgets. See `debugChecks.snapshots`
 *
 * @internal
 */
export function checkTold(view: SessionView, entity: Entity, state: EntityState, name: string | undefined): void {
	const fresh = playerEntityState(view, entity, commonEntityState(view.world, entity, name))
	const keys = new Set([...Object.keys(fresh), ...Object.keys(state)]) as Set<keyof EntityState>
	for (const key of keys) {
		if (same(fresh[key], state[key])) continue
		throw new Error(
			`Stale entity state: ${entity.def.id}#${entity.id} for player ${view.player} says ${key} ${JSON.stringify(state[key])}, should be ${JSON.stringify(fresh[key])}`
		)
	}
}
