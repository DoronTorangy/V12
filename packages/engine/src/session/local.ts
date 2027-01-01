import { checkpoint as checkpointEvent } from '#engine/engineEvents'
import { minesFor } from '#engine/systems/economy'
import { paceOf, savesOf } from './can'
import { sameEntity } from './delta'
import type { Logger } from '#engine/log'
import type { MapCamera, MapDoodad, MapEnvironment, MapPath, MapRegion } from '#engine/map'
import { names } from '#engine/names'
import { campsFor } from '#engine/camps'
import { type Lane, lanesOf } from '#engine/lanes'
import { assertPlainData } from '#engine/debug'
import type { Entity, EntityId, PlayerId } from '#engine/entity'
import { heroSummaries } from '#engine/hero'
import type { Vec2 } from '#engine/math'
import { formationPreview, type FormationUnit } from '#engine/formation'
import { canPlaceStructure, placementCells } from '#engine/orders/build'
import type { Registry } from '#engine/registry'
import { decidedAvailability, decidedUnlocks, techOf } from '#engine/tech'
import type { Terrain } from '#engine/terrain'
import type { World } from '#engine/world'
import type {
	CampInfo,
	EntityState,
	FogState,
	GameSession,
	MineInfo,
	PlayerCommand,
	PlayerState,
	SessionEvent,
	Snapshot,
	SessionCan,
	SessionDebug
} from './protocol'
import type { Message } from '#engine/messages'
import { saveWorld, type WorldSave } from '#engine/save'
import type { TeamMemory } from './memory'
import { LocalDebug } from './debug'
import { deposit } from '../entity'
import { SessionView, type SnapshotField } from '#engine/replication'
import {
	checkTold,
	commonEntityState,
	commonStillTold,
	hasOnePlayersPart,
	playerEntityState,
	sharedStillTold,
	type Told,
	unseenByFoes
} from './entityState'
import { shownFx } from '#engine/effects'

/**
 * A seat at a world running in the same page. It does the job a server will do later:
 * run the simulation, and hand the player only what their team is allowed to know.
 */
/** The effects of the rules a player was shown that are kept, for a stop to be told to them: the latest so many */
const MOST_EFFECTS = 1024

/**
 * The events a computer player's seat hears (`forComputer`): the facts a brain reads and a save keeps for it (deaths,
 * damage, healing, pings, chat, the game's own events) and the answers to its commands. The rest is for a screen (an
 * attack's swing, a shot, a buff, a hammer blow, a line said), and a computer's seat is spared hearing it
 *
 * @beta
 */
export const COMPUTER_EVENTS: ReadonlySet<SessionEvent['type']> = new Set(['death', 'damage', 'heal', 'ping', 'chat', 'game', 'command'])

/**
 * What is told of each entity this round, for every session of a world, while a host sends to its seats
 * (`shareCaptures`), none otherwise: what everyone is told (`common`, by entity), and what the seats of one side are
 * (`sides`: by the side's key, `LocalSession.sideKey`, then by entity) where nothing of it is one player's
 */
interface Round {
	readonly common: Map<EntityId, EntityState>
	readonly sides: Map<string, Side>
}

/**
 * What the seats of a side are told this round, by entity: what nothing of is one player's (`all`), and of what is, the
 * first seat's (`alike`), which a seat told the very same takes as it is, so that the side's frames share their objects
 */
interface Side {
	readonly all: Map<EntityId, EntityState>
	readonly alike: Map<EntityId, EntityState>
	/** What its first seat saw (`LocalSession.capture`): the others of the side see the same, but what may be theirs alone */
	seen?: SideSeen
}

/**
 * What the first seat of a side saw this round: its entities, those of them in sight, and where in the list are those
 * whose description may be one player's (`LocalSession.isOnePlayers`), to be described again for each seat
 */
interface SideSeen {
	readonly entities: readonly EntityState[]
	readonly inSight: ReadonlySet<EntityId>
	readonly mine: readonly number[]
	/** What stands unseen where the side sees the ground (`LocalSession.unseen`) */
	readonly unseen: ReadonlySet<EntityId>
}
const SHARED = new WeakMap<World, Round>()

/**
 * From here until `endSharedCaptures`, the sessions of the world describe each entity once between them (what
 * everyone is told; what is one player's goes on a copy): for a host's round of sending, where every seat is captured
 * from the same world. Not while the world changes: what was described is said again
 *
 * @internal
 */
export function shareCaptures(world: World): void {
	SHARED.set(world, { common: new Map(), sides: new Map() })
}

/** @internal */
export function endSharedCaptures(world: World): void {
	SHARED.delete(world)
}

/**
 * A `GameSession` over a world in the same process: steps it from real time, takes a player's snapshots of it and sends their commands into it
 *
 * @beta
 */
