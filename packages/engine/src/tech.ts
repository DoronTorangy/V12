import { entityMorphed } from '#engine/engineEvents'
import { refusalOf } from './hooks'
import { type AbilityState, type Entity, type PlayerId, moving, fighting } from './entity'
import { productionQueue } from './systems/productionQueue'
import { statsOf } from './stats'
import { type UnitTypeDef, upgradesOf } from './defs'
import { dropOnGround } from './items'
import { inventorySlots, slotsOf } from './inventory'
import { gathering } from './orders/harvest'
import { clearOrders, resetStance } from './orders/queue'
import type { World } from './world'
import { engineMessage, type Message, toMessage } from './messages'
import { isAvailable } from './races'
import { replicateEvent } from './replication'
import { availableTo } from './shared'
import { agentParamsOf } from './navigation/agentParams'

/**
 * Types of the finished buildings a player has, with what those count as
 *
 * @beta
 */
export function techOf(world: World, player: PlayerId): Set<string> {
	const tech = new Set<string>()
	for (const entity of world.index.ownedBy(player)) {
		if (!entity.alive || !entity.isBuilding || !entity.operational) continue
		tech.add(entity.def.id)
		for (const other of entity.def.provides ?? []) tech.add(other)
	}
	return tech
}

/**
 * What of a list of requirements a player does not have
 *
 * @beta
 */
export function missing(world: World, player: PlayerId, requires: string[] | undefined, tech = techOf(world, player)): string[] {
	return (requires ?? []).filter((id) => !tech.has(id))
}

/**
 * Checks requirements and tells the player what is missing. True when there is nothing in the way
 *
 * @beta
 */
export function meets(world: World, player: PlayerId, requires: string[] | undefined): boolean {
	const lacking = missing(world, player, requires)
	if (lacking.length === 0) return true
	world.message(player, engineMessage('requires', { units: lacking }))
	return false
}

/**
 * Why a player may not make something as far as what it requires goes, or nothing: the finished buildings it
 * requires, and then the `requirement` hook (see `Requirement`). For a unit or structure type, or a level of research
 *
 * @beta
 */
export function unlockRefusal(
	world: World,
	player: PlayerId,
	kind: 'unit' | 'upgrade',
	id: string,
	requires: string[] | undefined,
	level?: number
): Message | undefined {
	return refusalFor(world, player, kind, id, missing(world, player, requires), level)
}

/** `unlockRefusal`, what is missing worked out already */
function refusalFor(world: World, player: PlayerId, kind: 'unit' | 'upgrade', id: string, lacking: string[], level?: number): Message | undefined {
	const refusal = lacking.length ? engineMessage('requires', { units: lacking }) : undefined
	if (!world.hooks.has('requirement')) return refusal
	const decided = refusalOf(world.hooks.run('requirement', { player, kind, id, level, missing: lacking, cancelled: !!refusal, reason: refusal }))
	return decided ? toMessage(decided) : undefined
}

/**
 * Checks that something is the player's to make at all (`isAvailable`: their race, the `available` hook), then what it
 * requires, by `unlockRefusal`, and tells the player what stands in the way. True when nothing does
 *
 * @beta
 */
export function unlocked(
	world: World,
	player: PlayerId,
	kind: 'unit' | 'upgrade',
	id: string,
	requires: string[] | undefined,
	level?: number
): boolean {
	if (!isAvailable(world, player, kind, id)) {
		world.message(player, engineMessage('cannotDoThat'))
		return false
	}
	const refusal = unlockRefusal(world, player, kind, id, requires, level)
	if (refusal) world.message(player, refusal)
	return !refusal
}

/**
 * How `morph` goes about it where a building's upgrade does not: what a form needs (`takeForm`)
 *
 * @beta
 */
export interface MorphOptions {
	/**
	 * What it was told goes on in the new type (what it was doing starts over from where it stands), where an upgrade
	 * drops it all
	 */
	keepOrders?: boolean
	/** Its health and mana are the same parts of the most it can have in the new type, where an upgrade keeps what was lost */
	share?: boolean
	/** What it can cast in the new type, all of it, in place of what the type's abilities and what it learned make */
	abilities?: AbilityState[]
}

