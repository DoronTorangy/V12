import {
	cellsChanged,
	groundReshaped,
	checkpoint,
	commandHandled,
	commandRejected,
	entityRemoved,
	environmentChanged,
	messageSent,
	worldFailed
} from '#engine/engineEvents'
import { Life } from './life'
import { dashing } from './dashing'
import { Sight } from './sight'
import { Sides } from './sides'
import { Clock } from './clock'
import { Spawning } from './spawning'
import { constructionSite } from './systems/construction'
import { cellsIn, rememberUnseenCells } from './cellLayers'
import { executeCommand, type IssuedCommand } from './commands'
import type { Camp } from './camps'
import type { ChatAudience, PingId } from './talk'
import { checksOf, type DebugChecks } from './debug'
import {
	type AbilityDef,
	type AttackDef,
	type Cost,
	type DamageType,
	type EffectDef,
	type EffectOf,
	isScenery,
	type MorphBack,
	type ResourceId
} from './defs'
import { detection, Entity, type EntityId, exposure, type ItemInstance, type PlayerId } from './entity'
import { EntityIndex } from './entityIndex'
import { type ErrorPolicy, type ErrorSite, GameEnded, modOfPart, type RejectedKind, siteKey, siteOf, siteWords, type WorldFailure } from './errors'
import { Emitter } from './events'
import { coreHooks } from './features'
import { errorFields, Logger, type LogLevel, rootLogger } from './log'
import { type AnyHook, type HookDef, Hooks } from './hooks'
import { FogOfWar } from './fog'
import { BuildGrid } from './grid'
import type { Vec2 } from './math'
import { AirNavigation, LayeredNavigation } from './navigation/air'
import type { SidePaths } from './navigation/sidePaths'
import type { Navigation } from './navigation/navigation'
import { Player, type PlayerInit, type SpentOn } from './player'
import type { Registry, System } from './registry'
import { groundSpeedOn, hasGroundSpeeds, slowsOnFoot, stopsOnFoot } from './groundSpeed'
import type { RuleSettings } from './rules'
import { Scheduler } from './scheduler'
import { Score } from './score'
import { Computers } from './computers'
import { type Component, StateStore } from './components'
import { type Message, type MessageRef, toMessage } from './messages'
import { Rng } from './rng'
import { settleRaces } from './races'
import { tunableChanged, tunings } from './tunables'
import { type DataKind, type DataValues, definitionChanged, definitionIn, mergeValues, redefineIn, redefinitions } from './gameData'
import { SightStops } from './sightStops'
import { SpatialIndex } from './spatial'
import { type GroundItem } from './items'
import { statsOf } from './stats'
import type { Terrain } from './terrain'
import { applyTerrainPatch, type GroundBase, onlyPaints, type TerrainPatch } from './ground'
import { type AreaDef, type AreaShape, Areas } from './areas'
import { queryWorld, type WorldQuery } from './query'
import { Dialog, type SaidLine } from './dialog'
import { Objectives, type ObjectiveState, type ObjectiveStatus } from './objectives'
import { coreTimers, type SequenceDef, Sequences } from './sequences'
import { helpListeners } from './orders/idle'
import { type TimerDef, Timers } from './timers'
import type { ListenerDef } from './events'
import type { Trace } from './inspect'
import type { CameraOrder } from './cameraOrders'
import type { WindGust } from './foliage'
import type { CinematicChoice, CinematicCue, CinematicCueSent, CinematicEnded } from './cinematics'
import { type FxCue, type FxOptions, playFx, stopFx } from './effects'
import { mapInfo, names, WorldMap } from './names'
import type { MapEnvironment } from './map'
import { type PrefabDef, type SpawnedPrefab, spawnPrefab, type SpawnPrefabOptions } from './prefabs'

/**
 * What two players are to each other, when set apart from their teams (`World.setRelation`)
 *
 * @beta
 */
export type PlayerRelation = 'ally' | 'enemy' | 'neutral'

/**
 * A shot in flight to a target or a point; it deals its damage when it lands (`world.projectiles`)
 *
 * @beta
 */
export interface Projectile {
	/** The projectile's id, from `world.newId` */
	id: number
	/** The entity that fired it */
	source: EntityId
	/** The player whose unit fired it, who is credited with what it does */
	owner: PlayerId
	/** The entity it is after; 0 or gone for a shot that hits an area */
	target: EntityId
	/** Where it is now, east-west, in world units */
	x: number
	/** Where it is now, north-south, in world units */
	z: number
	/** Where it was at the last tick, east-west, for the screen to blend by */
	prevX: number
	/** Where it was at the last tick, north-south, for the screen to blend by */
	prevZ: number
	/** Where it is heading. Follows the target while it lives */
	tx: number
	/** The north-south coordinate it is heading for */
	tz: number
	/** World units it flies per second */
	speed: number
	/** The damage it deals on landing */
	damage: number
	/** The type of damage it deals */
	type: DamageType
	/** Whether the hit is a critical one */
	crit: boolean
	/** Fired uphill and going to miss: it flies all the way and does nothing when it comes down */
	miss: boolean
	/** Where it was fired from */
	sx: number
	/** North-south coordinate it was fired from */
	sz: number
	/** Set for shots that hit an area instead of a target */
	splash?: { radius: number; fells: boolean; targets?: AttackDef['targets'] }
	/** What it looks like, when the rules say: a look of the shooter's visual, for the screen (a flaming arrow) */
	look?: string
	/** The type of what shot it: the screen draws it so, even once the shooter is gone or out of sight */
	kind: string
	/** Words of the game's own about it, which its damage carries (see `BeforeAttack.tags`) */
	tags?: string[]
	/** How what it kills dies, for the screen (see `AttackDef.how`) */
	how?: string
	/** Which of its shooter's attacks it is of, by place (`UnitTypeDef.attacks`): the first when left out */
	weapon?: number
}

/**
 * What an ability sent on its way: it travels in a line and does something to everything it passes through
 *
 * @beta
 */
export interface Missile {
	/** The missile's id, from `world.newId` */
	id: number
	/** The player whose unit sent it */
	owner: PlayerId
	/** The caster entity that sent it */
	source: EntityId
	/** The id of the ability it was sent by */
	ability: string
	/** The ability's level when it was sent */
	level: number
	/** Where it is now, east-west, in world units */
	x: number
	/** Where it is now, north-south, in world units */
	z: number
	/** Where it was at the last tick, east-west */
	prevX: number
	/** Where it was at the last tick, north-south */
	prevZ: number
	/** Direction, of length 1 */
	dx: number
	/** North-south part of its direction */
	dz: number
	/** World units it travels per second */
	speed: number
	/** How far it still goes */
	left: number
	/** Seconds until it sets off, and how long that took in all */
	delay: number
	/** Seconds it takes to take shape before it sets off: `delay` starts from it and counts down */
	forms: number
	/** How far from its path it hits things, in world units */
	radius: number
	/** The missile effect of the ability that made it, which says what it does to what it hits */
	effect: EffectOf<'missile'>
	/** Whom it has passed through already. Missiles sent together share it: what one of them hit the others pass by */
	hit: Set<EntityId>
	/** The unit it flies after, for the ones that do */
	target: EntityId
	/** How far it has come */
	travelled: number
	/** How far it has come since it set off, or sprang on last (`EffectFields.bounce`): how far along its arc it is */
	leg: number
	/** How high above the ground its arc carries it now, for whoever draws it: 0 for what is not thrown in an arc */
	height: number
	/** How many times it has sprung on to another */
	bounces: number
	/** Something got in its way: what happens where it ends does not */
	stopped: boolean
	/** On its way back to the caster (`EffectFields.returns`): it touches nobody (unless it `hitsOnReturn`), and ends where the caster is */
	returning?: boolean
	/** How many it went through, for one that goes through so many (`pierce`) or less on each (`falloff`) */
	struck?: number
	/** The last one it hit, for what happens where it meets a wall (`onWall`) */
	last?: EntityId
	/** The level of the ground it set off from, for one that stops at a wall (`onWall`): a cliff above it is a wall */
	floor?: number
	/** Where its owner steers it (`steer`, `steerMissile`) */
	steerTo?: Vec2
	/** How full the ability that sent it was held (`EffectContext.held`), for one held and let go */
	held?: number
}

/**
 * Something an ability does a while after it was cast
 *
 * @beta
 */
export interface Delayed {
	/** Seconds until its effects happen */
	left: number
	/** The unit that cast the ability */
	caster: Entity
	/** The ability whose effects are waiting */
	ability: AbilityDef
	/** The ability's level when it was cast */
	level: number
	/** Where the effects happen */
	point: Vec2
	/** The effects to run when the time is up */
	effects: EffectDef[]
	/** What its arrival goes by, when not the ability */
	impact?: string
	/** Where the effects went off from and the way they faced as it was cast, for those with a shape (`EffectCommon.shape`) */
	from?: Vec2
	/** The way the effects faced as it was cast, in radians as a unit's `facing` (0 along +z), for those with a shape */
	heading?: number
}

/**
 * Ground an ability goes on working on for a while
 *
 * @beta
 */
export interface Zone {
	/** The zone's id, from `world.newId` */
	id: number
	/** The unit that cast the ability */
	caster: Entity
	/** The ability that made the zone */
	ability: AbilityDef
	/** The ability's level when it was cast */
	level: number
	/** Centre of the zone, east-west */
	x: number
	/** Centre of the zone, north-south */
	z: number
	/** Seconds the zone goes on */
	left: number
	/** Seconds until what is inside is next seen to */
	next: number
	/** The zone effect that says what it does to what is inside */
	effect: EffectOf<'zone'>
	/**
	 * Where the effects went off from and the way they faced as it was cast, kept for what it holds with a shape
	 * (`EffectCommon.shape`): a cone of it goes off from there, the way it faced. Left out for one with no shape
	 */
	from?: Vec2
	/** The way it faced as it was cast, in radians as a unit's `facing` (0 along +z); left out for one with no shape */
	heading?: number
	/** The unit it goes with (`follow`) */
	follows?: EntityId
	/** Who is in it now, by id from the lowest, for one that sees to who comes and goes (`onEnter`, `onLeave`, `edge`) */
	inside?: EntityId[]
}

