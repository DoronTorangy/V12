import type { MessageViewer } from './messages'
import {
	baseStats,
	builtSoFar,
	form,
	gathering,
	heroOfState,
	productionQueue,
	queueOf,
	upgradeOf,
	disguise,
	inventorySlots,
	snapshotOf,
	swingTiming,
	type CarriedItem,
	type FormSent,
	type GatheringInfo,
	type HeroSent,
	type DamageType,
	type Stats,
	type EntityState,
	type MissileState,
	type GroundItemState,
	type Outcome,
	type RevealState,
	type AreaState,
	type Placed,
	type PlayerId,
	type PlayerState,
	type PredictedPlace,
	type QueueItemState,
	type Rect,
	type Registry,
	type SessionEvent,
	type ScoreLineState,
	type ScoreState,
	type Snapshot,
	type UnitTypeDef,
	type Vec2
} from '@v12-engine/engine'
import { plays } from './colors'
import type { Rgb } from './render/kit'

/** Farther than anything walks, flies or rushes in one tick: a unit that moved this much was put there */
const JUMP = 2.5

/**
 * An entity as the player knows it. Positions of the last two snapshots are kept to draw the frames in between
 *
 * @public
 */
export class EntityView implements Placed {
	/** Where it is at the last snapshot, in cells; changed in place by `apply` */
	readonly pos: Vec2
	/** Where it was at the snapshot before, in cells, which a frame between two snapshots eases from */
	readonly prevPos: Vec2
	/** Which way it faces now, in radians */
	facing: number
	/** Which way it faced at the snapshot before, in radians, which a frame eases from */
	prevFacing: number
	private merged?: { from: Partial<Stats>; stats: Stats }
	/** The last snapshot it was in, see `GameState.apply` */
	seen = 0
	/**
	 * Has lost health, and shows it: worked out once a snapshot, for what asks every frame (the bars). What never
	 * shows its health (trees, mines, what cannot be hurt) is never hurt
	 */
	hurt = false
	/**
	 * Shown where the session predicts it (`GameSession.predicted`), not between the last two snapshots: `pos` is where it
	 * is drawn, `prevPos` where it was a tick before
	 */
	predicted = false

	constructor(
		/** The latest snapshot's state of the entity; `apply` replaces it */
		public state: EntityState,
		/** The unit type's definition it is made from, which the type's stats and looks come from */
		readonly def: UnitTypeDef,
		/** The game it is in, which the stats it starts with depend on */
		readonly game: Registry
	) {
		this.pos = { x: state.x, z: state.z }
		this.prevPos = { x: state.x, z: state.z }
		this.facing = this.prevFacing = state.facing
		this.hurt = this.isHurt()
	}

	private isHurt(): boolean {
		return !this.def.invulnerable && !this.isResource && this.health < this.maxHealth
	}

	/** Takes a new snapshot's state in: moves the previous position and facing back, and drops them to the new where it jumped or appeared */
	apply(state: EntityState): void {
		this.predicted = false
		this.prevPos.x = this.pos.x
		this.prevPos.z = this.pos.z
		this.prevFacing = this.facing
		// coming out of a mine is not a walk from where it went in, and neither is being somewhere else all of a sudden
		const jumped = Math.hypot(state.x - this.pos.x, state.z - this.pos.z) > JUMP
		const appeared = (this.state.own?.hidden && !state.own?.hidden) || jumped
		this.state = state
		this.hurt = this.isHurt()
		this.pos.x = state.x
		this.pos.z = state.z
		this.facing = state.facing
		if (appeared) {
			this.prevPos.x = state.x
			this.prevPos.z = state.z
			this.prevFacing = state.facing
		}
	}

	/**
	 * Nothing changed since the last snapshot: it is where it was, and is drawn there, not sliding again from where it
	 * stood before (which would start over with every snapshot that left it as it was, a shake)
	 */
	settle(): void {
		if (this.predicted) {
			// (where it was shown is not where the snapshot has it)
			this.predicted = false
			this.pos.x = this.state.x
			this.pos.z = this.state.z
			this.facing = this.state.facing
		}
		this.prevPos.x = this.pos.x
		this.prevPos.z = this.pos.z
		this.prevFacing = this.facing
	}

	/** Put where the session predicts it, `tick` seconds of its going behind it: everything that asks where it is sees it there */
	predict(place: PredictedPlace, tick: number): void {
		this.predicted = true
		this.pos.x = place.x
		this.pos.z = place.z
		this.prevPos.x = place.x - place.vx * tick
		this.prevPos.z = place.z - place.vz * tick
		this.facing = this.prevFacing = place.facing
	}