/**
 * Turns an entity into another type, where it stands: a building upgraded, a unit transformed (a druid into a bear, a
 * siege tank set up). Everything of the type is the new one's: stats, how it moves (and on the ground or in the air),
 * whether it fights, gathers or carries, its abilities (those of the old type it keeps are kept as they were, at their
 * levels and cooldowns), and what it makes. What it went through stays: health lost, mana, buffs, experience, items.
 * The parts of the game it had none of are given it as `spawn` gives them (`Component.onSpawn`), and the `morphed` hook
 * runs: what a pack gives it of its own for its new type (the heroes pack: a hero's level, a shop's wares). `options`
 * keep its orders and the shares of its health and mana, and say its abilities: what a hero's form takes (`takeForm`)
 *
 * @beta
 */
export function morph(world: World, entity: Entity, into: string, options: MorphOptions = {}): void {
	const def = world.registry.unit(into)
	const old = entity.def
	const from = old.id
	const hurt = entity.maxHealth - entity.health
	const health = entity.maxHealth > 0 ? entity.health / entity.maxHealth : 1
	const mana = entity.maxMana > 0 ? entity.mana / entity.maxMana : 1
	// filed again: what it turns into may sell things, or not
	world.index.remove(entity)
	entity.retype(def)
	world.index.add(entity)
	const stats = statsOf(world, entity)
	entity.maxHealth = stats.health
	if (options.share) {
		entity.health = health * stats.health
		entity.maxMana = stats.mana
		entity.mana = mana * stats.mana
	} else entity.health = Math.max(stats.health - hurt, 1)
	// a unit that makes things too: what `spawn` gives a structure only
	if ((def.trains?.length || def.researches?.length || upgradesOf(def).length) && !entity.has(productionQueue))
		entity.set(productionQueue, { queue: [], rally: null })
	if (def.kind === 'unit' && old.kind === 'unit') transform(world, entity, old, stats.moveSpeed, options)
	// what each part of the game gives one of the new type as it is made, where it has none of it yet: a hold, slots, a
	// game's own (`Component.onSpawn`); what it has already (a hold with passengers, its slots) stays as it is
	for (const part of world.registry.spawning) if (!entity.has(part)) part.onSpawn!(entity, world)
	// what a pack gives it of its own for its new type: a hero's level, a shop's wares (`heroesPack`)
	if (world.hooks.has('morphed')) world.hooks.run('morphed', { entity, from })
	world.events.emit(entityMorphed, { entity, from })
}