/**
 * How a message to a player is shown: an error, information or a hint
 *
 * @beta
 */
export type MessageKind = 'error' | 'info' | 'hint'

/**
 * The events a world emits (`world.events`), by name, each with its payload; what hooks do not cover and listeners and sessions hear
 *
 * @beta
 */
export interface WorldEvents {
	/** An entity was added to the world */
	entitySpawned: Entity
	/** An entity left the world, dead or taken away */
	entityRemoved: Entity
	/**
	 * `cause`: the blow, for what died of damage. `how`: what the rules made of the death in the `death` hook, for the
	 * screen to show (`'exploded'`, `'burned'`)
	 */
	entityDied: { entity: Entity; killer?: Entity; attack: boolean; cause?: DeathCause; how?: string; reason: DeathReason }
	/** A buff was put on, or put on again (`renewed`, with the level it had before: `previousLevel`) */
	buffApplied: { target: Entity; buff: string; level: number; source?: Entity; renewed: boolean; previousLevel?: number }
	/** A buff came off: it ran out (`expired`), or was taken off. Not for the buffs of something that dies */
	buffRemoved: { entity: Entity; buff: string; expired: boolean }
	/** Damage was dealt to a target: how much, of which type, by whom and by what ability or attack */
	damaged: { target: Entity; source?: Entity; amount: number; type: DamageType; crit: boolean; attack: boolean; ability?: string; tags?: string[] }
	/** An attack went wide. Where it would have landed, and whom it was for */
	missed: { x: number; z: number; source?: Entity; target?: Entity }
	/** A target was healed by an amount, by a source when it has one */
	healed: { target: Entity; source?: Entity; amount: number }
	/** `weapon`: which of its attacks swings, by place (`UnitTypeDef.attacks`) */
	attackStarted: { attacker: Entity; target?: Entity; weapon: number }
	/**
	 * A swing called off before its blow (`cancelSwing`): the unit was told something else, its target went, it was
	 * stunned. What it was swinging at, where it was at something, and with which of its attacks
	 */
	swingCancelled: { attacker: Entity; target?: Entity; weapon: number }
	/** A projectile was fired */
	projectileSpawned: Projectile
	/** A projectile landed or was taken away */
	projectileRemoved: Projectile
	/** An attack that hits an area came down */
	impact: { x: number; z: number; radius: number; owner: PlayerId }
	/** A building's construction began, its site placed */
	constructionStarted: Entity
	/** A building was completed */
	constructionFinished: Entity
	/** A construction was called off by its owner: it dies next, with the reason `cancelled` */
	constructionCancelled: Entity
	/** A building started to turn into another type (`UnitTypeDef.upgradesTo`), over `time` seconds */
	morphStarted: { entity: Entity; into: string; time: number }
	/** That was called off, or the building died before it was done */
	morphCancelled: { entity: Entity; into: string }
	/** A building finished training a unit */
	unitTrained: { building: Entity; unit: Entity }
	/** An entity became another type: `from`, what it was */
	entityMorphed: { entity: Entity; from: string }
	/** A hero in a form turned back into what it was (`leaveForm`): `form`, the type it was in; `why`, what turned it back */
	morphedBack: { entity: Entity; form: string; why?: MorphBack | (string & {}) }
	/** A player was defeated, out of the game */
	playerDefeated: Player
	/** A player gave up (see `surrender`): `playerDefeated` follows */
	playerSurrendered: { player: PlayerId }
	/** A player asked for a pause, and the rules let them (see `askPause`): whoever runs the world pauses it, for `seconds` at most */
	pauseAsked: { player: PlayerId; seconds: number; left: number }
	/** The game ended; `winner` is the winning team */
	gameOver: { winner: number }
	/** The game ended on an error in its rules (`world.failure`): it is not stepped again */
	worldFailed: WorldFailure
	/** A unit got into a transport (`UnitTypeDef.transport`), or out of one */
	boarded: { passenger: Entity; transport: Entity }
	/** A unit was hired at a place that hires (`UnitTypeDef.hires`) */
	unitHired: { shop: Entity; unit: Entity; player: PlayerId }
	/** A unit got out of a transport */
	unloaded: { passenger: Entity; transport: Entity }
	/** A hero reached a new level */
	heroLevelUp: { hero: Entity; level: number }
	/** A hero earned experience (`grantXp`): how much, after `beforeXp`, and the level it is at after it */
	xpGained: { hero: Entity; amount: number; level: number; from?: Entity }
	/**
	 * A unit's mana changed by something it did or was given: spent on a cast (`amount` below 0, `ability` the one cast)
	 * or given by an effect (above 0). Not its regeneration, which would be every tick
	 */
	manaChanged: { entity: Entity; amount: number; ability?: string; source?: Entity }
	/**
	 * A pool of a game's own on a unit (rage, energy, charges) changed: emitted by the game's rules
	 * (`world.events.emit(resourceChanged, …)`), heard by the screens of the unit's owner and allies (`resource`)
	 */
	resourceChanged: { entity: Entity; kind: string; amount: number; reason?: string }
	/** A fallen hero was brought back */
	heroRevived: Entity
	/** `duration`: seconds of the wind-up */
	castStarted: { caster: Entity; ability: AbilityDef; point?: Vec2; duration: number }
	/**
	 * A wind-up called off before it went off: the caster stunned, killed, or ordered elsewhere. `ability`: the one wound up,
	 * where it is still known (an item's, gone with the item, is not)
	 */
	castCancelled: { caster: Entity; ability?: AbilityDef }
	/** A channelled ability started to be kept up, or ended: done, or `interrupted` */
	channelStarted: { caster: Entity; ability: AbilityDef; duration: number }
	/** A channelled ability stopped being kept up; `interrupted` when it was broken off */
	channelEnded: { caster: Entity; ability: AbilityDef; interrupted: boolean }
	/** A missile was sent on its way */
	missileSpawned: Missile
	/** A missile passed through a target */
	missileHit: { missile: Missile; target: Entity }
	/** A missile ended or was taken away */
	missileRemoved: Missile
	/** An ability was cast: by whom, at what level, at which target or point, and whether it used a charge */
	abilityCast: { caster: Entity; ability: AbilityDef; level: number; target?: Entity; point: Vec2; charged?: boolean }
	/**
	 * What an ability set off arrived: a missile hit, a rush ended, the time was up. `from`: where it went off from,
	 * when not the caster (`EffectContext.origin`). `effect`: the effect of the ability whose arrival it is (a missile, a
	 * delay, a zone at its end), where the list that landed is one of the ability's
	 */
	abilityImpact: {
		caster: Entity
		ability: AbilityDef
		level: number
		target?: Entity
		point: Vec2
		radius: number
		impact?: string
		from?: Vec2
		effect?: EffectDef
	}
	/** A building finished researching an upgrade, to this level */
	researchFinished: { building: Entity; upgrade: string; level: number }
	/** An item came to lie on the ground */
	itemDropped: GroundItem
	/** An entity picked an item up from the ground */
	itemPicked: { entity: Entity; item: ItemInstance }
	/** A hero took a purchase back at a shop (`undoBuy`): what it cost came back, the parts it used up came back */
	itemUndone: { entity: Entity; item: string; shop: number }
	/** Every creep of a camp is gone. It comes back after a while, when it says so (see `Camp.respawn`) */
	campCleared: { camp: Camp }
	/** A camp cleared came back, its creeps where they stood (see `respawnCamp`) */
	campReturned: { camp: Camp }
	/** A player marked a spot for their allies, or for everyone (see `ping`) */
	pinged: { player: PlayerId; point: Vec2; kind: PingId; to: ChatAudience; by?: string }
	/** A player gave an ally resources (see `give`): how much went, and how much came after the tax */
	traded: { from: PlayerId; to: PlayerId; resource: string; sent: number; received: number }
	/** A player traded one resource for another at a rate (see `exchange`): how much of what went, and how much of what came */
	exchanged: { player: PlayerId; sold: string; sent: number; bought: string; received: number }
	/** A player said a line (see `chat`): to their side, or to everyone */
	chatted: { player: PlayerId; text: string; to: ChatAudience; by?: string }
	/** What a unit carries changed: an item given, taken, bought, sold, used up, or a hero carried in with theirs */
	inventoryChanged: { entity: Entity }
	/** A player was paid a bounty of this amount for an entity's death */
	bounty: { entity: Entity; player: PlayerId; amount: number }
	/** A worker struck what it is mending */
	worked: { worker: Entity; target: Entity }
	/** A worker struck the tree it is working on */
	chopped: { worker: Entity; source: Entity }
	/** A worker handed in what it carried: `amount` as it went into the purse, `upkeep` what upkeep took of it at the door */
	resourcesDeposited: { entity: Entity; player: PlayerId; kind: ResourceId; amount: number; upkeep?: number }
	/**
	 * A player paid for something (`spend`), or was given back what they paid (`refund`, `giveBack`): `on` what (`unit`,
	 * `upgrade`, `structure`, `item`, `hire`, `repair`... or a game's own word), and its id
	 */
	resourcesSpent: { player: PlayerId; cost: Cost; on: SpentOn; id?: string; refund: boolean }
	/**
	 * A command, or a part of one, that a player's own client never sends: not what it says it is (an unknown type, a
	 * field missing or of the wrong kind), or naming another player's unit, or a unit there never was. What a race makes
	 * (an order to a unit that has just died) is not one. A server counts these against whoever sent them (`onCheat`);
	 * a game's own commands may emit it too
	 */
	/**
	 * A command turned away (`RejectedKind`: why, for what counts them, as a server's cheat counter does), with the
	 * reason in words for the log
	 */
	commandRejected: { player?: PlayerId; type?: string; kind: RejectedKind; reason: string }
	/** A command that came with a number of its sender's (`seq`) was carried out: refused with the first error the player was told, or not */
	commandHandled: { player: PlayerId; seq: number; refusal?: Message }
	/** Feedback for a player, like "Not enough gold": what the client finds the words for */
	messageSent: { player: PlayerId; message: Message; kind: MessageKind; seconds?: number }
	/** A unit walked into an area of the game (`Rules.areas`) */
	enteredArea: { area: string; entity: Entity }
	/** A unit walked out of one. What dies in an area is not said to leave it */
	leftArea: { area: string; entity: Entity }
	/** An objective of a player was given (`was` undefined), got further along, was done or failed */
	objectiveChanged: { player: PlayerId; objective: ObjectiveState; was?: ObjectiveStatus }
	/** Someone said a line, to some players or everyone (see `world.dialog`) */
	lineSaid: SaidLine
	/** A line was skipped by whom it was said to: it ends early for them */
	lineEnded: { id: number; to: PlayerId[] }
	/** A player went over to another team (`setTeam`) */
	teamChanged: { player: PlayerId; from: number; to: number }
	/** The rules marked a moment to start again from, like the start of a wave: a session keeps a save of it */
	checkpoint: { label: Message }
	/** The rules play one of the view's cinematics on the screens of some players, or everyone's (see `playCinematic`) */
	cinematicCue: CinematicCue
	/** The rules cue the cinematic playing on some screens, or everyone's (see `cueCinematic`) */
	cinematicCued: CinematicCueSent
	/** The rules pan or shake one player's camera (see `cameraFor`) */
	cameraOrdered: { player: PlayerId } & Pick<CameraOrder, 'pan' | 'shake'>
	/** A cinematic the rules played is over on a player's screen, as their screen said (see `cinematic`'s `wait`) */
	cinematicEnded: CinematicEnded
	/** A player picked an answer of a cinematic's choice, as their screen said (see `cinematicChose`) */
	cinematicChoice: CinematicChoice
	/** The rules play one of the view's effects at a place or on an entity, for everyone who sees it (see `world.fx`) */
	fxStarted: FxCue
	/** The rules stop an effect they played (see `world.stopFx`) */
	fxStopped: { id: number; fade?: number }
	/**
	 * One hidden in a layer of cells moved in it, or stepped into it (`ConcealmentOptions.rustle`): told to the teams
	 * it names that do not see it (all of them, where none are named), where they see the ground, as a shake of what the
	 * layer draws there
	 */
	rustled: { layer: string; entity: Entity; x: number; z: number; entered: boolean; teams?: number[] }
	/**
	 * A gust of wind blew at a place (`gust`, `WindGust`): where, and the gust. Told to the players who see the place,
	 * for their screens to bend the grass and bushes there
	 */
	gusted: { x: number; z: number; gust: WindGust }
	/**
	 * Cells of a layer (`Terrain.cells`) were set to a value (`setCells`): told to the players who see them, the others
	 * as they come into sight (`cellsSeen`). `over`: the seconds the screens ease into it over, where the rules said
	 * (grass growing back)
	 */
	cellsChanged: { layer: string; cells: number[]; value: number; over?: number }
	/**
	 * Cells of a layer that changed out of a team's sight came into it (`TeamMemory.cells`): told to that team's players,
	 * the cells at `value` now
	 */
	cellsSeen: { team: number; layer: string; cells: number[]; value: number }
	/** A part of the ground was reshaped (`reshapeGround`): as it is now, told to every player */
	groundReshaped: { patch: TerrainPatch }
	/** What the map looks like beyond its ground changed (`setEnvironment`): as it is now, told to every player */
	/** `over`: the seconds the screens ease into it over, where the rules said */
	environmentChanged: { environment: MapEnvironment; over?: number }
}

