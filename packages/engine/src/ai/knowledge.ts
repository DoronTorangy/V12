import type { ResourceId } from '#engine/defs'
import type { AiArea } from './area'
import type { PlayerId } from '#engine/entity'
import { distSq, type Vec2 } from '#engine/math'
import type { CampInfo, EntityState, FogState, MineInfo } from '#engine/session/protocol'
import type { AiView } from './view'
import { heroOfState } from '#engine/hero'
import { BASE_REACH, CELL } from './reach'

/*
 * Knowledge: what a computer player remembers, with when (AI plan, A3). The view (`view.ts`) is one think's picture
 * and is thrown away with it; a person playing remembers more than what is on the screen: "their army was at the river
 * twenty seconds ago", "they have a second hall by the far mine", "they have flyers now", "I lost three peasants at the
 * east mine". This file is that memory. It is updated once a think, after the view is made, from the view and the
 * view of the think before (which says what the dead were), and it is plain data, kept in the brain's memory, so a
 * save keeps it and a load gives it back.
 *
 * What it keeps, and from what:
 * - the enemy's **structures**: the engine remembers them already for the team (`teamMemory`: a building seen and out
 *   of sight is still in the snapshot, `visible: false`, until someone sees its spot empty). Knowledge adds when each
 *   was first and last seen, and keeps one that is gone a while, so that a base that "looks gone" can be told from one
 *   never seen. Bases are the structures clustered, as the view clusters one's own;
 * - the enemy's **army**: a unit out of sight is not in the snapshot at all, so where an army was is only ever a memory.
 *   Each think the enemy fighters in sight are grouped by nearness into sightings (where, when, how many, of what); a
 *   newer sighting near an older one replaces it (the army moved), and a sighting is dropped when its place is in
 *   sight again with no one there, so the army is never chased where it no longer is;
 * - their **workers** and **heroes** as last seen, the unit **types** seen (with the most seen at once) and the **tech**
 *   that implies (a knight means what knights require);
 * - the **map**: when each coarse cell was last in sight (`lastLooked`), from the seat's fog;
 * - one's **own** losses (what died, where, to what), the attacks sent, and what was gathered over time (`income`);
 * - what was **heard**: pings, damage to one's own and allies' units, deaths seen.
 *
 * Everything is bounded (at most so many of each kind, the oldest dropped) and ages (`KnowledgeOptions`,
 * `forget`). Nothing here takes the world: it reads the view, cut to the seat's fog, and the seat's fog itself.
 */

/**
 * How a brain's knowledge remembers (`BrainDef.knowledge`): how long, how much, what counts as the army. Every field
 * has its default; numbers are seconds where they say so
 *
 * @beta
 */
export interface KnowledgeOptions {
	/** Seconds a sighting of the enemy's army, or of a worker, is kept: 180 */
	armyFor?: number
	/** Seconds a structure seen gone is still remembered as gone, and an event, a loss or an attack sent is kept: 300 */
	keepFor?: number
	/** How near two groups of enemy fighters are to be one sighting, and a newer sighting to replace an older: 16 */
	mergeRadius?: number
	/** Seconds between samples of what was gathered, for `own.income`: 5 */
	historyEvery?: number
	/** At most so many of each: sightings 12, workers 40, heroes 16, structures 400, losses 64, events 48, attacks 20, samples 36 */
	limits?: Partial<Record<'sightings' | 'workers' | 'heroes' | 'structures' | 'lost' | 'events' | 'attacks' | 'history', number>>
	/** What of the enemy's units in sight counts as their army: their soldiers and heroes (`UnitSet.fighters`) when left out */
	army?: (entity: EntityState, view: AiView) => boolean
}

/**
 * An enemy structure as remembered: where, what, whose, and when it was first and last in sight (ticks). `gone` is the
 * tick it was known to be gone: seen destroyed, or its spot seen empty
 *
 * @beta
 */
export interface StructureSeen {
	/** The entity id of the structure */
	id: number
	/** The unit type id of the structure */
	type: string
	/** The player the structure belonged to when seen */
	owner: PlayerId
	/** Where the structure stands, in cells */
	at: Vec2
	/** The tick it was first in sight */
	first: number
	/** The tick it was last in sight */
	last: number
	/** The tick it was known to be gone; nothing while it stands as far as known */
	gone?: number
}

/**
 * A group of the enemy's fighters, seen together (`enemy.armySeen`): where its middle was, the tick, how many, of
 * what types, with how much health and strength, whose (the owner of most of them)
 *
 * @beta
 */
export interface ArmySighting {
	/** Where the middle of the group was, in cells */
	at: Vec2
	/** The tick the group was seen at */
	tick: number
	/** The player the most of the group belong to */
	owner: PlayerId
	/** How many fighters the group has */
	count: number
	/** Their health together, as seen */
	health: number
	/** Their strength together, as seen (`Strength.of`, with the health each had left) */
	strength: number
	/** How many of each unit type are in the group, by type id */
	types: Record<string, number>
	/** How many heroes are among them */
	heroes: number
}

/**
 * An enemy unit as last seen (`enemy.workersSeen`, `enemy.heroesSeen`): `level` for a hero, `died` the tick it was
 * seen to die (a hero may come back)
 *
 * @beta
 */
