import { applyHeroRecord, heroFromRecord, type HeroItem, type HeroRecord, heroRecord, readHeroRecord } from './carry'
import { inventoryChanged } from '#engine/engineEvents'
import type { Entity, PlayerId } from '#engine/entity'
import { heroOf, heroesOf } from '#engine/hero'
import { slotsOf } from '#engine/inventory'
import { createItem } from '#engine/items'
import { cos, sin } from '#engine/exactMath'
import type { Vec2 } from '#engine/math'
import type { Purse } from '#engine/player'
import { refreshVitals } from '#engine/stats'
import { veterancy, type VeterancyState } from '#engine/veterancy'
import type { World } from '#engine/world'

/**
 * How a mission of a campaign went, the last time it was won
 *
 * @beta
 */
export interface MissionResult {
	/** How long it took, in seconds of the game */
	seconds: number
	/** The shortest it ever took */
	best: number
	/** When it was won, in milliseconds since 1970 */
	finished: number
}

/**
 * How far a campaign has got, as plain data to keep between games: the mission it is at, the missions won and how
 * long each took, the heroes carried out of the last one won, and the game's own state of it (`data`, of the type
 * `D` the campaign says: choices made, gold saved up, the units that go on; what each mission won carries, merged in).
 * It says which format it is in, so that what was kept is read again when the format changes
 *
 * @beta
 */
export interface CampaignProgress<D extends object = Record<string, unknown>> {
	/** The version of the progress file's format, so what was kept is read again when the format changes */
	format: number
	/** The campaign it is of, by id */
	campaign: string
	/** The mission to play next */
	at: string
	/** The difficulty chosen for it (`CampaignDef.difficulties`), by name: its missions' computers play on it */
	difficulty?: string
	/** Missions won, by id */
	done: Record<string, MissionResult>
	/** The heroes carried into the next mission */
	heroes: HeroRecord[]
	/** The game's own, plain data: what the missions won carried (`MissionDef.carry`), each mission's keys over the ones before */
	data: Partial<D>
}

/**
 * The format campaign progress is written in now
 *
 * @internal
 */
export const CAMPAIGN_FORMAT = 1

/**
 * A campaign as it is before anything is played: at its first mission, with nothing carried
 *
 * @beta
 */
export function newCampaignProgress<D extends object = Record<string, unknown>>(campaign: string, first: string): CampaignProgress<D> {
	return { format: CAMPAIGN_FORMAT, campaign, at: first, done: {}, heroes: [], data: {} }
}

/**
 * Progress as it was kept, checked and brought up to date. Throws on what is wrong
 *
 * @beta
 */
export function readCampaignProgress(data: unknown): CampaignProgress {
	const kept = data as Partial<CampaignProgress> | null
	if (typeof kept !== 'object' || kept === null) throw new Error("A campaign's progress is an object")
	if (typeof kept.format !== 'number' || kept.format > CAMPAIGN_FORMAT)
		throw new Error(`Campaign progress of format ${kept.format}, which this engine does not know`)
	if (typeof kept.campaign !== 'string' || typeof kept.at !== 'string')
		throw new Error("A campaign's progress says which campaign it is and where it is at")
	const done: Record<string, MissionResult> = {}
	for (const [mission, result] of Object.entries(kept.done ?? {})) {
		const { seconds, best, finished } = (result ?? {}) as Partial<MissionResult>
		if (typeof seconds !== 'number' || !Number.isFinite(seconds)) throw new Error(`How long ${mission} took is a number`)
		done[mission] = { seconds, best: typeof best === 'number' ? best : seconds, finished: typeof finished === 'number' ? finished : 0 }
	}
	return {
		format: CAMPAIGN_FORMAT,
		campaign: kept.campaign,
		at: kept.at,
		...(typeof kept.difficulty === 'string' && { difficulty: kept.difficulty }),
		done,
		heroes: (kept.heroes ?? []).map(readHeroRecord),
		data: typeof kept.data === 'object' && kept.data !== null ? kept.data : {}
	}
}

