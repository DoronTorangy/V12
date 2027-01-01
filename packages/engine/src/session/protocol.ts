import type { CameraOrder, SeatCamera } from '#engine/cameraOrders'
import type { SystemTiming } from '#engine/scheduler'
import type { PredictedPlace } from './predict'
import type { DataKind, DataValues } from '#engine/gameData'
import type { Logger } from '#engine/log'
import type { Command, ModCommand } from '#engine/commands'
import type { ChatAudience, PingId } from '#engine/talk'
import type { Cost, DamageType, EffectShape, ResourceId, Stats } from '#engine/defs'
import type { EntityId, PlayerId } from '#engine/entity'
import type { FormationUnit } from '#engine/formation'
import type { Vec2 } from '#engine/math'
import type { SaidLine } from '#engine/dialog'
import type { Message } from '#engine/messages'
import type { ObjectiveState, ObjectiveStatus } from '#engine/objectives'
import type { ShownTimer } from '#engine/timers'
import type { WorldSave } from '#engine/save'
import type { Registry } from '#engine/registry'
import type { Inspection, InspectTarget, LoggedEvent, WorldListing } from '#engine/inspect'
import type { Lane } from '#engine/lanes'
import type { MapCamera, MapDoodad, MapEnvironment, MapPath, MapRegion } from '#engine/map'
import type { Terrain } from '#engine/terrain'
import type { TerrainPatch } from '#engine/ground'
import type { MessageKind } from '#engine/world'
import type { ScoreLineState, ScoreState } from '#engine/score'

/**
 * What travels between the simulation and a player's screen.
 *
 * A client never touches the world. It gets snapshots of what its player is allowed
 * to know and sends commands back. Today both ends live in the same page, later the
 * simulation runs on a server, and nothing on the client has to change for that.
 * Everything in here is plain data for that reason: it has to survive being sent.
 */

/**
 * An item in a building's production queue, as the screen is told of it
 *
 * @beta
 */
export interface QueueItemState {
	/** What the item is: a unit being trained, an upgrade researched, a hero revived or a morph into another type */
	kind: 'unit' | 'upgrade' | 'revive' | 'morph'
	/** The id of the unit type, upgrade or hero the item makes */
	id: string
	/** 0..1 */
	progress: number
}

/**
 * An ability of the player's own unit as the owner's screen is told of it: level, cooldown, charges and autocast
 *
 * @beta
 */
export interface AbilityInfo {
	/** The ability's id */
	id: string
	/** The ability's level, from 1 */
	level: number
	/** Seconds until it can be used again */
	cooldown: number
	/** Uses left, of an ability with charges, while it holds fewer than it can (all of them when left out: `chargesLeft`) */
	charges?: number
	/** Seconds until the next use is back, while it holds fewer than it can */
	refill?: number
	/** Whether the ability is set to cast by itself */
	autocast: boolean
	/**
	 * What the game's `canCast` hook decided, where it is not what the declared costs say: a reason it cannot be used
	 * now, or null for one it can be used for all that ("free while Clearcasting"). Left out when there is nothing to add
	 */
	decided?: Message | null
	/** The game's own state of the ability (`AbilityState.data`), where it has any */
	data?: Record<string, unknown>
	/**
	 * Its window to be cast again, while it is open (`AbilityDef.recast`): seconds `left` of `total`, and how many
	 * recasts are left in it (`count`)
	 *
	 * @beta
	 */
	recast?: { left: number; total: number; count: number }
}

/**
 * An ability of a unit as everyone who sees it may be told (`RuleSettings.hud.shareAbilities`): what it is and its
 * level, and how much of its cooldown is left where the rules share that too
 *
 * @beta
 */
export interface SharedAbility {
	/** The ability's id */
	id: string
	/** Its level: 1 and up, those not learned are not told */
	level: number
	/**
	 * Seconds until it can be used again: with `shareAbilities: 'cooldowns'` alone. Whole seconds, rounded up, from a
	 * host (`quantize`): the plate counts down between
	 */
	cooldown?: number
}

/**
 * Something a unit carries
 *
 * @beta
 */
export interface CarriedItem {
	/** Which one of the unit's items, for commands */
	id: number
	/** The item type's id */
	item: string
	/** Uses left of the item */
	charges: number
	/** Seconds until it can be used again */
	cooldown: number
	/**
	 * Uses left of the ability it casts, where that has charges (`AbilityDef.charges`) and holds fewer than it can: all
	 * of them when left out. None, and it cannot be used until one comes back
	 */
	uses?: number
}

/**
 * What everyone who sees a unit is told of its items (`inventorySlots`' snapshot): what it carries; its owner and their
 * allies the slots too, for commands
 *
 * @beta
 */
export interface InventoryInfo {
	/** The items it carries, by id: anyone who sees the unit sees that */
	items: string[]
	/** One entry per slot, null for the empty ones: for its owner and their allies */
	slots?: (CarriedItem | null)[]
}

/**
 * What a worker's owner and their allies are told of what it carries (`gathering`'s snapshot)
 *
 * @beta
 */
export interface GatheringInfo {
	/** How much of it */
	carrying: number
	/** What it is that it carries, or last gathered. Null for a worker that has not gathered anything yet */
	kind: ResourceId | null
}

/**
 * What a building's owner and their allies are told of what it makes (`productionQueue`'s snapshot): its queue and where
 * what comes out goes; and everyone who sees it, how far it is in turning into another type
 *
 * @beta
 */
export interface ProductionInfo {
	/** What it makes, the first being made: for its owner and their allies */
	queue?: QueueItemState[]
	/** Where what it makes goes once out: for its owner and their allies */
	rally?: Vec2
	/** 0..1 while it turns into another type (`upgradeTo`, `UnitTypeDef.upgradesTo`): what every player who sees it sees */
	upgrade?: number
	/** The type it turns into, while it does */
	upgradeTo?: string
}

/**
 * An item lying on the ground
 *
 * @beta
 */
export interface GroundItemState {
	/** The ground item's id, which a pick-up order names */
	id: number
	/** The item type's id */
	item: string
	/** Where it lies, east-west */
	x: number
	/** Where it lies, north-south */
	z: number
}