export interface UnitSeen {
	/** The entity id of the unit */
	id: number
	/** The unit type id of the unit */
	type: string
	/** The player the unit belongs to */
	owner: PlayerId
	/** Where it was last seen, in cells */
	at: Vec2
	/** The tick it was last seen at */
	tick: number
	/** The hero's level as last seen; none for a unit that is not a hero */
	level?: number
	/** The tick it was seen to die; nothing while it is not known dead */
	died?: number
}

/**
 * A unit type of the enemy's as seen (`enemy.typesSeen`): first and last tick, and the most seen at once
 *
 * @beta
 */
export interface TypeSeen {
	/** The tick the type was first seen */
	first: number
	/** The tick the type was last seen */
	last: number
	/** The most units of the type seen at once */
	most: number
}

/**
 * An enemy's base, as its structures remembered cluster (`enemy.bases`): around what takes deposits (a hall), or
 * around any structure where none does. `gone` when every structure of it is known gone; `expansion` for every base of
 * an owner but the first seen of theirs
 *
 * @beta
 */
export interface EnemyBase {
	/** The player the base belongs to */
	owner: PlayerId
	/** Where the base is, in cells: its middle */
	at: Vec2
	/** When the first of it was seen */
	first: number
	/** When any of it was last in sight */
	last: number
	/** The structures of it as remembered, gone ones included */
	structures: StructureSeen[]
	/** Whether it is around what takes deposits: a hall, not a lone tower */
	hall: boolean
	/** Whether every structure of it is known gone */
	gone: boolean
	/** Whether it is a further base of the owner, not the first seen of theirs */
	expansion: boolean
}

/**
 * Something of one's own that died (`own.lost`): what, where, when, to what type of killer where it was seen
 *
 * @beta
 */
export interface Loss {
	/** The entity id of what died */
	id: number
	/** The unit type id of what died */
	type: string
	/** Where it died, in cells */
	at: Vec2
	/** The tick it died at */
	tick: number
	/** The unit type id of its killer, when it was seen */
	by?: string
}

/**
 * An attack a module sent (`own.attackSent`): when, where to, with how many
 *
 * @beta
 */
export interface AttackSent {
	/** The tick the attack was sent at */
	tick: number
	/** Where the attack was sent, in cells */
	at: Vec2
	/** How many units it was sent with */
	count: number
}

/**
 * A ping heard (`events.pings`): who marked where, of what kind
 *
 * @beta
 */
export interface PingHeard {
	/** The tick the ping was heard at */
	tick: number
	/** The player who pinged */
	player: PlayerId
	/** Where the ping marked, in cells */
	at: Vec2
	/** The kind of ping, its id */
	kind: string
}

/**
 * Damage seen done to one's own or an ally's entity in a think (`events.damage`): added up over the think, one line
 * an entity
 *
 * @beta
 */
export interface DamageSeen {
	/** The tick the damage was seen in */
	tick: number
	/** The entity id of what was damaged */
	id: number
	/** The unit type id of what was damaged */
	type: string
	/** The player whose entity it is */
	owner: PlayerId
	/** Where it stood, in cells */
	at: Vec2
	/** The damage done to it over the think */
	amount: number
	/** The unit type id of what did it, when it was seen */
	by?: string
}

/**
 * A death seen (`events.deaths`): of anyone known to the seat in the think before
 *
 * @beta
 */
export interface DeathSeen {
	/** The tick the death was seen in */
	tick: number
	/** The entity id of what died */
	id: number
	/** The unit type id of what died */
	type: string
	/** The player whose it was */
	owner: PlayerId
	/** Where it died, in cells */
	at: Vec2
	/** The unit type id of what killed it, when it was seen */
	by?: string
}

/**
 * What a brain's knowledge is, as plain data: what a save keeps (`Brain.save`, under `knowledge`), what a game's module
 * may read or add to through `Knowledge`
 *
 * @beta
 */
export interface KnowledgeMemory {
	/** The version of the memory's format: 1 so far */
	v: 1
	/** The tick it was last brought up to date */
	tick: number
	/** The enemy structures remembered */
	structures: StructureSeen[]
	/** Newest first */
	army: ArmySighting[]
	/** The enemy workers last seen */
	workers: UnitSeen[]
	/** The enemy heroes last seen */
	heroes: UnitSeen[]
	/** The enemy unit types seen, by type id */
	types: Record<string, TypeSeen>
	/** The tick each cell of the map was last in sight, row by row (-1: never); `cols` cells a row */
	looked: { cols: number; rows: number; ticks: number[] }
	/** The own things that died, newest first */
	lost: Loss[]
	/** The attacks a module sent */
	attacks: AttackSent[]
	/** What was gathered of each resource since the game began, as far as rises in what the player has tell */
	gathered: Record<ResourceId, number>
	/** What the player had at the last update, to see the next rise against */
	had?: Record<ResourceId, number>
	/** Samples of `gathered`, oldest first */
	history: { tick: number; gathered: Record<ResourceId, number> }[]
	/** The pings heard */
	pings: PingHeard[]
	/** The damage seen in the last thinks */
	damage: DamageSeen[]
	/** The deaths seen in the last thinks */
	deaths: DeathSeen[]
}

