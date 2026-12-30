import { inShape } from '#engine/areas'
import { builtSoFar } from '#engine/systems/construction'
import type { Component } from '#engine/components'
import type { ResourceId, UnitTypeDef } from '#engine/defs'
import type { PlayerId } from '#engine/entity'
import type { EventKey } from '#engine/events'
import type { Lane } from '#engine/lanes'
import type { MapRegion } from '#engine/map'
import { distSq, type Vec2 } from '#engine/math'
import type { Message } from '#engine/messages'
import type { ObjectiveState } from '#engine/objectives'
import type { Registry } from '#engine/registry'
import type {
	CampInfo,
	EntityState,
	GameSession,
	GroundItemState,
	HeroSummary,
	MineInfo,
	PlayerState,
	SessionEvent,
	Snapshot
} from '#engine/session/protocol'
import { type AiRole, findRoles, reachableTypes, type Roles, type RolesFinder } from './roles'
import { Strength, type StrengthFormula } from './strength'
import { ThreatMap } from './threat'
import { BASE_REACH, CELL, HALL_REACH } from './reach'

/*
 * The view: a computer player's reading of its snapshot (AI plan, A2). A snapshot is plain data, one flat list of
 * entities (`Snapshot.entities`), and every question a brain asks of it ("my idle workers", "enemies near home", "the
 * nearest mine") would be a walk over the whole list; the old melee player walked it dozens of times a think. The view
 * walks it once, as the think begins, and sorts what it finds: by owner and relation (`mine`, `allies`, `enemies`,
 * `creeps`, `neutral`, `resources`), by id (`byId`), and by place (a coarse grid of cells over the map, which answers
 * "what is near here" from a few cells instead of everything). What it gives back are `UnitSet`s: arrays of entity
 * states with the questions as methods (`idle()`, `withRole('worker')`, `near(home, 20)`), each giving a set again, so
 * that a goal's author writes `ai.view.enemies.near(home, 20).fighters()` and reads what they meant.
 *
 * The view is of one think: made from the snapshot as the think begins, thrown away with it. Entities move, so the
 * grid is never kept between thinks, and neither is the threat map (`threat`, made when first asked). What is kept is
 * what costs and does not change: the roles of the game's unit types (`roles.ts`), found once and kept while the
 * game's definitions stand, and what the types' numbers come to (`strength`, `strength.ts`).
 *
 * Nothing here takes the world itself (a test asserts it): the view reads the session's snapshot, cut to the player's
 * fog, and the map's facts everyone knows (regions, mines, camps, the ground for `canPlace` and `findPath`)
 */

/** A set this small is scanned for what is near rather than asked of the grid: the grid pays for itself only on big sets */
const SCAN = 24

/**
 * A set of entities as the view gives them, in the snapshot's order, with the questions a brain asks as methods, each
 * giving a set again, so that they chain: `ai.view.mine.withRole('worker').idle()`, `ai.view.enemies.near(home,
 * 20).fighters()`. It reads as an array (`length`, `for..of`, `map`, `filter`, `find`, `some`, `every`, `forEach`,
 * `first`, `at`; `items` is the plain array) but is not one: `map` and `filter` give plain arrays, `where` gives a set.
 * (Not an `Array` subclass on purpose: the engines run `filter` and `find` on one several times slower, species
 * lookup, and a think asks dozens.) A set is of one think: it reads the view it came from
 *
 * @beta
 */
export class UnitSet implements Iterable<EntityState> {
	/** What this set remembers beside what is in sight (`known`): the structures seen before, for the view's own sets */
	private readonly remembered: EntityState[] | undefined
	/** The answers to the questions that are asked again and again, by their name */
	private memo: Map<string, UnitSet> | undefined
	private idSet: Set<number> | undefined
	private strengthSum: number | undefined

	constructor(
		/** The view the set reads: the definitions, the roles, the grid */
		readonly view: AiView,
		/** The entities, as a plain array, in the snapshot's order */
		readonly items: readonly EntityState[] = [],
		remembered?: EntityState[]
	) {
		this.remembered = remembered
	}

	/** How many */
	get length(): number {
		return this.items.length
	}

	/** Iterates the set's entities in order */
	[Symbol.iterator](): Iterator<EntityState> {
		return this.items[Symbol.iterator]()
	}

	/** The first of them: none in an empty set */
	first(): EntityState | undefined {
		return this.items[0]
	}

	/** Some of them, as an array's `slice` takes them: as a set */
	slice(start?: number, end?: number): UnitSet {
		return this.make(this.items.slice(start, end))
	}