export class LocalSession implements GameSession {
	/** The ground of the world, for the client to draw and ask about */
	readonly terrain: Terrain
	/** The map's look (sky, mist, light), when the world was made from a map that has one */
	readonly environment?: MapEnvironment
	/** The map's scenery objects, which have no life at runtime */
	readonly doodads: readonly MapDoodad[]
	/** The map's named regions */
	readonly regions: readonly MapRegion[]
	/** The map's named camera positions */
	readonly cameras: readonly MapCamera[]
	/** The map's named paths */
	readonly paths: readonly MapPath[]
	/** The definitions of the game the world runs: unit types, abilities, orders and the rest */
	readonly registry: Registry
	/** Simulation ticks per second of the world */
	readonly tickRate: number
	/** How far, 0..1, the time is between the last tick and the next, for the client to blend its drawing by; 1 when paused */
	alpha = 1
	/** What the world says (`World.log`): a session in the page has it, and the client shows it with its own */
	get log(): Logger {
		return this.world.log
	}
	/** Why the game ended on an error, once it has (`World.failure`) */
	get failure(): { message: string } | null {
		return this.world.failure
	}
	/** Simulation speed multiplier, 0 pauses. A debug control, a real server sets the pace itself */
	speed = 1

	private accumulator = 0
	/** Whether the team saw the whole map at the last snapshot (the debug switch): what it saw then only is forgotten after */
	private wasRevealed = false
	/** What the player's team remembers, or an observer's own (`SessionView.memory`) */
	private get memory(): TeamMemory {
		return this.view.memory
	}
	/** Ids of what made it into the snapshot being put together as in sight. Kept to be cleared, not made anew */
	private inSight = new Set<EntityId>()
	/** The same of the snapshot before it: what of it went unseen since is told (`tellUnseen`) */
	private wasInSight = new Set<EntityId>()
	/** Others' that stand unseen where the player sees the ground, as of the last snapshot: never told as such */
	private unseen: ReadonlySet<EntityId> = new Set()
	/** The names the map or the rules gave entities, by id, as of the snapshot being put together (`world.named`) */
	private readonly namesNow = new Map<EntityId, string>()
	private readonly disposers: (() => void)[] = []
	private pendingCheckpoint?: Message
	/** The label and save taken at the last tick that a checkpoint was asked for, for the game to be taken back to */
	checkpoint?: { label: Message; save: WorldSave }
	/** The debug tools over this session's world */
	readonly debug: LocalDebug
	/** Its pace, saves of its world, the debug tools' view, and what a computer player's brain reads (`SessionCan`) */
	readonly can: SessionCan = {
		pace: paceOf(this),
		saves: savesOf(this),
		inspect: undefined,
		computer: {
			mines: () => this.mines(),
			lanes: () => this.lanes(),
			pendingEvents: () => this.pendingEvents(),
			restoreEvents: (events) => this.restoreEvents(events)
		}
	}
	/**
	 * Who only watches, and sees everything: every entity, the whole map, every player's resources and heroes. From
	 * `playerId`'s side all the same (who is an ally, an enemy). For a server's watchers, whose commands go nowhere
	 */
	readonly observer: boolean
	/**
	 * Whose seat is a computer player's (`forComputer`): its snapshots leave out projectiles, missiles, corpses, reveals
	 * and the events a brain never reads, and it listens for none of those, so twelve computers cost the world less
	 */
	readonly forComputer: boolean
	/** The seat's side of the world: whose it is, what they may know, what was told to them since the last snapshot */
	readonly view: SessionView