const LIMITS = { sightings: 12, workers: 40, heroes: 16, structures: 400, lost: 64, events: 48, attacks: 20, history: 36 }

const empty = (): KnowledgeMemory => ({
	v: 1,
	tick: 0,
	structures: [],
	army: [],
	workers: [],
	heroes: [],
	types: {},
	looked: { cols: 0, rows: 0, ticks: [] },
	lost: [],
	attacks: [],
	gathered: {},
	history: [],
	pings: [],
	damage: [],
	deaths: []
})

const at = (point: Vec2): Vec2 => ({ x: point.x, z: point.z })

/** Keeps the last `limit` of a list (the newest, for lists kept oldest first) */
function trimOldest<T>(list: T[], limit: number): void {
	if (list.length > limit) list.splice(0, list.length - limit)
}

/**
 * What a computer player remembers of the enemy, the map and itself, with when (`Brain.knowledge`). Brought up to date
 * once a think from the view; asked through its parts: `enemy` (structures, bases, army seen, workers, heroes, tech),
 * `map` (when a place was last looked at), `own` (losses, attacks sent, income), `events` (pings, damage, deaths heard).
 * Plain data underneath (`data`), saved with the brain
 *
 * @beta
 */
export class Knowledge implements AiArea {
	/** Its id among the brain's areas: what its memory and its report are kept under */
	readonly id = 'knowledge'
	/** What the log says where a save's memory of it is of a shape it does not read */
	readonly afresh = 'the save remembers what the computer player knew in a shape this brain does not read: it starts afresh'

	/** What it remembers, as plain data. Replaced as a whole by `restore` */
	data: KnowledgeMemory = empty()
	/** The enemy: structures, bases, army, workers, heroes, tech */
	readonly enemy: EnemyKnowledge
	/** The map: when each place was last in sight */
	readonly map: MapKnowledge
	/** One's own: losses, attacks sent, income */
	readonly own: OwnKnowledge
	/** What was heard: pings, damage to friends, deaths */
	readonly events: HeardEvents
	/** @internal The view of the last update: for what is asked of the map now */
	view: AiView | undefined
	/** @internal The seat's fog as of the last update */
	fog: FogState | undefined
	/** Where in the fog each cell of the map is read: found again when the fog or the map is of another size */
	private sample: { fog: number; cells: Int32Array } | undefined
	/** The options it runs with: those given over the defaults, the limits being the built-in ones */
	readonly options: Required<Omit<KnowledgeOptions, 'army' | 'limits'>> & Pick<KnowledgeOptions, 'army'> & { limits: typeof LIMITS }

	constructor(
		options: KnowledgeOptions = {},
		/** The map's size, where known before the first update: what is looked at can be told before it (an older save) */
		size?: { width: number; depth: number },
		/** Whether a save keeps it: not for a brain that remembers nothing between thinks (`BrainDef.knowledge: false`) */
		private readonly kept = true
	) {
		this.options = {
			armyFor: options.armyFor ?? 180,
			keepFor: options.keepFor ?? 300,
			mergeRadius: options.mergeRadius ?? 16,
			historyEvery: options.historyEvery ?? 5,
			army: options.army,
			limits: { ...LIMITS, ...options.limits }
		}
		this.enemy = new EnemyKnowledge(this)
		this.map = new MapKnowledge(this)
		this.own = new OwnKnowledge(this)
		this.events = new HeardEvents(this)
		if (size) this.size(size.width, size.depth)
	}

	/** Makes what is remembered of the map the size of a map of this many units: forgotten where it was another size */
	private size(width: number, depth: number): void {
		const cols = Math.max(1, Math.ceil(width / CELL))
		const rows = Math.max(1, Math.ceil(depth / CELL))
		const looked = this.data.looked
		if (looked.cols !== cols || looked.rows !== rows) this.data.looked = { cols, rows, ticks: new Array(cols * rows).fill(-1) }
	}

	/** The tick it was last brought up to date */
	get tick(): number {
		return this.data.tick
	}

	/** @internal Seconds into the game of a tick, at the seat's rate */
	seconds(ticks: number): number {
		return ticks / (this.view?.session.tickRate ?? 1)
	}

	/** @internal The tick so many seconds before the last update */
	since(seconds: number | undefined): number {
		if (seconds === undefined) return -Infinity
		return this.data.tick - seconds * (this.view?.session.tickRate ?? 1)
	}