/**
 * One item type a shop has for sale, with how many are left and how far the next is
 *
 * @beta
 */
export interface StockInfo {
	/** The item type's id */
	item: string
	/** How many are left. Left out for what a shop never runs out of */
	count?: number
	/** 0..1 towards the next one, when the shop is not full */
	restock: number
}

/**
 * A purchase of a hero's that its player may still undo (`purchases`, `undoBuy`), with the seconds left to
 *
 * @beta
 */
export interface PurchaseInfo {
	/** The purchase's id, what the `undoBuy` command names it by */
	id: number
	/** The item type's id */
	item: string
	/** Whole seconds left to undo it */
	left: number
}

/**
 * An ability a hero can put points into
 *
 * @beta
 */
export interface LearnableInfo {
	/** The ability's id */
	id: string
	/** The level it is at now, 0 when not learned */
	level: number
	/** The highest level the ability can be taken to */
	maxLevel: number
	/** Hero level needed for the next level of the ability */
	needs: number
	/** Whether a point can go into it right now */
	available: boolean
}

/**
 * A hero's experience: what it has, at what the level it is at started and at what the next one does (`HeroSent.xp`)
 *
 * @beta
 */
export interface XpInfo {
	/** Experience in total, whole */
	xp: number
	/** What the level it is at took */
	levelXp: number
	/** What the next level takes */
	nextXp: number
}

/**
 * A hero of the player, for the row of portraits. Fallen ones are in here too
 *
 * @beta
 */
export interface HeroSummary {
	/** The hero's entity id */
	id: number
	/** The hero's unit type id */
	type: string
	/** The hero's level */
	level: number
	/** Whether the hero is alive; a fallen one is in the row all the same */
	alive: boolean
	/** 0..1 */
	health: number
	/** The hero's mana now */
	mana: number
	/** Skill points the hero has not spent */
	points: number
	/** 0..1 while being brought back: at an altar, or coming back by itself (`respawnPack`) */
	reviving?: number
	/** Seconds until it comes back by itself, while it waits to (`respawnPack`) */
	respawnIn?: number
	/** What bringing it back would cost */
	reviveCost?: Cost
}

/**
 * The part of an entity only its owner and their allies get to know
 *
 * @beta
 */
export interface OwnEntityState {
	/** Another player's, which this one may command: its owner shares control with them (`world.shareControl`) */
	shared?: boolean
	/** Inside something, like a worker in a mine */
	hidden: boolean
	/** Type of the order being carried out */
	order: string | null
	/** What it is about to build, for a build order */
	build?: string
	/** Orders in the queue, the current one included */
	orders: number
	/** Whether the unit is set not to fight back or chase (passive stance) */
	passive: boolean
	/** Whether the unit is in a fight now */
	fighting: boolean
	/** Where it is walking to right now */
	goal?: Vec2
	/** Destinations of the orders waiting in the queue: none while nothing waits */
	waypoints?: Vec2[]
	/** The unit's abilities with their cooldowns and charges, for its owner's command card */
	abilities?: AbilityInfo[]
}

/**
 * A unit, building, resource or other entity as the screen is told of it
 *
 * @beta
 */
export interface EntityState {
	/** The entity's id, which commands and orders name it by */
	id: number
	/** The id of its unit type */
	type: string
	/** The player who owns it */
	owner: PlayerId
	/** Where it stands, east-west, in world units */
	x: number
	/** Where it stands, north-south, in world units */
	z: number
	/** The way it faces, in radians; 0 is along +z */
	facing: number
	/** Its health now */
	health: number
	/** The stats that are not what its type starts with. Whoever sees a unit can tell what it is capable of */
	stats?: Partial<Stats>
	/** What its shields still hold */
	shield?: number
	/** On its way through the air: from where to where, and how high it rises in between */
	leap?: { from: Vec2; to: Vec2; height: number }
	/** False for a structure that is out of sight and shown the way it was last seen */
	visible: boolean
	/** Left out when it is what the unit type says */
	maxHealth?: number
	/** Its mana now; left out when it has none */
	mana?: number
	/** Its largest mana when that is not what its type says */
	maxMana?: number
	/** Ids of the buffs on it */
	buffs?: string[]
	/** How many of each of its buffs that stack it carries, for the ones it carries any of */
	stacks?: Record<string, number>
	/**
	 * Seconds left of each of its `buffs`, in their order (whole seconds, rounded up, from a host: the plate counts
	 * down between); -1 for one kept up by an aura or a passive (`BuffInstance.kept`) or that lasts until it is
	 * taken off. Where the rules share them (`RuleSettings.hud.shareBuffTimes`)
	 *
	 * @beta
	 */
	buffTimes?: number[]
	/**
	 * The abilities it has learned, for whoever sees it, its side's or not, where the rules share them
	 * (`RuleSettings.hud.shareAbilities`). Its side has them in `own.abilities` all the same
	 *
	 * @beta
	 */
	abilities?: SharedAbility[]
	/** What is left in a resource */
	resource?: number
	/** The resource it stands on (`UnitTypeDef.builtOn`, a cursed mine on a gold mine), by id */
	on?: number
	/** Doing nothing until woken, like a creep sleeping through the night */
	asleep?: boolean
	/**
	 * It has an order to carry out: left out while it stands idle. What a cinematic's waits go by (`arrived`), for any
	 * unit it directs; anyone in sight of it can see it walk or swing
	 */
	busy?: boolean
	/** How big it is drawn, when that is not 1 */
	scale?: number
	/** Which of the models of its type it is drawn with, when the map says */
	look?: string
	/** Drawn as this type, in this owner's colour, while it is what its own type and owner say (`SpawnOptions.looksLike`) */
	likeness?: { type: string; owner: PlayerId }
	/** Seconds left and seconds in all, for what is gone by itself after a while, like a ward */
	lifetime?: { left: number; total: number }
	/**
	 * Invisible to enemies right now, or camouflaged (`BuffDef.camouflage`: seen by them only from near). Whoever gets this
	 * sees it all the same: it is theirs, or they found it, or they are near
	 */
	unseen?: boolean
	/** Components of game modules and mods that are sent to this player (see `Component.replicate`), by id */
	components?: Record<string, unknown>
	/** The name the map or the rules gave it (`world.named`), for whoever knows of it: "the gate", "the hero" */
	name?: string
	/** What only its owner and their allies are told of it */
	own?: OwnEntityState
}