	/** The entity's id in the game, as `world.spawn` gave it */
	get id() {
		return this.state.id
	}

	/** The player who owns it */
	get owner() {
		return this.state.owner
	}

	/** Its health now */
	get health() {
		return this.state.health
	}

	/** Its largest health, from its state, or the type's base value where the state has none */
	get maxHealth() {
		return this.state.maxHealth ?? baseStats(this.def, this.game).health
	}

	/** Its largest mana, from its state, or the type's base value where the state has none */
	get maxMana() {
		return this.state.maxMana ?? baseStats(this.def, this.game).mana
	}

	/** What it is capable of right now, with everything that changes it counted in */
	get stats(): Readonly<Stats> {
		const { stats } = this.state
		if (!stats) return baseStats(this.def, this.game)
		// what is sent is only the stats that changed: every one of them is a number
		if (this.merged?.from !== stats) this.merged = { from: stats, stats: { ...baseStats(this.def, this.game), ...stats } as Stats }
		return this.merged.stats
	}

	/** Own units and buildings come with everything there is to know about them */
	get own() {
		return this.state.own
	}

	/**
	 * The slots of what it carries, null for an empty one: for the player's own and their allies' that carry items
	 * (`inventorySlots`)
	 *
	 * @beta
	 */
	get inventory(): (CarriedItem | null)[] | undefined {
		return snapshotOf(this.state, inventorySlots)?.slots
	}

	/**
	 * The items it carries, by id: anyone who sees it sees that (`inventorySlots`)
	 *
	 * @beta
	 */
	get carries(): readonly string[] | undefined {
		return snapshotOf(this.state, inventorySlots)?.items
	}

	/**
	 * What a worker of the player's or an ally's carries, and of what (`gathering`)
	 *
	 * @beta
	 */
	get load(): GatheringInfo | undefined {
		return snapshotOf(this.state, gathering)
	}

	/**
	 * What this player is told of a hero: its level, its experience (its side's, everyone's where the rules share it),
	 * its points and what it can learn (its side's). Undefined for what is no hero (`heroState`)
	 *
	 * @beta
	 */
	get hero(): HeroSent | undefined {
		return heroOfState(this.state)
	}

	/**
	 * The form a hero is in (`form`): what it was, what made it, until when, what it learns in it. Undefined for one that is itself
	 *
	 * @beta
	 */
	get form(): FormSent | undefined {
		return snapshotOf(this.state, form)
	}

	/**
	 * What a hero learns, in order: its form's while it is in one (`learnsOf`), its type's otherwise. Nothing for what is no hero
	 *
	 * @beta
	 */
	get learns(): readonly string[] {
		return this.form?.learns ?? this.def.hero?.learns ?? []
	}

	/**
	 * A hero's level: undefined for what is no hero (`heroState`)
	 *
	 * @beta
	 */
	get level(): number | undefined {
		return heroOfState(this.state)?.level
	}

	/** How big it is drawn */
	get scale() {
		return this.state.scale ?? 1
	}

	/** Which of the models of its type it is drawn with, when the map says */
	get look() {
		return this.state.look
	}

	/** The type and owner it is drawn as, when it is not its own (`SpawnOptions.looksLike`), or the face it wears before its enemies (`disguise`) */
	get likeness() {
		return snapshotOf(this.state, disguise) ?? this.state.likeness
	}

	/** A creep sleeping through the night */
	get asleep() {
		return this.state.asleep ?? false
	}

	/** In sight right now, as opposed to remembered */
	get inSight() {
		return this.state.visible
	}

	/** Invisible to enemies right now: it is the player's, or they found it */
	get unseen() {
		return this.state.unseen ?? false
	}

	/** Inside something, so not on the map */
	get hidden() {
		return this.state.own?.hidden ?? false
	}

	/** How far it is built, 0..1: undefined once it stands (`constructionSite`) */
	get construction(): number | undefined {
		return builtSoFar(this.state)
	}

	/** Whether it is finished and works: a building under construction is not */
	get operational() {
		return this.construction === undefined
	}

	/**
	 * What a building of the player's or an ally's makes, the first being made: empty for one that makes nothing, or
	 * another's (`productionQueue`)
	 *
	 * @beta
	 */
	get queue(): readonly QueueItemState[] {
		return queueOf(this.state)
	}