	/**
	 * Brings it up to date from a think's view. `before` is the view of the think before: what the dead of this think
	 * were (a death says only an id). What the brain calls as each think begins, after the view is made
	 */
	update(view: AiView, before?: AiView): void {
		const { data, options } = this
		const tick = view.tick
		const rate = view.session.tickRate
		this.view = view
		this.enemy.reset()
		data.tick = tick
		const sees = this.lookAround(view)

		// the enemy's structures: those the snapshot has, in sight or remembered by the team; one it no longer has is known gone
		const known = new Set<number>()
		const byId = new Map(data.structures.map((each) => [each.id, each]))
		for (const building of view.enemies.known().buildings()) {
			known.add(building.id)
			let seen = byId.get(building.id)
			if (!seen) {
				seen = { id: building.id, type: building.type, owner: building.owner, at: at(building), first: tick, last: tick }
				data.structures.push(seen)
				byId.set(building.id, seen)
			}
			// a building can turn into another (a hall into a keep), and is seen where it stands
			seen.type = building.type
			seen.at = at(building)
			if (building.visible) seen.last = tick
			delete seen.gone
		}
		const goneFor = options.keepFor * rate
		data.structures = data.structures.filter((each) => {
			if (!known.has(each.id) && each.gone === undefined) each.gone = tick
			return each.gone === undefined || tick - each.gone <= goneFor
		})
		trimOldest(data.structures, options.limits.structures)

		// the types seen, with the most at once: what is in sight now
		const now: Record<string, number> = {}
		for (const entity of view.enemies) now[entity.type] = (now[entity.type] ?? 0) + 1
		for (const [type, count] of Object.entries(now)) {
			const seen = (data.types[type] ??= { first: tick, last: tick, most: 0 })
			seen.last = tick
			seen.most = Math.max(seen.most, count)
		}

		this.seeArmy(view, sees)
		this.seeUnits(view, sees)
		this.hear(view, before)
		this.count(view)
	}

	/** Brings what was last looked at up to date from the seat's fog: what is in sight now, by cell (1 for in sight) */
	/**
	 * Reads the think's picture through this view without remembering anything of it: for a think a game loaded from a
	 * save goes on with (`BrainMemory.thinking`), whose picture the saved game remembered already, so that what is restored
	 * is as it was after that; only what is asked of the map now needs the view it is asked through
	 */
	resume(view: AiView): void {
		this.view = view
		this.fog = view.session.fog()
		this.size(view.session.terrain.width, view.session.terrain.depth)
		this.enemy.reset()
	}

	private lookAround(view: AiView): Uint8Array {
		const { width, depth } = view.session.terrain
		// a map of another size than what was remembered (a save of another map): what was looked at is forgotten
		this.size(width, depth)
		const { cols, rows } = this.data.looked
		const ticks = this.data.looked.ticks
		const fog = view.session.fog()
		this.fog = fog
		const sees = new Uint8Array(cols * rows)
		const tick = view.tick
		if (fog.revealed || !fog.visible.length) {
			sees.fill(1)
			ticks.fill(tick)
			return sees
		}
		// where in the fog each cell's middle falls, worked out once for the map and the fog's size
		let sample = this.sample
		if (!sample || sample.fog !== fog.width * 65536 + fog.depth || sample.cells.length !== cols * rows) {
			const cells = new Int32Array(cols * rows)
			for (let r = 0; r < rows; r++) {
				const fz = Math.min(fog.depth - 1, Math.floor((((r + 0.5) * CELL) / depth) * fog.depth))
				for (let c = 0; c < cols; c++)
					cells[r * cols + c] = fz * fog.width + Math.min(fog.width - 1, Math.floor((((c + 0.5) * CELL) / width) * fog.width))
			}
			sample = this.sample = { fog: fog.width * 65536 + fog.depth, cells }
		}
		const { visible } = fog
		const { cells } = sample
		for (let i = 0; i < cells.length; i++) {
			if (!visible[cells[i]]) continue
			sees[i] = 1
			ticks[i] = tick
		}
		return sees
	}

	/** @internal The cell of a point, in what is remembered of the map: -1 off it */
	cell(point: Vec2): number {
		const { cols, rows } = this.data.looked
		const c = Math.floor(point.x / CELL)
		const r = Math.floor(point.z / CELL)
		if (c < 0 || r < 0 || c >= cols || r >= rows) return -1
		return r * cols + c
	}

	/**
	 * The enemy's fighters in sight, grouped by nearness into sightings. A newer sighting replaces the older ones near
	 * it (the army moved); an older one whose place is in sight with no sighting near is dropped (no one is there now)
	 */
	private seeArmy(view: AiView, sees: Uint8Array): void {
		const { data, options } = this
		const tick = view.tick
		const merge = options.mergeRadius * options.mergeRadius
		const fighters = options.army ? view.enemies.units().where((entity) => options.army!(entity, view)) : view.enemies.units().fighters()
		// grouped greedily in the snapshot's order: each joins the first group whose first member is near, or starts one
		const groups: EntityState[][] = []
		for (const unit of fighters) {
			if (unit.health <= 0) continue
			const group = groups.find((each) => distSq(each[0], unit) <= merge)
			if (group) group.push(unit)
			else groups.push([unit])
		}
		const fresh: ArmySighting[] = groups.map((group) => {
			let x = 0
			let z = 0
			let health = 0
			let strength = 0
			let heroes = 0
			const types: Record<string, number> = {}
			const owners = new Map<PlayerId, number>()
			for (const unit of group) {
				x += unit.x
				z += unit.z
				health += unit.health
				strength += view.strength.of(unit)
				if (view.hasRole(unit, 'hero')) heroes++
				types[unit.type] = (types[unit.type] ?? 0) + 1
				owners.set(unit.owner, (owners.get(unit.owner) ?? 0) + 1)
			}
			let owner = group[0].owner
			for (const [player, count] of owners) if (count > owners.get(owner)!) owner = player
			return { at: { x: x / group.length, z: z / group.length }, tick, owner, count: group.length, health, strength, types, heroes }
		})
		const oldest = tick - options.armyFor * view.session.tickRate
		const kept = data.army.filter((old) => {
			if (old.tick < oldest) return false
			if (fresh.some((each) => distSq(each.at, old.at) <= merge)) return false
			// looked at again, and no one there
			const cell = this.cell(old.at)
			return cell < 0 || !sees[cell]
		})
		data.army = [...fresh, ...kept].slice(0, options.limits.sightings)
	}