/**
 * A player as the screen is told of them: name, team, colour, resources and their standing to the player it is for
 *
 * @beta
 */
export interface PlayerState {
	/** The player's id */
	id: PlayerId
	/** The name shown for the player */
	name: string
	/** The player's team number; players on one team are allies */
	team: number
	/** The player's colour as RGB, each 0..1 */
	color: [number, number, number]
	/** Whether the player is a neutral one, owner of mines and the like */
	neutral: boolean
	/** Whether they are the creeps: hostile to everyone, but no one's rival */
	creeps?: boolean
	/** The race they play (`raceOf`): left out in a game without races */
	race?: string
	/** Whether the player is out of the game */
	defeated: boolean
	/** What they are to the player the snapshot is for: by their teams, or as the rules set it (`setRelation`) */
	relation: 'self' | 'ally' | 'enemy' | 'neutral'
	/**
	 * What the player the snapshot is for shares with this ally (`shareWith`): their units' control, and their team's
	 * sight (always, for an ally of their team). Left out for who is not an ally
	 */
	shared?: { control: boolean; vision: boolean }
	/** Only filled in for the player the snapshot is for */
	own?: {
		/** What the player has of each resource, by resource id */
		resources: Record<ResourceId, number>
		supplyUsed: number
		supplyCap: number
		/** The game's other pools of supply, by name (`RuleSettings.supply.pools`): left out in a game with none */
		supplies?: Record<string, { used: number; cap: number }>
		/** What the size of the army costs in income */
		upkeep: { tier: number; name: string; income: number }
		upgrades: Record<string, number>
		researching: string[]
		/** Types of the finished buildings the player has, with what those count as */
		tech: string[]
		heroes: HeroSummary[]
		/** What the player is set to do, in a mission. Empty in a game without objectives */
		objectives: ObjectiveState[]
		/** The timers the rules show the player (`world.timers.show`): their words and the tick each goes off at */
		timers?: ShownTimer[]
		/**
		 * What the game's `requirement` hook decided, where it differs from what the requirements say (see
		 * `PlayerFacts.unlocks`): by unit or structure type, and `upgrade:<id>` for the next level. Left out without one
		 */
		unlocks?: Record<string, Message | null>
		/**
		 * What the game's `available` hook decided, where it differs from what their race says (see
		 * `PlayerFacts.availability`): by unit or structure type, and `upgrade:<id>`. Left out without one
		 */
		availability?: Record<string, boolean>
	}
}

/**
 * A projectile in flight as the screen is told of it: where it is, who shot it and what kind of damage it carries
 *
 * @beta
 */
export interface ProjectileState {
	/** The projectile's id */
	id: number
	/** Where it is, east-west, in world units */
	x: number
	/** Where it is, north-south, in world units */
	z: number
	/** The type of what shot it, known even when the shooter is out of sight: what it looks like */
	kind: string
	/** The player whose unit shot it */
	owner: PlayerId
	/** Whether the hit it carries is a critical one */
	crit: boolean
	/** The type of damage it deals on landing */
	damageType: DamageType
	/** A look the rules gave it (see `Projectile.look`) */
	look?: string
	/** Entity it was fired by, when that one is known to the player */
	source?: number
	/** Entity it is after, when that one is known to the player */
	target?: number
	/** Where it was fired from and where it comes down, for shots that are lobbed at a spot */
	from?: Vec2
	/** Where a lobbed shot comes down */
	to?: Vec2
}

/**
 * What an ability sent on its way, like a tornado
 *
 * @beta
 */
export interface MissileState {
	/** The missile's id */
	id: number
	/** The id of the ability that sent it */
	ability: string
	/** The level of the ability when it was sent */
	level: number
	/** Entity that sent it, when that one is known to the player */
	source?: number
	/** Where it is, east-west, in world units */
	x: number
	/** Where it is, north-south, in world units */
	z: number
	/** How far from its centre it hits things, in world units */
	radius: number
	/** The way it is heading, in radians */
	heading: number
	/** How far it is with taking shape, 0..1, while it has not set off yet */
	forming?: number
	/** How much of its way it has come, 0..1, for the ones that go a known way */
	progress?: number
	/** How high above the ground its arc carries it now, for what is thrown in one (`EffectFields.arc`) */
	arc?: number
	/** On its way back to the caster (`EffectFields.returns`): what is drawn of it may face the way it went out */
	returning?: boolean
	/** Its owner turns it as it flies (`EffectFields.steer`): told to its side alone, whose screen steers it (the `steer` command) */
	steered?: boolean
	/**
	 * Which effect of the ability it is, by its place there (`effectIndex`): what the screen draws it with
	 * (`AbilityLook.effects`). Left out for one not written in the ability
	 *
	 * @beta
	 */
	effect?: number
}

/**
 * An area of an ability on the ground the player is told of (`Snapshot.areas`): a zone for its life, or a delayed blast
 * until it goes off (a telegraph), with its shape (`EffectArea`), its place and the seconds left
 *
 * @beta
 */