	constructor(
		/** For tools and tests. Clients have no business here, they go through the session */
		readonly world: World,
		/** The player whose seat this is, from whose side the snapshots are taken */
		readonly playerId: PlayerId,
		/**
		 * `debug`: the player may use the debug commands (see `world.debugPlayers`). `ownsWorld`: the world is the
		 * session's, and goes with it (`dispose`): for a game played in the page, where the session is all the screen
		 * holds of it. Not for a world others play too, or one that goes on after this session (a host's seats, the computer's).
		 * `forComputer`: the seat is a computer player's, and its snapshots carry what a brain reads and none of what a
		 * screen needs (`COMPUTER_EVENTS`): cheaper to take, and fewer of the world's events to hear.
		 * `mostEffects` (`@beta`): how many of the effects the rules play are kept for their stop, 1024 when left out
		 */
		options: { observer?: boolean; debug?: boolean; ownsWorld?: boolean; forComputer?: boolean; mostEffects?: number } = {}
	) {
		this.observer = options.observer ?? false
		this.ownsWorld = options.ownsWorld ?? false
		this.forComputer = options.forComputer ?? false
		this.view = new SessionView(world, playerId, {
			observer: this.observer,
			forComputer: this.forComputer,
			mostEffects: options.mostEffects ?? MOST_EFFECTS
		})
		if (options.debug) world.debugPlayers.add(playerId)
		this.terrain = world.terrain
		this.environment = world.map.environment
		this.doodads = world.map.doodads
		this.regions = world.map.regions
		this.cameras = world.map.cameras
		this.paths = world.map.paths
		this.registry = world.registry
		this.tickRate = world.tickRate
		this.debug = new LocalDebug(world)
		;(this.can as { inspect?: SessionDebug }).inspect = this.debug

		const { events } = world
		const { view } = this
		// what the seat hears of the world, each told as what emits it says (`replicateEvent`): a computer's seat only what
		// a brain reads (`COMPUTER_EVENTS`), so that it is told of nothing it throws away, and the world's events have fewer
		// listeners for each computer seated
		for (const replication of world.registry.replications) {
			if (!this.hears(replication.as)) continue
			this.disposers.push(
				events.on(replication.event as never, (payload: unknown) => {
					const said = replication.tell(payload, view)
					if (said) view.events.push(said)
				})
			)
		}
		// saved once the tick is over, with everything in it settled
		this.disposers.push(events.on(checkpointEvent, ({ label }) => (this.pendingCheckpoint = label)))
		// the game's own, to whom it says: those of this world's game (`Rules.events`), whichever they turn out to be
		if (this.hears('game'))
			this.disposers.push(
				events.watch((type, payload) => {
					if (typeof type !== 'string') return
					const audience = world.registry.event(type)?.replicate
					if (!audience) return
					if (audience !== 'everyone' && !audience(payload, view)) return
					if (this.world.checks.events) assertPlainData(payload, `Event "${type}"`)
					view.events.push({ type: 'game', event: type, payload })
				})
			)
	}

	/** Whether the seat is told of events of a kind: a player's seat of all of them, a computer's of what a brain reads */
	private hears(kind: SessionEvent['type']): boolean {
		return !this.forComputer || COMPUTER_EVENTS.has(kind)
	}

	/** The player's team: theirs now, as the rules may move them to another (`setTeam`) */
	get team(): number {
		return this.view.team
	}

	private isAlly(owner: PlayerId): boolean {
		return this.view.isAlly(owner)
	}

	/** Whether the player's team sees a spot of the map right now: an observer sees all of it */
	private sees(x: number, z: number): boolean {
		return this.view.sees(x, z)
	}

	/**
	 * How many effects of the rules are kept for their stop to be told (`mostEffects`), for a test of the bound
	 *
	 * @internal
	 */
	get keptEffects(): number {
		return shownFx(this.view).size
	}

	/** Whether the player's team can see the entity right now */
	private knows(entity: Entity): boolean {
		return this.view.knows(entity)
	}

	/**
	 * What everyone in sight of an entity is told of it this tick, the same for every seat: worked out once for all
	 * the sessions of a world while a host's round of sending is on (`shareCaptures`), else for this session alone
	 */
	private common(entity: Entity): EntityState {
		const shared = SHARED.get(this.world)?.common
		const known = shared?.get(entity.id)
		if (known) return known
		const name = this.namesNow.get(entity.id)
		// what was told last, as long as it still says the truth of it: most of what is in sight stands as it stood
		const { told } = entity
		const state = told && commonStillTold(this.world, entity, told, name) ? told : (entity.told = commonEntityState(this.world, entity, name))
		shared?.set(entity.id, state)
		return state
	}

	/**
	 * What this player was told of each entity last (`Told`), to be told again while it holds (`tell`): with the entity,
	 * gone with it
	 */
	private readonly told = new WeakMap<Entity, Told>()

	/**
	 * What this player is told of an entity: what everyone is (`common`, shared between the seats of a host), and on a
	 * copy of it what is this player's to know: an illusion's lifetime on its own side, the components replicated to it
	 * and what they make of themselves for it, and its own part (`own`) for an ally's. Last time's objects wherever
	 * nothing changed (`playerEntityState`)
	 */
	private tell(entity: Entity): EntityState {
		const shared = this.common(entity)
		const before = this.told.get(entity)
		const state = playerEntityState(this.view, entity, shared, before)
		if (this.world.checks.snapshots) checkTold(this.view, entity, state, this.namesNow.get(entity.id))
		this.keep(entity, shared, state)
		return state
	}

	/** Remembers what the player was told of an entity (`told`) */
	private keep(entity: Entity, shared: EntityState, state: EntityState): void {
		const told = this.told.get(entity)
		if (!told) this.told.set(entity, { shared, state })
		else {
			told.shared = shared
			told.state = state
		}
	}