/**
 * A mission won: how long it took, the best time kept, the heroes it ends with to carry on, the campaign at the
 * mission after it (`next`), or still at this one when it was the last, and what it carries of the game's own
 * (`data`: its keys over the ones kept, the rest kept as they were). A new progress: the one given is left as it was
 *
 * @beta
 */
export function missionWon<D extends object = Record<string, unknown>>(
	progress: CampaignProgress<D>,
	mission: string,
	seconds: number,
	heroes: HeroRecord[],
	next?: string,
	data?: Partial<D>
): CampaignProgress<D> {
	const before = progress.done[mission]
	return {
		...progress,
		at: next ?? progress.at,
		done: { ...progress.done, [mission]: { seconds, best: before ? Math.min(before.best, seconds) : seconds, finished: Date.now() } },
		heroes: structuredClone(heroes),
		data: data ? { ...progress.data, ...structuredClone(data) } : progress.data
	}
}

/**
 * A unit as plain data, to take from one mission into the next (`carryUnits`, `placeUnits`): what it is, the name the
 * rules knew it by, how much of its health it has (a share, 0 to 1), its veterancy (`veterancyPack`) and its items
 * slot by slot. Not where it is: the next mission says where they come in. Heroes are carried as heroes (`carryOut`)
 *
 * @beta
 */
export interface UnitRecord {
	/** Its unit type */
	type: string
	/** The name it was known by in the rules (`world.named`), when it had one */
	name?: string
	/** Its health, a share of the most it has: 1 for whole */
	health: number
	/** Its experience and rank, where it has earned some (`veterancyPack`) */
	veterancy?: VeterancyState
	/** Its inventory slot by slot, where it has one: null for an empty slot */
	items?: (HeroItem | null)[]
}

/**
 * A player's units as records to carry on (`UnitRecord`): those alive, not structures, not heroes (`carryOut` carries
 * those), and of them what `filter` keeps (the footmen, the three nearest the gate). In the order of their ids
 *
 * @beta
 */
export function carryUnits(world: World, player: PlayerId, filter: (unit: Entity) => boolean = () => true): UnitRecord[] {
	const units = [...world.index.ownedBy(player)]
		.filter((unit) => unit.alive && unit.isUnit && !heroOf(unit) && filter(unit))
		.sort((a, b) => a.id - b.id)
	return units.map((unit) => {
		const name = world.nameOf(unit)
		const rank = unit.get(veterancy)
		const slots = slotsOf(unit)
		return {
			type: unit.def.id,
			...(name !== undefined && { name }),
			health: unit.maxHealth > 0 ? Math.min(Math.max(unit.health / unit.maxHealth, 0), 1) : 1,
			...(rank && { veterancy: { ...rank } }),
			...(slots && {
				items: slots.map((slot) => (slot ? { item: slot.item, charges: slot.charges, ...(slot.data && { data: structuredClone(slot.data) }) } : null))
			})
		}
	})
}

/**
 * Brings carried units into a mission for a player, round a point (`spread` apart, in rings: 1.5 when left out), each
 * with its name, its share of health, its veterancy and its items. What the game no longer has, a type or an item, is
 * left out. The units made, in the order of the records
 *
 * @beta
 */
export function placeUnits(world: World, player: PlayerId, records: readonly UnitRecord[], at: Vec2, spread = 1.5): Entity[] {
	const made: Entity[] = []
	const kept = records.filter((record) => world.registry.units.has(record.type))
	kept.forEach((record, i) => {
		const point = ringPoint(at, i, spread)
		const unit = world.spawn(record.type, player, point, record.name !== undefined ? { name: record.name } : {})
		if (record.veterancy) {
			unit.set(veterancy, { ...record.veterancy })
			refreshVitals(world, unit)
		}
		const slots = slotsOf(unit)
		if (slots && record.items) {
			slots.fill(null)
			record.items.forEach((carried, slot) => {
				if (!carried || slot >= slots.length || !world.registry.items.has(carried.item)) return
				const instance = createItem(world, carried.item, carried.charges)
				if (carried.data) instance.data = structuredClone(carried.data)
				slots[slot] = instance
			})
			world.events.emit(inventoryChanged, { entity: unit })
		}
		unit.health = Math.max(1, Math.round(unit.maxHealth * Math.min(Math.max(record.health, 0), 1)))
		made.push(unit)
	})
	return made
}