	/** The one at an index, from the end for a negative one */
	at(index: number): EntityState | undefined {
		return this.items.at(index)
	}

	/** As an array does: a plain array */
	map<T>(fn: (entity: EntityState, index: number) => T): T[] {
		return this.items.map(fn)
	}

	/** As an array does: a plain array. `where` gives a set */
	filter(fn: (entity: EntityState, index: number) => unknown): EntityState[] {
		return this.items.filter(fn)
	}

	/** The first entity `fn` is true for, or nothing; `fn` is given the entity and its index */
	find(fn: (entity: EntityState, index: number) => unknown): EntityState | undefined {
		return this.items.find(fn)
	}

	/** Whether `fn` is true for any entity of the set */
	some(fn: (entity: EntityState, index: number) => unknown): boolean {
		return this.items.some(fn)
	}

	/** Whether `fn` is true for every entity of the set */
	every(fn: (entity: EntityState, index: number) => unknown): boolean {
		return this.items.every(fn)
	}

	/** Calls `fn` with each entity and its index, in order */
	forEach(fn: (entity: EntityState, index: number) => void): void {
		this.items.forEach(fn)
	}

	/** A set of these, of the same view */
	private make(items: readonly EntityState[]): UnitSet {
		return new UnitSet(this.view, items)
	}

	/** The answer to a question asked by name, worked out once */
	private cached(key: string, answer: () => UnitSet): UnitSet {
		this.memo ??= new Map()
		let found = this.memo.get(key)
		if (!found) this.memo.set(key, (found = answer()))
		return found
	}

	/** Those that satisfy a predicate, as a set */
	where(predicate: (entity: EntityState, def: UnitTypeDef) => boolean): UnitSet {
		const { view } = this
		return this.make(this.items.filter((entity) => predicate(entity, view.def(entity))))
	}

	/** Those of a unit type, or that count as it (`UnitTypeDef.provides`: a keep is a town hall too) */
	ofType(type: string): UnitSet {
		return this.cached(`type:${type}`, () => this.where((entity, def) => entity.type === type || !!def.provides?.includes(type)))
	}

	/** Those whose type has a role (`AiRole`: `'worker'`, `'hall'`, a game's own word) */
	withRole(role: AiRole): UnitSet {
		return this.cached(`role:${role}`, () => {
			const { roles } = this.view
			return this.make(this.items.filter((entity) => roles.has(entity.type, role)))
		})
	}

	/** Those whose type has a tag: the kit's (`ranged`, `melee`, `hitsAir`) or the game's (`UnitTypeDef.ai.tags`) */
	withTag(tag: string): UnitSet {
		return this.cached(`tag:${tag}`, () => {
			const { roles } = this.view
			return this.make(this.items.filter((entity) => roles.hasTag(entity.type, tag)))
		})
	}

	/** Those that fight: soldiers and heroes */
	fighters(): UnitSet {
		return this.cached('fighters', () => {
			const { roles } = this.view
			return this.make(this.items.filter((entity) => roles.has(entity.type, 'soldier') || roles.has(entity.type, 'hero')))
		})
	}

	/** Those that gather and build (role `worker`) */
	workers(): UnitSet {
		return this.withRole('worker')
	}

	/** The heroes among them */
	heroes(): UnitSet {
		return this.withRole('hero')
	}

	/** The buildings among them, under construction too (`finished` leaves those out) */
	buildings(): UnitSet {
		return this.cached('buildings', () => this.where((_, def) => def.kind === 'building'))
	}

	/** The units among them: what moves, buildings and resources left out */
	units(): UnitSet {
		return this.cached('units', () => this.where((_, def) => def.kind === 'unit'))
	}

	/** Those that stand finished: not under construction (a building turning into another type stands) */
	finished(): UnitSet {
		return this.cached('finished', () => this.make(this.items.filter((entity) => builtSoFar(entity) === undefined)))
	}

	/** Those of mine with nothing to do: no order, and not inside something (a worker in a mine). Only one's own say what they do */
	idle(): UnitSet {
		return this.cached('idle', () => this.make(this.items.filter((entity) => !!entity.own && !entity.own.order && !entity.own.hidden)))
	}

	/** Those in sight now: a structure seen before and out of sight is not (`EntityState.visible`) */
	visible(): UnitSet {
		return this.cached('visible', () => this.make(this.items.filter((entity) => entity.visible)))
	}