/**
 * What a world checks of itself and of its game as it runs, over the process's: for tests, development, a server that
 * runs games of its own
 *
 * @beta
 */
export interface WorldChecks {
	/** The engine's checks on itself (`DebugChecks`): all on or off, some of them; the process's (`setDebugChecks`) when left out */
	checks?: boolean | Partial<DebugChecks>
}

/**
 * What a world is made of (`new World`): its ground and ways, its game, its players, its systems and hooks, and what it
 * checks of itself
 *
 * @beta
 */
export interface WorldOptions extends WorldChecks {
	/** The ground the world stands on */
	terrain: Terrain
	/** The navigation units on the ground walk by */
	navigation: Navigation
	/** Where boats go (`UnitTypeDef.naval`): the deep water. None for a map without, and boats go on the ground */
	waterNavigation?: Navigation
	/** The navigations the sides plan their routes on, of what each knows (`Rules.paths: 'seen'`). None when left out */
	sidePaths?: SidePaths
	/** The game's definitions: unit types, abilities, orders and the rest */
	registry: Registry
	/** The players of the world, in order, from which its `Player`s are made */
	players: PlayerInit[]
	/** The races one is drawn from for a player given `random`: all of the game's when left out */
	randomRaces?: readonly string[]
	/** Makes the systems of the world, once it is made: what keeps state of its own keeps it for this world */
	systems: (world: World) => System[]
	/** Hook handlers. The engine's own (`coreHooks`) when left out */
	hooks?: HookDef[]
	/** How the game reacts to events, subscribed in this order once the world is made */
	listeners?: ListenerDef[]
	/** Parts of the map the rules watch */
	areas?: AreaDef[]
	/** What the game can set to go off later, by id */
	timers?: TimerDef[]
	/** Scripts of steps the game can start, by id */
	sequences?: SequenceDef[]
	/** Seed for the world's random generator; 1 when left out */
	seed?: number
	/** Simulation steps per second */
	tickRate?: number
	/** The logger the world's own is made under (`world.log`): the root one when left out */
	log?: Logger
	/** The least an entry of the world's log must matter to be said (`Rules.log`) */
	logLevel?: LogLevel
	/** What becomes of a part of the game that throws (`Rules.onError`): it throws on, when left out */
	onError?: ErrorPolicy
}

/**
 * How a blow is described to `world.damage`: its type, whether it is an attack or crit, its ability, tags and how it kills
 *
 * @beta
 */
export interface DamageOptions {
	/** Physical when left out */
	damageType?: DamageType
	/** A basic attack: life steal works on it */
	attack?: boolean
	/** It struck critically. The amount is what it is, this is for whoever is watching */
	crit?: boolean
	/** The ability that dealt it, by id: for "immune to Ice Storm", or a kill feed. Left out for a basic attack */
	ability?: string
	/** Words of the game's own about it (`'fire'`, `'explosive'`), for hooks and the screen to decide on */
	tags?: string[]
	/** How what this blow kills dies, for the screen (`'burnt'`): the death's `how` (`AttackDef.how`, `AbilityDef.how`) */
	how?: string
}

/**
 * What killed something that died of damage: the blow that did it
 *
 * @beta
 */
export interface DeathCause {
	/** The type of damage that killed */
	type: DamageType
	/** What the blow took off */
	amount: number
	/** How much more it was than there was health left */
	overkill: number
	/** Whether the killing blow was a critical hit */
	crit: boolean
	/** The id of the ability that dealt the blow, when it was one */
	ability?: string
	/** Words of the game's own about the blow (`DamageOptions.tags`) */
	tags?: string[]
	/** How the blow says what it kills dies (`DamageOptions.how`) */
	how?: string
}

/**
 * Why something died, when it was not of damage: killed by the rules (`killed`, `world.kill`), its building called
 * off (`cancelled`), its time out (`expired`), a resource used up (`depleted`), brought down by a blast (`felled`), taken
 * away with what it stood on or by the debug tools (`removed`), or the game's own word (`sold`, `sacrificed`). `damage`
 * for one that ran out of health
 *
 * @beta
 */
export type DeathReason = 'damage' | 'killed' | 'cancelled' | 'expired' | 'depleted' | 'felled' | 'removed' | (string & {})

/**
 * A spot a team sees for a while, with nothing standing there
 *
 * @beta
 */
export interface Reveal {
	/** The reveal's id, from `world.newId` */
	id: number
	/** The team that sees the spot */
	team: number
	/** Centre of the revealed spot, east-west */
	x: number
	/** Centre of the revealed spot, north-south */
	z: number
	/** How far from the centre it reveals, in world units */
	radius: number
	/** Seconds it goes on */
	left: number
	/** Shown, and nothing drawn for it: what the rules show a player, as a cinematic looks at it. A spell's, when left out */
	quiet?: boolean
}

/**
 * What `world.spawn` is told besides type, owner and position: facing, size, look and the rest
 *
 * @beta
 */
export interface SpawnOptions {
	/** The way it faces, in radians; the engine's default facing when left out */
	facing?: number
	/** How big it is drawn */
	scale?: number
	/** Which of the models of its type it is drawn with, for things that come in kinds like trees */
	look?: string
	/**
	 * Drawn as this entity is: its type's model, its owner's colour, its size and its look, while the new one stays what
	 * its own type and owner say it is (a soul in the fallen's shape). `scale` and `look` here win over the entity's
	 */
	looksLike?: Entity
	/**
	 * Components it starts with, by id, as `Component.default` would not give them: `{ 'warden.soul': { hero: 4 } }`.
	 * They are on it before the hooks of its making run. An id the game does not have throws
	 */
	data?: Record<string, unknown>
	/** A name of its own, for the rules to find it by: `world.named('gate')` */
	name?: string
	/** Seconds it lasts, when that is not what its type says */
	lifetime?: number
	/** Structures only: start as a construction site, with its build time and what was paid when they are not its type's */
	underConstruction?: boolean | { buildTime?: number; paid?: Cost }
}

/**
 * Where a new entity goes and whose it is, with what else it starts with (`World.spawn(type, { at, owner })`)
 *
 * @public
 */
export interface SpawnAt extends SpawnOptions {
	/** Where it stands, in cells; a building is centred on the cells nearest it */
	at: Vec2
	/** The player it belongs to */
	owner: PlayerId
}

/** See `World.internals` */
export interface WorldInternals {
	nextEntityId: number
	nextId: number
	clockShift: number
	/** The hour the clock stands at, when it does not move */
	stillHour?: number
	commands: IssuedCommand[]
	/** Who died and has not been taken out of the world yet: at the end of the tick that comes */
	dead?: EntityId[]
}

