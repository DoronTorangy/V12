import { inventoryChanged } from '#engine/engineEvents'
import type { Entity, PlayerId } from '#engine/entity'
import { createItem } from '#engine/items'
import { slotsOf } from '#engine/inventory'
import { heroOf, maxLevelOf } from '#engine/hero'
import { refreshVitals } from '#engine/stats'
import { readyAgain } from '#engine/abilities/charges'
import type { Vec2 } from '#engine/math'
import type { SpawnOptions, World } from '#engine/world'

/**
 * An item a hero carries, as it is carried over: what it is, its uses left, the game's own state of it
 *
 * @beta
 */
export interface HeroItem {
	/** The id of the item type carried */
	item: string
	/** Uses left of the item */
	charges: number
	/** The game's own state of the item, carried over as plain data */
	data?: Record<string, unknown>
}

/**
 * A hero as plain data, to take from one world into another: a campaign's hero going on to the next mission with all
 * it has earned. Its level and experience, the points it has not spent, the abilities it learned and how far, and its
 * items slot by slot. Not where it is or how hurt: the next mission puts it where it starts, whole
 *
 * @beta
 */
export interface HeroRecord {
	/** Its unit type */
	type: string
	/** The name it was known by in the rules (`world.named`), when it had one */
	name?: string
	/** The hero's level */
	level: number
	/** The hero's experience points */
	xp: number
	/** Skill points the hero has earned and not yet spent */
	points: number
	/** Learned abilities and their level. Ones not learned are left out */
	abilities: Record<string, number>
	/** Its inventory slot by slot: null for an empty slot */
	items: (HeroItem | null)[]
}

/**
 * A hero of a world as a record, to carry into another (see `applyHeroRecord`). Throws for what is no hero
 *
 * @beta
 */
export function heroRecord(world: World, hero: Entity): HeroRecord {
	const state = heroOf(hero)
	if (!state) throw new Error(`${hero.def.id} is no hero to carry over`)
	const name = world.nameOf(hero)
	return {
		type: hero.def.id,
		...(name !== undefined && { name }),
		level: state.level,
		xp: state.xp,
		points: state.points,
		abilities: Object.fromEntries(hero.abilities.filter((ability) => ability.level > 0).map((ability) => [ability.id, ability.level])),
		items: (slotsOf(hero) ?? []).map((slot) =>
			slot ? { item: slot.item, charges: slot.charges, ...(slot.data && { data: structuredClone(slot.data) }) } : null
		)
	}
}

/**
 * Makes a hero of a world what a record says it was: its level, experience and points, its abilities as far as they
 * were learned, and its items in their slots. In place of what it had. What the game no longer has, an ability or an
 * item, is left out. Whole: health and mana full, nothing cooling down
 *
 * @beta
 */
export function applyHeroRecord(world: World, hero: Entity, record: HeroRecord): void {
	const state = heroOf(hero)
	if (!state) throw new Error(`${hero.def.id} is no hero to carry a hero into`)
	state.level = Math.max(1, Math.min(Math.floor(record.level), maxLevelOf(world, hero)))
	state.xp = Math.max(record.xp, world.settings.heroes.xpForLevel(state.level))
	state.points = Math.max(Math.floor(record.points), 0)
	for (const ability of hero.abilities) {
		const level = record.abilities[ability.id] ?? 0
		const max = world.registry.abilities.has(ability.id) ? (world.registry.ability(ability.id).maxLevel ?? 3) : 0
		ability.level = Math.min(level, max)
		readyAgain(ability)
		ability.autocast = ability.level > 0 && (world.registry.ability(ability.id).autocast ?? false)
	}
	const slots = slotsOf(hero)
	if (slots) {
		slots.fill(null)
		record.items.forEach((carried, slot) => {
			if (!carried || slot >= slots.length || !world.registry.items.has(carried.item)) return
			const instance = createItem(world, carried.item, carried.charges)
			if (carried.data) instance.data = structuredClone(carried.data)
			slots[slot] = instance
		})
		world.events.emit(inventoryChanged, { entity: hero })
	}
	refreshVitals(world, hero)
	hero.health = hero.maxHealth
	hero.mana = hero.maxMana
}

/**
 * A hero made from a record (see `heroRecord`) for a player at a point, under the name it had unless told another
 *
 * @beta
 */
export function heroFromRecord(world: World, record: HeroRecord, owner: PlayerId, at: Vec2, options: SpawnOptions = {}): Entity {
	const name = options.name ?? record.name
	const hero = world.spawn(record.type, owner, at, { ...options, ...(name !== undefined && { name }) })
	applyHeroRecord(world, hero, record)
	return hero
}

/**
 * A record read back from what was kept (a campaign's progress, a file), checked. Throws on what is wrong
 *
 * @beta
 */
export function readHeroRecord(data: unknown): HeroRecord {
	const record = data as Partial<HeroRecord> | null
	if (typeof record !== 'object' || record === null) throw new Error('A hero record is an object')
	if (typeof record.type !== 'string' || !record.type) throw new Error('A hero record says what type of unit it is')
	const number = (value: unknown, what: string) => {
		if (typeof value !== 'number' || !Number.isFinite(value)) throw new Error(`A hero record's ${what} is a number`)
		return value
	}
	const abilities = record.abilities ?? {}
	if (typeof abilities !== 'object' || Array.isArray(abilities)) throw new Error("A hero record's abilities are levels by id")
	return {
		type: record.type,
		...(typeof record.name === 'string' && { name: record.name }),
		level: number(record.level, 'level'),
		xp: number(record.xp ?? 0, 'experience'),
		points: number(record.points ?? 0, 'points'),
		abilities: Object.fromEntries(Object.entries(abilities).map(([id, level]) => [id, number(level, `level of ${id}`)])),
		items: (Array.isArray(record.items) ? record.items : []).map((slot) =>
			slot && typeof slot === 'object' && typeof (slot as HeroItem).item === 'string'
				? {
						item: (slot as HeroItem).item,
						charges: number((slot as HeroItem).charges ?? 0, 'charges'),
						...((slot as HeroItem).data && { data: (slot as HeroItem).data })
					}
				: null
		)
	}
}