	/**
	 * The enemy's workers and heroes in sight, by id, where they were. A worker whose place is in sight and who is not
	 * there is forgotten; a hero is kept where last seen (there are few, and where they went matters)
	 */
	private seeUnits(view: AiView, sees: Uint8Array): void {
		const { data, options } = this
		const tick = view.tick
		const workers = new Map(data.workers.map((each) => [each.id, each]))
		for (const unit of view.enemies.units()) {
			const worker = view.hasRole(unit, 'worker') || (view.hasRole(unit, 'gatherer') && !view.hasRole(unit, 'soldier'))
			if (!worker) continue
			const seen = workers.get(unit.id)
			if (seen) {
				seen.at = at(unit)
				seen.tick = tick
			} else workers.set(unit.id, { id: unit.id, type: unit.type, owner: unit.owner, at: at(unit), tick })
		}
		const oldest = tick - options.armyFor * view.session.tickRate
		data.workers = [...workers.values()].filter((each) => {
			if (each.tick === tick) return true
			const cell = this.cell(each.at)
			return each.tick >= oldest && (cell < 0 || !sees[cell])
		})
		data.workers.sort((a, b) => b.tick - a.tick || a.id - b.id)
		data.workers.length = Math.min(data.workers.length, options.limits.workers)

		const heroes = new Map(data.heroes.map((each) => [each.id, each]))
		for (const hero of view.enemies.heroes()) {
			const seen = heroes.get(hero.id) ?? { id: hero.id, type: hero.type, owner: hero.owner, at: at(hero), tick }
			seen.type = hero.type
			seen.at = at(hero)
			seen.tick = tick
			const level = heroOfState(hero)?.level
			if (level !== undefined) seen.level = level
			delete seen.died
			heroes.set(hero.id, seen)
		}
		data.heroes = [...heroes.values()]
		data.heroes.sort((a, b) => b.tick - a.tick || a.id - b.id)
		data.heroes.length = Math.min(data.heroes.length, options.limits.heroes)
	}

	/** What the think's events say: deaths (one's own among them, as losses), pings, damage to one's own and allies' */
	private hear(view: AiView, before: AiView | undefined): void {
		const { data, options } = this
		const tick = view.tick
		const limit = options.limits.events
		for (const death of view.events.of('death')) {
			// a death says only an id: what it was is in the picture before, where the seat knew of it
			const was = before?.byId(death.id) ?? view.byId(death.id)
			if (!was) continue
			const by = death.killerType
			const seen: DeathSeen = { tick, id: was.id, type: was.type, owner: was.owner, at: at(was), ...(by && { by }) }
			data.deaths.push(seen)
			if (was.owner === view.playerId) data.lost.push({ id: was.id, type: was.type, at: seen.at, tick, ...(by && { by }) })
			const worker = data.workers.findIndex((each) => each.id === was.id)
			if (worker >= 0) data.workers.splice(worker, 1)
			const hero = data.heroes.find((each) => each.id === was.id)
			if (hero) hero.died = tick
		}
		trimOldest(data.deaths, limit)
		trimOldest(data.lost, options.limits.lost)

		for (const ping of view.events.of('ping')) data.pings.push({ tick, player: ping.player, at: { x: ping.x, z: ping.z }, kind: ping.kind })
		trimOldest(data.pings, limit)

		// damage comes many a think in a fight: added up to one line an entity
		const damage = view.events.of('damage')
		if (damage.length) {
			const byEntity = new Map<number, DamageSeen>()
			for (const hit of damage) {
				const target = view.byId(hit.id) ?? before?.byId(hit.id)
				if (!target || !view.isFriendly(target)) continue
				const line = byEntity.get(hit.id)
				if (line) line.amount += hit.amount
				else
					byEntity.set(hit.id, {
						tick,
						id: hit.id,
						type: target.type,
						owner: target.owner,
						at: at(target),
						amount: hit.amount,
						...(hit.sourceType && { by: hit.sourceType })
					})
			}
			for (const line of byEntity.values()) data.damage.push(line)
			trimOldest(data.damage, limit)
		}
		this.forgetOlder(this.since(options.keepFor), false)
	}

	/** What was gathered: every rise in what the player has, added up; sampled every `historyEvery` seconds */
	private count(view: AiView): void {
		const { data, options } = this
		const resources = view.me.resources
		if (data.had) {
			for (const [kind, amount] of Object.entries(resources)) {
				const rise = amount - (data.had[kind] ?? 0)
				if (rise > 0) data.gathered[kind] = (data.gathered[kind] ?? 0) + rise
			}
		}
		data.had = { ...resources }
		const last = data.history[data.history.length - 1]
		if (!last || view.tick - last.tick >= options.historyEvery * view.session.tickRate) {
			data.history.push({ tick: view.tick, gathered: { ...data.gathered } })
			trimOldest(data.history, options.limits.history)
		}
	}