/**
 * What watches a world from outside (`World.watch`): told of each command a player gives it, each save taken of it,
 * and each tick it ran
 *
 * @beta
 */
export interface WorldWatcher {
	/** A command given from outside a tick, before the tick it is applied at runs */
	command?(command: IssuedCommand): void
	/** A save was taken, which put the world's crowd back as a load puts it */
	saved?(): void
	/** A tick ran */
	stepped?(): void
}

/**
 * The simulation: the ground, entities, players, systems and rules of one game, stepped a tick at a time with `step`
 *
 * @public
 */
export class World {
	/**
	 * Obstacles the navigation had no room for (`RecastNavigationOptions.maxObstacles`): what is put down past it does not block the way
	 *
	 * @beta
	 */
	obstaclesRefused = 0
	/**
	 * The ground the world stands on
	 *
	 * @beta
	 */
	readonly terrain: Terrain
	/**
	 * The ground it started on, where it was made from a map (S36): what a save keeps only the changes of
	 *
	 * @beta
	 */
	ground?: GroundBase
	/**
	 * The ground and the air. Agents find their own layer, everything else is about the ground
	 *
	 * @beta
	 */
	readonly nav: Navigation
	/**
	 * The navigations the sides plan their routes on, of the buildings each knows (`Rules.paths: 'seen'`): routes
	 * of ground units are planned on their side's, and walked on `nav`. None where routes know everything
	 *
	 * @beta
	 */
	readonly sidePaths?: SidePaths
	/** The ground, the air and the water, to find where a kind of unit can be */
	private readonly layers: LayeredNavigation
	/** The navigation an entity goes on: the air for what flies, the water for boats where the map has it, the ground for the rest */
	/**
	 * The ways a type of entity walks, flies or sails on (`navFor` for one made)
	 *
	 * @internal
	 */
	layerOf(def: { flying?: boolean; naval?: boolean }): Navigation {
		return this.layers.layer(def)
	}

	/**
	 * An id for an entity about to be made (`Spawning`)
	 *
	 * @internal
	 */
	newEntityId(): number {
		return this.nextEntityId++
	}

	/**
	 * The navigation an entity walks by: the air, the water or the ground, by its layer
	 *
	 * @beta
	 */
	navFor(entity: Entity): Navigation {
		return this.layers.layer(entity.def)
	}
	/**
	 * The air alone
	 *
	 * @beta
	 */
	readonly air: Navigation
	/** The game's definitions: unit types, abilities, orders and the rest */
	readonly registry: Registry
	/**
	 * Which cells are taken by buildings and what can be built where
	 *
	 * @beta
	 */
	readonly grid: BuildGrid
	/**
	 * What each team has seen and sees, per cell
	 *
	 * @beta
	 */
	readonly fog: FogOfWar
	/**
	 * Index of entities by position, for asking what is near a point.
	 *
	 * Units are filed once a tick, where they stand as it starts (after the commands, before the systems: `step`).
	 * A unit that moves during the tick (the `move` phase) is still filed where it was until the next, so a query in
	 * `resolve` searches by where units started and checks distance against where they are now: a unit that walked
	 * into range this tick may be found only the next. Structures are filed where they stand, as they are made
	 *
	 * @beta
	 */
	readonly spatial: SpatialIndex
	/** What happened, for whoever watches: sessions, tests. Sent out at the end of each tick. Rules use `hooks` */
	readonly events = new Emitter()
	/**
	 * What this world says about what it does: `world.log.warn('waves', 'nothing to send', { wave })`. Each entry says
	 * the game and the tick it is from, and goes to whoever asked (`world.log.to(sink)`) and to the logger the world
	 * was made under. It changes nothing in the world, and is not in a save
	 */
	readonly log: Logger
	/**
	 * The engine's checks on itself this world runs (`DebugChecks`): what it was made with (`CreateWorldOptions.checks`),
	 * the process's (`setDebugChecks`) when it says nothing. Slow: tests and development
	 *
	 * @beta
	 */
	checks: DebugChecks = checksOf(undefined)
	/**
	 * Moved on by `invalidateStats` without an entity: every entity's stats are added up again when next asked for
	 *
	 * @beta
	 */
	statsVersion = 0
	/**
	 * What the debug tools follow of the rules as they run: hooks and listeners. Null when nobody asks, see `EventLog`
	 *
	 * @beta
	 */
	trace: Trace | null = null
	/** Where game modules and mods take part in damage, deaths, orders and the like, see `HookEvents` */
	readonly hooks: Hooks
	/** The areas of the game, and who is in them */
	readonly areas: Areas
	/** What is set to go off later: `world.timers.after(30, waveComes)` */
	readonly timers: Timers
	/** Scripts of steps that run over time: `world.sequences.start(briefing)` */
	readonly sequences: Sequences
	/** What each player is set to do, in a mission */
	readonly objectives: Objectives
	/**
	 * What the game counts of its players (`RuleSettings.score`): `world.score.add(player, 'towersLost')`, `get`, `team`.
	 * Counts nothing in a game that does not ask
	 *
	 * @beta
	 */
	readonly score: Score
	/** What is said, by whom, to whom: `world.dialog.say(player, line)`, or `talk` in a sequence */
	readonly dialog: Dialog
	/** The world's seeded random generator; the only source of randomness the simulation uses */
	readonly rng: Rng
	/** Every player of the world, by id */
	readonly players = new Map<PlayerId, Player>()
	/**
	 * Everything in the world, by id. Fallen heroes stay in here while they wait to be brought back
	 *
	 * @beta
	 */
	readonly entities = new Map<EntityId, Entity>()
	/**
	 * The entities that act: the ones that move, fight, build or change by themselves, which is everything but scenery.
	 * Systems that run every tick go through these instead of `entities`, which on a big map is mostly trees.
	 *
	 * In the order each became a unit, which is the order of ids except for scenery woken later (`Spawning.wake`: a
	 * tree given a buff), which comes last, after units made before it. A save keeps this order, so a loaded world
	 * walks it the same. A component's index (`EntityIndex`, `SystemDef.over`) walks in id order instead, so code that
	 * picks the first of equals breaks the tie by id, not by which it met first, to stay the same either way
	 */
	readonly units = new Map<EntityId, Entity>()
	/**
	 * The scenery each team sees right now, by team. Kept by the fog system whenever it works out what everyone sees:
	 * scenery never moves, so this only changes then. Lets a session describe what is in sight without testing every tree
	 *
	 * @beta
	 */
	readonly sceneryInSight = new Map<number, Set<Entity>>()
	/**
	 * Entities by owner, heroes by owner, shops. For questions that would otherwise go through every entity
	 *
	 * @beta
	 */
	readonly index = new EntityIndex(
		(id) => this.registry.used(id),
		() => this
	)
	/**
	 * The shots in flight
	 *
	 * @beta
	 */
	readonly projectiles: Projectile[] = []
	/**
	 * The missiles in flight
	 *
	 * @beta
	 */
	readonly missiles: Missile[] = []
	/**
	 * Effects waiting for their time to come
	 *
	 * @beta
	 */
	readonly delayed: Delayed[] = []
	/**
	 * The zones that are working on the ground now
	 *
	 * @beta
	 */
	readonly zones: Zone[] = []
	/**
	 * Switches for trying things out. A game that is played for real leaves them off
	 *
	 * @beta
	 */
	readonly cheats = {
		/** Abilities and what is carried can be used again at once */
		noCooldowns: false,
		/** Abilities cost no mana, and are cast with none left */
		noManaCosts: false,
		/** What the players allowed the debug tools own (`debugPlayers`) takes no harm, and so does not die of it */
		invulnerable: false,
		/** How fast the game goes, 1 as it should, 0 paused: whoever runs it (a session in the page, a server) goes by it */
		speed: 1
	}
	/**
	 * Players who may use the debug commands (`debug.*`, see `debugCommands.ts`): who a session lets, a seat in the page
	 * that asked, a server started to. Not in a save: whoever loads it says again
	 *
	 * @beta
	 */
	readonly debugPlayers = new Set<PlayerId>()
	/**
	 * The entity each object of the map became, by the object's id (`MapObject.id`): what the map put down as the world
	 * was made of it (`createWorldFromMap`), and what the editor's Play here put down since (`debug.mapObject`), for the
	 * editor to find again what it moves and takes away (EQ10). Kept in a save
	 *
	 * @beta
	 */
	readonly fromMap = new Map<number, EntityId>()
	/**
	 * Spots a team sees for a while without anything there to see them
	 *
	 * @beta
	 */
	readonly reveals: Reveal[] = []
	/**
	 * State of game modules and mods for the whole game, see `state`
	 *
	 * @beta
	 */
	readonly states = new StateStore()
	/**
	 * Items lying on the ground
	 *
	 * @beta
	 */
	readonly items: GroundItem[] = []
	/**
	 * Runs the systems, in order, each as often as it asks
	 *
	 * @beta
	 */
	readonly scheduler: Scheduler
	/** The computer players: who is seated, kept in a save and seated again by a load (`world.computers.seat`) */
	readonly computers: Computers
	/**
	 * What the world's numbers started from (`rng`): 1 when none was given. A computer player's own numbers start from it and its player
	 *
	 * @beta
	 */
	readonly seed: number