	/**
	 * What this player is told of an entity (`tell`), once for the seats of a side told the same while a host's round
	 * of sending is on (`Round.sides`): the side's object, which this seat remembers as its own, is this seat's too
	 */
	private describe(entity: Entity): EntityState {
		const side = this.sideNow
		if (!side) return this.tell(entity)
		if (this.isOnePlayers(entity)) {
			const state = this.tell(entity)
			const first = side.alike.get(entity.id)
			if (!first) side.alike.set(entity.id, state)
			else if (first !== state && sameEntity(first, state)) {
				this.keep(entity, this.common(entity), first)
				return first
			}
			return state
		}
		const known = side.all.get(entity.id)
		if (known) {
			this.keep(entity, this.common(entity), known)
			return known
		}
		const state = this.tell(entity)
		side.all.set(entity.id, state)
		return state
	}

	/**
	 * What the seats of this one's side are told alike this round (`Round.sides`), by entity: none outside a host's round.
	 * Set as the capture starts (`capture`)
	 */
	private sideNow: Side | undefined

	/**
	 * Which seats are told the same of an entity where nothing of it is one player's: an observer's, or a team's with the
	 * same allies among the players (relations are a pair of players', not a team's)
	 */
	private sideKey(): string {
		if (this.observer) return 'observer'
		let key = `team ${this.team}:`
		for (const player of this.world.players.keys()) key += this.isAlly(player) ? '1' : '0'
		return key
	}

	/**
	 * Whether what this player is told of an entity is theirs alone, not their side's: a component replicated to its owner
	 * or shaping itself for each player (`Component.snapshot`), or control of another's unit shared with this player
	 */
	private isOnePlayers(entity: Entity): boolean {
		if (hasOnePlayersPart(this.world, entity)) return true
		return entity.owner !== this.playerId && !this.observer && this.isAlly(entity.owner) && this.world.mayCommand(this.playerId, entity)
	}

	/** Where in the list being captured are those that may be one player's (`SideSeen.mine`): while the first seat of a side captures */
	private mineNow: number[] | undefined

	/**
	 * What the team remembers of a structure is every teammate's to be told, not this seat's: without the parts of the
	 * description shaped for one player (components replicated to the owner, or made by their `snapshot` for whoever is
	 * told), which the seat that happened to see it first would otherwise give to the whole team
	 */
	private forTeam(entity: Entity, state: EntityState): EntityState {
		if (!state.components || !hasOnePlayersPart(this.world, entity)) return state
		const components: Record<string, unknown> = {}
		for (const [id, part] of Object.entries(state.components)) {
			const component = this.world.registry.component(id)
			if (component?.replicate === 'owner' || (component?.replicate && component.snapshot)) continue
			components[id] = part
		}
		return { ...state, components }
	}

	/** Adds what the player sees of an entity in sight to the snapshot, and remembers structures for when they are out of sight */
	private see(entity: Entity, out: EntityState[], remembered: Record<EntityId, EntityState>): void {
		const before = remembered[entity.id]
		// trees and mines rarely change: what was said about them last time is said again, as it is (a tree that burns
		// is told again as its fire changes: `sharedStillTold`)
		const kept = entity.isResource && before?.visible && before.resource === entity.get(deposit)?.amount && sharedStillTold(entity, before)
		const state = kept ? before : this.describe(entity)
		if (!kept && this.mineNow && (this.isAlly(entity.owner) || hasOnePlayersPart(this.world, entity))) this.mineNow.push(out.length)
		out.push(state)
		this.inSight.add(entity.id)
		if (entity.isStructure && !this.isAlly(entity.owner)) {
			if (state !== before) remembered[entity.id] = this.forTeam(entity, state)
		} else if (before) delete remembered[entity.id]
	}

	/** Throws when what was taken to be in sight is not what testing every entity gives. See `debugChecks` */
	private checkSight(): void {
		for (const entity of this.world.entities.values()) {
			if (!entity.alive || this.knows(entity) === this.inSight.has(entity.id)) continue
			const said = this.inSight.has(entity.id) ? 'in sight' : 'out of sight'
			throw new Error(`Snapshot for player ${this.playerId} has ${entity.def.id}#${entity.id} ${said}, it is not`)
		}
	}

	/** The scenery the player's team sees right now */
	private *sceneryInSight(): Iterable<Entity> {
		const { world } = this
		// a team that sees the whole map sees all of it. Only for players who are out and a debug switch
		if (this.observer || world.fog.isRevealed(this.team)) {
			for (const entity of world.entities.values()) if (entity.scenery) yield entity
		} else yield* world.sceneryInSight.get(this.team) ?? []
	}

	/**
	 * On a map explored from the start (or where the rules have it known all the same, `FogSettings.startKnown`), what stands on it and belongs to no player (trees, mines, rocks, neutral
	 * buildings, the creeps' own) known to the team from the first snapshot, as it stands, out of sight: the genre's melee
	 * maps. Once for a team (`TeamMemory.startKnown`); units, and players' buildings, only once seen
	 */
	private knowStart(remembered: Record<EntityId, EntityState>): void {
		const { world } = this
		if (this.observer || !(world.fog.exploredFromStart || world.settings.fog?.startKnown)) return
		const memory = this.memory
		if (memory.startKnown) return
		memory.startKnown = true
		for (const entity of world.entities.values()) {
			if (!entity.alive || !entity.isStructure || this.inSight.has(entity.id) || remembered[entity.id]) continue
			const owner = world.players.get(entity.owner)
			if (!owner?.neutral && !owner?.creeps) continue
			remembered[entity.id] = { ...this.forTeam(entity, this.describe(entity)), visible: false }
		}
	}