	/**
	 * Where what a building of the player's or an ally's makes goes once out (`productionQueue`)
	 *
	 * @beta
	 */
	get rally(): Vec2 | undefined {
		return snapshotOf(this.state, productionQueue)?.rally
	}

	/**
	 * The type it is turning into and how far, 0..1, for everyone who sees it: undefined for one that is not
	 * (`UnitTypeDef.upgradesTo`)
	 *
	 * @beta
	 */
	get upgrade(): { to: string; progress: number } | undefined {
		return upgradeOf(this.state)
	}

	/** Whether it is a unit (not a building or resource) */
	get isUnit() {
		return this.def.kind === 'unit'
	}

	/** Whether it is a building */
	get isBuilding() {
		return this.def.kind === 'building'
	}

	/** Whether it is a resource, such as a mine or a tree */
	get isResource() {
		return this.def.kind === 'resource'
	}

	/** Whether it is a building or a resource: anything that is not a unit */
	get isStructure() {
		return this.def.kind !== 'unit'
	}

	/** Its footprint on the ground as a rectangle around its position, in cells, or one of its radius where it has none */
	get rect(): Rect {
		const fp = this.def.footprint
		if (fp) return { x: this.pos.x, z: this.pos.z, hw: fp.w / 2, hd: fp.d / 2 }
		return { x: this.pos.x, z: this.pos.z, hw: this.def.radius, hd: this.def.radius }
	}

	/**
	 * How long its attack takes, the way the simulation times it: from the start of the swing to the hit (the windup),
	 * from one swing to the next, and how long it is held after the hit (`AttackDef.recovery`). Of its first attack, or
	 * the one at that place (`UnitTypeDef.attacks`)
	 */
	attackTiming(weapon = 0): { swing: number; period: number; recovery: number } | undefined {
		// the simulation's own formula, on the stats this screen was told
		const attack = this.def.attacks?.[weapon]
		const speed = attack?.stats?.speed ?? 'attackSpeed'
		return swingTiming(attack?.damagePoint ?? 0, baseStats(this.def, this.game)[speed] ?? 0, this.stats[speed] ?? 0, attack?.recovery)
	}

	/** Where the entity is in a frame between two ticks */
	/**
	 * Where it is drawn at `alpha` between the last two ticks. Into `out` when given, which is what the frame loop
	 * does: a new object for every entity every frame would be a lot of garbage
	 */
	at(alpha: number, out: Vec2 = { x: 0, z: 0 }): Vec2 {
		if (this.predicted) alpha = 1
		out.x = this.prevPos.x + (this.pos.x - this.prevPos.x) * alpha
		out.z = this.prevPos.z + (this.pos.z - this.prevPos.z) * alpha
		return out
	}
}

export interface ProjectileView {
	id: number
	x: number
	z: number
	prevX: number
	prevZ: number
	source?: number
	/** What it is after, when the player knows */
	target?: number
	/** Where it was fired from and where it comes down, for shots lobbed at a spot */
	from?: Vec2
	to?: Vec2
	/** The type of what shot it, whether or not the shooter is in sight */
	kind: string
	owner: PlayerId
	crit: boolean
	damageType: DamageType
	/** A look the rules gave it */
	look?: string
	/** The last snapshot it was in */
	seen: number
}

/** What an ability sent on its way, with where it was a tick ago */
export interface MissileView extends MissileState {
	prevX: number
	prevZ: number
	/** How high its arc carried it a tick ago */
	prevArc: number
	/** How much of its way it had come a tick ago */
	prevProgress?: number
	/** The last snapshot it was in */
	seen: number
}

/**
 * What a snapshot changed in the state, as `GameState.apply` gives it to renderers and the HUD
 *
 * @beta
 */
export interface StateChanges {
	/** Entities the snapshot has that the state did not */
	added: EntityView[]
	/** Entities the state had that the snapshot does not */
	removed: EntityView[]
	/** Those kept that the snapshot has another state for: the rest stand as they were, which a renderer need not look at again */
	changed: EntityView[]
	/** Shots that are gone: they arrived */
	landed: ProjectileView[]
	/** Events of the session that came in with the snapshot */
	events: SessionEvent[]
}

/**
 * The game as far as this client knows it, rebuilt from the snapshots of its session
 *
 * @beta
 */
export class GameState {
	/** Every entity the player knows, by id */
	readonly entities = new Map<number, EntityView>()