	/** Simulation ticks per second */
	readonly tickRate: number
	/**
	 * Seconds per tick
	 *
	 * @beta
	 */
	readonly dt: number
	/** The tick number the world is at, from 0; it goes up by one for each `step` */
	tick = 0
	/**
	 * How things are hurt, healed and die (`Life`)
	 *
	 * @beta
	 */
	readonly life: Life = new Life(this)
	/**
	 * What each team sees of the entities (`Sight`): the fog, what is invisible, the game's say
	 *
	 * @beta
	 */
	readonly sight: Sight = new Sight(this)
	/**
	 * Who is on whose side (`Sides`): teams, relations, shared vision and control
	 *
	 * @beta
	 */
	readonly sides: Sides = new Sides(this)
	/**
	 * How entities come into the world and are moved about in it (`Spawning`)
	 *
	 * @beta
	 */
	readonly spawning: Spawning = new Spawning(this)
	/**
	 * The time of day (`Clock`): the hour, night, turned forward or stopped
	 *
	 * @beta
	 */
	readonly clock: Clock = new Clock(this)
	/** Team that won, once the game is decided */
	winner: number | null = null
	/**
	 * What becomes of a part of the game that throws: a hook's handler, a listener, a system, a timer, an order, a
	 * command (`ErrorPolicy`). The game's own (`Rules.onError`), or whoever runs the world's; with neither it
	 * throws, as it always did. A server and a launched game end the game where nothing is said (`??= 'end'`)
	 *
	 * @beta
	 */
	errorPolicy?: ErrorPolicy
	/**
	 * Why the game ended on an error, once it has (`end`): the world is not stepped again
	 *
	 * @beta
	 */
	failure: WorldFailure | null = null
	/**
	 * The parts switched off for having thrown (`disable`), by name (`siteKey`): kept in a save, and off again when it is loaded
	 *
	 * @beta
	 */
	readonly disabled = new Map<string, ErrorSite>()
	/** True through a tick: an error then can end the game; outside one it is whoever called's */
	private stepping = false
	private toldFailure = false
	/** Errors already answered `throw` further in: not asked about again on their way out */
	private readonly thrown = new WeakSet<object>()

	private nextEntityId = 1
	private nextId = 1
	private commands: IssuedCommand[] = []
	/** Commands each player gave since the last tick, from outside one: what `commandLimit` counts */
	private readonly given = new Map<PlayerId, number>()
	/** Commands let go since the last tick, by player: told of at the next (`commandRejected`) */
	private readonly overLimit = new Map<PlayerId, number>()
	/** Those of them the sender numbered: each answered at the next tick, refused (`commandHandled`), for a screen that waits on it */
	private readonly overLimitSeqs: { player: PlayerId; seq: number }[] = []

	/**
	 * Commands a player may give between two ticks, at most (`issue`, from outside a tick): those past it are let go,
	 * and the tick says so once (`commandRejected`, reason `tooManyCommands`), and answers each the sender numbered,
	 * refused (`commandHandled`). A server's rate limit keeps far under it; this bounds what has none (a worker, a
	 * page's own host, a script gone wrong). The computer and scripts, which give theirs in a tick, are not counted.
	 * 100 when left out; `Infinity` for none
	 *
	 * @beta
	 */
	commandLimit = 100

	/**
	 * Makes an empty world of the options' terrain, rules and players; a game makes one with `createWorld` or
	 * `createWorldFromMap`, which also place the map's things and start the rules
	 *
	 * @beta
	 */
	constructor(options: WorldOptions) {
		this.terrain = options.terrain
		this.air = new AirNavigation(options.terrain.width, options.terrain.depth)
		this.layers = new LayeredNavigation(options.navigation, this.air, options.waterNavigation)
		this.nav = this.layers
		this.sidePaths = options.sidePaths
		this.registry = options.registry
		this.log = (options.log ?? rootLogger).child({ level: options.logLevel, context: () => ({ game: this.registry.game, tick: this.tick }) })
		// what the registry has to say (a part the game does not list) is said by the world it is the registry of
		this.registry.log = this.log
		this.errorPolicy = options.onError
		if (options.checks !== undefined) this.checks = checksOf(options.checks)
		// an event of the game's own that the game does not list is an error (`UnlistedError`)
		this.events.watch((type) => {
			if (typeof type === 'string' && !this.registry.lists('event', type)) this.registry.event(type)
		})
		this.hooks = new Hooks(this)
		for (const hook of options.hooks ?? coreHooks) this.hooks.add(hook)
		// a layer of cells that slows one on foot (or a value of it: a style of grass), changed in play: the ways weigh it
		// again where it changed (EN2). Not a state layer of grass: a fire does not cut the ways again. Which layers slow is
		// asked as each change comes, of the game as it is then: a style given a speed or made a thicket while the game
		// plays (`debug.cellStyles`) counts from then on. Only where the ground slowed somewhere as the world was made:
		// its navigations weigh the ground only then (`RecastNavigationOptions.speedAt`)
		if (hasGroundSpeeds(this.registry)) {
			this.events.on(cellsChanged, ({ layer, cells }) => {
				if (!slowsOnFoot(this.registry, layer)) return
				// a layer with a thicket among its values may have made cells walkable or not
				const walkability = stopsOnFoot(this.registry, layer)
				this.nav.groundChanged?.(cells, walkability)
				this.sidePaths?.groundChanged(cells, walkability)
			})
		}
		this.tickRate = options.tickRate ?? 30
		this.dt = 1 / this.tickRate
		this.seed = options.seed ?? 1
		this.rng = new Rng(this.seed)
		this.computers = new Computers(this)
		for (const init of options.players) this.players.set(init.id, new Player(init))
		// a race for each who plays: drawn from the world's numbers only where one is to be drawn
		settleRaces(this.players.values(), this.registry, (count) => this.rng.int(0, count - 1), options.randomRaces)
		this.grid = new BuildGrid(this.terrain)
		const teams = new Set<number>()
		for (const player of this.players.values()) if (!player.neutral) teams.add(player.team)
		this.fog = new FogOfWar(this.terrain.width, this.terrain.depth, [], this.terrain.levels)
		// the whole map explored from the start where the rules say (`FogSettings.startExplored`), for the teams there are and
		// to come. A map says otherwise as the game is made from it (`MapDef.explored`)
		this.fog.exploredFromStart = !!this.settings.fog?.startExplored
		for (const team of teams) this.fog.addTeam(team)
		this.spatial = new SpatialIndex(this.terrain.width, this.terrain.depth)
		const { sightStops, sightGap } = this.settings.fog
		if (sightStops) {
			const stops = (this.fog.stops = new SightStops(this.terrain, sightStops, sightGap))
			this.spatial.onStatic = ({ def, rect }, stands) => {
				if (!def.fellable) return
				const x = Math.floor(rect.x - rect.hw)
				const z = Math.floor(rect.z - rect.hd)
				stops.tree({ x, z, width: Math.ceil(rect.x + rect.hw) - x, depth: Math.ceil(rect.z + rect.hd) - z }, stands)
			}
		}
		// last: what makes a system may look at the world
		this.scheduler = new Scheduler(options.systems(this))
		this.areas = new Areas(this, options.areas ?? [])
		this.timers = new Timers(this, [...coreTimers, ...(options.timers ?? [])])
		this.sequences = new Sequences(this, options.sequences ?? [])
		this.objectives = new Objectives(this)
		this.dialog = new Dialog(this)
		// counted ahead of the game's listeners: one that hears of a kill reads the score with it
		this.score = new Score(this)
		const ids = new Set<string>()
		// the game's listeners, then the ones its sequences need for what they wait for
		for (const listener of [...helpListeners, ...(options.listeners ?? []), ...Sequences.listenersFor(options.sequences ?? [])]) {
			if (ids.has(listener.id)) throw new Error(`Listener "${listener.id}" is there twice`)
			ids.add(listener.id)
			const off = `listener:${listener.id}`
			this.events.on(listener.event, (payload) => {
				// one switched off for having thrown no longer hears anything
				if (this.disabled.size && this.disabled.has(off)) return
				this.trace?.listener(listener.id)
				try {
					listener.run(this, payload)
				} catch (error) {
					this.caught(error, { kind: 'listener', id: listener.id })
				}
			})
		}
	}

	/**
	 * The systems, in the order they run
	 *
	 * @beta
	 */
	get systems(): readonly System[] {
		return this.scheduler.systems
	}

	/**
	 * Adds a system to the running world, like a computer player. It takes its place by its phase, `before` and `after`
	 *
	 * @beta
	 */
	addSystem(system: System): void {
		this.scheduler.add(system)
		// in a loaded world, what it kept when the game was saved
		const saved = this.savedSystems.get(system.name)
		if (saved !== undefined && system.restore) {
			this.savedSystems.delete(system.name)
			system.restore(this, saved)
		}
	}

	/** What systems kept in themselves when the game was saved, for those not added yet */
	private readonly savedSystems = new Map<string, unknown>()

	/**
	 * Gives the systems what they kept in a save (see `System.save`): those there now, and those added later
	 *
	 * @beta
	 */
	restoreSystems(saved: Record<string, unknown>): void {
		this.savedSystems.clear()
		for (const [name, data] of Object.entries(saved)) {
			const system = this.systems.find((each) => each.name === name)
			if (system?.restore) system.restore(this, data)
			else this.savedSystems.set(name, data)
		}
	}

	/**
	 * Takes a system out by name. False when there is none of that name
	 *
	 * @beta
	 */
	removeSystem(name: string): boolean {
		return this.scheduler.remove(name)
	}

	/** Seconds of game time that have passed: `tick` times `dt` */
	get time(): number {
		return this.tick * this.dt
	}

	/**
	 * A number of the rules as it is tuned now (`TunableDef`): what it was set to while playing, or its default
	 *
	 * @beta
	 */
	tunable(id: string): number {
		const def = this.registry.tunable(id)
		if (!def) throw new Error(`The game has no tunable "${id}"`)
		return this.state(tunings)[id] ?? def.default
	}

	/**
	 * Tunes a number of the rules, within its bounds, and says so (`tunableChanged`)
	 *
	 * @beta
	 */
	setTunable(id: string, value: number): void {
		const def = this.registry.tunable(id)
		if (!def || !Number.isFinite(value)) return
		const set = Math.min(Math.max(value, def.min), def.max)
		this.setState(tunings, { ...this.state(tunings), [id]: set })
		this.events.emit(tunableChanged, { id, value: set })
	}