	private capture(): Snapshot {
		const { world } = this
		const round = SHARED.get(world)
		if (round) {
			const key = this.sideKey()
			let side = round.sides.get(key)
			if (!side) round.sides.set(key, (side = { all: new Map(), alike: new Map() }))
			this.sideNow = side
		} else this.sideNow = undefined
		const remembered = this.memory.structures
		// what is named, by id, for `describe`: the names are few, and looked up for every entity in sight
		this.namesNow.clear()
		if (world.states.has(names)) for (const [name, id] of Object.entries(world.state(names))) this.namesNow.set(id, name)
		const seen = this.sideNow?.seen
		const entities = seen ? this.seeAsSide(seen) : this.seeAll(remembered)
		if (this.world.checks.sight) this.checkSight()
		if (seen) return this.finish(entities)
		this.knowStart(remembered)
		// the fog back after it was lifted: what was seen only while it was (ground never explored) is not known after all
		const revealed = this.observer || world.fog.isRevealed(this.team)
		if (this.wasRevealed && !revealed) {
			const nobodys = (owner: PlayerId) => world.players.get(owner)?.neutral || world.players.get(owner)?.creeps
			for (const [key, state] of Object.entries(remembered)) {
				if (world.settings.fog?.startKnown && nobodys(state.owner)) continue
				if (!this.inSight.has(Number(key)) && !world.fog.isExplored(this.team, state.x, state.z)) delete remembered[Number(key)]
			}
		}
		this.wasRevealed = revealed
		// Structures that are not in sight are shown the way they were last seen. That goes for the ones that were
		// destroyed out of sight too: they stay on the map until someone looks at the spot again. Where the rules keep
		// nothing of what was seen (`FogSettings.explored: 'nothing'`), out of sight is forgotten
		const forget = world.settings.fog?.explored === 'nothing' && !revealed
		for (const [key, state] of Object.entries(remembered)) {
			const id = Number(key)
			if (this.inSight.has(id)) continue
			if (forget) {
				delete remembered[id]
				continue
			}
			if (!world.get(id) && this.sees(state.x, state.z)) {
				delete remembered[id]
				continue
			}
			// made once, when it leaves the view
			const memory = state.visible ? { ...state, visible: false } : state
			if (memory !== state) remembered[id] = memory
			entities.push(memory)
		}
		if (this.sideNow) this.sideNow.seen = { entities: [...entities], inSight: new Set(this.inSight), mine: this.mineNow ?? [], unseen: this.unseen }
		this.mineNow = undefined
		return this.finish(entities)
	}

	/** The entities in sight, and what the side remembers out of it, as the first seat of a side (or a seat on its own) sees them */
	private seeAll(remembered: Record<EntityId, EntityState>): EntityState[] {
		const { world } = this
		const entities: EntityState[] = []
		const unseen = new Set<EntityId>()
		const telling = this.hears('unseen')
		this.lookAgain()
		this.mineNow = this.sideNow ? [] : undefined
		// what acts or changes by itself is looked at one by one
		for (const entity of world.units.values()) {
			if (!entity.alive) continue
			if (this.knows(entity)) this.see(entity, entities, remembered)
			else if (telling && !entity.hidden && this.sees(entity.pos.x, entity.pos.z) && unseenByFoes(world, entity)) unseen.add(entity.id)
		}
		this.tellUnseen(unseen)
		// Scenery (a map can have thousands of trees) never moves, so it only comes into sight or goes out of it when
		// the fog is worked out again. The fog system keeps what each team sees of it, instead of every tree being tested here
		for (const entity of this.sceneryInSight()) {
			if (entity.alive && entity.scenery) this.see(entity, entities, remembered)
		}
		return entities
	}

	/** What was in sight kept as what was, and nothing in sight yet: for the next snapshot to fill */
	private lookAgain(): void {
		const before = this.wasInSight
		this.wasInSight = this.inSight
		this.inSight = before
		before.clear()
	}

	/**
	 * Says what went unseen since the last snapshot of what was in sight in it, and what came back into sight where it was
	 * unseen (`SessionEvents.unseen`). Never of one that was not in sight before: that it is there is not theirs to know
	 */
	private tellUnseen(unseen: ReadonlySet<EntityId>): void {
		for (const id of unseen) if (this.wasInSight.has(id)) this.view.events.push({ type: 'unseen', id, on: true })
		for (const id of this.unseen) if (this.inSight.has(id)) this.view.events.push({ type: 'unseen', id, on: false })
		this.unseen = unseen
	}