	/**
	 * Every entity shown takes its type as the registry has it now: after the game's definitions changed while it runs
	 * (a definition changed, a new version of the game taken)
	 */
	retype(): void {
		for (const view of this.entities.values()) {
			const def = this.registry.units.has(view.def.id) ? this.registry.unit(view.def.id) : undefined
			if (def && def !== view.def) (view as { def: UnitTypeDef }).def = def
		}
	}
	/** The players of the game as the last snapshot sent them, by id, in the colours the player chose */
	readonly players = new Map<PlayerId, PlayerState>()
	/** Shots in the air that hit when they arrive, by id */
	readonly projectiles = new Map<number, ProjectileView>()
	/** Missiles in the air, by id */
	readonly missiles = new Map<number, MissileView>()
	/** Items on the ground that are in sight */
	items: GroundItemState[] = []
	/** The ids of who left a corpse where the player sees, for as long as it lies there (see the engine's `raiseDead`) */
	readonly corpses = new Set<number>()
	/** Spots someone sees for a while */
	reveals: RevealState[] = []
	/** The areas of abilities on the ground the player is told of: zones and delayed blasts (`Snapshot.areas`) */
	areas: readonly AreaState[] = []
	/** The tick of the last snapshot */
	tick = 0
	/** Hour of the day, in a game with days and nights */
	hour: number | undefined = undefined
	/** The debug tools' switches, where the player may use them: see `Snapshot.debug` */
	debug: Snapshot['debug'] = undefined
	/** How the game stands for this player: `playing` until the rules end it */
	outcome: Outcome = 'playing'
	/** What the game told the player about itself in the last snapshot, see `Rules.report` */
	report: Record<string, unknown> = {}
	/** The score as the last snapshot told it (`Snapshot.score`): the same object while it was not told again */
	score: ScoreState | undefined = undefined
	/** The score's timeline as the last snapshot told it */
	scoreLine: ScoreLineState | undefined = undefined
	/**
	 * Counts the snapshots taken in. What was in the last one is stamped with it, and what is not stamped was not in
	 * it: that tells what left without building a set of everything that was there, every tick
	 */
	private snapshots = 0

	/** How many snapshots have been applied: goes up whenever what the screen knows may have changed */
	get version(): number {
		return this.snapshots
	}

	constructor(
		/** The registry of the game, for the definitions of its units */
		readonly registry: Registry,
		/** The player at this screen */
		readonly playerId: PlayerId,
		/** The player's team, as the last snapshot says: the rules may move them to another */
		public team: number
	) {}

	/** Takes a snapshot in: adds, updates and removes entities, missiles and players, and gives back what changed */
	apply(snapshot: Snapshot): StateChanges {
		const changes: StateChanges = { added: [], removed: [], changed: [], landed: [], events: snapshot.events }
		const now = ++this.snapshots
		this.tick = snapshot.tick
		this.team = snapshot.players.find((player) => player.id === this.playerId)?.team ?? this.team
		this.hour = snapshot.hour
		this.debug = snapshot.debug
		this.report = snapshot.report ?? {}
		this.score = snapshot.score
		this.scoreLine = snapshot.scoreLine
		this.outcome = snapshot.outcome
		this.items = snapshot.items
		this.corpses.clear()
		for (const corpse of snapshot.corpses ?? []) this.corpses.add(corpse.id)

		this.sent = snapshot.players
		this.takePlayers()

		// indexed loops, here and below: they run over every entity every tick, and make nothing
		const { entities } = snapshot
		let kept = 0
		for (let i = 0; i < entities.length; i++) {
			const state = entities[i]
			const view = this.entities.get(state.id)
			if (view && view.def.id === state.type) {
				// the very same state as last time: nothing happened to it, and it stands where it was drawn going to
				if (view.state !== state) {
					view.apply(state)
					changes.changed.push(view)
				} else view.settle()
				view.seen = now
				kept++
			} else {
				// a building that was upgraded is another thing to look at: out with the old
				if (view) changes.removed.push(view)
				const added = new EntityView(state, this.registry.unit(state.type), this.registry)
				added.seen = now
				this.entities.set(state.id, added)
				changes.added.push(added)
			}
		}
		// what was known and is not in the snapshot left it. Most ticks nothing did: everything known was kept, and
		// all there is besides is what was just added. Then there is no need to go through them all to find out
		if (kept + changes.added.length !== this.entities.size) {
			// by value: going through `[id, view]` pairs would make one for every entity
			for (const view of this.entities.values()) {
				if (view.seen === now) continue
				this.entities.delete(view.id)
				changes.removed.push(view)
			}
		}

		for (const p of snapshot.projectiles) {
			const known = this.projectiles.get(p.id)
			if (known) {
				known.prevX = known.x
				known.prevZ = known.z
				known.x = p.x
				known.z = p.z
				known.seen = now
			} else {
				const { id, x, z, source, target, from, to, kind, owner, crit, damageType, look } = p
				this.projectiles.set(id, { id, x, z, prevX: x, prevZ: z, source, target, from, to, kind, owner, crit, damageType, look, seen: now })
			}
		}
		for (const projectile of this.projectiles.values()) {
			if (projectile.seen === now) continue
			this.projectiles.delete(projectile.id)
			changes.landed.push(projectile)
		}

		for (const missile of snapshot.missiles) {
			const known = this.missiles.get(missile.id)
			if (known) {
				// where it was a tick ago, then everything it is now
				known.prevX = known.x
				known.prevZ = known.z
				// every field, the ones that are gone too: a missile that set off has nothing more to form
				known.source = missile.source
				known.x = missile.x
				known.z = missile.z
				known.radius = missile.radius
				known.heading = missile.heading
				known.forming = missile.forming
				known.prevProgress = known.progress
				known.progress = missile.progress
				known.prevArc = known.arc ?? 0
				known.arc = missile.arc
				known.returning = missile.returning
				known.seen = now
			} else this.missiles.set(missile.id, { ...missile, prevX: missile.x, prevZ: missile.z, prevArc: missile.arc ?? 0, seen: now })
		}
		for (const missile of this.missiles.values()) if (missile.seen !== now) this.missiles.delete(missile.id)
		this.reveals = snapshot.reveals
		this.areas = snapshot.areas ?? []
		return changes
	}