	/**
	 * Changes a definition while the game runs (S61): a unit type's health, an ability's cooldown, as the editor's Data
	 * panel tries them. What is made of it from then on is made of the new one; a unit type's units already in the world
	 * take it at once, with as much of their health lost as before. Kept with the world and in its save, and said
	 * (`definitionChanged`). False for a definition the game does not have. Not held to what the game lets be changed
	 * (`Rules.editable`), as `layData` and a map's definitions are: any field is taken. The check is the command's that
	 * the Data panel sends (`redefineCommand`); code that calls this says what it allows itself
	 *
	 * @beta
	 */
	redefine(kind: DataKind, id: string, values: DataValues): boolean {
		if (!redefineIn(this.registry, kind, id, values)) return false
		const kept = this.state(redefinitions)
		const before = kept[kind] ?? {}
		this.setState(redefinitions, { ...kept, [kind]: { ...before, [id]: mergeValues(before[id] ?? {}, values) } })
		if (kind === 'units') this.retype(new Set([id]))
		this.events.emit(definitionChanged, { kind, id, values })
		return true
	}

	/**
	 * The units of these types take their type as the registry has it now, with as much of their health lost as
	 * before: after it was changed (`redefine`, `reloadGame`). Every type when none are said
	 *
	 * @internal
	 */
	retype(types?: ReadonlySet<string>): void {
		for (const entity of this.entities.values()) {
			if (types && !types.has(entity.def.id)) continue
			const def = definitionIn(this.registry, 'units', entity.def.id)
			if (!def || def === entity.def) continue
			// filed again, as a unit that turns into another type is: what it sells, what it is, may be other now
			this.index.remove(entity)
			entity.retype(def)
			this.index.add(entity)
			const hurt = entity.maxHealth - entity.health
			entity.maxHealth = statsOf(this, entity).health
			if (entity.alive) entity.health = Math.max(entity.maxHealth - hurt, 1)
		}
	}

	/** State of a game module or a mod for the whole game: made from the component's default when first asked for */
	state<T>(key: Component<T, unknown>): T {
		// one the game does not list is an error (`UnlistedError`)
		if (!this.registry.lists('component', key.id)) this.registry.used(key.id)
		return this.states.get(key)
	}

	/** Sets the whole game's state for a component, replacing what `state` gives for it */
	setState<T>(key: Component<T, unknown>, value: T): void {
		this.states.set(key, value)
	}

	/** The game's numbers that are not about any one unit, like the supply cap (`Rules.settings`) */
	get settings(): Readonly<RuleSettings> {
		return this.registry.settings
	}

	/**
	 * Hour of the day, 0..24. Noon in a game without days (`clock.hour`)
	 *
	 * @beta
	 */
	get hour(): number {
		return this.clock.hour
	}

	/**
	 * Whether the sun is down (`clock.night`): asked for every unit's sight and stats, many times a tick
	 *
	 * @beta
	 */
	get night(): boolean {
		return this.clock.night
	}

	/**
	 * Unique id for orders, order groups and projectiles
	 *
	 * @beta
	 */
	newId(): number {
		return this.nextId++
	}

	/** The player of this id; throws when there is none */
	player(id: PlayerId): Player {
		const player = this.players.get(id)
		if (!player) throw new Error(`Unknown player ${id}`)
		return player
	}

	/**
	 * Whether an entity of this id was ever made here: one that died was, one of a number not yet given out never was
	 *
	 * @beta
	 */
	made(id: EntityId): boolean {
		return Number.isInteger(id) && id >= 1 && id < this.nextEntityId
	}

	/** Living entity with this id */
	get(id: EntityId | undefined): Entity | undefined {
		if (!id) return undefined
		const entity = this.entities.get(id)
		return entity?.alive ? entity : undefined
	}

	/**
	 * The entity of this name, while it lives: one named on the map in the editor, or in code. Nothing once it is
	 * dead, or when there never was one. A game can say which names there are: `world.named<RoadNames>('gate')`
	 */
	named<Name extends string = string>(name: Name): Entity | undefined {
		return this.get(this.state(names)[name])
	}

	/**
	 * The name an entity was given, if any
	 *
	 * @beta
	 */
	nameOf(entity: Entity): string | undefined {
		const all = this.state(names)
		for (const name in all) if (all[name] === entity.id) return name
		return undefined
	}

	/**
	 * Names an entity, for the rules to find it by (`named`), or takes its name away with none. It has one name, and a
	 * name is one entity's: taking that of another that still lives throws. The name of the dead is free
	 *
	 * @beta
	 */
	setName(entity: Entity, name: string | undefined): void {
		const all = this.state(names)
		const before = this.nameOf(entity)
		if (before === name) return
		if (name !== undefined) {
			const holder = this.named(name)
			if (holder) throw new Error(`"${name}" is the name of ${holder.def.id}#${holder.id} already: ${entity.def.id}#${entity.id} cannot have it too`)
			all[name] = entity.id
		}
		if (before !== undefined) delete all[before]
	}

	/**
	 * What the map this world was made from says that is not an entity: its name, and what the game kept with it
	 * (`GameMap.data`). Kept in the world, so a save has it. Empty for a world made without a map
	 */
	get map(): WorldMap {
		return new WorldMap(this.state(mapInfo))
	}

	/** Whether two players fight each other (`sides.enemies`): asked of every target, every tick */
	areEnemies(a: PlayerId, b: PlayerId): boolean {
		return this.sides.enemies(a, b)
	}

	/** Whether two players are on one side (`sides.allies`) */
	areAllies(a: PlayerId, b: PlayerId): boolean {
		return this.sides.allies(a, b)
	}

	/**
	 * Whether a player may command an entity (`sides.mayCommand`): what every command is checked against
	 *
	 * @beta
	 */
	mayCommand(player: PlayerId, entity: Entity): boolean {
		return this.sides.mayCommand(player, entity)
	}

	/**
	 * Whether a team currently sees the entity (`sight.sees`): asked of every entity, team and snapshot
	 *
	 * @beta
	 */
	isVisibleTo(entity: Entity, team: number): boolean {
		return this.sight.sees(entity, team)
	}

	/**
	 * Creates an entity. Structures are centered on the grid cells closest to `position`;
	 * the caller is responsible for checking `grid.canPlace` when that matters.
	 */
	/**
	 * A prefab put down as one: its objects spawned for the owner given, its camps and areas with them, turned and sized
	 * around its middle (`spawnPrefab`)
	 *
	 * @beta
	 */
	spawnPrefab(prefab: PrefabDef | string, options: SpawnPrefabOptions): SpawnedPrefab {
		return spawnPrefab(this, prefab, options)
	}

	/**
	 * The neutral player, who owns what belongs to nobody (a soul, a mine, a tree): the first of them, the game's
	 * `MAP_NEUTRAL`. Throws for a game that has none
	 *
	 * @beta
	 */
	get neutral(): PlayerId {
		for (const player of this.players.values()) if (player.neutral && !player.creeps) return player.id
		throw new Error('The world has no neutral player')
	}

	/**
	 * Puts a new entity of the unit type `typeId` into the world for `owner` at `at`, and returns it:
	 * `world.spawn('footman', { at: { x: 10, z: 12 }, owner: 1 })`, with the rest of what it may start with
	 * (`SpawnOptions`: `facing`, `name`, `lifetime`, `data`…) beside them
	 */
	spawn(typeId: string, options: SpawnAt): Entity
	/** Puts a new entity of the unit type `typeId` into the world for `owner` at `position`, and returns it */
	spawn(typeId: string, owner: PlayerId, position: Vec2, options?: SpawnOptions): Entity
	spawn(typeId: string, owner: PlayerId | SpawnAt, position?: Vec2, options: SpawnOptions = {}): Entity {
		if (typeof owner === 'object') {
			const { at, owner: player, ...rest } = owner
			return this.spawning.spawn(typeId, player, at, rest)
		}
		return this.spawning.spawn(typeId, owner, position!, options)
	}

	/**
	 * What its parts call off as an entity leaves its owner, dying or given away (`Component.onLeave`)
	 *
	 * @internal
	 */
	leave(entity: Entity): void {
		this.spawning.leave(entity)
	}

	/**
	 * Turns scenery into an actor, for good: something gave it a reason to be looked at every tick, like a buff
	 * that has to run out. Whatever does that to an entity calls this; the debug checks catch what forgets to.
	 *
	 * @beta
	 */
	wake(entity: Entity): void {
		this.spawning.wake(entity)
	}

	/**
	 * Sets cells of one of the game's layers (`Terrain.cells`, `CellLayerDef`) to a value: by their indices, or those in
	 * a shape. A bush burnt, grass grown. The players who see a cell are told at once (a `cells` event), the others as it
	 * comes into their sight (`TeamMemory.cells`), and saves keep it. Returns the cells that changed
	 */
	/**
	 * Changes what the map looks like beyond its ground, as the game goes: a storm rolling in (`weather`), night mist
	 * (`fog`), the sky going red. Over what it was, field by field; a field given as undefined goes back to none. Every
	 * player sees it (an `environment` event), a save keeps it, and a player who joins later is told it as it is.
	 *
	 * `over` (seconds) has the screens ease into it, from what they show: the rain comes on, the wind gets up, the mist
	 * thickens. The world has the new look at once: a save or a player who joins sees it as it ends
	 */
	setEnvironment(change: Partial<MapEnvironment>, options: { over?: number } = {}): void {
		const info = this.state(mapInfo)
		const environment: MapEnvironment = { ...info.environment }
		for (const [key, value] of Object.entries(change) as [keyof MapEnvironment, unknown][]) {
			if (value === undefined) delete environment[key]
			else Object.assign(environment, { [key]: structuredClone(value) })
		}
		this.setState(mapInfo, { ...info, environment })
		const over = options.over && options.over > 0 ? options.over : undefined
		this.events.emit(environmentChanged, { environment: structuredClone(environment), ...(over && { over }) })
	}

	/**
	 * Plays one of the view's fx (`GameView.fx.defs`) on the screens of the players who see where it is, or those it is
	 * for (`to`): at a place (`at`), or on an entity (`on`, at a `point` of its model), with knobs (`params`). Its random
	 * parts go by a seed, the same on every screen. Nothing it does decides anything: it is not in the world's state, a
	 * save, or what a player who joins later is told. What it gives back stops it (`stopFx`)
	 *
	 * @beta
	 */
	fx(fx: string, options: FxOptions = {}): number {
		return playFx(this, fx, options)
	}

