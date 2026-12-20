/**
 * Recast windows (E2E-PLAN AB8): an ability that may be cast again for a while after it is cast (`AbilityDef.recast`),
 * the window kept on its state (`AbilityState.recast`), the cooldown waiting for its end or not, a recast that goes to
 * the unit the cast marked
 */
import { type AbilityDef, at } from '#engine/defs'
import type { AbilityState, Entity, RecastWindow } from '#engine/entity'
import { distSq } from '#engine/math'
import type { World } from '#engine/world'

/** What each ability is as its recast, made once */
const asRecast = new WeakMap<AbilityDef, AbilityDef>()
/** The recasts made: one asked again is itself */
const recasts = new WeakSet<AbilityDef>()

/**
 * The ability as the next cast of it is: itself, or with its window open (`state.recast`) its recast (`AbilityDef.recast`):
 * aimed as the recast is (`none` for one that goes to a mark), its range, its effects, its mana cost, no health cost, no
 * charges, no wind-up and no channel. The same object every time for an ability. What the order, the button and the
 * aim go by; `state` is an ability's state or what its owner's screen is told of it (`AbilityInfo`)
 *
 * @beta
 */
export function abilityAsCast(ability: AbilityDef, state: { readonly recast?: unknown } | undefined): AbilityDef {
	const { recast } = ability
	if (!recast || !state?.recast || recasts.has(ability)) return ability
	let made = asRecast.get(ability)
	if (!made) {
		made = {
			...ability,
			target: recast.mark ? 'none' : (recast.target ?? ability.target),
			range: recast.range ?? ability.range,
			effects: recast.effects ?? ability.effects,
			manaCost: recast.manaCost,
			healthCost: undefined,
			charges: undefined,
			charge: undefined,
			castTime: undefined,
			castTimeOf: undefined,
			channel: undefined,
			hold: undefined
		}
		asRecast.set(ability, made)
		recasts.add(made)
	}
	return made
}

/**
 * The unit a recast goes to (`AbilityRecast.mark`): of those alive and in the world that carry the buff from the caster,
 * the nearest to it, the lowest id among those as near. None when none does
 *
 * @beta
 */
export function markedBy(world: World, caster: Entity, buff: string): Entity | undefined {
	let found: Entity | undefined
	let nearest = Infinity
	for (const entity of world.units.values()) {
		if (!entity.alive || entity.hidden || !entity.buffs.some((instance) => instance.id === buff && instance.source === caster.id)) continue
		const far = distSq(entity.pos, caster.pos)
		if (far > nearest || (far === nearest && found && entity.id > found.id)) continue
		nearest = far
		found = entity
	}
	return found
}

/**
 * Opens an ability's window to be cast again as it is cast (`AbilityDef.recast`): its cooldown, with one that waits for
 * the window (`after`), kept for its end and none meanwhile
 */
export function openRecast(ability: AbilityDef, state: AbilityState): void {
	const { recast } = ability
	if (!recast) return
	const seconds = at(recast.window, state.level)
	const opened: RecastWindow = { left: seconds, total: seconds, used: 0 }
	if ((recast.cooldown ?? 'after') === 'after') {
		opened.cooldown = state.cooldown
		state.cooldown = 0
	}
	state.recast = opened
}

/** A recast was made: the window closes with the last it holds */
export function recastMade(ability: AbilityDef, state: AbilityState): void {
	const held = state.recast
	if (!held) return
	held.used++
	if (held.used >= (ability.recast?.count ?? 1)) closeRecast(state)
}

/**
 * Closes an ability's window to be cast again before its time, as its last recast or its end does: the cooldown that
 * waited for it starts. What a game's own rule does (the marked one died, a recast the game says was the last). False
 * where the window was not open
 *
 * @beta
 */
export function endRecast(state: AbilityState): boolean {
	if (!state.recast) return false
	closeRecast(state)
	return true
}

function closeRecast(state: AbilityState): void {
	const { cooldown } = state.recast!
	delete state.recast
	if (cooldown !== undefined) state.cooldown = Math.max(state.cooldown, cooldown)
}

/** The window's time passes: closed at its end */
export function tickRecast(state: AbilityState, dt: number): void {
	const held = state.recast
	if (!held) return
	held.left -= dt
	if (held.left <= 0) closeRecast(state)
}

/** How many recasts are left in an ability's open window, for its owner's button */
export const recastsLeft = (ability: AbilityDef, held: RecastWindow): number => Math.max((ability.recast?.count ?? 1) - held.used, 0)