	/** Puts the units the session predicts where it has them (`GameSession.predicted`): every frame, after the snapshots are taken in */
	predict(places: readonly PredictedPlace[], tickRate: number): void {
		for (let i = 0; i < places.length; i++) this.entities.get(places[i].id)?.predict(places[i], 1 / tickRate)
	}

	/** Gives the entity with this id, or `undefined` for an unknown id or none */
	get(id: number | undefined): EntityView | undefined {
		return id === undefined ? undefined : this.entities.get(id)
	}

	/**
	 * The players' colours as the player chose them (`client.teamColors`): a colour for a player, by their place among
	 * those who play, or nothing for the game's. Set it, then `takePlayers` to have it now
	 */
	recolor?: (player: PlayerState, index: number) => Rgb | undefined
	/** The players as the last snapshot sent them, before any colour of the player's own */
	private sent: readonly PlayerState[] = []

	/** The players of the last snapshot, in the colours the player chose */
	takePlayers(): void {
		this.players.clear()
		let index = 0
		for (const player of this.sent) {
			const color = this.recolor && plays(player) ? this.recolor(player, index) : undefined
			if (plays(player)) index++
			this.players.set(player.id, color ? { ...player, color: [...color] } : player)
		}
	}

	/** Gives the state of a player by id; throws for an id the game has not */
	player(id: PlayerId): PlayerState {
		const player = this.players.get(id)
		if (!player) throw new Error(`Unknown player ${id}`)
		return player
	}

	/** Who is reading the game's words (`MessageViewer`): the player at this screen, by the race they play */
	get viewer(): MessageViewer {
		const race = this.players.get(this.playerId)?.race
		return race === undefined ? {} : { race }
	}

	/** The player at this screen, with the numbers only they get to see */
	get me() {
		return this.player(this.playerId).own!
	}

	/** Whether the entity is owned by the player at this screen */
	isMine(entity: EntityView): boolean {
		return entity.owner === this.playerId
	}

	/**
	 * Whether the player may command an entity: their own, and another's that shares control of it with them (the
	 * rules say so in its own state, `shared`). What selects, what the card is about, what a box takes
	 */
	mayCommand(entity: EntityView): boolean {
		return entity.owner === this.playerId || !!entity.own?.shared
	}

	/** Whether an entity is of an enemy of the player's: as the snapshot says, by teams or as the rules set it */
	isEnemy(entity: EntityView): boolean {
		return this.player(entity.owner).relation === 'enemy'
	}

	/** Whether an entity is the player's own or an ally's */
	isFriend(entity: EntityView): boolean {
		const { relation } = this.player(entity.owner)
		return relation === 'self' || relation === 'ally'
	}
}