export interface AreaState {
	/** A zone (`zone`), or effects that wait to go off there (`after`): `delayed` */
	kind: 'zone' | 'delayed'
	/** A zone's id, the same as long as it lasts. None for a delayed blast */
	id?: number
	/** The ability whose it is */
	ability: string
	/** The ability's level */
	level: number
	/** Which effect of the ability it is (the `zone`, the `after`), by its place there (`effectIndex`) */
	effect?: number
	/** Who cast it, where the player knows them */
	source?: number
	/** Its shape: circle, cone, line, rect, ring, arc or cross (`EffectCommon.shape`) */
	shape: EffectShape
	/** Where it is laid: its middle (circle, ring, rect, cross), or where it goes off from (cone, line, arc) */
	x: number
	/** Where it is laid along z */
	z: number
	/** The way it faces, radians as a unit's `facing` */
	heading: number
	/** Of a circle, a ring and an arc: how far out it reaches */
	radius: number
	/** Of a cone, a line, a rect and a cross: how long it is */
	length?: number
	/** Of a line, a rect and a cross: how far out on either side; of a ring and an arc, how thick */
	width?: number
	/** Of a cone and an arc: how wide it opens, in radians */
	angle?: number
	/** Seconds left: of a zone, until it ends; of a delayed blast, until it goes off */
	left: number
	/** Of the player's side */
	ours?: boolean
	/** The unit a zone goes with (`follow`) */
	follows?: number
	/** The name a delayed blast's arrival goes by (`impact`) */
	impact?: string
}

/**
 * What the players are told happened during a tick, which cannot be read from the state afterwards: each kind by its
 * `type` (design review E7). The engine's are told by its replications (`replicateEvent(key, type, tell)`, typed by
 * this entry); a pack's or a game's own added by declaration merging, as `OrderStates` is. A screen's handlers are
 * keyed by the same names (`SessionEventOf`)
 *
 * @beta
 */