	/**
	 * What another seat of the side saw this round, as this one sees it: the same, but what may be this player's alone
	 * described again for them. The side's memory is the first seat's to keep
	 */
	private seeAsSide(seen: SideSeen): EntityState[] {
		const entities = [...seen.entities]
		this.lookAgain()
		for (const id of seen.inSight) this.inSight.add(id)
		this.tellUnseen(seen.unseen)
		for (const at of seen.mine) entities[at] = this.describe(this.world.get(entities[at].id)!)
		// as the first seat did, what was seen only while the fog was lifted is no longer known
		this.wasRevealed = this.observer || this.world.fog.isRevealed(this.team)
		return entities
	}

	/** The rest of a snapshot, round its entities: the players, and every feature's part (`SnapshotField`) */
	private finish(entities: EntityState[]): Snapshot {
		const { world } = this
		const players: PlayerState[] = []
		for (const player of world.players.values()) {
			const state: PlayerState = {
				id: player.id,
				name: player.name,
				team: player.team,
				color: player.color,
				neutral: player.neutral,
				creeps: player.creeps || undefined,
				...(player.race !== undefined && { race: player.race }),
				defeated: player.defeated,
				relation:
					player.id === this.playerId
						? 'self'
						: world.areAllies(this.playerId, player.id)
							? 'ally'
							: world.areEnemies(this.playerId, player.id)
								? 'enemy'
								: 'neutral'
			}
			if (state.relation === 'ally' && !player.neutral && !this.observer) {
				const me = world.player(this.playerId)
				state.shared = {
					control: world.sides.controlOf(this.playerId).includes(player.id),
					vision: me.team === player.team || world.sides.visionOf(me.team).includes(player.team)
				}
			}
			// an observer is told every player's
			if (player.id === this.playerId || (this.observer && !player.neutral)) {
				state.own = {
					resources: { ...player.resources },
					supplyUsed: player.supplyUsed,
					supplyCap: player.supplyCap,
					...(Object.keys(player.supplies).length > 0 && { supplies: structuredClone(player.supplies) }),
					upkeep: world.settings.economy.upkeep(world, player.id),
					upgrades: Object.fromEntries(player.upgrades),
					researching: [...player.researching],
					tech: [...techOf(world, player.id)],
					heroes: heroSummaries(world, player.id),
					// copies: the snapshot is the player's to keep, and the objectives go on changing
					objectives: world.objectives.of(player.id).map((objective) => structuredClone(objective)),
					...(world.timers.shownTo(player.id).length && { timers: world.timers.shownTo(player.id) })
				}
				if (world.hooks.has('requirement') && player.id === this.playerId) state.own.unlocks = decidedUnlocks(world, player.id)
				if (world.hooks.has('available') && player.id === this.playerId) {
					const availability = decidedAvailability(world, player.id)
					if (availability) state.own.availability = availability
				}
			}
			players.push(state)
		}

		// the rest is each feature's to say (`SnapshotField`): before the entities where it says, the rest after the players
		const { view } = this
		const snapshot = { tick: world.tick } as Snapshot
		const parts = world.registry.snapshotFields
		const take = (part: SnapshotField) => {
			const value = part.capture(view)
			if (value !== undefined) (snapshot as unknown as Record<string, unknown>)[part.key] = value
		}
		for (const part of parts) if (part.head) take(part)
		snapshot.entities = entities
		snapshot.players = players
		for (const part of parts) if (!part.head) take(part)
		return snapshot
	}

	/** Takes a snapshot of the world as the seat sees it now, without stepping */
	snapshot(): Snapshot {
		return this.capture()
	}

	/**
	 * Moves the game on by `ticks` at the next update, however fast it goes: a step of a paused game (`speed` 0), as
	 * an editor's Step does. Ticks asked for while it runs are taken on top of its pace
	 */
	advance(ticks = 1): void {
		this.accumulator += this.world.dt * Math.max(0, Math.floor(ticks))
	}

	/** A save of the world as it stands (`saveWorld`): at once, as a promise for what a session elsewhere answers later */
	save(): Promise<WorldSave> {
		try {
			return Promise.resolve(saveWorld(this.world))
		} catch (error) {
			return Promise.reject(error)
		}
	}

