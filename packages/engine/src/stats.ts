import { inventorySlots, slotsOf } from './inventory'
import { at, baseStats, type DamageType, type ScaledStatChange, type StatChange, type StatKey, type Stats } from './defs'
import type { Entity } from './entity'
import { clamp } from './math'
import type { Registry } from './registry'
import type { World } from './world'

/** Adds up everything that changes the stats of one unit */
class Sum {
	readonly flat: Stats
	/** Parts by stat, for the stats something changes by a part */
	readonly percent: Record<string, number> = {}
	/** Slows are kept apart from what makes faster: resistance only weakens the former */
	slow = 0

	constructor(base: Readonly<Stats>) {
		this.flat = { ...base }
	}

	add(change: StatChange, times = 1): void {
		for (const key in change.stats) this.flat[key as StatKey] += change.stats[key as StatKey]! * times
		for (const key in change.percent) this.part(key as StatKey, change.percent[key as StatKey]! * times)
	}

	addScaled(change: ScaledStatChange, level: number, times = 1): void {
		for (const key in change.stats) this.flat[key as StatKey] += at(change.stats[key as StatKey], level) * times
		for (const key in change.percent) this.part(key as StatKey, at(change.percent[key as StatKey], level) * times)
	}

	get(key: StatKey): number {
		return (this.flat[key] ?? 0) * Math.max(1 + (this.percent[key] ?? 0), 0)
	}

	private part(key: StatKey, value: number): void {
		if (key === 'moveSpeed' && value < 0) this.slow += value
		else this.percent[key] = (this.percent[key] ?? 0) + value
	}

	/** The stats, kept within what the rules of the game allow, and its own stats within their bounds */
	result(game: Registry): Stats {
		const { flat, percent } = this
		const stats = flat
		for (const key in percent) {
			const part = percent[key]
			if (part !== 0) stats[key] *= Math.max(1 + part, 0)
		}
		game.settings.combat.clampStats(stats, game.settings)
		const slowed = this.slow === 0 ? 1 : Math.max(1 + game.settings.combat.slowTaken(stats, this.slow), 0)
		stats.moveSpeed = Math.max(stats.moveSpeed * slowed, 0)
		for (const { id, min, max } of game.stats) stats[id] = clamp(stats[id], min ?? -Infinity, max ?? Infinity)
		stats.health = Math.max(Math.round(stats.health), 1)
		stats.mana = Math.max(Math.round(stats.mana), 0)
		return stats
	}
}

/**
 * What adds up a unit's stats in the sum: what a stat source is handed (`StatField.add`)
 *
 * @beta
 */
export interface StatSum {
	/** Adds a change to the stats, `times` over (1 when left out) */
	add(change: StatChange, times?: number): void
	/** What a stat comes to so far: all that was added to it, by the parts it was made bigger or smaller by */
	get(stat: StatKey): number
}

/**
 * A part of the stats a pack adds (`GamePack.stats`): a hero's growth by its level, in the heroes pack. `stamp` is a
 * number that changes whenever what it adds does, and is 0 when it adds nothing: the stats are added up again when it
 * changes, however it changed (a game that sets a hero's level itself says nothing, and need not)
 *
 * @beta
 */
export interface StatField {
	/** The stat field's id, unique among the stat fields of a game */
	readonly id: string
	/** A number that changes whenever what this field adds to the entity's stats changes, and is 0 when it adds nothing */
	stamp(entity: Entity): number
	/** Adds this field's part to the entity's stat sum */
	add(world: World, entity: Entity, sum: StatSum): void
}

/** Whether anything changes the stats a unit started with */
function changed(world: World, entity: Entity): boolean {
	if (entity.buffs.length > 0 || entity.has(inventorySlots) || world.hooks.has('stats')) return true
	for (const source of world.registry.statFields) if (source.stamp(entity) !== 0) return true
	return world.player(entity.owner).upgrades.size > 0
}

