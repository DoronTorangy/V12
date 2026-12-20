import { edgeDistance, type Entity, type PlayerId } from '#engine/entity'
import { farthestAcquisition } from '#engine/attacks'
import { summoned, FOE_MEMORY } from '#engine/summoned'
import { dist } from '#engine/math'
import { acquireInRange, acquireTarget, canAttack, canSee, disengage, engage, scoreTarget } from '#engine/systems/combat'
import { damaged, entityDied } from '#engine/engineEvents'
import { defineListener, type ListenerDef } from '#engine/events'
import { moveTo, moveToEntity } from '#engine/systems/movement'
import type { World } from '#engine/world'
import { engageWith, isBlocked, shun } from '#engine/engagement'
import { moving, fighting } from '../entity'

/** How far past its acquisition range an idle unit chases before walking back */
const LEASH = 6

/**
 * What units do without orders: attack enemies that come close, fight back
 * when attacked, and return to where they stood afterwards.
 */
export function idle(world: World, entity: Entity, dt: number): void {
	const combat = entity.get(fighting)
	const fights = !!combat && !!entity.def.attacks?.length && !combat.passive
	// a game can have units of its own idle their own way, like creeps that guard their camp, or a healer that goes
	// to the wounded: those that do not fight too
	if (world.hooks.has('idle') && world.hooks.run('idle', { entity, dt, fights, handled: false }).handled) return
	// a summon with nothing to do walks with its master (`Summoned.follow`)
	const summon = entity.get(summoned)
	const master = summon?.follow ? world.get(summon.by) : undefined
	if (!fights || !combat) {
		if (master) followMaster(world, entity, master)
		return
	}
	const m = entity.get(moving)

	if (combat.autoTarget) {
		const target = world.get(combat.autoTarget)
		const tooFar = !!combat.guard && dist(entity.pos, combat.guard) > world.settings.combat.acquisitionRange(world, entity) + LEASH
		let result = tooFar ? 'invalid' : engage(world, entity, target, dt, !!m)
		// held up on the way to it: something else then
		if (result === 'chasing' && target && isBlocked(world, entity, target)) {
			shun(world, entity, target)
			result = 'invalid'
		}
		if (result === 'attacking' || result === 'chasing') return

		combat.autoTarget = 0
		disengage(world, entity)
		const next = tooFar ? undefined : acquireTarget(world, entity)
		if (next) {
			engageWith(world, entity, next)
			combat.autoTarget = next.id
		} else if (master) followMaster(world, entity, master)
		else if (m && combat.guard && dist(entity.pos, combat.guard) > 1) moveTo(world, entity, combat.guard)
		return
	}

	if ((world.tick + entity.id) % 4 !== 0) return

	const returning = !!combat.guard && m?.status === 'moving'
	// on the way back only react to what is right in its face, or it would never get home
	let found = returning ? acquireInRange(world, entity, 1) : acquireTarget(world, entity)
	if (!found && combat.lastAttacker) {
		const attacker = world.get(combat.lastAttacker)
		if (attacker && canAttack(world, entity, attacker) && canSee(world, entity, attacker)) found = attacker
		combat.lastAttacker = 0
	}
	if (found) {
		engageWith(world, entity, found)
		// a summon has no post to go back to: it goes back to its master
		if (!master) combat.guard ??= { x: entity.pos.x, z: entity.pos.z }
		combat.autoTarget = found.id
	} else if (!returning) {
		combat.guard = null
		if (master) followMaster(world, entity, master)
	}
}

/** How far from its master (edge to edge) a following summon lets itself get, and how near it comes back to */
const FOLLOW_AWAY = 2
const FOLLOW_NEAR = 1.2

/** Walks a summon to its master when it is past `FOLLOW_AWAY`: asked every few ticks, it follows the master as it moves */
function followMaster(world: World, entity: Entity, master: Entity): void {
	if ((world.tick + entity.id) % 4 !== 0 || !master.alive || master.hidden || master === entity) return
	if (edgeDistance(entity, master) > FOLLOW_AWAY) moveToEntity(world, entity, master, FOLLOW_NEAR)
}

/**
 * Whether a unit is free to take up a fight it is called to (a camp's creep when another is hit): one that fights, is
 * not standing down (`CombatState.passive`) and has no order of its player's (a hold, a move). What it may attack is
 * still the `canAttack` hook's to say (a stance)
 *
 * @internal
 */
export function freeToHelp(entity: Entity): boolean {
	const combat = entity.get(fighting)
	return !!combat && !combat.passive && !!entity.def.attacks?.length && entity.orders.length === 0 && !entity.hidden
}

/** How far from the ally hit an ally is looked for at most (`RuleSettings.combat.helpRange` is cut to it) */
export const HELP_SEARCH = 20

/** Seconds between two calls for help on behalf of the same attacker: it recruits at its first blow, and later ones find no one new but the late */
const HELP_EVERY = 3

/** How far the search goes by world: the longest acquisition range of its unit types and 4, kept for as long as it has as many */
const searches = new WeakMap<World, { types: number; radius: number }>()

function searchRadius(world: World): number {
	const types = world.registry.units.size
	let kept = searches.get(world)
	if (kept?.types !== types) {
		let most = 0
		for (const def of world.registry.units.all()) most = Math.max(most, farthestAcquisition(def))
		searches.set(world, (kept = { types, radius: Math.min(most + 4, HELP_SEARCH) }))
	}
	return kept.radius
}

/** By world: the idle units of an owner as they stood when its first ally was hit in a tick, kept for the rest of that tick (a fight of thousands asks it hundreds of times a tick, and almost no one in it is idle) */
const idleOf = new WeakMap<World, { tick: number; owners: Map<PlayerId, Entity[]> }>()
const helpers: Entity[] = []