	/** Those with health left */
	alive(): UnitSet {
		return this.cached('alive', () => this.make(this.items.filter((entity) => entity.health > 0)))
	}

	/** Deposits of a resource with something left in them (a gold mine, a tree): for the view's `resources` */
	ofResource(kind: ResourceId): UnitSet {
		return this.cached(`resource:${kind}`, () => this.where((entity, def) => (entity.resource ?? 0) > 0 && def.resource?.id === kind))
	}

	/** Those of a player */
	ofOwner(player: PlayerId): UnitSet {
		return this.cached(`owner:${player}`, () => this.make(this.items.filter((entity) => entity.owner === player)))
	}

	/**
	 * Those within a distance of a point, in the snapshot's order. A big set is asked of the view's grid, a small one is
	 * scanned: the answer is the same
	 */
	near(point: Vec2, radius: number): UnitSet {
		const reach = radius * radius
		if (this.items.length <= SCAN) return this.make(this.items.filter((entity) => distSq(entity, point) <= reach))
		const ids = this.ids()
		return this.make(this.view.gridNear(point, radius).filter((entity) => ids.has(entity.id) && distSq(entity, point) <= reach))
	}

	/** The one nearest a point: none in an empty set. The first of two as near */
	nearest(point: Vec2): EntityState | undefined {
		let best: EntityState | undefined
		let bestDistance = Infinity
		for (const entity of this.items) {
			const d = distSq(entity, point)
			if (d < bestDistance) {
				bestDistance = d
				best = entity
			}
		}
		return best
	}

	/** The middle of them: none for an empty set */
	centre(): Vec2 | undefined {
		const { items } = this
		if (!items.length) return undefined
		let x = 0
		let z = 0
		for (const entity of items) {
			x += entity.x
			z += entity.z
		}
		return { x: x / items.length, z: z / items.length }
	}

	/**
	 * How strong they are together: the strength of each (`Strength.of`: by its stats and the health it has left),
	 * summed. 0 for what does not fight. Against someone in particular, ask `view.strength.odds(these, those)`
	 */
	strength(): number {
		return (this.strengthSum ??= this.view.strength.sum(this.items))
	}

	/** Their ids, as a set: for "is it one of these" */
	ids(): ReadonlySet<number> {
		return (this.idSet ??= new Set(this.items.map((entity) => entity.id)))
	}

	/** Whether an entity, by id, is one of these */
	has(id: number): boolean {
		return this.ids().has(id)
	}

	/** These and another set's, together, in the snapshot's order, each once */
	and(other: UnitSet): UnitSet {
		const { view } = this
		const all = [...this.items, ...other.items.filter((entity) => !this.has(entity.id))]
		all.sort((a, b) => view.indexOf(a) - view.indexOf(b))
		return this.make(all)
	}

	/**
	 * These and what is remembered of them beside what is in sight: for `view.enemies`, the enemy structures seen before
	 * and out of sight now (`visible: false`), which may be gone. Ask it of the view's set before narrowing it
	 * (`view.enemies.known().buildings()`): a narrowed set remembers nothing more
	 */
	known(): UnitSet {
		if (!this.remembered?.length) return this
		return this.cached('known', () => this.and(this.make(this.remembered!)))
	}
}

/**
 * The player a brain plays, as its picture of the game shows them: what the snapshot has of one's own player
 * (`PlayerState.own`), beside who they are. Mutable for the think: a module that sends a `train` bumps `supplyUsed`
 * itself, so that the next module does not queue past the cap before the command lands
 *
 * @beta
 */
export interface Me {
	/** The player's id */
	id: PlayerId
	/** The player's name */
	name: string
	/** The player's team number */
	team: number
	/** The race they play (`raceOf`): left out in a game without races */
	race?: string
	/** Whether the player is out of the game */
	defeated: boolean
	/** What they have of each resource, by resource id */
	resources: Record<ResourceId, number>
	/** How much supply the player's units and queues use */
	supplyUsed: number
	/** How much supply the player may use at most */
	supplyCap: number
	/** The game's other pools of supply, by name (`RuleSettings.supply.pools`) */
	supplies?: Record<string, { used: number; cap: number }>
	/** What the size of the army costs in income */
	upkeep: { tier: number; name: string; income: number }
	/** The levels of the upgrades the player has, by upgrade id */
	upgrades: Record<string, number>
	/** The ids of the upgrades being researched */
	researching: string[]
	/** Types of the finished buildings the player has, with what those count as */
	tech: string[]
	/** The player's heroes, each in short */
	heroes: HeroSummary[]
	/** What the player is set to do, in a mission. Empty in a game without objectives */
	objectives: ObjectiveState[]
	/** What the game's `requirement` hook decided, where it differs from what the requirements say (`PlayerState.own.unlocks`) */
	unlocks?: Record<string, Message | null>
	/** What the game's `available` hook decided, where it differs from what their race says (`PlayerState.own.availability`) */
	availability?: Record<string, boolean>
	/**
	 * What the player gathers of each resource a minute, of late, as the brain's knowledge works it out
	 * (`Knowledge.own.income`): set by the brain after the view is made; left out for a view of no brain's
	 */
	income?: Record<ResourceId, number>
	/**
	 * What is free to spend this think, by resource: the resources less what is promised and held, less what the think
	 * spent so far (the brain's purse, `ai.purse`). Set by the brain after the view is made; left out for a view of no brain's
	 */
	purse?: Readonly<Record<ResourceId, number>>
}