/** Adds up the stats of an entity from scratch. Use `statsOf`, which only does this when something changed */
function computeStats(world: World, entity: Entity, night: boolean): Readonly<Stats> {
	const base = baseStats(entity.def, world.registry, night)
	if (!changed(world, entity)) return base

	const sum = new Sum(base)
	for (const [id, level] of world.player(entity.owner).upgrades) {
		for (const effect of world.registry.upgrade(id).effects) {
			if (!effect.units || (typeof effect.units === 'function' ? effect.units(entity.def) : effect.units.includes(entity.def.id)))
				sum.add(effect, level)
		}
	}
	// what the packs add: a hero's growth by its level
	for (const source of world.registry.statFields) source.add(world, entity, sum)
	const slots = slotsOf(entity)
	if (slots) {
		for (const instance of slots) {
			const bonus = instance && world.registry.item(instance.item).bonus
			if (bonus) sum.add(bonus)
		}
	}
	for (const instance of entity.buffs) {
		const def = world.registry.buff(instance.id)
		sum.addScaled(def, instance.level, def.perStack ? (instance.stacks ?? 1) : 1)
		const own = def.change?.(world, entity, instance)
		if (own) sum.add(own)
	}
	// and whatever the game adds in code: "+2 armor for each ally near"
	if (world.hooks.has('stats')) world.hooks.run('stats', { entity, base, add: (change, times) => sum.add(change, times) })
	const stats = sum.result(world.registry)
	// a unit whose health counts hits keeps that many, whatever adds health
	if (entity.def.uses) stats.health = entity.def.uses
	return stats
}

/**
 * Says the stats of an entity, or of every entity when none is said, are to be added up again the next time they are
 * asked for: what a `stats` hook or a buff's `change` reads changed (an ally came near, a flag of the game's). What
 * the engine knows about (buffs, items, levels, research, the time of day) it notices by itself
 *
 * @beta
 */
export function invalidateStats(world: World, entity?: Entity): void {
	if (entity) entity.statsCache = null
	else world.statsVersion++
}

/**
 * The stats of an entity the last time they were worked out, and everything they were worked out from.
 *
 * Stats are asked for all the time: on every hit (for both sides), every target search, every fog update.
 * Adding them up means going through the owner's research, what the unit carries and every buff on it,
 * and allocates. Checking whether any of that changed is a handful of comparisons and allocates nothing,
 * so `statsOf` does that first and only adds up again when something did.
 *
 * The inputs are compared, rather than the cache being thrown away wherever they change, so that nothing
 * can change a buff or an item and forget to say so: game modules and mods change them directly.
 *
 * Not game state: it can be dropped at any time (and is never saved or sent), it is rebuilt on the next ask.
 */
export interface StatsCache {
	stats: Readonly<Stats>
	/** `changedStats` of `stats`, once someone asked. The same object for as long as the stats stay the same */
	changed?: Partial<Stats>
	changedFor?: Readonly<Stats>

	def: Entity['def']
	night: boolean
	owner: number
	/** What each of the packs' stat sources stamped it with (`StatField.stamp`), in their order */
	stamps: number[]
	upgradesVersion: number
	/** `World.statsVersion` when it was worked out: `invalidateStats` for every entity moves it on */
	statsVersion: number
	/** Ids of what it carries, in slot order, empty slots left out */
	items: string[]
	/** Id, level and stacks of every buff, in order */
	buffIds: string[]
	buffLevels: number[]
	buffStacks: number[]
}

/** Whether the packs' stat sources stamp the entity as they did when its stats were worked out */
function sameStamps(stamps: number[], world: World, entity: Entity): boolean {
	const sources = world.registry.statFields
	for (let i = 0; i < sources.length; i++) if (sources[i].stamp(entity) !== stamps[i]) return false
	return true
}

/** Whether the stats in the cache were worked out from what the entity is right now */
function stillHolds(cache: StatsCache, world: World, entity: Entity, night: boolean): boolean {
	if (
		cache.def !== entity.def ||
		cache.night !== night ||
		cache.owner !== entity.owner ||
		!sameStamps(cache.stamps, world, entity) ||
		cache.upgradesVersion !== world.player(entity.owner).upgradesVersion ||
		cache.statsVersion !== world.statsVersion
	) {
		return false
	}
	const { buffs } = entity
	if (buffs.length !== cache.buffIds.length) return false
	for (let i = 0; i < buffs.length; i++) {
		const buff = buffs[i]
		if (buff.id !== cache.buffIds[i] || buff.level !== cache.buffLevels[i] || (buff.stacks ?? 0) !== cache.buffStacks[i]) return false
	}
	// asked of every unit many times a tick: what carries nothing makes no empty list to go through
	const slots = slotsOf(entity)
	if (!slots) return cache.items.length === 0
	let carried = 0
	for (let i = 0; i < slots.length; i++) {
		const item = slots[i]
		if (!item) continue
		if (item.item !== cache.items[carried]) return false
		carried++
	}
	return carried === cache.items.length
}