/** The `index`-th place round a point: the point first, then rings of six, twelve, … `spread` apart */
function ringPoint(at: Vec2, index: number, spread: number): Vec2 {
	if (index === 0) return { x: at.x, z: at.z }
	let ring = 1
	let first = 1
	while (index >= first + ring * 6) {
		first += ring * 6
		ring++
	}
	const angle = ((index - first) / (ring * 6)) * Math.PI * 2
	return { x: at.x + sin(angle) * ring * spread, z: at.z + cos(angle) * ring * spread }
}

/**
 * What a player has researched, to carry on (`giveResearch`): each upgrade's level, by its id
 *
 * @beta
 */
export function carryResearch(world: World, player: PlayerId): Record<string, number> {
	return Object.fromEntries([...world.player(player).upgrades].filter(([, level]) => level > 0))
}

/**
 * Gives a player research carried in (`carryResearch`): each upgrade up to its level, never down, no further than it
 * goes, and what it does besides stats (`UpgradeDef.apply`) to the units the player has, as research finishing does.
 * What the game no longer has is left out
 *
 * @beta
 */
export function giveResearch(world: World, player: PlayerId, research: Readonly<Record<string, number>>): void {
	const who = world.player(player)
	for (const [upgrade, carried] of Object.entries(research)) {
		if (!world.registry.upgrades.has(upgrade)) continue
		const def = world.registry.upgrade(upgrade)
		const to = Math.min(Math.max(Math.floor(carried), 0), def.maxLevel ?? 1)
		for (let level = (who.upgrades.get(upgrade) ?? 0) + 1; level <= to; level++) {
			who.setUpgrade(upgrade, level)
			if (def.apply) for (const entity of [...world.index.ownedBy(player)]) if (entity.alive) def.apply(world, entity, level)
		}
		who.researching.delete(upgrade)
	}
}

/**
 * What a player has of each resource, to carry on (`giveResources`): a copy, all of it, or of the kinds named
 *
 * @beta
 */
export function carryResources(world: World, player: PlayerId, kinds?: readonly string[]): Purse {
	const resources = world.player(player).resources
	return Object.fromEntries(Object.entries(resources).filter(([kind]) => !kinds || kinds.includes(kind)))
}

/**
 * Gives a player resources carried in (`carryResources`), on top of what the mission starts it with. What the game no
 * longer has is left out
 *
 * @beta
 */
export function giveResources(world: World, player: PlayerId, resources: Readonly<Purse>): void {
	const purse = world.player(player).resources
	const known = new Set(world.registry.resources.map((resource) => resource.id))
	for (const [kind, amount] of Object.entries(resources)) if (known.has(kind) && Number.isFinite(amount)) purse[kind] = (purse[kind] ?? 0) + amount
}

/**
 * The heroes of a player as records to carry on (see `heroRecord`): fallen ones too, as a campaign brings them back
 *
 * @beta
 */
export function carryOut(world: World, player: PlayerId): HeroRecord[] {
	return heroesOf(world, player).map((hero) => heroRecord(world, hero))
}

/**
 * Brings carried heroes into a mission for a player. Each takes the place of the hero the map has for it: the one of
 * that player under the same name, else one of that player of the same type; a hero the map has none for is made at
 * `at`. The heroes, in the order of the records
 *
 * @beta
 */
export function carryIn(world: World, heroes: readonly HeroRecord[], player: PlayerId, at: Vec2): Entity[] {
	const taken = new Set<Entity>()
	return heroes.map((record) => {
		const named = record.name !== undefined ? world.named(record.name) : undefined
		const placed =
			named && named.owner === player && heroOf(named) && !taken.has(named)
				? named
				: heroesOf(world, player).find((hero) => hero.def.id === record.type && !taken.has(hero))
		const hero = placed ?? heroFromRecord(world, record, player, at)
		if (placed) applyHeroRecord(world, placed, record)
		taken.add(hero)
		return hero
	})
}