/**
 * One of a player's bases, as the view clusters its buildings: around each building that takes deposits (a hall, what
 * stands on a mine), or around any building where none does
 *
 * @beta
 */
export interface Base {
	/** Where it is: the building it is around */
	at: Vec2
	/** The building it is around: a hall where there is one */
	centre: EntityState
	/** Its buildings, the centre among them */
	buildings: UnitSet
}

/** The coarse grid of the view: every entity in the cell its place falls in, for what is near a point */
class Grid {
	private readonly cells: (EntityState[] | undefined)[]
	private readonly cols: number
	private readonly rows: number

	constructor(
		width: number,
		depth: number,
		/** Where each entity comes in the snapshot, by id: what `near` gives its answer in the order of */
		private readonly index: ReadonlyMap<number, number>
	) {
		this.cols = Math.max(1, Math.ceil(width / CELL))
		this.rows = Math.max(1, Math.ceil(depth / CELL))
		this.cells = new Array(this.cols * this.rows)
	}

	private col(x: number): number {
		return Math.min(this.cols - 1, Math.max(0, Math.floor(x / CELL)))
	}

	private row(z: number): number {
		return Math.min(this.rows - 1, Math.max(0, Math.floor(z / CELL)))
	}

	add(entity: EntityState): void {
		const index = this.row(entity.z) * this.cols + this.col(entity.x)
		;(this.cells[index] ??= []).push(entity)
	}

	/** Everything in the cells a circle touches, in the snapshot's order: more than what is within the circle */
	near(point: Vec2, radius: number): EntityState[] {
		const found: EntityState[] = []
		const c0 = this.col(point.x - radius)
		const c1 = this.col(point.x + radius)
		const r0 = this.row(point.z - radius)
		const r1 = this.row(point.z + radius)
		for (let r = r0; r <= r1; r++) {
			for (let c = c0; c <= c1; c++) {
				const cell = this.cells[r * this.cols + c]
				if (cell) for (const entity of cell) found.push(entity)
			}
		}
		// cells came row by row: back into the snapshot's order, so that the answer is the same as a scan's
		const { index } = this
		found.sort((a, b) => index.get(a.id)! - index.get(b.id)!)
		return found
	}
}

/**
 * The events of a think, by kind (`AiView.events`): what happened in the tick of the picture that cannot be read from
 * the state (deaths, damage, pings, the game's own)
 *
 * @beta
 */
export class ViewEvents {
	private byType: Map<string, SessionEvent[]> | undefined

	constructor(
		/** Every event of the tick, in order */
		readonly all: readonly SessionEvent[]
	) {}

	/** The events of one kind, typed: `events.of('death')`, `events.of('ping')` */
	of<T extends SessionEvent['type']>(type: T): Extract<SessionEvent, { type: T }>[] {
		if (!this.byType) {
			this.byType = new Map()
			for (const event of this.all) {
				let list = this.byType.get(event.type)
				if (!list) this.byType.set(event.type, (list = []))
				list.push(event)
			}
		}
		return (this.byType.get(type) ?? []) as Extract<SessionEvent, { type: T }>[]
	}

	/** What an event of the game's own said this tick (`defineEvent`, replicated to this player), each time it was emitted */
	game<T>(key: EventKey<T>): T[] {
		return this.of('game')
			.filter((event) => event.event === key.id)
			.map((event) => event.payload as T)
	}
}

/**
 * What the view is handed beside the snapshot: the last think's view, whose roles it keeps where the game's
 * definitions stand, and a game's own way of finding the roles (`AiOptions.roles`)
 *
 * @beta
 */