export interface SessionEvents {
	/**
	 * Something died. What killed it (`killer`, `killerType`, `from`, where it stood) when the player sees it; how:
	 * an attack of the killer's, the blow's damage type, the ability, how much too much, a critical strike, and what
	 * the rules made of it (`how`, set in the `death` hook: `'exploded'`). For the screen to show it its way
	 */
	death: {
		type: 'death'
		id: number
		from?: Vec2
		killer?: number
		killerType?: string
		attack: boolean
		damageType?: DamageType
		ability?: string
		overkill?: number
		crit?: boolean
		how?: string
		/** Why, when it was not of damage (`DeathReason`): `cancelled`, `expired`, a game's own word */
		reason?: string
		/** The blow's words of the game's own (`DamageOptions.tags`) */
		tags?: string[]
	}
	/**
	 * Cells of one of the game's layers (`Terrain.cells`) were set to `value` (`world.setCells`): the session's ground has
	 * it already, for the screen to draw again. Told where the player's team sees the cells, and as they come into its sight
	 * where it does not (`TeamMemory.cells`): an observer is told of all. `over`: the seconds it eases into the value
	 * over, where the rules said (grass growing back); not said as cells come into sight. `seen`: they came into sight
	 * as they are, changed out of it before (a fire that burnt there a while): not as they change now
	 */
	cells: { type: 'cells'; layer: string; at: number[]; value: number; over?: number; seen?: true }
	/**
	 * A part of the ground was reshaped (`world.reshapeGround`, the editor's Play here): the session's ground has it
	 * already, for the screen to draw again. Told to everyone
	 */
	ground: { type: 'ground'; patch: TerrainPatch }
	/**
	 * Something the player does not see moved in a layer of cells where the player sees the ground (`ConcealmentOptions.rustle`):
	 * where, and whether it stepped in. Not who: for the screen to shake the bushes there
	 *
	 * @beta
	 */
	rustle: { type: 'rustle'; layer: string; x: number; z: number; entered?: boolean }
	/**
	 * A gust of wind the rules blew at a place the player sees (`gust`, `WindGust`): where, how far around, how hard,
	 * which way (outwards from its middle when left out) and for how long. For the screen to bend the grass and bushes
	 * there (`client.gust`)
	 *
	 * @beta
	 */
	gust: { type: 'gust'; x: number; z: number; radius: number; strength: number; around?: number; lasts?: number }
	/** What the map looks like beyond its ground, as it is now (`world.setEnvironment`), and the seconds to ease into it over */
	environment: { type: 'environment'; environment: MapEnvironment; over?: number }
	/**
	 * A definition changed while the game runs (`world.redefine`), a copy made with `copyOf`: a screen with a registry of
	 * its own puts it in. Told to everyone
	 */
	redefined: { type: 'redefined'; kind: DataKind; definition: string; values: DataValues }
	/** An attack started, at `target` when the player sees it */
	/** `weapon`: which of its attacks swings, by place (`UnitTypeDef.attacks`); the first when left out */
	attack: { type: 'attack'; id: number; target?: number; weapon?: number }
	/** An attack called off before its blow, of a unit the player sees (`swingCancelled`): the screen cuts it to the walk */
	attackCancelled: { type: 'attackCancelled'; id: number }
	/** Damage dealt to an entity the player sees: by whom when the player sees that too, with what, how much */
	damage: {
		type: 'damage'
		id: number
		amount: number
		damageType: DamageType
		source?: number
		sourceType?: string
		attack: boolean
		crit: boolean
		/** The ability that dealt it, where the player sees the source (`source`) */
		ability?: string
		tags?: string[]
	}
	/** Health given back to an entity the player sees */
	heal: { type: 'heal'; id: number; amount: number; source?: number }
	/**
	 * A buff put on an entity the player sees (`on`), put on again at another level (`renewed`), or taken off or run
	 * out. Once as it begins and once as it ends: a renewal at the same level is not told
	 */
	buff: { type: 'buff'; id: number; buff: string; on: boolean; level?: number; renewed?: boolean; source?: number }
	/**
	 * Something of another side went unseen before the player's eyes (`on`: invisible, camouflaged), out of the snapshot
	 * from here on, or came back into sight where it was unseen: for the screen to fade it out and in, where what leaves
	 * the snapshot otherwise (into the fog, a mine, a ship) goes at once. The player's own say it themselves
	 * (`EntityState.unseen`)
	 *
	 * @beta
	 */
	unseen: { type: 'unseen'; id: number; on: boolean }
	/** A unit came out of `building`, where the player sees that too */
	trained: { type: 'trained'; id: number; building?: number }
	/** A structure was put down to be built, to go up over `buildTime` seconds as builders work (`EntityState.construction`) */
	constructionStarted: { type: 'constructionStarted'; id: number; buildTime: number }
	/** A structure was finished (or put down whole, `UnitTypeDef.construction: 'instant'`) */
	built: { type: 'built'; id: number }
	/** A construction was called off by its owner: it dies next, its death's reason `cancelled` */
	constructionCancelled: { type: 'constructionCancelled'; id: number }
	/** A building started to turn into another type (`to`) over `time` seconds (`EntityState.upgrade`) */
	upgradeStarted: { type: 'upgradeStarted'; id: number; to: string; time: number }
	/** That was called off */
	upgradeCancelled: { type: 'upgradeCancelled'; id: number; to: string }
	/** An entity became another type (`from`: what it was): an upgrade done, a morph */
	morphed: { type: 'morphed'; id: number; from: string }
	/** A hero was brought back */
	revived: { type: 'revived'; id: number }
	/** An entity picked an item up */
	picked: { type: 'picked'; id: number; item: string }
	/** Research of the player or an ally finished */
	researched: { type: 'researched'; upgrade: string; level: number; building: number }
	/** A shot arrived: at its target when it had one, missing (`miss`), or struck critically */
	shot: { type: 'shot'; id: number; x: number; z: number; target?: number; miss: boolean; crit: boolean }
	/** A channelled ability started to be kept up (`on`, for `duration` seconds), or ended: done, or `interrupted` */
	channel: { type: 'channel'; id: number; ability: string; on: boolean; duration?: number; interrupted?: boolean }
	/** What an ability sent on its way struck an entity */
	missileHit: { type: 'missileHit'; missile: number; target: number }
	/** A critical strike landed on the entity */
	crit: { type: 'crit'; id: number; amount: number }
	/** An attack up a cliff went wide, at this spot */
	miss: { type: 'miss'; x: number; z: number }
	/** A shot that hits an area came down */
	impact: { type: 'impact'; x: number; z: number; radius: number }
	/** A worker struck what it is mending */
	work: { type: 'work'; id: number }
	/** A worker struck what it is gathering from */
	chop: { type: 'chop'; id: number; target: number }
	/** An ability went off. `radius` is there for the ones that hit an area */
	levelUp: { type: 'levelUp'; id: number; level: number }
	/** Experience a hero of the player's or an ally's earned, and the level it is at after it */
	xp: { type: 'xp'; id: number; amount: number; level: number }
	/**
	 * Mana of a unit of the player's or an ally's spent on a cast (`amount` below 0, `ability` the one cast) or given by
	 * an effect (above 0). Not regeneration
	 */
	mana: { type: 'mana'; id: number; amount: number; ability?: string }
	/** A pool of the game's own on a unit of the player's or an ally's changed (`resourceChanged`) */
	resource: { type: 'resource'; id: number; kind: string; amount: number; reason?: string }
	/** Gold for a kill */
	bounty: { type: 'bounty'; x: number; z: number; amount: number }
	/** Someone started to cast. `duration` is how long until it goes off */
	windup: { type: 'windup'; id: number; ability: string; level: number; x: number; z: number; duration: number }
	/** A wind-up called off before it went off (stunned, killed, ordered elsewhere): what it showed goes. `ability` where known */
	castCancelled: { type: 'castCancelled'; id: number; ability?: string }
	/** `id`: the caster, where the player sees it (not where only the spot is seen). `charged`: it went off charged, see `charge` on the ability */
	cast: { type: 'cast'; id?: number; ability: string; level: number; x: number; z: number; target?: number; radius?: number; charged?: boolean }
	/**
	 * What an ability set off arrived somewhere: a missile hit, a rush ended, the time was up. `id`: the caster, where the
	 * player sees it. `from`: where it went off from, when not the caster (a ball, a shadow: `EffectContext.origin`)
	 */
	strike: {
		type: 'strike'
		id?: number
		ability: string
		level: number
		x: number
		z: number
		target?: number
		radius?: number
		impact?: string
		from?: { x: number; z: number }
		/** Which effect of the ability arrived (a missile, a delay, a zone at its end), by its place there (`effectIndex`) */
		effect?: number
	}
	/** Something to tell the player. The client finds the words for it, see `Message` */
	message: { type: 'message'; message: Message; kind: MessageKind; seconds?: number }
	/** A command the player sent (`seq`, what `send` gave) was carried out: refused, with why, or not */
	command: { type: 'command'; seq: number; refusal?: Message }
	/** An objective of the player was given (`was` undefined), got further along, or was done or failed */
	objective: { type: 'objective'; objective: ObjectiveState; was?: ObjectiveStatus }
	/** Someone says a line to the player: who, what, and for how long (see `world.dialog`) */
	line: { type: 'line'; line: SaidLine }
	/** The line was skipped: it ends now */
	lineEnded: { type: 'lineEnded'; id: number }
	/** One of the view's cinematics plays (see `playCinematic`) */
	cinematic: { type: 'cinematic'; cinematic: string; hold: boolean; skippable: boolean; params?: Record<string, unknown> }
	/** The rules cue the cinematic playing (see `cueCinematic`) */
	cinematicCue: { type: 'cinematicCue'; cue: string; params?: Record<string, unknown> }
	/** The rules pan or shake this player's camera (see `cameraFor`) */
	camera: { type: 'camera' } & Pick<CameraOrder, 'pan' | 'shake'>
	/**
	 * One of the view's effects plays, as the rules said (`world.fx`): `id` is the rules' handle on it, `fx` its name,
	 * at a place (`x`, `y`, `z`) or on an entity (`on`, at a `point`), its knobs, the seed of its random parts
	 */
	fx: {
		type: 'fx'
		id: number
		fx: string
		x?: number
		y?: number
		z?: number
		on?: number
		point?: string
		params?: Record<string, unknown>
		seed: number
		overFog?: boolean
		/** The other end, for one drawn between two (`FxOptions.toward`): an entity, where the player knows it */
		toward?: number
		/** Or a place, east-west */
		tx?: number
		/** And north-south */
		tz?: number
	}
	/** An effect the rules played stops (`world.stopFx`) */
	fxStop: { type: 'fxStop'; id: number; fade?: number }
	/** A player of the side marked a spot of the map, or any player for everyone (`to`, see `ping`) */
	/** `by`: the name of who watches, for one of theirs (`to: 'observers'`) */
	ping: { type: 'ping'; player: PlayerId; x: number; z: number; kind: PingId; to: ChatAudience; by?: string }
	/** A line of chat for the player: of their side, or to everyone (see `chat`) */
	/** `by`: the name of who watches, for a line of theirs (`to: 'observers'`) */
	chat: { type: 'chat'; player: PlayerId; text: string; to: ChatAudience; by?: string }
	/** An event of the game's own that goes to the screen (see `defineEvent`): its id, and what it says */
	game: { type: 'game'; event: string; payload: unknown }
}