	/** Forgets what is older than so many seconds: sightings, workers, losses, attacks, what was heard, structures long gone */
	forget(olderThan: number): void {
		this.forgetOlder(this.since(olderThan), true)
	}

	private forgetOlder(oldest: number, all: boolean): void {
		const { data } = this
		const keep = <T extends { tick: number }>(list: T[]) => list.filter((each) => each.tick >= oldest)
		data.lost = keep(data.lost)
		data.attacks = keep(data.attacks)
		data.pings = keep(data.pings)
		data.damage = keep(data.damage)
		data.deaths = keep(data.deaths)
		if (!all) return
		data.army = keep(data.army)
		data.workers = keep(data.workers)
		data.heroes = keep(data.heroes)
		data.structures = data.structures.filter((each) => each.gone === undefined || each.gone >= oldest)
		this.enemy.reset()
	}

	/** What it remembers, as plain data for a save: a copy */
	/** Whether it has anything to remember now: one that does not is left out of a save */
	remembers(): boolean {
		return this.kept
	}

	/** Gives a copy of what is known, as plain data for a save of the brain */
	save(): KnowledgeMemory {
		// the map's cells copied as a list of numbers, much faster than `structuredClone` walks them; the rest cloned, its
		// keys in their order
		const { looked } = this.data
		const copy = structuredClone({ ...this.data, looked: undefined }) as unknown as KnowledgeMemory
		copy.looked = { cols: looked.cols, rows: looked.rows, ticks: looked.ticks.slice() }
		return copy
	}

	/** Takes back what `save` gave. Memory of another shape is dropped: it starts afresh */
	restore(memory: unknown): boolean {
		const data = memory as KnowledgeMemory | undefined
		if (!data || typeof data !== 'object' || data.v !== 1) return false
		this.data = { ...empty(), ...structuredClone(data) }
		// a sighting from before sightings had a strength is let go: the army will be seen again, the sighting would not add up
		this.data.army = this.data.army.filter((sighting) => typeof sighting.strength === 'number')
		this.enemy.reset()
		return true
	}

	/** What it knows, in short, for the debug tools: bases, the army seen with its age, the tech seen */
	inspect(): Record<string, unknown> {
		const age = (tick: number) => Math.round(this.seconds(this.data.tick - tick))
		return {
			bases: this.enemy.bases().map((base) => ({
				owner: base.owner,
				at: [Math.round(base.at.x), Math.round(base.at.z)],
				structures: base.structures.length,
				seen: age(base.last),
				...(base.gone && { gone: true })
			})),
			army: this.data.army.map((each) => ({ at: [Math.round(each.at.x), Math.round(each.at.z)], count: each.count, seen: age(each.tick) })),
			tech: this.enemy.techSeen(),
			lost: this.data.lost.length
		}
	}
}

/**
 * What a computer player remembers of its enemies (`knowledge.enemy`): their structures and bases, their army as last
 * seen, their workers and heroes, the types and tech seen. Creeps are no one's enemy here
 *
 * @beta
 */
export class EnemyKnowledge {
	private basesFound: EnemyBase[] | undefined
	private trainedBy: { registry: object; by: Map<string, string[]> } | undefined

	constructor(private readonly knowledge: Knowledge) {}

	/** @internal Forgets what was worked out of the data: it changed */
	reset(): void {
		this.basesFound = undefined
	}

	/** Their structures remembered and not known gone (`gone: true` for those too), of one owner where given */
	structures(options: { owner?: PlayerId; gone?: boolean } = {}): StructureSeen[] {
		return this.knowledge.data.structures.filter(
			(each) => (options.gone || each.gone === undefined) && (options.owner === undefined || each.owner === options.owner)
		)
	}

	/**
	 * Their bases: the structures remembered, gone ones too, clustered by owner around what takes deposits (a hall), or
	 * around any structure where none does. The first seen of each owner's first; `gone` where all of it is known gone
	 */
	bases(owner?: PlayerId): EnemyBase[] {
		const all = (this.basesFound ??= this.cluster())
		return owner === undefined ? all : all.filter((base) => base.owner === owner)
	}