export interface ViewOptions {
	/** The view of the think before: what cost and did not change is kept from it (the roles, the player's reach) */
	before?: AiView
	/** A game's own say on what unit types are for, in place of the kit's inference (`AiOptions.roles`) */
	roles?: RolesFinder
	/** A game's own formula for how strong a unit is, in place of the kit's (`AiOptions.strength`, `BrainDef.strength`) */
	strength?: StrengthFormula
}

/**
 * A computer player's reading of its picture of the game (`Brain.view`): the snapshot of its seat, indexed once a
 * think and queried as sets (`UnitSet`): `mine`, `allies`, `enemies` (what is in sight now; `enemies.known()` adds
 * the structures remembered), `hostile` (enemies and creeps), `creeps`, `neutral`, `resources`, `all`; the player's
 * own state (`me`); what unit types are for (`roles`, `typesOf`); where things are (`near`, `home`, `bases`, `mines`,
 * `camps`, `regions`); how strong things are (`strength`: `odds`, `matchup`, `counterFor`) and where the strength
 * is (`threat`, the map made when first asked); what the game tells this player (`report`, `component`,
 * `events.game`); and the map's facts (`canPlace`, `findPath`, `cellAt`). Made from the snapshot as the think begins; a set of
 * it is good for the think
 *
 * @beta
 */
export class AiView {
	/** The game's definitions, as the seat has them */
	readonly registry: Registry
	/** The player it reads for */
	readonly playerId: PlayerId
	/** Every entity the player knows of, in the snapshot's order: in sight, and the structures remembered */
	readonly all: UnitSet
	/** The player's own units and buildings */
	readonly mine: UnitSet
	/** The allies' units and buildings (one's own left out) */
	readonly allies: UnitSet
	/** The enemies' units and buildings in sight now, creeps left out. `enemies.known()` adds their structures seen before */
	readonly enemies: UnitSet
	/** Whatever attacks the player and is in sight: enemies and creeps */
	readonly hostile: UnitSet
	/** The creeps in sight: hostile to everyone, no one's rival */
	readonly creeps: UnitSet
	/** What is nobody's and not a resource, in sight: a shop, a neutral building. `neutral.known()` adds those seen before */
	readonly neutral: UnitSet
	/** The deposits the player knows of: mines and trees in sight, and those seen before (`ofResource(kind)` for one kind) */
	readonly resources: UnitSet
	/** Every player, as the snapshot has them */
	readonly players: readonly PlayerState[]
	/** The player a brain plays: resources, supply, tech, heroes, objectives. Mutable for the think */
	readonly me: Me
	/** What happened in the tick of the picture, by kind */
	readonly events: ViewEvents
	/** What unit types are for, by the game's definitions: found once, kept while they stand */
	readonly roles: Roles
	/** The unit types the player has or can come to make: what the roles are narrowed to for it (`typesOf`) */
	readonly reachable: ReadonlySet<string>
	/**
	 * How strong things are: a unit, a group, one force against another (`odds`), what answers what (`counterFor`). The
	 * kit's formula unless the brain was given one; what a type's numbers come to is kept between thinks
	 */
	readonly strength: Strength
	private threatMap: ThreatMap | undefined
	private readonly grid: Grid
	private readonly byIdMap = new Map<number, EntityState>()
	private readonly indexById = new Map<number, number>()
	private readonly playerById = new Map<PlayerId, PlayerState>()
	private readonly namesMap = new Map<string, EntityState>()
	private readonly typesByRole: Map<string, readonly UnitTypeDef[]>
	/** The race the view's reach was found for: a player given another race finds it anew */
	private readonly race: string | undefined
	private basesFound: Base[] | undefined
	private lanesFound: readonly Lane[] | undefined