	/**
	 * Runs the game on by itself, a tick at a time, as fast as the page can, until `until` holds of the world, `most`
	 * ticks have run, the game is over, or `deadline` (`performance.now()`'s) is past: what an editor's "Play to" does a
	 * slice a frame, its pace and `advance` aside. The ticks are the same ticks the game runs at its own pace, so the
	 * same game comes to the same moment. What happened in them is in the next snapshot (`update`), as after a slow frame.
	 * `until` is asked before the first tick too: what holds already runs none
	 */
	runUntil(until: (world: World) => boolean, options: { most?: number; deadline?: number } = {}): { ticks: number; reached: boolean; over: boolean } {
		const { world } = this
		const most = options.most ?? Infinity
		const deadline = options.deadline ?? Infinity
		let ticks = 0
		const over = () => world.failure !== null || world.winner !== null
		while (!until(world)) {
			if (ticks >= most || over()) return this.ran(ticks, false, over())
			// the clock looked at every few ticks: a tick is a fraction of a millisecond, a look is not free
			if (ticks % 8 === 7 && performance.now() > deadline) return this.ran(ticks, false, false)
			this.tickOnce()
			ticks++
		}
		return this.ran(ticks, true, over())
	}

	/** What `runUntil` gives back, the debug tools' view brought up to date where it ran */
	private ran(ticks: number, reached: boolean, over: boolean): { ticks: number; reached: boolean; over: boolean } {
		if (ticks) {
			this.debug.refresh()
			this.ranOn = true
		}
		return { ticks, reached, over }
	}

	/** Whether `runUntil` ran ticks since the last update: its next snapshot describes them, paused or not */
	private ranOn = false

	/** A tick of the world, and the checkpoint it marked saved as the world stood at its end, not at the end of the frame */
	private tickOnce(): void {
		this.world.step()
		if (this.pendingCheckpoint) {
			this.checkpoint = { label: this.pendingCheckpoint, save: saveWorld(this.world) }
			this.pendingCheckpoint = undefined
		}
	}

	/**
	 * Spreads a tick's work over two frames, for a session stepped by the frames that draw it: the tick is run in one, and
	 * described (its snapshot, and all a client does with it) in the next. So that what moves goes on evenly, `alpha` is
	 * then about a frame behind: a tick is told of as the time shown comes to it. The ticks are the same, at the same
	 * times; only when they are told of is not. Only above 90 frames a second: with fewer there is time for a tick in one
	 * frame, and a frame behind is longer. There, and while the game is paused, a tick is told of in the frame it ran in, as
	 * without this
	 *
	 * @beta
	 */
	spreadTicks = false
	/** How far the time shown is behind the world's, in the world's seconds: what the frames last take, come to slowly */
	private behind = 0
	private pace = 0
	/** What a frame last took on the screen's clock, smoothed, and whether that is few enough seconds to spread ticks */
	private frameTook = 0
	private quick = false
	/** Whether a tick was run that no snapshot told of yet (`spreadTicks`) */
	private untold = false

	/** Whether a tick was run whose snapshot is still to come, at the next `update` (`spreadTicks`) @internal */
	get owing(): boolean {
		return this.untold
	}

	/** How far behind the time shown is to be from this frame on, a frame of `dt` seconds, `step` of the world's */
	private fallBehind(dt: number, step: number): number {
		if (!this.spreadTicks) return (this.behind = this.pace = this.frameTook = 0)
		if (step <= 0) return this.behind
		this.frameTook = this.frameTook ? this.frameTook + (dt - this.frameTook) * 0.1 : dt
		// (on and off a little apart: a screen of 90 a second is not now the one, now the other)
		this.quick = this.frameTook < 1 / (this.quick ? 88 : 92)
		this.pace = this.pace ? this.pace + (step - this.pace) * 0.1 : step
		// (a game sped up until its frames are most of a tick has a tick in each: nothing to spread)
		const wanted = this.quick && this.pace <= this.world.dt * 0.6 ? this.pace * 1.02 : 0
		// a twentieth slower or faster than the time goes until it is there: too little to see
		const most = step * 0.05
		return (this.behind += Math.min(Math.max(wanted - this.behind, -most), most))
	}

	/** The world as it stands, told of: the debug tools' view with it */
	private tellTick(): Snapshot {
		this.untold = false
		this.debug.refresh()
		return this.capture()
	}