function buildCache(world: World, entity: Entity, night: boolean): StatsCache {
	const items: string[] = []
	const slots = slotsOf(entity)
	if (slots) for (const item of slots) if (item) items.push(item.item)
	return {
		stats: computeStats(world, entity, night),
		def: entity.def,
		night,
		owner: entity.owner,
		stamps: world.registry.statFields.map((source) => source.stamp(entity)),
		upgradesVersion: world.player(entity.owner).upgradesVersion,
		statsVersion: world.statsVersion,
		items,
		buffIds: entity.buffs.map((buff) => buff.id),
		buffLevels: entity.buffs.map((buff) => buff.level),
		buffStacks: entity.buffs.map((buff) => buff.stacks ?? 0)
	}
}

/**
 * The stats of an entity as they are right now: what its type starts with at this time of day, and on top of that
 * its levels, the research of its owner, what it carries and the buffs on it.
 *
 * The result is shared and must not be changed. It stays the same object for as long as the stats stay the same.
 *
 * @public
 */
export function statsOf(world: World, entity: Entity): Readonly<Stats> {
	const night = world.night
	const cache = entity.statsCache
	if (cache && stillHolds(cache, world, entity, night)) {
		if (world.checks.stats) checkCache(world, entity, night, cache.stats)
		return cache.stats
	}
	entity.statsCache = buildCache(world, entity, night)
	return entity.statsCache.stats
}

function checkCache(world: World, entity: Entity, night: boolean, cached: Readonly<Stats>): void {
	const fresh = computeStats(world, entity, night)
	for (const key in fresh) {
		const k = key as StatKey
		if (fresh[k] !== cached[k]) {
			throw new Error(`Stale stats cache: ${entity.def.id}#${entity.id} has ${key} ${cached[k]}, should be ${fresh[k]}`)
		}
	}
}

/**
 * The stats that are not what the type of the entity starts with by day, or undefined when all of them are
 *
 * @internal
 */
export function changedStats(world: World, entity: Entity): Partial<Stats> | undefined {
	const base = baseStats(entity.def, world.registry)
	const stats = statsOf(world, entity)
	if (stats === base) return undefined
	// the same stats give the same answer, as the same object: whoever keeps it (the client does) can tell nothing changed
	const cache = entity.statsCache!
	if (cache.changedFor === stats) return cache.changed
	let result: Partial<Stats> | undefined
	for (const key in stats) {
		if (stats[key as StatKey] !== base[key as StatKey]) (result ??= {})[key as StatKey] = stats[key as StatKey]
	}
	cache.changed = result
	cache.changedFor = stats
	return result
}

/**
 * Brings the most health and mana an entity can have in line with its stats.
 * What is gained is added to what it has, what is lost is only taken when it has more than it can hold.
 *
 * @beta
 */
export function refreshVitals(world: World, entity: Entity): void {
	const stats = statsOf(world, entity)
	if (stats.health !== entity.maxHealth) {
		entity.health = Math.min(entity.health + Math.max(stats.health - entity.maxHealth, 0), stats.health)
		entity.maxHealth = stats.health
	}
	if (stats.mana !== entity.maxMana) {
		entity.mana = Math.min(entity.mana + Math.max(stats.mana - entity.maxMana, 0), stats.mana)
		entity.maxMana = stats.mana
	}
}

/**
 * What is left of damage once the armor or the magic resist of the target had its say, as a part of it: 100 of it
 * halve what arrives, and below 0 it adds. The engine's formula: the game's is `world.settings.combat.mitigation`, which
 * is this unless the game says (penetration: `mobaStatsPack`)
 *
 * @beta
 */