	constructor(
		/** The picture it reads: the snapshot of the seat, plain data, the only input a brain has */
		readonly snapshot: Snapshot,
		/** The seat, for the map's facts: the ground, the regions, the mines, the camps */
		readonly session: GameSession,
		options: ViewOptions = {}
	) {
		const { registry, playerId, terrain } = session
		this.registry = registry
		this.playerId = playerId
		this.players = snapshot.players
		for (const player of snapshot.players) this.playerById.set(player.id, player)
		const self = this.playerById.get(playerId)
		this.me = meOf(self, playerId)
		this.events = new ViewEvents(snapshot.events)
		this.grid = new Grid(terrain.width, terrain.depth, this.indexById)

		// the one pass over the picture: every entity to its sets, its cell, its index, its name
		const mine: EntityState[] = []
		const allies: EntityState[] = []
		const enemies: EntityState[] = []
		const enemiesRemembered: EntityState[] = []
		const hostile: EntityState[] = []
		const hostileRemembered: EntityState[] = []
		const creeps: EntityState[] = []
		const creepsRemembered: EntityState[] = []
		const neutral: EntityState[] = []
		const neutralRemembered: EntityState[] = []
		const resources: EntityState[] = []
		const ownedTypes = new Set<string>()
		snapshot.entities.forEach((entity, index) => {
			this.byIdMap.set(entity.id, entity)
			this.indexById.set(entity.id, index)
			this.grid.add(entity)
			if (entity.name !== undefined) this.namesMap.set(entity.name, entity)
			if (entity.owner === playerId) {
				mine.push(entity)
				ownedTypes.add(entity.type)
				return
			}
			if (registry.units.has(entity.type) && registry.unit(entity.type).kind === 'resource') {
				resources.push(entity)
				return
			}
			const owner = this.playerById.get(entity.owner)
			if (!owner) return
			// creeps are hostile to everyone and no one's rival: with the enemies in `hostile`, apart in `creeps`; a creep
			// made friendly (`setRelation`) is in `creeps` alone
			if (owner.creeps) (entity.visible ? creeps : creepsRemembered).push(entity)
			switch (owner.relation) {
				case 'ally':
					if (!owner.creeps) allies.push(entity)
					break
				case 'enemy':
					;(entity.visible ? hostile : hostileRemembered).push(entity)
					if (!owner.creeps) (entity.visible ? enemies : enemiesRemembered).push(entity)
					break
				default:
					if (!owner.creeps) (entity.visible ? neutral : neutralRemembered).push(entity)
			}
		})
		this.all = new UnitSet(this, snapshot.entities)
		this.mine = new UnitSet(this, mine)
		this.allies = new UnitSet(this, allies)
		this.enemies = new UnitSet(this, enemies, enemiesRemembered)
		this.hostile = new UnitSet(this, hostile, hostileRemembered)
		this.creeps = new UnitSet(this, creeps, creepsRemembered)
		this.neutral = new UnitSet(this, neutral, neutralRemembered)
		this.resources = new UnitSet(this, resources)

		// what costs and does not change between thinks is kept from the view before: the roles of the game's types,
		// and the player's reach, found again when it has a type it could not make (given one, a race of two) or when
		// what the game lets it make changed (a type a mission unlocks)
		const before = options.before
		const player = { id: playerId, race: self?.race, availability: self?.own?.availability }
		this.race = self?.race
		this.roles = before?.roles ?? findRoles(registry, player, options.roles)
		let kept = before && before.race === this.race && sameAvailability(before.me.availability, player.availability) ? before : undefined
		if (kept) {
			const reach = kept.reachable
			for (const type of ownedTypes) if (!reach.has(type)) kept = undefined
		}
		this.reachable = kept?.reachable ?? reachableTypes(registry, player, ownedTypes)
		this.typesByRole = kept?.typesByRole ?? new Map()
		// what the types' numbers come to is kept too, as long as the formula is the one it was found by
		const formula = options.strength ?? before?.strength.formula
		this.strength = before && before.strength.formula === formula ? before.strength : new Strength(registry, formula)
		this.strength.view = this
	}

	/**
	 * Where the strength is: an influence map over the picture, the friendly and the enemy strength that reaches each
	 * cell of a coarse grid, by layer (`threat.at(point)`, `around`, `hot`). Made when first asked, once a think
	 */
	get threat(): ThreatMap {
		return (this.threatMap ??= new ThreatMap(this))
	}

	/** @internal What is in the cells of the grid a circle touches, in the snapshot's order: for a set's `near` */
	gridNear(point: Vec2, radius: number): EntityState[] {
		return this.grid.near(point, radius)
	}

	/** The tick of the picture */
	get tick(): number {
		return this.snapshot.tick
	}

	/** Seconds into the game, as of the picture */
	get time(): number {
		return this.snapshot.tick / this.session.tickRate
	}

	/** Items lying on the ground where the player sees it */
	get items(): readonly GroundItemState[] {
		return this.snapshot.items
	}

	/** What the game tells the player about itself (`Rules.report`): a wave number, a score */
	get report(): Record<string, unknown> | undefined {
		return this.snapshot.report
	}

	/** An entity the player knows of, by id: none for one gone, or never seen */
	byId(id: number | undefined): EntityState | undefined {
		return id === undefined ? undefined : this.byIdMap.get(id)
	}