	/**
	 * Stops an fx the rules played (`fx`) on every screen, as its own `stop` says, over `fade` seconds
	 *
	 * @beta
	 */
	stopFx(id: number, options: { fade?: number } = {}): void {
		stopFx(this, id, options)
	}

	/**
	 * Sets the cells of a cell layer, given as indices or an area, to a value 0..255, and returns the cells that changed.
	 * `over`: the seconds the screens that see them ease into the value over (grass growing back), told with the cells;
	 * a screen told of them later, as they come into its sight, eases in as it can
	 *
	 * @beta
	 */
	setCells(layer: string, cells: readonly number[] | AreaShape, value: number, options: { over?: number } = {}): number[] {
		const { terrain } = this
		if (!Number.isInteger(value) || value < 0 || value > 255) throw new Error(`setCells: ${value} is not a value a cell holds, 0 to 255`)
		const values = terrain.cellLayer(layer)
		const changed: number[] = []
		const was: number[] = []
		for (const c of Array.isArray(cells) ? cells : cellsIn(terrain, cells as AreaShape)) {
			if (c < 0 || c >= values.length || values[c] === value) continue
			was.push(values[c])
			values[c] = value
			changed.push(c)
		}
		if (!changed.length) return changed
		// what each team that does not see a cell knew of it, for it to be told as it comes into sight (RV7)
		rememberUnseenCells(this, layer, changed, was, value)
		this.fog.stops?.layerChanged(layer, changed)
		const { over } = options
		this.events.emit(cellsChanged, { layer, cells: changed, value, ...(over !== undefined && over > 0 && { over }) })
		return changed
	}

	/**
	 * Reshapes a part of the ground as the game goes (`TerrainPatch`): its heights, cliffs, water, paint, what is kept
	 * off it and the game's layers of cells, all at once, as the editor's Play here pushes the map's ground into the game
	 * played (`debug.ground`, EQ10). What the rules go by follows: who sees whom from the levels, where can be built, and
	 * the ways, cut again of the ground as it is now (`Navigation.reshape`: on this thread, every machine the same; only
	 * the tiles of the ways the patch reaches, a few milliseconds for a field, where the ground is still cut on the same
	 * grid, else all of them, which is not for nothing on a big map). A patch that only paints leaves where one can walk
	 * as it was: the ways weigh the cells again whose tile is walked at another speed now, and no more. What stands on it
	 * stays where it is. Every player is told (a `ground` event), and saves keep it. Throws where the patch does not fit
	 * the ground (`terrainPatchProblem`)
	 *
	 * @beta
	 */
	reshapeGround(patch: TerrainPatch): void {
		const { terrain } = this
		const { x, z, width, depth } = patch
		const speedOf = (cell: number) => groundSpeedOn(this.registry, terrain, cell % terrain.width, Math.floor(cell / terrain.width))
		const painted = onlyPaints(terrain, patch) ? cellsIn(terrain, { kind: 'rect', x: x + width / 2, z: z + depth / 2, width, depth }) : undefined
		const before = painted?.map(speedOf)
		applyTerrainPatch(terrain, patch)
		if (painted && before) {
			// one walks where one did: only what another speed changes of the ways is weighed again
			const slowed = painted.filter((cell, i) => speedOf(cell) !== before[i])
			this.nav.groundChanged?.(slowed)
			this.sidePaths?.groundChanged(slowed)
			this.events.emit(groundReshaped, { patch })
			return
		}
		this.fog.levelsChanged({ x, z, width, depth })
		this.grid.groundChanged(patch)
		// the part that changed: only what it reaches cut again, where the navigation can
		const area = { x, z, width, depth }
		this.nav.reshape?.(area)
		this.sidePaths?.reshape(area)
		this.events.emit(groundReshaped, { patch })
	}

	/**
	 * Lets a team see a spot for a while, with nothing standing there
	 *
	 * @beta
	 */
	reveal(team: number, point: Vec2, radius: number, seconds: number, options: { quiet?: boolean } = {}): Reveal {
		const reveal: Reveal = { id: this.nextId++, team, x: point.x, z: point.z, radius, left: seconds, ...(options.quiet && { quiet: true }) }
		this.reveals.push(reveal)
		return reveal
	}

	/** Puts a unit somewhere else, where it stands: the way through is not its concern. Structures stay where they were built */
	place(entity: Entity, point: Vec2): void {
		this.spawning.place(entity, point)
	}

	/**
	 * Gives an entity to another player, from now on in everything: whose it is, whom it fights, what it counts for.
	 * What it was doing is called off, and what it was making is given back to the one it belonged to
	 */
	setOwner(entity: Entity, owner: PlayerId): void {
		this.spawning.setOwner(entity, owner)
	}

	/**
	 * Takes a unit out of the world for a while, or puts it back: a worker inside a gold mine, a unit carried in
	 * something. While hidden it is not found, not seen and in nobody's way, and its orders wait. It comes back at
	 * `at`, or where it went in, on the nearest ground it can stand on. Structures cannot hide
	 *
	 * @beta
	 */
	setHidden(entity: Entity, hidden: boolean, at?: Vec2): void {
		this.spawning.setHidden(entity, hidden, at)
	}

	/**
	 * Gives an entity a time after which it is gone by itself, like a ward, or takes it away with `null`
	 *
	 * @beta
	 */
	setLifetime(entity: Entity, seconds: number | null): void {
		this.spawning.setLifetime(entity, seconds)
	}

	/** Deals damage (`life.damage`): the hooks, armor and shields, health, death */
	damage(target: Entity, amount: number, source?: Entity, options: DamageOptions = {}): void {
		this.life.damage(target, amount, source, options)
	}

	/** Heals (`life.heal`): how much it healed */
	heal(target: Entity, amount: number, source?: Entity): number {
		return this.life.heal(target, amount, source)
	}

	/** Kills (`life.kill`) */
	kill(entity: Entity, killer?: Entity, attack = false, reason: DeathReason = 'killed'): void {
		this.life.kill(entity, killer, attack, reason)
	}

	/**
	 * Tells a player something, like why what they asked for cannot be done. The world says which message,
	 * and the player's screen finds the words for it (see `Message`). A bare string is a key without params
	 */
	message(player: PlayerId, message: MessageRef, kind: MessageKind = 'error'): void {
		const said = toMessage(message)
		// told while a command of theirs is carried out: why it was refused
		const { handling } = this
		if (handling && handling.player === player && kind === 'error') handling.refusal ??= said
		this.events.emit(messageSent, { player, message: said, kind })
	}

	/**
	 * Gives a player a hint (campaign plan CP5): a message of the kind `hint`, shown for `seconds` (the screen's own
	 * time when left out), which a player who turned hints off in the settings does not see
	 *
	 * @beta
	 */
	hint(player: PlayerId, message: MessageRef, options: { seconds?: number } = {}): void {
		const said: WorldEvents['messageSent'] = { player, message: toMessage(message), kind: 'hint' }
		if (options.seconds !== undefined) said.seconds = options.seconds
		this.events.emit(messageSent, said)
	}

	/**
	 * The command being carried out, to find out whether it was refused: see `executeCommand`
	 *
	 * @beta
	 */
	handling?: { player: PlayerId; refusal: Message | undefined }

	/**
	 * What a save needs that is the world's own business: id counters, the clock and the commands waiting for
	 * the next tick. For `saveWorld` and `loadWorld` only
	 *
	 * @beta
	 */
	internals(): WorldInternals {
		return {
			nextEntityId: this.nextEntityId,
			nextId: this.nextId,
			clockShift: this.clock.shift,
			...(this.clock.still !== undefined && { stillHour: this.clock.still }),
			commands: this.commands,
			...(this.life.dead.length > 0 && { dead: this.life.dead.map((entity) => entity.id) })
		}
	}

	/**
	 * Puts back what `internals` gave, for `loadWorld` only
	 *
	 * @beta
	 */
	restoreInternals(internals: WorldInternals): void {
		this.nextEntityId = internals.nextEntityId
		this.nextId = internals.nextId
		this.clock.shift = internals.clockShift
		this.clock.still = internals.stillHour
		this.commands = [...internals.commands]
		// the dead are found once the entities are back: see `restoreDead`
	}

	/**
	 * Puts back who died and waits to be taken out (`WorldInternals.dead`), once the entities are back. For `loadWorld` only
	 *
	 * @beta
	 */
	restoreDead(ids: readonly EntityId[]): void {
		for (const id of ids) {
			const entity = this.entities.get(id)
			if (!entity) throw new Error(`Save: the dead ${id} is not in it`)
			this.life.dead.push(entity)
		}
	}

	/**
	 * Queues a player command. It is applied at the start of the next tick; talk (a command whose def says
	 * `outsideTick`: chat, a ping) given between ticks is carried out at once, a paused game's too (RV14)
	 */
	issue(command: IssuedCommand): void {
		if (!this.stepping && typeof command?.type === 'string' && this.registry.command(command.type)?.outsideTick) {
			// kept by what records the game where it was given, and carried out there again by its replay
			for (const watcher of this.watchers) watcher.command?.(command)
			executeCommand(this, command)
			return
		}
		if (!this.stepping && typeof command?.player === 'number') {
			const given = (this.given.get(command.player) ?? 0) + 1
			this.given.set(command.player, given)
			if (given > this.commandLimit) {
				this.overLimit.set(command.player, (this.overLimit.get(command.player) ?? 0) + 1)
				if (typeof command.seq === 'number') this.overLimitSeqs.push({ player: command.player, seq: command.seq })
				return
			}
		}
		this.commands.push(command)
		// one given from outside a tick is a player's: what a replay of commands keeps. One given in a tick (a computer
		// player's, a script's) the tick gives again when it runs again
		if (!this.stepping) for (const watcher of this.watchers) watcher.command?.(command)
	}

	/**
	 * Whether a debug command (`debug.*`) waits for a tick: a game paused by `debug.speed` runs the tick it takes, or
	 * nothing of the debug tools would be done again, the command to go on included
	 *
	 * @internal
	 */
	get debugWaiting(): boolean {
		return this.commands.some((command) => typeof command?.type === 'string' && command.type.startsWith('debug.'))
	}