/** What changes of a unit that becomes another unit type, beyond its stats */
function transform(world: World, entity: Entity, old: UnitTypeDef, speed: number, options: MorphOptions): void {
	const { def } = entity
	// how it moves: on the ground or in the air, how big it is
	const m = entity.get(moving)
	const reshaped = old.flying !== def.flying || old.radius !== def.radius || old.naval !== def.naval
	if (m && (reshaped || !speed)) world.nav.removeAgent(entity.id)
	if (m && speed && reshaped) {
		world.nav.addAgent(entity.id, entity.pos, agentParamsOf(entity, speed))
		// a new agent walks through nobody: phasing is seen to again on the next tick (`BuffDef.phasing`)
		delete m.phased
	}
	if (!speed) entity.remove(moving)
	else if (m) {
		// an agent kept is told its new speed too
		if (!reshaped && m.speed !== speed) world.nav.setSpeed(entity.id, speed)
		m.speed = speed
	}
	// whether it fights, and gathers
	if (def.attacks?.length) {
		if (!entity.has(fighting))
			entity.set(fighting, { cooldown: 0, swing: 0, swingTarget: 0, autoTarget: 0, lastAttacker: 0, guard: null, passive: false })
	} else entity.remove(fighting)
	if (!def.harvester) entity.remove(gathering)
	else if (!entity.has(gathering)) entity.set(gathering, { carrying: 0, kind: null, resource: 0 })
	if (options.abilities) entity.setAbilities(options.abilities)
	else {
		// its abilities: those of the new type, the ones it had already as they were; what a hero learned stays
		const kept = new Map(entity.abilities.map((state) => [state.id, state]))
		const learned = new Set([...(old.hero?.learns ?? []), ...(old.hero?.spells ?? []), ...(def.hero?.learns ?? []), ...(def.hero?.spells ?? [])])
		entity.setAbilities([
			...(def.abilities ?? []).map((id) => kept.get(id) ?? { id, level: 1, cooldown: 0, autocast: world.registry.ability(id).autocast ?? false }),
			...entity.abilities.filter((state) => learned.has(state.id) && !(def.abilities ?? []).includes(state.id))
		])
	}
	// what it carries: the slots of the new type, what does not fit left on the ground
	if (def.inventory !== old.inventory) {
		const items = (slotsOf(entity) ?? []).filter((item) => item !== null)
		if (def.inventory)
			entity.set(
				inventorySlots,
				Array.from({ length: def.inventory }, (_, i) => items[i] ?? null)
			)
		else entity.remove(inventorySlots)
		for (const item of items.slice(def.inventory ?? 0)) dropOnGround(world, item, entity.pos)
	}
	if (options.keepOrders) {
		// what it was doing starts over from where it stands, as what it is now; what was to come after waits its turn
		resetStance(world, entity)
		const order = entity.orders[0]
		if (order) order.started = false
	}
	// what it was doing may not be for what it is now
	else clearOrders(world, entity)
}

/** What became another, to those who see it */
export const toldMorphed = replicateEvent(entityMorphed, 'morphed', ({ entity, from }, view) =>
	view.knows(entity) ? { type: 'morphed', id: entity.id, from } : undefined
)

/**
 * What the `requirement` hook decided for a player, where it is not what the requirements say: what their screen could
 * not work out for itself (`PlayerState.own.unlocks`). Nothing where the hook agrees with them all
 *
 * @beta
 */
export function decidedUnlocks(world: World, player: PlayerId): Record<string, Message | null> | undefined {
	const tech = techOf(world, player)
	let decided: Record<string, Message | null> | undefined
	const compare = (key: string, kind: 'unit' | 'upgrade', id: string, requires: string[] | undefined, level?: number) => {
		const lacking = missing(world, player, requires, tech)
		const declared = lacking.length ? 'requires' : undefined
		// (a list of its own for the hook, which may change it)
		const refusal = refusalFor(world, player, kind, id, [...lacking], level)
		if (refusal?.key !== declared || (refusal && declared && refusal.params?.units?.toString() !== lacking.toString()))
			(decided ??= {})[key] = refusal ?? null
	}
	for (const def of world.registry.units.all()) compare(def.id, 'unit', def.id, def.requires)
	for (const def of world.registry.upgrades.all()) {
		const level = world.player(player).upgrades.get(def.id) ?? 0
		if (level < (def.maxLevel ?? 1)) compare(`upgrade:${def.id}`, 'upgrade', def.id, def.requires?.[level], level + 1)
	}
	return decided
}

/**
 * What the `available` hook decided for a player, where it is not what their race says: what their screen could not
 * work out for itself (`PlayerState.own.availability`). Nothing where the hook agrees
 *
 * @beta
 */
export function decidedAvailability(world: World, player: PlayerId): Record<string, boolean> | undefined {
	const race = world.player(player).race
	let decided: Record<string, boolean> | undefined
	for (const def of world.registry.units.all()) {
		const available = isAvailable(world, player, 'unit', def.id)
		if (available !== availableTo(def, race)) (decided ??= {})[def.id] = available
	}
	for (const def of world.registry.upgrades.all()) {
		const available = isAvailable(world, player, 'upgrade', def.id)
		if (available !== availableTo(def, race)) (decided ??= {})[`upgrade:${def.id}`] = available
	}
	return decided
}