	/** @internal Where an entity comes in the snapshot: for sets to keep its order */
	indexOf(entity: EntityState): number {
		return this.indexById.get(entity.id) ?? Infinity
	}

	/** The definition of an entity's type */
	def(entity: EntityState): UnitTypeDef {
		return this.registry.unit(entity.type)
	}

	/** A player, by id */
	player(id: PlayerId): PlayerState | undefined {
		return this.playerById.get(id)
	}

	/** What an entity's owner is to the player: `self`, `ally`, `enemy`, `neutral`. Creeps are `enemy` */
	relation(entity: EntityState): PlayerState['relation'] | undefined {
		return this.playerById.get(entity.owner)?.relation
	}

	/** Whether an entity is a rival's, or a creep */
	isHostile(entity: EntityState): boolean {
		return this.relation(entity) === 'enemy'
	}

	/** Whether an entity is a creep's */
	isCreep(entity: EntityState): boolean {
		return !!this.playerById.get(entity.owner)?.creeps
	}

	/** Whether an entity is the player's own or an ally's */
	isFriendly(entity: EntityState): boolean {
		const relation = this.relation(entity)
		return relation === 'self' || relation === 'ally'
	}

	/** The roles of an entity's type, or of a type by id */
	roleOf(entity: EntityState | string): readonly AiRole[] {
		return this.roles.of(typeof entity === 'string' ? entity : entity.type)
	}

	/** Whether an entity's type, or a type by id, has a role */
	hasRole(entity: EntityState | string, role: AiRole): boolean {
		return this.roles.has(typeof entity === 'string' ? entity : entity.type, role)
	}

	/**
	 * The unit types with a role that are the player's own: those it has or can come to make (`reachable`), in the
	 * game's order, so that the first of a kind is the one meant first. A game of two races gives each player its own
	 */
	typesOf(role: AiRole): readonly UnitTypeDef[] {
		let found = this.typesByRole.get(role)
		if (!found) this.typesByRole.set(role, (found = this.roles.types(role).filter((def) => this.reachable.has(def.id))))
		return found
	}

	/** Whether the player has the finished buildings something asks for (`UnitTypeDef.requires`) */
	has(requires: readonly string[] | undefined): boolean {
		return (requires ?? []).every((id) => this.me.tech.includes(id))
	}

	/** The player's home: its first hall, or its first building where it has no hall. None with no buildings */
	home(): EntityState | undefined {
		return this.mine.withRole('hall').first() ?? this.mine.buildings().first()
	}

	/**
	 * The player's bases: its buildings clustered around what takes deposits (halls, what stands on a mine), each to
	 * the nearest of those within reach (two halls too far apart to share a mine are two bases); and where there is nothing that takes deposits (a game with no economy), around
	 * any building, the clusters made as the buildings come. Home first
	 */
	bases(): readonly Base[] {
		if (this.basesFound) return this.basesFound
		const buildings = this.mine.buildings()
		const reach = BASE_REACH * BASE_REACH
		// what takes deposits is the middle of a base; one within reach of an earlier one is of that base (a hall and what
		// stands on the mine beside it), not a base of its own
		const centres: EntityState[] = []
		for (const building of buildings) {
			const apart = this.hasRole(building, 'hall') ? HALL_REACH * HALL_REACH : reach
			if (!this.def(building).dropOff || centres.some((centre) => distSq(building, centre) < apart)) continue
			centres.push(building)
		}
		const members = new Map<number, EntityState[]>()
		for (const centre of centres) members.set(centre.id, [])
		for (const building of buildings) {
			let best: EntityState | undefined
			let bestDistance = reach
			for (const centre of centres) {
				const d = distSq(building, centre)
				if (d < bestDistance) {
					bestDistance = d
					best = centre
				}
			}
			// too far from every base to be of one: a base of its own, around it
			if (!best) {
				best = building
				centres.push(building)
				members.set(building.id, [])
			}
			members.get(best.id)!.push(building)
		}
		return (this.basesFound = centres.map((centre) => ({
			at: { x: centre.x, z: centre.z },
			centre,
			buildings: new UnitSet(this, members.get(centre.id))
		})))
	}

	/** The deposits near a base, in sight or remembered: what it gathers from */
	resourcesNear(base: Base | Vec2, radius = BASE_REACH): UnitSet {
		return this.resources.near('at' in base ? base.at : base, radius)
	}