	/** What watches the world from outside (`watch`) */
	private readonly watchers = new Set<WorldWatcher>()

	/**
	 * Watches the world from outside, for what records it (a replay of commands, `recordGame`): each command a player
	 * gives it, each save taken of it, each tick. Changes nothing. Gives what stops watching
	 *
	 * @beta
	 */
	watch(watcher: WorldWatcher): () => void {
		this.watchers.add(watcher)
		return () => void this.watchers.delete(watcher)
	}

	/**
	 * A save of the world was taken, which put its crowd back (`saveWorld`): told to what watches it. The engine's
	 *
	 * @beta
	 */
	saved(): void {
		for (const watcher of this.watchers) watcher.saved?.()
	}

	/** Advances the simulation by one fixed tick */
	/**
	 * The entities that are all of what is asked, for scripts: whose they are, of which type, in which area. Only the
	 * living, unless asked. A new list: for what runs every tick, go through `index` or `areas` instead; by place and condition, `query`
	 */
	find(filter: { owner?: PlayerId; type?: string; area?: string; dead?: boolean } = {}): Entity[] {
		const from =
			filter.area !== undefined
				? this.areas.inside(filter.area)
				: filter.owner !== undefined
					? this.index.ownedBy(filter.owner)
					: this.entities.values()
		const found: Entity[] = []
		for (const entity of from) {
			if (filter.owner !== undefined && entity.owner !== filter.owner) continue
			if (filter.type !== undefined && entity.def.id !== filter.type) continue
			if (!filter.dead && !entity.alive) continue
			found.push(entity)
		}
		return found
	}

	/**
	 * What in the world is all a query asks (`WorldQuery`): around a point or a unit (`near`, `radius`), in an area, of
	 * whom, of which type, kind and layer, what it carries and how hurt it is (`UnitCondition`), what a player sees, or
	 * code (`where`); in an order (`sort`: `nearest`, `lowestHealthShare`, `random`…), as many as `limit` says. A new list:
	 * `world.query({ near: hero, radius: 8, is: 'enemy', healthBelow: 0.3, sort: 'nearest', limit: 3 })`
	 *
	 * @beta
	 */
	query(query: WorldQuery = {}): Entity[] {
		return queryWorld(this, query)
	}

	/**
	 * Marks a moment to start again from, like the start of a wave, with what the player is told it is ("Wave 6").
	 * A session keeps a save of the world as it is at the end of this tick, for "Retry from wave 6"
	 */
	checkpoint(label: MessageRef): void {
		this.events.emit(checkpoint, { label: toMessage(label) })
	}

	/**
	 * Steps the world one tick; does nothing once the game failed. In this order:
	 *
	 * 1. The commands sent since the last tick are carried out.
	 * 2. Units are filed by where they stand (`spatial`).
	 * 3. The systems run, phase by phase (`commands`, `decide`, `move`, `resolve`, `cleanup`).
	 * 4. The dead are taken out of the world (`remove` hook, `entityRemoved`).
	 * 5. `tick` goes up by one.
	 * 6. The tick's events go out to listeners (`world.events.on`), held until now.
	 *
	 * So a listener runs after the tick is over: `world.tick` is already the next one, and an entity that died this
	 * tick is no longer in `world.entities` (the event still carries it; a fallen hero waiting to be brought back
	 * stays). Hooks run at once, inside the tick, where
	 * what they are asked about happens
	 */
	step(): void {
		// a game that ended on an error stays as it was: nothing of it runs again
		if (this.failure) return
		this.events.hold()
		this.stepping = true
		try {
			this.advance()
		} catch (error) {
			// the tick a game ends in is left where it failed (`caught`): everything else goes on to whoever stepped
			if (!(error instanceof GameEnded)) throw error
		} finally {
			try {
				// what happened goes out now that the tick is over
				this.events.release()
			} catch (error) {
				if (!(error instanceof GameEnded)) throw error
			} finally {
				this.stepping = false
			}
		}
		// what the tick's changes of the ground asked of the ways (a slowing layer painted, the ground reshaped), done
		// together where nothing asked of them since did it: none of it left for between ticks (a save, a screen)
		this.nav.settleGround?.()
		this.sidePaths?.settleGround()
		if (this.failure && !this.toldFailure) {
			this.toldFailure = true
			this.events.emit(worldFailed, this.failure)
		}
		for (const watcher of this.watchers) watcher.stepped?.()
	}

	/**
	 * What a part of the game that threw comes to, by what the world says of errors (`errorPolicy`). It returns when
	 * the part is to be switched off or let go (`disable`): the caller does that, and goes on. It throws otherwise: the
	 * error itself (`throw`), or what leaves the tick of a game that ends there (`end`)
	 *
	 * @beta
	 */
	caught(error: unknown, where: ErrorSite): void {
		// already answered further in: a game ending, or an error on its way out
		if (error instanceof GameEnded) throw error
		const judged = typeof error === 'object' && error !== null
		if (judged && this.thrown.has(error)) throw error
		const policy = this.errorPolicy ?? 'throw'
		// whose it is, in a game with mods
		const mod = modOfPart(this.registry.module, where)
		if (mod) where = { ...where, mod }
		let answer = typeof policy === 'function' ? policy(error, where, this) : policy
		// outside a tick there is no tick to leave: whoever called the world is told
		if (answer === 'end' && !this.stepping) answer = 'throw'
		if (answer === 'throw') {
			if (judged) this.thrown.add(error)
			throw error
		}
		const fields = { ...where, error: errorFields(error) }
		if (answer === 'disable') {
			const kept =
				where.kind === 'order' ? 'the order is taken off the unit' : where.kind === 'command' ? 'the command is refused' : 'it is switched off'
			this.log.error('game', `${siteWords(where)} threw: ${kept}, and the game goes on`, fields)
			if (where.kind !== 'order' && where.kind !== 'command') this.disabled.set(siteKey(where), siteOf(where))
			return
		}
		this.failure = { message: `The game stopped: ${siteWords(where)} failed`, where, error: errorFields(error), tick: this.tick }
		this.log.error('game', `${siteWords(where)} threw: the game ends`, fields)
		throw new GameEnded(this.failure)
	}

	/**
	 * Switches off the parts a save says were (`world.disabled`): the same game goes on as the one that was saved
	 *
	 * @beta
	 */
	disable(sites: Iterable<ErrorSite>): void {
		for (const site of sites) {
			this.disabled.set(siteKey(site), siteOf(site))
			if (site.kind === 'system') this.scheduler.disable(site.id)
			else if (site.kind === 'hook') this.hooks.remove(site.hook as AnyHook, site.id)
		}
	}

	private advance(): void {
		if (this.checks.scenery) this.checkScenery()
		if (this.checks.index) this.index.check(this.entities.values())
		// where everything stood at the start of the tick: the renderer draws in between this and where it ends up
		for (const entity of this.units.values()) {
			entity.prevPos.x = entity.pos.x
			entity.prevPos.z = entity.pos.z
			entity.prevFacing = entity.facing
		}

		this.given.clear()
		if (this.overLimit.size) {
			for (const [player, count] of this.overLimit)
				this.events.emit(commandRejected, {
					player,
					kind: 'tooMany',
					reason: `tooManyCommands: ${count} past the ${this.commandLimit} a tick takes`
				})
			this.overLimit.clear()
		}
		if (this.commands.length) {
			const commands = this.commands
			this.commands = []
			for (const command of commands) executeCommand(this, command)
		}
		// and each let go that its sender numbered is answered, refused, after those taken
		if (this.overLimitSeqs.length) {
			for (const { player, seq } of this.overLimitSeqs) this.events.emit(commandHandled, { player, seq, refusal: { key: 'tooManyCommands' } })
			this.overLimitSeqs.length = 0
		}

		this.spatial.rebuild(this.units.values())
		this.scheduler.run(this)

		if (this.life.dead.length) {
			for (const entity of this.life.dead) {
				this.entities.delete(entity.id)
				this.units.delete(entity.id)
				this.index.remove(entity)
				this.hooks.run('remove', entity)
				this.events.emit(entityRemoved, entity)
			}
			this.life.dead.length = 0
		}
		this.tick++
	}

	/** Throws when scenery has something that only units get looked after for. See `debugChecks` */
	private checkScenery(): void {
		for (const entity of this.entities.values()) {
			if (!entity.scenery || !entity.alive) continue
			const problem =
				(!isScenery(entity.def) && 'a type that is not scenery') ||
				(!this.player(entity.owner).neutral && 'an owner') ||
				(entity.buffs.length > 0 && 'buffs') ||
				(entity.orders.length > 0 && 'orders') ||
				(entity.hidden && 'been hidden') ||
				(entity.get(dashing) && 'a dash') ||
				(entity.has(constructionSite) && 'a construction site') ||
				(entity.expires !== null && 'a lifetime') ||
				((entity.has(exposure) || entity.has(detection)) && 'been exposed or detected')
			if (problem) throw new Error(`Scenery ${entity.def.id}#${entity.id} has ${problem}, but nothing woke it up (World.wake)`)
		}
	}

	/**
	 * Whether it was disposed: its navigation is freed, and it is not to be stepped again
	 *
	 * @beta
	 */
	get disposed(): boolean {
		return this.wasDisposed
	}
	private wasDisposed = false

	/**
	 * Frees what the world holds outside of JavaScript's memory: its navigation (a navmesh, its tiles and its crowd, in
	 * WebAssembly, which is never collected by itself). Whoever made the world disposes it once done with it: the
	 * session that owns it (`LocalSession`'s `ownsWorld`), the host (`SessionHost`'s), a test. Once is enough: again does
	 * nothing
	 */
	dispose(): void {
		if (this.wasDisposed) return
		this.wasDisposed = true
		this.events.clear()
		this.nav.dispose()
		this.sidePaths?.dispose()
		this.entities.clear()
		this.units.clear()
		this.index.clear()
	}
}