/**
 * Things that happened during a tick and cannot be read from the state afterwards: one of `SessionEvents`
 *
 * @beta
 */
export type SessionEvent = SessionEvents[keyof SessionEvents]

/**
 * How the game stands for the player
 *
 * @beta
 */
export type Outcome = 'playing' | 'victory' | 'defeat'

/**
 * Everything one player knows about the game at the end of a tick
 *
 * @beta
 */
export interface Snapshot {
	/** The tick number the snapshot was taken at */
	tick: number
	/**
	 * The switches of the debug tools as they stand, for a player who may use them (`world.debugPlayers`): `explored`,
	 * the whole map explored (`debug.explore`)
	 */
	debug?: { noCooldowns: boolean; noManaCosts: boolean; invulnerable: boolean; speed: number; explored?: boolean }
	/** Hour of the day, 0..24, in a game with days and nights */
	hour?: number
	/** How the game stands for the player: still playing, a victory or a defeat */
	outcome: Outcome
	/** The entities the player may know of, as of this tick */
	entities: EntityState[]
	/** Every player of the game, with what the receiving player may know of each */
	players: PlayerState[]
	/** Projectiles in flight the player can see */
	projectiles: ProjectileState[]
	/** Missiles in flight the player can see */
	missiles: MissileState[]
	/** Items on the ground, where the player can see the ground */
	items: GroundItemState[]
	/** Spots someone sees for a while. Everyone can tell, not only whoever it is */
	reveals: RevealState[]
	/**
	 * The areas of abilities on the ground the player is told of: zones and delayed blasts, their side's and others' where
	 * they see them. None when left out
	 *
	 * @beta
	 */
	areas?: AreaState[]
	/** Corpses where the player can see the ground, by the id of who died there (see `raiseDead`). None when left out */
	corpses?: CorpseState[]
	/** What happened since the last snapshot that the player is told of, oldest first */
	events: SessionEvent[]
	/** What the rules said of the player's camera that lasts, a part of the map it stays in (see `cameraFor`). None when they said none */
	camera?: SeatCamera
	/** What the game tells the player about itself, see `Rules.report` */
	report?: Record<string, unknown>
	/**
	 * The score of the players the player is told of (`RuleSettings.score`: `live`, then `end`), told again at most once
	 * in `refresh` seconds. None in a game that counts nothing
	 *
	 * @beta
	 */
	score?: ScoreState
	/**
	 * The score's timeline, of the same players: told again at each point of it (`ScoreSettings.every`)
	 *
	 * @beta
	 */
	scoreLine?: ScoreLineState
}

/**
 * A corpse as the player sees it: the id the unit had, of what type, where
 *
 * @beta
 */
export interface CorpseState {
	/** The id the unit had when alive */
	id: number
	/** The unit type it was */
	type: string
	/** Where it lies, east-west */
	x: number
	/** Where it lies, north-south */
	z: number
}

/**
 * A spot revealed to a team for a while, as the screen is told of it
 *
 * @beta
 */
export interface RevealState {
	/** The reveal's id */
	id: number
	/** Centre of the revealed spot, east-west */
	x: number
	/** Centre of the revealed spot, north-south */
	z: number
	/** How far from the centre it reveals, in world units */
	radius: number
	/** Seconds it goes on */
	left: number
	/** The player's team is the one that sees it */
	ours: boolean
}

/** A creep camp. Where they are is part of the map, which everyone knows */
/**
 * A deposit of the game's money, as the map shows it (`GameSession.mines`)
 *
 * @beta
 */
export interface MineInfo {
	/** The mine's entity id */
	id: number
	/** Where it stands, east-west */
	x: number
	/** Where it stands, north-south */
	z: number
}

/**
 * A camp of creeps as the player knows it: where, how strong and whether it is cleared
 *
 * @beta
 */
export interface CampInfo {
	/** The camp's id */
	id: number
	/** Where its middle is, east-west */
	x: number
	/** Where its middle is, north-south */
	z: number
	/** Levels of its creeps added up */
	level: number
	/** Whether the player has seen that the camp is empty */
	cleared: boolean
}

/**
 * What the player's team sees of the map. The arrays are per cell, row by row
 *
 * @beta
 */
export interface FogState {
	/** Cells across the map, east-west */
	width: number
	/** Cells across the map, north-south */
	depth: number
	/** Changes whenever the arrays did */
	version: number
	/** The whole map is lit, a debug switch */
	revealed: boolean
	/** Per cell, row by row: non-zero where the team sees the cell now */
	visible: Uint8Array
	/** Per cell, row by row: non-zero where the team has seen the cell at some time */
	explored: Uint8Array
}

type WithoutPlayer<T> = T extends unknown ? Omit<T, 'player'> : never

/**
 * A command as the client writes it. Who it comes from is decided by the session, never by the sender
 *
 * @beta
 */
export type PlayerCommand = WithoutPlayer<Command> | ModCommand

/**
 * Whether a command is one of the engine's of a kind, narrowed to its shape (`isCommand(sent, 'order')`: its units and
 * its order): what reads a command it did not write, a game's own (`ModCommand`) passed over
 *
 * @beta
 */
export function isCommand<K extends Command['type']>(command: PlayerCommand, type: K): command is Extract<WithoutPlayer<Command>, { type: K }> {
	return command.type === type
}

/**
 * What the debug tools of a client see of the simulation: an entity as the rules have it, and the events and hooks of
 * the last seconds. Plain data, as the snapshots are, so that it works the same with a simulation somewhere else: the
 * client says what it wants to follow, and reads what came back last
 *
 * @beta
 */