	private cluster(): EnemyBase[] {
		const { knowledge } = this
		const registry = knowledge.view?.registry
		const reach = BASE_REACH * BASE_REACH
		const takesDeposits = (each: StructureSeen) => !!registry?.units.has(each.type) && !!registry.unit(each.type).dropOff
		// by the time each was first seen, so the first base of an owner is the first found of theirs
		const structures = [...knowledge.data.structures].sort((a, b) => a.first - b.first || a.id - b.id)
		const bases: EnemyBase[] = []
		const centreOf = (each: StructureSeen) => bases.find((base) => base.owner === each.owner && distSq(base.at, each.at) < reach)
		for (const each of structures) {
			if (!takesDeposits(each) || centreOf(each)) continue
			bases.push({
				owner: each.owner,
				at: at(each.at),
				first: each.first,
				last: each.last,
				structures: [],
				hall: true,
				gone: false,
				expansion: false
			})
		}
		for (const each of structures) {
			let base = centreOf(each)
			if (!base) {
				base = { owner: each.owner, at: at(each.at), first: each.first, last: each.last, structures: [], hall: false, gone: false, expansion: false }
				bases.push(base)
			}
			base.structures.push(each)
			base.first = Math.min(base.first, each.first)
			base.last = Math.max(base.last, each.last)
		}
		const firstOf = new Set<PlayerId>()
		bases.sort((a, b) => a.first - b.first || a.owner - b.owner)
		for (const base of bases) {
			base.gone = base.structures.every((each) => each.gone !== undefined)
			if (!base.hall) continue
			if (firstOf.has(base.owner)) base.expansion = true
			else firstOf.add(base.owner)
		}
		return bases
	}

	/** Their bases beyond the first of each owner's, with a hall: where they expanded to, as far as seen */
	expansionsSeen(): EnemyBase[] {
		return this.bases().filter((base) => base.expansion && !base.gone)
	}

	/** Their army as last seen, in groups, newest first; only those seen within so many seconds where given */
	armySeen(withinSeconds?: number): ArmySighting[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.army.filter((each) => each.tick >= oldest)
	}

	/** Their workers as last seen, newest first; only those seen within so many seconds where given */
	workersSeen(withinSeconds?: number): UnitSeen[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.workers.filter((each) => each.tick >= oldest)
	}

	/** Their heroes as last seen, newest first: type, level, where, and `died` when seen to die */
	heroesSeen(): UnitSeen[] {
		return this.knowledge.data.heroes
	}

	/** The unit and structure types of theirs seen, with when and the most seen at once */
	typesSeen(): Readonly<Record<string, TypeSeen>> {
		return this.knowledge.data.types
	}

	/** The most of a type of theirs seen at once: 0 for one never seen */
	mostSeen(type: string): number {
		return this.knowledge.data.types[type]?.most ?? 0
	}

	/**
	 * What they have, as far as what was seen tells: the types seen; what those require, named as `UnitTypeDef.requires`
	 * names them; and the building that trains a type, where only one does (a gryphon means an aviary, and what an aviary
	 * requires). Sorted, for the same answer every time
	 */
	techSeen(): string[] {
		const registry = this.knowledge.view?.registry
		const tech = new Set<string>()
		const add = (id: string) => {
			if (tech.has(id)) return
			tech.add(id)
			if (!registry?.units.has(id)) return
			for (const need of registry.unit(id).requires ?? []) add(need)
			const trainers = this.trainersOf(id)
			if (trainers.length === 1) add(trainers[0])
		}
		for (const type of Object.keys(this.knowledge.data.types)) add(type)
		return [...tech].sort()
	}

	/** The building types that train a unit type, found once for the game's definitions */
	private trainersOf(type: string): readonly string[] {
		const registry = this.knowledge.view?.registry
		if (!registry) return []
		if (this.trainedBy?.registry !== registry) {
			const by = new Map<string, string[]>()
			for (const def of registry.units.all())
				for (const trained of def.trains ?? []) (by.get(trained) ?? by.set(trained, []).get(trained)!).push(def.id)
			this.trainedBy = { registry, by }
		}
		return this.trainedBy.by.get(type) ?? []
	}

	/** Takes in what a type seen was, where the game or an older save tells: as if seen, `count` at once, at a tick */
	sawType(type: string, count: number, tick = this.knowledge.tick): void {
		const seen = (this.knowledge.data.types[type] ??= { first: tick, last: tick, most: 0 })
		seen.last = Math.max(seen.last, tick)
		seen.most = Math.max(seen.most, count)
	}
}

/**
 * What a computer player remembers of the map (`knowledge.map`): when each place was last in sight. The cells are of
 * the view's grid (8 units)
 *
 * @beta
 */
export class MapKnowledge {
	constructor(private readonly knowledge: Knowledge) {}

	/** The tick a place was last in sight of the seat's team: none for a place never seen */
	lastLooked(point: Vec2): number | undefined {
		const cell = this.knowledge.cell(point)
		const tick = cell < 0 ? -1 : (this.knowledge.data.looked.ticks[cell] ?? -1)
		return tick < 0 ? undefined : tick
	}

	/** Seconds since a place was last in sight: `Infinity` for one never seen */
	sinceLooked(point: Vec2): number {
		const tick = this.lastLooked(point)
		return tick === undefined ? Infinity : this.knowledge.seconds(this.knowledge.tick - tick)
	}

	/** Whether a place is in sight now, as of the last update */
	inSight(point: Vec2): boolean {
		return this.lastLooked(point) === this.knowledge.tick && this.knowledge.view !== undefined
	}

	/** Whether the seat's team has explored a place: seen it once, as the fog says */
	explored(point: Vec2): boolean {
		const { fog, view } = this.knowledge
		if (!fog || !view) return this.lastLooked(point) !== undefined
		if (fog.revealed || !fog.explored.length) return true
		const { width, depth } = view.session.terrain
		const fx = Math.floor((point.x / width) * fog.width)
		const fz = Math.floor((point.z / depth) * fog.depth)
		if (fx < 0 || fz < 0 || fx >= fog.width || fz >= fog.depth) return false
		return !!fog.explored[fz * fog.width + fx]
	}