function idleUnits(world: World, owner: PlayerId): Entity[] {
	let kept = idleOf.get(world)
	if (!kept) idleOf.set(world, (kept = { tick: world.tick, owners: new Map() }))
	else if (kept.tick !== world.tick) {
		kept.tick = world.tick
		kept.owners.clear()
	}
	let units = kept.owners.get(owner)
	if (!units) {
		kept.owners.set(owner, (units = []))
		for (const helper of world.index.ownedBy(owner)) {
			const state = helper.get(fighting)
			if (state && !state.autoTarget && !state.passive && !helper.asleep && helper.alive && freeToHelp(helper)) units.push(helper)
		}
	}
	return units
}

/**
 * An ally is hit: each idle unit of the same owner within `RuleSettings.combat.helpRange` of it (the lowest id first) takes
 * the attacker, as a camp's creeps do. The fight is the idle unit's own from then on, with its leash from where it stood
 * (`idle`): it walks back when the attacker is gone or led it too far. Left alone: a unit with an order of its
 * player's (a hold), one standing down, one that does not fight, one already fighting, creeps (the camp's own list does
 * it), and an attacker its `canAttack` hook lets it leave (a stance that fires back only, or reaches near), cannot
 * see, or a `targetScore` handler rules out
 *
 * @internal
 */
export function helpAlly(world: World, victim: Entity, attacker: Entity | undefined): void {
	if (!attacker?.alive || attacker === victim || !victim.alive || !world.areEnemies(attacker.owner, victim.owner)) return
	if (world.player(victim.owner).creeps) return
	// not by every blow of one fight: its allies are asked at its first and then every few ticks
	const blows = attacker.get(fighting)
	if (blows) {
		if (blows.helpedAt !== undefined && world.tick - blows.helpedAt < HELP_EVERY * world.tickRate && world.tick >= blows.helpedAt) return
		blows.helpedAt = world.tick
	}
	const { owner } = victim
	helpers.length = 0
	const reachMost = Math.min(searchRadius(world), HELP_SEARCH)
	for (const helper of idleUnits(world, owner)) {
		if (helper === victim) continue
		// they may have been given a fight or an order since the tick's list was made
		const state = helper.get(fighting)
		if (!state || state.autoTarget || state.passive || helper.asleep || !helper.alive || !freeToHelp(helper)) continue
		if (dist(helper.pos, victim.pos) > reachMost) continue
		helpers.push(helper)
	}
	if (!helpers.length) return
	// the same order whatever order the index keeps them in
	helpers.sort((a, b) => a.id - b.id)
	const { combat } = world.settings
	for (const helper of helpers) {
		const reach = Math.min(combat.helpRange(world, helper, victim), HELP_SEARCH)
		if (!(reach > 0) || dist(helper.pos, victim.pos) > reach) continue
		if (!canAttack(world, helper, attacker) || !canSee(world, helper, attacker) || scoreTarget(world, helper, attacker) === -Infinity) continue
		const state = helper.get(fighting)!
		engageWith(world, helper, attacker)
		state.guard ??= { x: helper.pos.x, z: helper.pos.z }
		state.autoTarget = attacker.id
	}
	helpers.length = 0
}

/**
 * A unit is hit: its summons with `aggro: 'mastersAttacker'` take the attacker at once, whatever they were at (unless
 * their player gave them an order), through the same asking as `helpAlly` (`canAttack`, `canSee`, `targetScore`).
 * Whoever it was counts for more to them when they look for a target themselves, for a while (`FOE_MEMORY`)
 *
 * @internal
 */
export function summonsAnswer(world: World, master: Entity, attacker: Entity | undefined): void {
	const all = world.index.with(summoned)
	if (!all.size || !attacker?.alive || attacker === master || !world.areEnemies(attacker.owner, master.owner)) return
	for (const brought of all) {
		const data = brought.get(summoned)!
		if (data.by !== master.id || data.aggro !== 'mastersAttacker' || brought === attacker) continue
		data.foe = attacker.id
		data.foeUntil = world.time + FOE_MEMORY
		const state = brought.get(fighting)
		if (!state || state.passive || state.autoTarget === attacker.id || !brought.alive || brought.asleep || brought.hidden) continue
		if (!brought.def.attacks?.length || brought.orders.length) continue
		if (!canAttack(world, brought, attacker) || !canSee(world, brought, attacker) || scoreTarget(world, brought, attacker) === -Infinity) continue
		engageWith(world, brought, attacker)
		state.autoTarget = attacker.id
	}
}

/** A master dies: what it summoned with `diesWithMaster` goes with it */
function summonsFollowMaster(world: World, master: Entity): void {
	const all = world.index.with(summoned)
	if (!all.size) return
	for (const brought of [...all]) {
		const data = brought.get(summoned)!
		if (data.by === master.id && data.diesWithMaster && brought.alive) world.kill(brought, undefined, false, 'masterDied')
	}
}

/**
 * What makes idle allies answer a hit on a unit near them (`helpAlly`), with the engine's own: the core's, heard ahead
 * of the game's
 *
 * @internal
 */
export const helpListeners: ListenerDef[] = [
	defineListener({ event: damaged, id: 'core.helpAlly', run: (world, { target, source }) => helpAlly(world, target, source) }),
	defineListener({ event: damaged, id: 'core.summonsAnswer', run: (world, { target, source }) => summonsAnswer(world, target, source) }),
	defineListener({ event: entityDied, id: 'core.summonsDie', run: (world, { entity }) => summonsFollowMaster(world, entity) })
]