export interface SessionDebug {
	/** Follows an entity, a player or the world, or nothing. Its inspection comes back from then on */
	inspect(target: InspectTarget | null): void
	/** What is followed, as it stood when last heard of. Null when nothing is followed, or it is gone */
	readonly inspection: Inspection | null
	/** Changes a number, or a switch (a boolean), of what is followed, where its inspection shows it (`InspectedSection.path` and the key) */
	set(path: (string | number)[], value: number | boolean): void
	/** Whether the list of everything in the world comes back. Off until asked for: the world can be big */
	listing: boolean
	/** Every player and entity of the world, out of sight, hidden and scenery too, as when last heard of. Null while not listing */
	readonly world: WorldListing | null
	/** Whether the events and hooks are logged. Off until asked for: logging costs a little */
	logging: boolean
	/** The events and hooks of the last seconds, oldest first */
	log(): readonly LoggedEvent[]
	/** Forgets what was logged so far */
	clearLog(): void
}

/**
 * What a session can do besides being a seat, each where it can (`GameSession.can`): a game played in this page holds
 * its pace and saves, a game in a worker of it says its timing too, a seat a computer plays from serves its brain. Asked
 * for as `session.can.pace?.advance()`: there or not
 *
 * @beta
 */
export interface SessionCan {
	/** The pace, where it is this player's to set: a game played in this page, in its thread or in a worker of it */
	readonly pace?: SessionPace
	/** Saves of the world as it stands, and the last checkpoint: a game played in this page */
	readonly saves?: SessionSaves
	/** The debug tools' view of the simulation, where the session allows it */
	readonly inspect?: SessionDebug
	/** Where the time of a simulation run elsewhere in this page went of late: a worker (S54) */
	readonly timing?: SessionTiming
	/** What a computer player's brain reads besides the snapshot: a seat in the simulation's own thread */
	readonly computer?: SessionComputer
}

/**
 * The pace a session holds the game at (`SessionCan.pace`)
 *
 * @beta
 */
export interface SessionPace {
	/** 1 as it goes, 0 held (a pause menu, a cinematic that has the game wait) */
	speed: number
	/** Moves a held game on by `ticks` (one when left out): a step */
	advance(ticks?: number): void
}

/**
 * Saves of the world a session plays (`SessionCan.saves`)
 *
 * @beta
 */
export interface SessionSaves {
	/** A save of the world as it stands: at once in this thread, a message there and back in a worker */
	save(): Promise<WorldSave>
	/**
	 * The last moment the rules marked to start again from (`world.checkpoint`), with what it is called, and a save of
	 * the world as it stood: a scene can load it for "Retry from wave 6"
	 */
	readonly checkpoint?: { label: Message; save: WorldSave }
}

/**
 * Where the time of a simulation run elsewhere went of late (`SessionCan.timing`)
 *
 * @beta
 */
export interface SessionTiming {
	/**
	 * Milliseconds a tick took, evened out, the longest, what sending the page what changed took, what the page took to
	 * take it in, and each system's share (`world.scheduler.timing()`) while they are measured (`profile`)
	 */
	timing(): { tick: number; tickMax: number; send: number; receive?: number; systems?: SystemTiming[] } | undefined
	/** Measures the simulation's systems, or stops (it costs a little): what the stats window asks while it is open */
	profile?(on: boolean): void
}

/**
 * What a computer player's seat gives its brain besides the snapshot (`SessionCan.computer`)
 *
 * @beta
 */
export interface SessionComputer {
	/**
	 * Where the game's money is mined (a resource of `Registry.currency`: gold mines), as a player knows from the map,
	 * under the fog too: what a computer player looks to for another hall
	 */
	mines(): readonly MineInfo[]
	/** The lanes of the map (`lanesOf`), as everyone knows them from the map: what a computer player of lanes walks with its waves */
	lanes(): readonly Lane[]
	/**
	 * What happened since the last snapshot, not yet given in one: a copy. The brain's save keeps what it heard since it
	 * last thought (`restoreEvents`), so that a game loaded from the save hears it too
	 */
	pendingEvents(): SessionEvent[]
	/** Takes back what `pendingEvents` gave, ahead of what has happened since: in a game loaded from a save */
	restoreEvents(events: readonly SessionEvent[]): void
}

/**
 * A seat in a game: the only thing a client needs to play
 *
 * @beta
 */
export interface GameSession {
	/** The player this seat plays, or watches from the side of */
	readonly playerId: PlayerId
	/** The team of that player */
	readonly team: number
	/** The map and the game data are the same for everyone and known up front */
	readonly terrain: Terrain
	/**
	 * What the map looks like beyond its ground, for the screen: its water, sky, weather. Nothing when it does not say.
	 * As it was when the session began: what the rules change after comes as `environment` events
	 */
	readonly environment?: MapEnvironment
	/** The scenery of the map, for the screen: none when it has none (see `MapDoodad`) */
	readonly doodads: readonly MapDoodad[]
	/** The regions of the map, for the screen: what mist in places lies over by name (see `MapRegion`, `AreaRef`) */
	readonly regions: readonly MapRegion[]
	/** The views of the map saved under names, for cinematics and a player's first view (see `MapCamera`) */
	readonly cameras: readonly MapCamera[]
	/** The paths of the map (a road), for the screen: a cinematic's camera on a rail along one (see `MapPath`) */
	readonly paths: readonly MapPath[]
	/** The definitions of the game the session runs, the same for everyone */
	readonly registry: Registry
	/** Simulation ticks per second */
	readonly tickRate: number
	/**
	 * What the game says about what it does (`World.log`), where the session has it: a game played in the page. A
	 * server's game says it on the server, and a player is not given it
	 */
	readonly log?: Logger
	/**
	 * Why the game ended on an error in its rules, once it has (`World.failure`): what the player is told. A game that
	 * failed does not go on; a client says so, and offers what there is to offer
	 */
	readonly failure?: { message: string } | null
	/** How far the current frame is between the last two snapshots, 0..1 */
	readonly alpha: number