	/** Takes in that a place was looked at, at a tick: where the game or an older save tells */
	look(point: Vec2, tick = this.knowledge.tick): void {
		const cell = this.knowledge.cell(point)
		const ticks = this.knowledge.data.looked.ticks
		if (cell >= 0) ticks[cell] = Math.max(ticks[cell] ?? -1, tick)
	}

	/**
	 * The map's mines (`view.mines`), each with when its place was last looked at and whose base is by it, as far as
	 * known: where to expand, where to look for theirs
	 */
	mines(): (MineInfo & { looked?: number; taken?: PlayerId })[] {
		const view = this.knowledge.view
		if (!view) return []
		const mine = view.bases()
		const theirs = this.knowledge.enemy.bases().filter((base) => base.hall && !base.gone)
		const reach = BASE_REACH * BASE_REACH
		return view.mines().map((each) => {
			const looked = this.lastLooked(each)
			const taken = mine.some((base) => distSq(base.at, each) < reach) ? view.playerId : theirs.find((base) => distSq(base.at, each) < reach)?.owner
			return { ...each, ...(looked !== undefined && { looked }), ...(taken !== undefined && { taken }) }
		})
	}

	/** The map's creep camps, as the seat knows them (`view.camps`) */
	camps(): readonly CampInfo[] {
		return this.knowledge.view?.camps() ?? []
	}
}

/**
 * What a computer player remembers of itself (`knowledge.own`): what it lost, the attacks it sent, what it gathered
 *
 * @beta
 */
export class OwnKnowledge {
	constructor(private readonly knowledge: Knowledge) {}

	/** What of its own died, oldest first; only within so many seconds where given */
	lost(withinSeconds?: number): Loss[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.lost.filter((each) => each.tick >= oldest)
	}

	/** What of its own died within a distance of a place: "we are being raided here" */
	lostNear(point: Vec2, radius: number, withinSeconds?: number): Loss[] {
		const reach = radius * radius
		return this.lost(withinSeconds).filter((each) => distSq(each.at, point) <= reach)
	}

	/** Notes an attack sent, for whoever asks later (`attacks`): what a module that sends an army calls */
	attackSent(point: Vec2, count: number): void {
		const { data, options } = this.knowledge
		data.attacks.push({ tick: data.tick, at: at(point), count })
		trimOldest(data.attacks, options.limits.attacks)
	}

	/** The attacks sent, oldest first; only within so many seconds where given */
	attacks(withinSeconds?: number): AttackSent[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.attacks.filter((each) => each.tick >= oldest)
	}

	/**
	 * What it gathers of a resource a minute, over the last so many seconds (60): from the rises in what it has, so it
	 * is at least this (what was gathered and spent between two thinks does not show). Bounty counts as gathered
	 */
	income(kind: ResourceId, seconds = 60): number {
		const { data } = this.knowledge
		const rate = this.knowledge.view?.session.tickRate ?? 1
		const from = data.tick - seconds * rate
		const sample = data.history.find((each) => each.tick >= from) ?? data.history[0]
		if (!sample) return 0
		const elapsed = (data.tick - sample.tick) / rate
		if (elapsed <= 0) return 0
		return (((data.gathered[kind] ?? 0) - (sample.gathered[kind] ?? 0)) / elapsed) * 60
	}

	/** The income of every resource gathered so far, a minute (`income`) */
	incomes(seconds = 60): Record<ResourceId, number> {
		const result: Record<ResourceId, number> = {}
		for (const kind of Object.keys(this.knowledge.data.gathered)) result[kind] = this.income(kind, seconds)
		return result
	}

	/** What was gathered of each resource since the game began, as far as the rises tell */
	get gathered(): Readonly<Record<ResourceId, number>> {
		return this.knowledge.data.gathered
	}

	/** The samples of what was gathered, oldest first */
	get history(): KnowledgeMemory['history'] {
		return this.knowledge.data.history
	}
}

/**
 * What a computer player heard (`knowledge.events`): pings, damage to its own and its allies', deaths, each with its
 * tick, the oldest first
 *
 * @beta
 */
export class HeardEvents {
	constructor(private readonly knowledge: Knowledge) {}

	/** Pings heard; only within so many seconds where given */
	pings(withinSeconds?: number): PingHeard[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.pings.filter((each) => each.tick >= oldest)
	}

	/** Damage seen done to its own and its allies' entities, a line an entity a think; only within so many seconds where given */
	damage(withinSeconds?: number): DamageSeen[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.damage.filter((each) => each.tick >= oldest)
	}

	/** Deaths seen, anyone's; only within so many seconds where given */
	deaths(withinSeconds?: number): DeathSeen[] {
		const oldest = this.knowledge.since(withinSeconds)
		return this.knowledge.data.deaths.filter((each) => each.tick >= oldest)
	}
}

declare module './area' {
	interface AreaMemories {
		knowledge?: KnowledgeMemory
	}
}
