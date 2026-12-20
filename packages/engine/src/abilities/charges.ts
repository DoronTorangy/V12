/**
 * Charges: an ability used so many times before it waits (`AbilityDef.charges`). A use spends one, and one comes back
 * every `refill` seconds while it holds fewer than it can. What a state says nothing of is full, so an ability learned,
 * a level gone up and a save from before it all start full without anyone filling them in
 */
import { type AbilityDef, at } from '#engine/defs'
import type { AbilityState, Entity } from '#engine/entity'
import { chargesLeft } from '#engine/shared'
import { cooldownOf } from '#engine/stats'
import type { World } from '#engine/world'

/** Seconds a use takes to come back: shortened as the cooldown is, but for what is carried or brought along (`plain`) */
function refillOf(world: World, caster: Entity, ability: AbilityDef, level: number, plain: boolean): number {
	const seconds = at(ability.charges?.refill, level)
	return plain ? seconds : cooldownOf(world, caster, seconds)
}

/** One of the spells a hero brought along rather than learned: nothing shortens those */
const brought = (caster: Entity, id: string) => caster.def.hero?.spells?.includes(id) ?? false

/** Full again: what it says of its uses goes, so that it holds all it can */
function fill(state: AbilityState): void {
	delete state.charges
	delete state.refill
}

/**
 * Spends a use of an ability with charges, as it goes off: the refill starts, where it was not running already.
 * `plain` for what nothing shortens (an item's, a spell brought along). Nothing for one without charges, and nothing
 * while the debug switch for no cooldowns is on
 */
export function spendUse(world: World, caster: Entity, ability: AbilityDef, state: AbilityState, plain: boolean): void {
	const left = chargesLeft(ability, state)
	if (left === undefined || world.cheats.noCooldowns) return
	state.charges = Math.max(left - 1, 0)
	if (!((state.refill ?? 0) > 0)) state.refill = refillOf(world, caster, ability, state.level, plain)
}

/**
 * The seconds of a tick go by for the uses of an ability (`pass`: Infinity fills them at once): one back every
 * `refill`, until it holds all it can. `item` for the ability of something carried
 */
export function refillUses(world: World, caster: Entity, state: AbilityState, pass: number, item = false): void {
	if (state.charges === undefined) return
	const ability = world.registry.abilities.has(state.id) ? world.registry.ability(state.id) : undefined
	const max = ability && chargesLeft(ability, { level: state.level })
	if (!ability || max === undefined || pass === Infinity) return fill(state)
	state.refill = (state.refill ?? 0) - pass
	while (state.refill <= 0) {
		state.charges++
		if (state.charges >= max) return fill(state)
		const next = refillOf(world, caster, ability, state.level, item || brought(caster, ability.id))
		if (next <= 0) return fill(state)
		state.refill += next
	}
}

/** Ready again at once, with all the uses it holds: a hero revived, the `refresh` effect */
export function readyAgain(state: AbilityState): void {
	state.cooldown = 0
	fill(state)
}

/**
 * Gives an entity's ability with charges uses back, up to all it holds: `count` of them, or all when left out. What a
 * game's effect or hook does where the data's `refill` is not the way (a kill gives one back). Its cooldown stays
 *
 * @beta
 */
export function restoreCharges(world: World, entity: Entity, ability: string, count = Infinity): void {
	const state = entity.abilities.find((known) => known.id === ability)
	if (!state || state.charges === undefined) return
	const max = world.registry.abilities.has(ability) ? chargesLeft(world.registry.ability(ability), { level: state.level }) : undefined
	if (max === undefined || state.charges + count >= max) return fill(state)
	state.charges += Math.max(Math.floor(count), 0)
}

/** The state of an entity's ability, by its id */
const stateOf = (entity: Entity, ability: string): AbilityState | undefined => entity.abilities.find((known) => known.id === ability)

/**
 * Sets how many seconds an entity's ability waits before it can be used again (`AbilityState.cooldown`), whatever it
 * had left: 0 makes it ready. What a game's effect or hook does where the data's `cooldown` is not the way (a
 * cooldown that depends on what the cast hit, a recast that starts it). False for an ability the entity does not have
 *
 * @beta
 */
export function setCooldown(entity: Entity, ability: string, seconds: number): boolean {
	const state = stateOf(entity, ability)
	if (!state) return false
	state.cooldown = Math.max(seconds, 0)
	return true
}

/**
 * Takes seconds off what is left of an entity's ability's cooldown (`AbilityState.cooldown`): a number of them, or a
 * `share` of what is left (0.5: half). Never below 0. A kill that cuts a cooldown, a hit that refunds a part of it.
 * False for an ability the entity does not have
 *
 * @beta
 */
export function reduceCooldown(entity: Entity, ability: string, by: number | { share: number }): boolean {
	const state = stateOf(entity, ability)
	if (!state) return false
	const seconds = typeof by === 'number' ? by : state.cooldown * by.share
	state.cooldown = Math.max(state.cooldown - seconds, 0)
	return true
}