	/** State to start from */
	snapshot(): Snapshot
	/** Lets time pass. Returns the snapshots that came in since the last call, oldest first */
	update(dt: number): Snapshot[]
	/** Sends a command, to be carried out at the next tick. What it gives is told back with how it went (a `command` event) */
	send(command: PlayerCommand): number
	/** The player's team's fog now, per cell */
	fog(): FogState
	/** The creep camps the player knows of, with whether each is cleared */
	camps(): readonly CampInfo[]

	/** Whether the player could build this here, as far as they can tell */
	canPlace(unitType: string, point: Vec2): boolean
	/**
	 * Which cells of the ground a building would cover there are in the way, as far as the player can tell, row by row
	 * from its corner (`placementCells`): what a preview draws cell by cell. None for one built on a resource, or where
	 * the session does not say @beta
	 */
	placeCells?(unitType: string, point: Vec2): readonly boolean[] | undefined
	/**
	 * Where a group of units would stand if sent to a point in a formation, turned to face a way (`facing`: the way a
	 * right-click was dragged): the ghosts of that drag. By the formation's id, or the one the rules would pick (the
	 * session's own where it knows the rules, `rows` where not). Worked out from what the player's screen knows, over the
	 * ground the player knows; the `formation` hook does not run in it @beta
	 */
	formationPlaces?(
		units: readonly (FormationUnit & { readonly flying?: boolean })[],
		point: Vec2,
		facing?: number,
		formation?: string
	): Map<EntityId, Vec2>
	/** Route a unit would take, over the ground the player knows */
	findPath(from: Vec2, to: Vec2, flying?: boolean): Vec2[] | null

	/**
	 * What this kind of session can do besides being a seat (`SessionCan`): hold the pace, save, show the debug tools,
	 * tell its timing, serve a computer player. A seat over a wire can none of it; a game in this page most of it
	 */
	readonly can: SessionCan

	/** Whether the player only watches, and sees everything (every player's resources among it): see `LocalSession.observer` */
	readonly observer?: boolean
	/**
	 * Where the units are to be drawn that the session predicts (`ConnectOptions.predict`), as of the last `update`: in
	 * place of where the snapshots have them. Written over each frame. Nothing where a session predicts none
	 *
	 * @beta
	 */
	readonly predicted?: readonly PredictedPlace[]
	/** Milliseconds a message takes to the simulation and back, where it runs elsewhere. Nothing in the page */
	readonly ping?: number

	/** Stops the session and lets go of what it holds */
	dispose(): void
}

/**
 * The version of what goes over the wire between a host and its players: the messages here and in `session/remote.ts`,
 * and how deltas are made (`session/delta.ts`). The host says it in its welcome and a player says it when joining a
 * server; a player of another version is refused with a reason, not left to fail somewhere strange. Raised by one on
 * any change of their shape, which a game's own data (`Registry.dataHash`) does not show
 *
 * @beta
 */
export const PROTOCOL_VERSION = 13

/**
 * What a player is told when the host's version of the wire is not its own (`PROTOCOL_VERSION`)
 *
 * @internal
 */
export function protocolMismatch(host: unknown, player: number = PROTOCOL_VERSION): string {
	return `The host runs another version of the engine (protocol ${typeof host === 'number' ? host : 'unknown'}, this player's is ${player}): update the game`
}

/**
 * Reads a message that came over a wire: an object with a `type` that is a string, or nothing. What is not JSON, or is
 * JSON of another shape (`null`, a number, a list), is nothing, so that a peer that sends anything at all makes whoever
 * reads it drop the message, not fall over. The other fields are still the sender's word: check each before it is used
 *
 * @internal
 */
export function readMessage(text: string): ({ type: string } & Record<string, unknown>) | undefined {
	let message: unknown
	try {
		message = JSON.parse(text)
	} catch {
		return undefined
	}
	if (typeof message !== 'object' || message === null || Array.isArray(message)) return undefined
	const { type } = message as { type?: unknown }
	return typeof type === 'string' ? (message as { type: string } & Record<string, unknown>) : undefined
}

/**
 * A number that is a number: not `NaN`, not infinite, not a string of digits
 *
 * @internal
 */
export const isFiniteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

/**
 * A game of a server, as its list says it (`GET /games`): its room (what to connect to, `ws://host:port/<room>`; none for
 * a server of one game), the game and mode, where it is at, its seats taken and free, who watches, and its settings
 * (the map, among them, where the mode offers one)
 *
 * @beta
 */
export interface GameListing {
	/** The room name to connect to (`ws://host:port/<room>`); empty for a server of one game */
	room: string
	/** The id of the game module the room runs */
	game: string
	/** The id of the mode the game runs */
	mode: string
	/** Where the game is: in its lobby, on, or ended */
	phase: 'lobby' | 'game' | 'ended'
	/** Seats players hold, seats nobody holds a player could, seats the computer plays */
	players: number
	/** Seats nobody holds that a player could take */
	free: number
	/** Seats the computer plays */
	computer: number
	/** Connections watching without a seat */
	watchers: number
	/** The game's settings now, by name, such as the map */
	settings: Record<string, string>
	/** Whether it takes no new games: stopping */
	draining: boolean
	/** How its players are rated, on average, where the server keeps ratings (`Ratings`) */
	rating?: number
}

/**
 * A kind of game a server lets players make a room of, as its list says it (`GET /games`'s `kinds`): what to ask
 * `POST /games` for (`{ kind: id, settings }`), what it is called, and the settings it offers (a map, among them)
 *
 * @beta
 */
export interface GameKindListing {
	/** The kind's id, which `POST /games` is asked for as `kind` */
	id: string
	/** What the kind is called for players */
	name: string
	/** Where to wait to be matched with others for it (`ws://host:port/<queue>`), and how many wait now, of how many it takes. None without matchmaking */
	queue?: string
	/** How many players wait in the queue for this kind now */
	waiting?: number
	/** How many players it takes to make a room of this kind */
	needed?: number
	/** The settings the kind offers by name, each with its label, its options and its default */
	settings: Record<string, { label: string; options: string[]; default: string }>
}