export function mitigation(type: DamageType, target: Readonly<Stats>): number {
	if (type === 'true') return 1
	return resisted(type === 'physical' ? target.armor : target.magicResist)
}

/**
 * The stat that makes damage of a type more or less for whoever takes it, on top of `incomingDamage`:
 * `incomingMagicDamage` for magic. Flat names, not `incomingDamage.magic`: a stat is one number by its id, and the
 * data's paths (`stats.incomingMagicDamage`) read a dot as a step into an object
 *
 * @beta
 */
export const INCOMING_DAMAGE: Readonly<Record<DamageType, 'incomingPhysicalDamage' | 'incomingMagicDamage' | 'incomingTrueDamage'>> = Object.freeze({
	physical: 'incomingPhysicalDamage',
	magic: 'incomingMagicDamage',
	true: 'incomingTrueDamage'
})

/**
 * What damage is multiplied by for who deals it and who takes it, once armor or magic resist had their say and before
 * shields: the source's `outgoingDamage`, and the target's `incomingDamage` with the part of the damage's own type
 * (`incomingMagicDamage`), each side's parts added up and never below none, so that nothing turns damage into healing.
 * The engine's formula: the game's is `world.settings.combat.damageScale`
 *
 * @beta
 */
export function damageScale(type: DamageType, target: Readonly<Stats>, source?: Readonly<Stats>): number {
	const taken = Math.max(1 + (target.incomingDamage ?? 0) + (target[INCOMING_DAMAGE[type]] ?? 0), 0)
	const dealt = source ? Math.max(1 + (source.outgoingDamage ?? 0), 0) : 1
	return taken * dealt
}

/**
 * What healing is multiplied by for who gets it: its `incomingHealing` (-0.4: an anti-heal), never below none, so that
 * nothing turns healing into harm. The engine's formula: the game's is `world.settings.combat.healingScale`
 *
 * @beta
 */
export function healingScale(target: Readonly<Stats>): number {
	return Math.max(1 + (target.incomingHealing ?? 0), 0)
}

/**
 * What is left of damage against a resistance: 100 of it halve what arrives, below 0 it adds
 *
 * @internal
 */
export const resisted = (resist: number): number => (resist >= 0 ? 100 / (100 + resist) : 2 - 100 / (100 - resist))

/**
 * How long an attack of the entity takes: from the start of the swing to the hit (the windup), from one swing to the
 * next, and how long it is held after the hit (`AttackDef.recovery`). Of its first attack, or the one at that place
 * (`UnitTypeDef.attacks`), by the speed stat it reads (`AttackDef.stats`)
 *
 * @beta
 */
export function attackTiming(world: World, entity: Entity, weapon = 0): { swing: number; period: number; recovery: number } {
	const attack = entity.def.attacks?.[weapon]
	const speed = attack?.stats?.speed ?? 'attackSpeed'
	const base = baseStats(entity.def, world.registry)[speed] ?? 0
	return (
		swingTiming(attack?.damagePoint ?? 0, base, statsOf(world, entity)[speed] ?? 0, attack?.recovery) ?? { swing: 0, period: Infinity, recovery: 0 }
	)
}

/**
 * Seconds an ability of the entity takes to be ready again
 *
 * @beta
 */
export function cooldownOf(world: World, entity: Entity, seconds: number): number {
	return world.settings.combat.cooldown(seconds, statsOf(world, entity))
}

/**
 * How long an attack takes, from the start of the swing to the hit (the windup), from one swing to the next, and how
 * long the unit is held after the hit (`AttackDef.recovery`, 0 when left out), for a unit whose type attacks `base`
 * times a second and that now attacks `speed` times. Undefined for what does not attack
 *
 * @beta
 */
export function swingTiming(
	damagePoint: number,
	base: number,
	speed: number,
	recovery = 0
): { swing: number; period: number; recovery: number } | undefined {
	if (!speed || !base) return undefined
	const period = 1 / speed
	// the swing gets faster with the attack, and so does the recovery, which ends at the next swing at the latest
	const swing = Math.min((damagePoint * base) / speed, period)
	return { swing, period, recovery: recovery > 0 ? Math.min((recovery * base) / speed, period - swing) : 0 }
}