	/** Adds `dt` real seconds (scaled by `speed`) and steps the world one tick for each tick's worth; returns a snapshot of how it stands after, or none when nothing happened */
	update(dt: number): Snapshot[] {
		const { world } = this
		const ranOn = this.ranOn
		const waited = this.untold
		let stepped = ranOn || waited
		this.ranOn = false
		// slowed down or paused here (tests, tools), and by the game's speed (`debug.speed`)
		this.accumulator += dt * this.speed * world.cheats.speed
		if (world.cheats.speed === 0 && this.speed > 0 && world.debugWaiting) this.accumulator += world.dt
		const told: Snapshot[] = []
		// (a tick not told of yet, and the next one due: the one first)
		if (this.untold && this.accumulator >= world.dt) told.push(this.tellTick())
		let ran = false
		while (this.accumulator >= world.dt) {
			this.tickOnce()
			this.accumulator -= world.dt
			stepped = ran = true
		}
		const pace = this.speed * world.cheats.speed
		const shown = this.accumulator - this.fallBehind(dt, dt * pace)
		// the time shown is not at the last tick yet: told of in the frame it is. One that waited a frame is not kept
		// waiting for a hair, which is the clock's: the next tick may be due by then
		if (stepped && !ranOn && pace > 0 && shown < (ran ? 0 : -this.pace * 0.05) && !world.failure) {
			this.untold = true
			this.alpha = Math.max(1 + shown / world.dt, 0)
			return told
		}
		this.alpha = pace > 0 ? Math.max(shown, 0) / world.dt : 1
		// When a slow frame had several ticks to catch up on, only how things stand after the last one is described:
		// the client would throw the ones in between away. What happened in them is in the events, which pile up until then.
		// With no tick, what was said between ticks (talk, carried out at once: RV14) goes in a snapshot of the same tick
		if (!stepped) return this.view.events.length ? [this.capture()] : []
		told.push(this.tellTick())
		return told
	}

	/** Sends a command. `seq` is the sender's own number for it, for a host passing on what a remote player numbered */
	send(command: PlayerCommand, seq = ++this.lastSeq): number {
		// the seat decides who is speaking, whatever the message claims
		this.world.issue({ ...command, player: this.playerId, seq } as Parameters<World['issue']>[0])
		return seq
	}

	/**
	 * The number of the last command sent: a computer's seat keeps it through a save, so the commands it sends after a
	 * load are numbered as they would have been
	 *
	 * @beta
	 */
	lastSeq = 0

	/** The seat's team's fog as cells, visible and explored */
	fog(): FogState {
		const { fog } = this.world
		const cells = fog.cells(this.team)
		return {
			width: fog.width,
			depth: fog.depth,
			version: fog.version,
			revealed: this.observer || fog.isRevealed(this.team) || !cells,
			visible: cells?.visible ?? new Uint8Array(0),
			explored: cells?.explored ?? new Uint8Array(0)
		}
	}

	/** Where the game's money is mined, as the map shows it, seen or not (`GameSession.mines`, `minesFor`) */
	mines(): readonly MineInfo[] {
		return minesFor(this.view)
	}

	/** The lanes of the map, as the map shows them (`GameSession.lanes`) */
	lanes(): readonly Lane[] {
		return lanesOf(this.world)
	}

	/** The camps as the player knows them (`GameSession.camps`, `campsFor`): worked out once a tick */
	camps(): readonly CampInfo[] {
		return campsFor(this.view)
	}

	/** Whether the player could place a building of this type at the point now, seen as their team sees the ground */
	canPlace(unitType: string, point: Vec2): boolean {
		return this.registry.units.has(unitType) && canPlaceStructure(this.world, this.registry.unit(unitType), point, this.playerId, true)
	}

	/** Which cells of a building's ground are in the way for the player: taken, or not explored by their team (`placementCells`) */
	placeCells(unitType: string, point: Vec2): readonly boolean[] | undefined {
		if (!this.registry.units.has(unitType)) return undefined
		const { world } = this
		const { team } = world.player(this.playerId)
		return placementCells(
			this.registry.unit(unitType),
			point,
			(x, z) => world.grid.canPlace(x, z, 1, 1),
			(x, z) => world.fog.isExplored(team, x + 0.5, z + 0.5)
		)
	}

	/** Where a group would stand sent to a point in a formation, the rules' own pick when none is named (`GameSession.formationPlaces`) */
	formationPlaces(units: readonly (FormationUnit & { readonly flying?: boolean })[], point: Vec2, facing?: number, formation?: string): Map<EntityId, Vec2> {
		const { world } = this
		const id = formation ?? world.settings.movement.formation(world, units.flatMap((unit) => world.get(unit.id) ?? []), { type: 'move', point })
		return formationPreview(this.registry, units, point, world, id, facing)
	}

	/** A path between two points on the ground, or in the air when `flying`; null when there is none */
	findPath(from: Vec2, to: Vec2, flying = false): Vec2[] | null {
		return (flying ? this.world.air : this.world.nav).findPath(from, to)
	}

	/** What happened since the last snapshot, not yet given in one: a copy, for a computer's save */
	pendingEvents(): SessionEvent[] {
		return structuredClone(this.view.events)
	}

	/** Takes back what `pendingEvents` gave, ahead of what has happened since: in a game loaded from a save */
	restoreEvents(events: readonly SessionEvent[]): void {
		this.view.events = [...structuredClone(events), ...this.view.events]
	}

	/** Whether the world goes with the session */
	private readonly ownsWorld: boolean

	/** Stops the session's listeners and debug tools, and the world too when the session owns it */
	dispose(): void {
		for (const dispose of this.disposers.splice(0)) dispose()
		this.debug.dispose()
		if (this.ownsWorld) this.world.dispose()
	}
}