	/**
	 * Where the game's money is mined, as the map shows them, under the fog too (`GameSession.mines`): what a computer
	 * player looks to for another hall. Where the session does not say, the deposits of the money it knows of
	 */
	mines(): readonly MineInfo[] {
		const known = this.session.can.computer?.mines()
		if (known) return known
		const money = this.registry.currency ?? this.registry.resources[0]?.id ?? ''
		return this.resources.ofResource(money).map((mine) => ({ id: mine.id, x: mine.x, z: mine.z }))
	}

	/** The creep camps of the map: where they are is part of the map, which everyone knows */
	camps(): readonly CampInfo[] {
		return this.session.camps()
	}

	/**
	 * The lanes of the map (`GameSession.lanes`: its paths with a spawner of each side at their ends), as the map shows
	 * them: none where the session does not say, or the map has none. Read once a think
	 */
	lanes(): readonly Lane[] {
		return (this.lanesFound ??= this.session.can.computer?.lanes() ?? [])
	}

	/** The regions of the map, by name, as the map was made */
	get regions(): readonly MapRegion[] {
		return this.session.regions
	}

	/** A region of the map, by name */
	region(name: string): MapRegion | undefined {
		return this.session.regions.find((region) => region.name === name)
	}

	/** Whether a point is in a named region of the map. False for a region the map does not have */
	inRegion(name: string, point: Vec2): boolean {
		const region = this.region(name)
		return !!region && inShape(region.shape, point)
	}

	/** An entity the map or the rules named (`world.named`), where the player knows of it: "the gate", "the hero" */
	named(name: string): EntityState | undefined {
		return this.namesMap.get(name)
	}

	/** What the game replicates to this player of an entity (`Component.replicate`), with the component's type */
	component<T, S = T>(entity: EntityState, component: Component<T, S>): S | undefined {
		return entity.components?.[component.id] as S | undefined
	}

	/** Whether the player could build this here, as far as it can tell: no on ground it has not explored */
	canPlace(unitType: string, point: Vec2): boolean {
		return this.session.canPlace(unitType, point)
	}

	/** The value of one of the game's layers of cells at a point (`Terrain.cells`, `CellLayerDef`): 0 where it is not painted */
	cellAt(layer: string, x: number, z: number): number {
		return this.session.terrain.cellAt(layer, x, z)
	}

	/** One of the game's layers of cells whole, row by row (`Terrain.cells`), to read and not to change: none where nothing is painted */
	cells(layer: string): Readonly<Uint8Array> | undefined {
		return this.session.terrain.cells[layer]
	}

	/** The route a unit would take, over the ground the player knows */
	findPath(from: Vec2, to: Vec2, flying?: boolean): Vec2[] | null {
		return this.session.findPath(from, to, flying)
	}

	/** What the view found of the roles, for the debug tools: each role and its types among the player's own */
	inspect(): Record<string, unknown> {
		const roles: Record<string, string[]> = {}
		for (const [role, types] of Object.entries(this.roles.report())) {
			const own = types.filter((type) => this.reachable.has(type))
			if (own.length) roles[role] = own
		}
		return { roles }
	}
}

/** The player's own state out of the snapshot: empty where the snapshot has none (a seat out of the game) */
function meOf(self: PlayerState | undefined, id: PlayerId): Me {
	const own = self?.own
	return {
		id,
		name: self?.name ?? '',
		team: self?.team ?? 0,
		...(self?.race !== undefined && { race: self.race }),
		defeated: self?.defeated ?? true,
		resources: own?.resources ?? {},
		supplyUsed: own?.supplyUsed ?? 0,
		supplyCap: own?.supplyCap ?? 0,
		...(own?.supplies && { supplies: own.supplies }),
		upkeep: own?.upkeep ?? { tier: 0, name: '', income: 1 },
		upgrades: own?.upgrades ?? {},
		researching: own?.researching ?? [],
		tech: own?.tech ?? [],
		heroes: own?.heroes ?? [],
		objectives: own?.objectives ?? [],
		...(own?.unlocks && { unlocks: own.unlocks }),
		...(own?.availability && { availability: own.availability })
	}
}

/** Whether two of what the game's `available` hook decided are the same: by type, either left out as none */
function sameAvailability(a: Record<string, boolean> | undefined, b: Record<string, boolean> | undefined): boolean {
	if (a === b) return true
	const keys = Object.keys(a ?? {})
	if (keys.length !== Object.keys(b ?? {}).length) return false
	return keys.every((key) => a![key] === b?.[key])
}
