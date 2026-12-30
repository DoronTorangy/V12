import type { CellLayerDef } from './cellLayers'
import { playedAtStart, regionCinematic } from './cinematics'
import type { GameFileDef } from './gameFiles'
import { toldBuffOff, toldBuffOn } from './abilities/buffs'
import { toldCast, toldCastCancelled, toldChannelEnded, toldChannelStarted, toldWindup } from './abilities/castTold'
import { toldMana, toldMissileHit } from './abilities/effects'
import { toldStrike } from './abilities/land'
import { toldCells, toldCellsSeen } from './cellLayers'
import { cameraPart, toldCamera } from './cameraOrders'
import { toldCinematic, toldCinematicCue } from './cinematics'
import { toldCommand } from './commands'
import { toldRustle } from './concealment'
import { toldGust } from './foliage'
import { toldLine, toldLineEnded } from './dialog'
import { toldFx, toldFxStopped } from './effects'
import { toldBounty } from './features'
import { toldRedefined } from './gameData'
import { toldLevelUp, toldRevived, toldXp } from './hero'
import { itemTier, toldPicked } from './items'
import { toldCrit, toldDamage, toldDeath, toldHeal } from './life'
import { toldEnvironment } from './map'
import { toldMessage } from './messages'
import { toldObjective } from './objectives'
import { eventsPart, type ReplicatedEvent, type SnapshotField, snapshotField } from './replication'
import { debugPart } from './debugCommands'
import { hourPart } from './clock'
import { outcomePart } from './systems/victory'
import { projectilesPart } from './systems/combatTold'
import { missilesPart } from './abilities/effects'
import { itemsPart } from './items'
import { revealsPart } from './systems/fog'
import { areasPart } from './abilities/screen'
import { scoreLinePart, scorePart } from './score'
import { corpsesPart } from './summons'
import { toldAttack, toldAttackCancelled, toldImpact, toldMiss, toldShot } from './systems/combatTold'
import { toldBuilt, toldConstructionCancelled, toldConstructionStarted, toldWork } from './systems/construction'
import { toldChop, toldResource } from './systems/economy'
import { toldResearched, toldTrained, toldUpgradeStarted } from './systems/production'
import { toldUpgradeCancelled } from './systems/productionQueue'
import { toldChat, toldPing } from './talk'
import { toldMorphed } from './tech'
import type { PrefabDef } from './prefabs'
import type { MapGenerator } from './generate'
import type { ErrorPolicy } from './errors'
import type { Logger, LogLevel } from './log'
import type { Component } from './components'
import type { EventKey } from './events'
import type { EffectType } from './abilities/effects'
import type { Targeting } from './targeting'
import { coreEffects } from './abilities/effects/core'
import { coreFormations, type FormationDef } from './formation'
import { type CommandDef, coreCommands } from './commands'
import { debugCommands, redefineCommand, toldGround } from './debugCommands'
import { foliageDebugCommands } from './foliageDebug'
import { drawFromGroup, dropFromTable } from './randomGroups'
import { boardOrder, loadOrder, transportSank, transportSystem, unloadOrder } from './transport'
import { gateStates, setUpGates } from './gates'
import { tuneCommand, type TunableDef } from './tunables'
import type { EditableData } from './gameData'
import { spawnCamp } from './camps'
import { corpseSystem, summonEffects } from './summons'
import { dispelEffects } from './abilities/dispel'
import { coreHooks } from './features'
import type { HookDef } from './hooks'
import { checkRaces, type RaceDef, raceHooks, raceResources } from './races'
import { spawnStartingBase, type StartingBase } from './start'
import {
	type AbilityDef,
	type BuffDef,
	type Cost,
	type DayCycle,
	type ItemDef,
	noStats,
	type ResourceDef,
	type ResourceId,
	type StatDef,
	type Stats,
	type TagDef,
	type UnitTypeDef,
	type UpgradeDef,
	type UpkeepTier
} from './defs'
import type { ChosenDefaults } from './defaultSets'
import { RecastNavigation, type RecastNavigationOptions } from './navigation/recast'
import { allOrFreed } from './navigation/builds'
import { SidePaths, sideKnowledgeSystem } from './navigation/sidePaths'
import { SizedNavigation } from './navigation/sized'
import type { Navigation } from './navigation/navigation'
import {
	attackGroundOrder,
	attackMoveOrder,
	attackOrder,
	attackPathOrder,
	patrolPathOrder,
	followOrder,
	followPathOrder,
	holdOrder,
	moveOrder,
	patrolOrder
} from './orders/basic'
import { buildOrder, constructOrder, repairOrder } from './orders/build'
import { castOrder } from './orders/cast'
import { dropItemOrder, pickUpOrder } from './orders/items'
import { harvestOrder, returnOrder } from './orders/harvest'
import type { Entity, PlayerId } from './entity'
import type { BrainDef } from './ai/brain'
import type { GameAi } from './ai/profiles'
import type { GamePack } from './packs/pack'
import type { StatField } from './stats'
import type { MapProblem } from './mapFields'
import { inventorySlots } from './inventory'
import { gathering } from './orders/harvest'
import { productionQueue } from './systems/productionQueue'
import { cargo } from './transport'
import { fieldValues, type MapEditorDef, mapCampData, mapFields, mapRegionData, mapPlayerData } from './mapFields'
import { MAX_TILES, type TileDef } from './tiles'
import { DEFAULT_MAX_PLAYERS, type GameMap, MAP_CREEPS, MAP_NEUTRAL, MAX_MAP_PLAYERS, type MapObjectOrder } from './map'
import { mapInfo } from './names'
import { type GameData, layData } from './gameData'
import type { PlayerInit, Purse } from './player'
import { type OrderBehavior, Registry, type System, type SystemDef } from './registry'
import { overSettings, resolveSettings, type RuleSettingsInit } from './rules'
import { abilitySystem } from './systems/abilities'
import { combatSystem } from './systems/combat'
import { constructionSystem } from './systems/construction'
import { supplySystem } from './systems/economy'
import { fogSystem, lookAheadSystem } from './systems/fog'
import { lifeSystem } from './systems/life'
import { formSystem } from './forms'
import { movementSystem } from './systems/movement'
import { orderSystem } from './systems/orders'
import { productionSystem } from './systems/production'
import { lastTeamStanding } from './systems/victory'
import type { Terrain } from './terrain'
import { restoreWorld, SaveError, savedPlayers, type SaveRules, updateSave, type WorldSave } from './save'
import { cloneTerrain, groundOf, MissingGround, startedOn, startingTerrain } from './ground'
import { World, type WorldChecks } from './world'
import { resolveScore, scoreSystem } from './score'
import { type AreaDef, areaSystem } from './areas'
import { type SequenceDef, sequenceSystem } from './sequences'
import { type TimerDef, timerSystem } from './timers'
import type { ListenerDef } from './events'
import { giveMapOrders, spawnMapObject } from './mapObjects'
import { coreComponents } from './coreComponents'
import { hasGroundSpeeds, navigationSpeedOn } from './groundSpeed'

const coreOrders: OrderBehavior[] = [
	moveOrder,
	holdOrder,
	attackOrder,
	attackMoveOrder,
	followPathOrder,
	attackPathOrder,
	patrolPathOrder,
	attackGroundOrder,
	patrolOrder,
	followOrder,
	harvestOrder,
	returnOrder,
	buildOrder,
	constructOrder,
	repairOrder,
	castOrder,
	pickUpOrder,
	dropItemOrder,
	boardOrder,
	loadOrder,
	unloadOrder
]

/**
 * The systems the engine brings along, by phase: decisions first, then movement, then everything that reacts to where
 * units ended up. Within a phase, in this order. A module can do without any of them by name (`Rules.withoutSystems`),
 * or put its own in place of one by giving a system the same name
 *
 * @beta
 */
export const coreSystems: readonly System[] = [
	timerSystem,
	abilitySystem,
	orderSystem,
	movementSystem,
	combatSystem,
	constructionSystem,
	productionSystem,
	supplySystem,
	areaSystem,
	formSystem,
	lifeSystem,
	fogSystem,
	sequenceSystem,
	transportSystem,
	corpseSystem
]

/**
 * A game module is the data and rules of one kind of game. The engine knows nothing
 * about peasants or town halls, it gets all of that from here.
 *
 * @public
 */
export interface Rules {
	/** The game's id, which a save and a server know it by */
	id: string
	/** What the player sees the game called */
	name: string
	/** `major.minor.patch`, for mods to say which versions of the game they work with. 1.0.0 when left out */
	version?: string
	/** The mods on it, with their versions, when it was made with `composeGame` */
	mods?: { id: string; version: string; hash?: string }[]
	/**
	 * Players a map of the game may have, besides the neutral and the creeps: 8 when left out, 32 at most
	 * (`MAX_MAP_PLAYERS`). A map with more is refused, saying so, not cut
	 */
	maxPlayers?: number
	/** The unit types of the game */
	units: UnitTypeDef[]
	/**
	 * The sides players can play, each with its own roster (`UnitTypeDef.race`): none when left out, and with that no
	 * race anywhere. The first is what a player plays when nobody chose
	 */
	races?: RaceDef[]
	/** The upgrades of the game; none when left out */
	upgrades?: UpgradeDef[]
	/** The abilities of the game; none when left out */
	abilities?: AbilityDef[]
	/** The buffs of the game; none when left out */
	buffs?: BuffDef[]
	/** The items of the game; none when left out */
	items?: ItemDef[]
	/**
	 * The tags of its items named and given a look, and which of them a shop filters by (`TagDef`). A tag no
	 * definition names still works, shown as its word. None when left out
	 *
	 * @beta
	 */
	tags?: TagDef[]
	/**
	 * The default sets the game took (`useDefaults`), what it chose of each, and how to choose again (what a
	 * `data.json`'s `defaults` does). Set by `useDefaults`, never by hand
	 *
	 * @beta
	 */
	defaults?: ChosenDefaults
	/** What players have amounts of and pay with, in the order they are shown. None when left out */
	resources?: ResourceDef[]
	/** The resource prices, bounties, revives and sales are in. The first resource when left out */
	currency?: ResourceId
	/** The tiers of upkeep, by supply used; none when left out */
	upkeep?: UpkeepTier[]
	/** Stats of the game's own, next to the engine's (`CoreStats`). Units, buffs, items and upgrades change them, and abilities scale with them, like any other */
	stats?: StatDef[]
	/** Day and night. Always day when left out */
	day?: DayCycle
	/** The numbers of the game that are not about any one unit, like the supply cap. The engine's for those left out */
	settings?: RuleSettingsInit
	/**
	 * Kinds of effects abilities can have, next to the ones the engine knows (`defineEffect`): one of a type the engine has
	 * takes its place
	 */
	effects?: EffectType[]
	/**
	 * Ways of aiming an ability of the game's own (`defineTargeting`), next to the engine's (`AimKind`): named by an
	 * ability's `target`
	 */
	targetings?: Targeting[]
	/** Extra order types, or replacements for the core ones */
	orders?: OrderBehavior[]
	/**
	 * Formations of its own for units ordered to a point together (`FormationDef`), next to the engine's `rows`,
	 * `circle`, `square` and `none`, or in place of one of the same id. Which an order takes is the order's to say
	 * (`OrderInit.formation`), and the rules' where it does not (`RuleSettings.movement.formation`)
	 */
	formations?: FormationDef[]
	/** Commands of the game's own, made with `defineCommand`, or replacements for the core ones */
	commands?: CommandDef[]
	/** Types of the engine's own commands, or a pack's, the module does without (`coreCommands`, `heroCommands`) @beta */
	withoutCommands?: string[]
	/** Types of the engine's own orders, or a pack's, the module does without: a unit is then never given one @beta */
	withoutOrders?: string[]
	/**
	 * The parts of the rules the game opts into, with what they bring (`GamePack`): `[heroesPack()]` for heroes, camps
	 * and shops. None when left out. The game's own commands, orders, systems and hooks come after a pack's, and one of
	 * the same id takes its place
	 *
	 * @beta
	 */
	packs?: GamePack[]
	/**
	 * Systems of the game's own. They run after the core ones unless they give a phase (see `System`); one with the name
	 * of a core system takes its place, and its phase too unless it gives its own. A function makes a system for each
	 * world: what keeps state between ticks has to be made that way, or every game made from the module shares it
	 */
	systems?: SystemDef[]
	/** Names of the engine's own systems the module does without (see `coreSystems`) */
	withoutSystems?: string[]
	/** Handlers of hooks: how the module takes part in damage, deaths, orders. One with the id of a core one takes its place */
	hooks?: HookDef[]
	/** Ids of the engine's own hook handlers the module does without, like `bounty` (see `coreHooks`) */
	withoutHooks?: string[]
	/** How the game reacts to events, the engine's and its own (see `defineListener`) */
	listeners?: ListenerDef[]
	/**
	 * The state of its own the game keeps (see `defineComponent`): on entities, players and the world. Given here as
	 * timers and listeners are, so that a world knows who is told which (`replicate`) from its own game, and not from
	 * whatever else the process has loaded. One used without being listed is an error (`UnlistedError`): no world
	 * finds it, so a save or a snapshot would lose it
	 */
	components?: Component<any>[]
	/** The events of its own the game emits (see `defineEvent`): given here for the same reason */
	events?: EventKey<any>[]
	/** Parts of the map the rules watch: who walks in and out (see `AreaDef`) */
	areas?: AreaDef[]
	/** Groups of things the game spawns as one (see `definePrefab`, `world.spawnPrefab`); a designer's from the editor through `prefabsFrom` */
	prefabs?: PrefabDef[]
	/** What the game sets to go off later (see `defineTimer`): given here, so that a save finds them by id */
	timers?: TimerDef[]
	/** Scripts of steps the game starts, like a mission's (see `defineSequence`): given here, so that a save finds them */
	sequences?: SequenceDef[]
	/** Files of the game's own data its rules read as they run, and a panel edits (see `defineGameFile`, `registry.file`) */
	files?: GameFileDef<unknown>[]
	/** Decides who is out and who won. The last team with a building, when left out. Null for a game nobody can lose */
	victory?: SystemDef | null
	/**
	 * How its saves outlive its patches (`SaveRules`): the version of what it keeps in a save, the steps that bring an
	 * older save up to it, and what becomes of a save made with other rules. A game that declares it, even empty, loads
	 * the saves made before a patch; one that does not refuses every save not made with its very rules, as a test wants
	 */
	saves?: SaveRules
	/**
	 * Runs once a world is loaded from a save, everything put back: for what a game keeps outside the world, to make
	 * again from what is in it
	 */
	afterLoad?: (world: World) => void
	/**
	 * Runs as a world takes a new version of the game while it runs (hot reload, `reloadGame`), the new version's: for
	 * what the game made of the old one (a cache of its definitions, a state worked out of them), to make again. What
	 * else hears it: `world.events.on(gameReloaded, …)`, and a screen's `GameView.on`
	 */
	onReload?: (world: World) => void
	/** What the game does on a server, around its games: who joins and leaves, the start and the end (see `ServerHooks`) */
	server?: ServerHooks
	/** What a player starts a map with, for players the map places nothing for: a hall and workers as data, or a function (`StartingBase`) */
	startingBase?: StartingBase
	/**
	 * The brains of its computer players (`defineBrain`), given here as components and timers are, so that a save that
	 * remembers a seat by its brain's id (`world.computers.seat`) finds the brain again when loaded. The first is what a
	 * seat that names no brain gets: `meleeBrain` of `@v12-engine/engine/ai` for a game played as melee, or a computer
	 * player of the game's own (`defineComputer`). None listed: the game has no computer player, and seating one throws
	 */
	brains?: BrainDef[]
	/**
	 * What it says of its computer players' profiles (`GameAi`, AI plan D1): difficulties and personalities of its own
	 * beside the engine's, defaults over the engine's, and whether a lobby offers each seat a difficulty and a
	 * personality (`seatSettingsOf`)
	 */
	ai?: GameAi
	/**
	 * What the ground of its maps can be painted with, in order: the first is index 1 of `Terrain.tiles`, 0 being no
	 * paint (see `TileDef`). What each looks like is the view's (`GameView.ground.tiles`)
	 */
	tiles?: TileDef[]
	/**
	 * Its own layers of cells, for its rules to read and the editor to paint: where the bushes are (see `CellLayerDef`).
	 * Any layer can be read and set by id whether it is listed or not; listed, the editor offers it
	 */
	cellLayers?: CellLayerDef[]
	/** Numbers of its rules to be tuned while it plays (`defineTunable`), read with `world.tunable(id)` */
	tunables?: TunableDef[]
	/**
	 * The maps the game ships (S36): a world made from one of them keeps, in its save and in the welcome a server sends,
	 * only what changed of its ground, and whoever reads it finds the rest here (by its name and the ground it makes).
	 * Not in the game's hash. A map not among them, or changed since, is kept whole, as before
	 */
	maps?: readonly GameMap[]
	/**
	 * Its generator of maps (`MapGenerator`, `generateMap`): what the editor's New map from a generator and the page's
	 * Random map make a map with, its parameters as their sliders. None when left out: the engine's `presetGenerator`
	 * is there to take, with the game's trees and rocks
	 */
	generator?: MapGenerator
	/**
	 * Which fields of its definitions the editor's Data panel may change (S61): `all`, or by kind (`units`,
	 * `abilities`, `buffs`, `items`, `upgrades`) all of them, some (their paths, `stats.health`, or fields said in full,
	 * with bounds and a kind), or each definition's own in code. None when left out. What is changed there is kept in
	 * the game's `data.json`, which the game reads over its code with `layData`
	 */
	editable?: EditableData
	/**
	 * How its worlds find their way: the radius the walkable ground is cut for, how steep it may be, how many units the
	 * crowd makes room for at first (`maxAgents`), the sizes it is cut for (`radii`: `'auto'` unless said, a navigation for
	 * each size of ground unit the game has). What a world is made with (`CreateWorldOptions.navigation`) goes over it
	 */
	navigation?: GameNavigationOptions
	/**
	 * What a route of a ground unit knows of the buildings in its way (determinism plan F2): `all` of them (the default),
	 * as the ground is; or only those its side has `seen`, so the way it goes in the dark says nothing of what is there.
	 * With `seen`, each side has a navigation of its own to plan on, of what it knows: a few megabytes a side on a big
	 * map. Units still walk around every building: they see one before they reach it, and plan again
	 *
	 * @beta
	 */
	paths?: 'all' | 'seen'
	/**
	 * How much its worlds say (`world.log`): the least an entry must matter to be said, everything when left out.
	 * Where the entries go is whoever runs the game's to say (`world.log.to`, the logger a world is made under)
	 */
	log?: { level?: LogLevel }
	/**
	 * What becomes of a part of the game that throws (a hook's handler, a listener, a system, a timer, an order, a
	 * command): `throw` (the error goes on: tests), `end` (the game ends there, the players told), `disable` (the part
	 * is switched off and the game goes on), or a function that says which for each. When left out: a world throws, and
	 * a server and a launched game end the game (`world.errorPolicy`)
	 */
	onError?: ErrorPolicy
	/** What the game brings to the map editor (see `MapEditorDef`) */
	editor?: MapEditorDef
	/**
	 * What the game tells each player about itself, beyond what the engine knows: the wave a tower defense is at,
	 * a score, a countdown. Plain data that survives being sent; it goes into every snapshot as `report`, where the
	 * game's view (`GameView.hud.status`) puts it on the screen. Only what that player may know
	 */
	report?: (world: World, player: PlayerId) => Record<string, unknown>
}

/**
 * A seat at a game on a server: a player who joined, or a computer player
 *
 * @beta
 */
export interface ServerSeat {
	/** The player the seat is for */
	player: PlayerId
	/** The name shown for who sits there */
	name: string
	/** Whether a computer player plays the seat */
	ai: boolean
	/** Whether someone is connected to it right now */
	connected: boolean
	/** The team it plays for, where the mode says: who it is with and against */
	team?: number
	/** Whether who sits there said they are ready, in the lobby: once every player seated is, the game starts */
	ready?: boolean
	/** What is chosen for this seat (`ServerHooks.seatSettings`), by name: none where the game has no such settings */
	settings?: Record<string, string>
	/** Settings of the seat the mode fixes (`ModeSeat.fixed`: a race the map gives its player), by name: not the lobby's to change */
	fixed?: string[]
	/** Who sits there, as they are rated (`ratedId`: a hash of their key, safe to show), and their rating in the mode where the server keeps ratings */
	rated?: string
	/** The rating of who sits there in the mode, where the server keeps ratings */
	rating?: number
	/** A vote to let who sits there go (`kick`), in the lobby: how many voted, and how many it takes */
	kick?: { votes: number; needed: number }
}

/**
 * How a game on a server ended: who won, and each seat's outcome
 *
 * @beta
 */
export interface GameResult {
	/** The id of the game that was played */
	game: string
	/** The id of the mode it was played in */
	mode: string
	/** The winning team, or null for a game that was stopped */
	winner: number | null
	/** Seconds of game time */
	duration: number
	/** What the players were told, for a game that ended on an error and not by its rules (`World.failure`) */
	failed?: string
	/** Every seat with how it ended for it */
	seats: (ServerSeat & { outcome: 'victory' | 'defeat' | 'none' })[]
}

/**
 * What a game does on a server (`Rules.server`). Only ever run there: a player's screen has none of it. The
 * lobby's settings come to `onGameStart` as the lobby left them
 *
 * @beta
 */
export interface ServerHooks {
	/** Settings of the lobby, by name: what can be chosen, and what is chosen until someone does */
	settings?: Record<string, LobbySetting>
	/**
	 * Settings of each seat, by name: a race, a difficulty, a colour. Chosen in the lobby by who sits there, and for a
	 * seat the computer plays or nobody holds, by any player seated; each seat's (`ServerSeat.settings`) are handed to
	 * its computer player (`GameMode.ai`) and to the start (`onGameStart`)
	 */
	seatSettings?: Record<string, LobbySetting>
	/** Someone took a seat in the lobby, or came back to theirs in a game (`world` then) */
	onPlayerJoin?(seat: ServerSeat, world?: World): void
	/** Someone left their seat: in the lobby, or in a game (`world` then), where they may come back */
	onPlayerLeave?(seat: ServerSeat, world?: World): void
	/** The game starts, with the world made and the lobby's settings */
	onGameStart?(world: World, seats: readonly ServerSeat[], settings: Record<string, string>): void
	/** The game ended: who won, as plain data, before it is kept (`saveResult`) */
	onGameEnd?(world: World, result: GameResult): void
	/** Keeps a game's result: in a file, a database, a ranking. A server writes it to a file of its own without */
	saveResult?(result: GameResult): void | Promise<void>
}

/**
 * A setting of a lobby or of a seat (`ServerHooks.settings`, `seatSettings`)
 *
 * @beta
 */
export interface LobbySetting {
	/** What the setting is called in the lobby */
	label: string
	/** What can be chosen, as it is kept */
	options: string[]
	/** What each option is shown as, where it is not the option itself */
	labels?: Record<string, string>
	/** What is chosen until someone does */
	default: string
	/** Of a seat: no two seats may hold the same (a colour). One held by another seat is not chosen */
	unique?: boolean
}

/**
 * What a new world is made from: terrain, rules, players, seed and navigation
 *
 * @beta
 */
export interface CreateWorldOptions extends WorldChecks {
	/** The terrain the world stands on */
	terrain: Terrain
	/** The game's rules the world runs */
	rules: Rules
	/** The players of the world, in order */
	players: PlayerInit[]
	/** The races one is drawn from for a player given `random` (`PlayerInit.race`): all of the game's when left out */
	randomRaces?: readonly string[]
	/** Seed of the world's random numbers: the same seed gives the same game; 1 when left out */
	seed?: number
	/**
	 * Simulation steps per second: 30 when left out. A save made at another rate is refused (`loadWorld`), so a game
	 * that changes it starts new games
	 *
	 * @beta
	 */
	tickRate?: number
	/** Options for how the world's units find their way, over the game's (`Rules.navigation`) */
	navigation?: GameNavigationOptions
	/**
	 * Components the app keeps in the world beside the game's own (`Rules.components`): what is the app's, not
	 * the game's rules (where the screen is played from, a tool's own; `Component.portable` false). Its game's and the
	 * engine's when left out: one neither lists is an error (`UnlistedError`)
	 */
	components?: readonly Component<unknown, unknown>[]
	/** The logger the world's own is made under (`world.log`): a server's, a page's. The root one when left out */
	log?: Logger
	/** What becomes of a part of the game that throws, where the game does not say (`Rules.onError`) */
	onError?: ErrorPolicy
}

/**
 * How the engine's events are told to the players, each written beside what emits it, in the order a seat hears them:
 * two told of one event (a hit and its critical number) are told in this order
 */
const coreReplications: readonly ReplicatedEvent[] = [
	toldDeath,
	toldCells,
	toldCellsSeen,
	toldRedefined,
	toldEnvironment,
	toldGround,
	toldCommand,
	toldAttack,
	toldAttackCancelled,
	toldDamage,
	toldHeal,
	toldBuffOn,
	toldBuffOff,
	toldTrained,
	toldConstructionStarted,
	toldBuilt,
	toldConstructionCancelled,
	toldUpgradeStarted,
	toldUpgradeCancelled,
	toldMorphed,
	toldRevived,
	toldPicked,
	toldResearched,
	toldShot,
	toldMissileHit,
	toldWindup,
	toldCastCancelled,
	toldChannelStarted,
	toldChannelEnded,
	toldCast,
	toldStrike,
	toldCrit,
	toldMiss,
	toldImpact,
	toldWork,
	toldChop,
	toldLevelUp,
	toldXp,
	toldMana,
	toldResource,
	toldBounty,
	toldMessage,
	toldObjective,
	toldLine,
	toldLineEnded,
	toldCinematic,
	toldCinematicCue,
	toldCamera,
	toldFx,
	toldFxStopped,
	toldRustle,
	toldGust,
	toldPing,
	toldChat
]

/** What the game tells each player about itself, with its packs' beside it (`Snapshot.report`, `Rules.report`) */
const reportPart = snapshotField('report', ({ world, player }) => world.registry.report?.(world, player))

/** The engine's parts of a player's snapshot, each captured by its feature, in their order (`SnapshotField`) */
const coreSnapshotParts: readonly SnapshotField[] = [
	debugPart,
	hourPart,
	outcomePart,
	projectilesPart,
	missilesPart,
	itemsPart,
	revealsPart,
	areasPart,
	cameraPart,
	eventsPart,
	reportPart,
	scorePart,
	scoreLinePart,
	corpsesPart
]

/**
 * The engine's parts that give an entity something as it is made, or call it off as it leaves its owner: a worker's
 * load, a building's queue, the slots of what carries, a hold
 */
const coreParts: readonly Component<unknown, unknown>[] = [gathering, productionQueue, inventorySlots, cargo] as Component<unknown, unknown>[]

/**
 * A game put together with its packs (`assembleGame`): every list the engine runs, the packs' in it, in one place. A
 * pack's parts come before the game's own, so that one of the game's of the same id or name takes its place; what the
 * game leaves out of the engine's (`withoutCommands`, `withoutOrders`, `withoutHooks`, `withoutSystems`) it leaves out
 * of its packs' too
 *
 * @beta
 */
export interface AssembledGame {
	/** The game the assembly is made of */
	readonly rules: Rules
	/** The packs' commands and the game's */
	readonly commands: readonly CommandDef[]
	/** The packs' orders and the game's */
	readonly orders: readonly OrderBehavior[]
	/** The packs' systems, as given (made for each world, and left out by name then: `withoutSystems`) */
	readonly packSystems: readonly SystemDef[]
	/** The hooks of the packs and the game */
	readonly hooks: readonly HookDef[]
	/** The listeners of the packs and the game */
	readonly listeners: readonly ListenerDef[]
	/** The packs' kinds of effects (`GamePack.effects`), before the game's own */
	readonly effects: readonly EffectType[]
	/** The timers of the packs and the game */
	readonly timers: readonly TimerDef[]
	/** The components of the engine, packs and game */
	readonly components: readonly Component<unknown, unknown>[]
	/** The events of the packs and the game */
	readonly events: readonly EventKey<unknown>[]
	/** The fields of stats the packs and the game add */
	readonly statFields: readonly StatField[]
	/** The stats of the game: its packs' (`GamePack.stats`), then its own (`Rules.stats`) */
	readonly stats: readonly StatDef[]
	/** The packs' ways of telling the players of the world's events (`GamePack.replications`) */
	readonly replications: readonly ReplicatedEvent[]
	/** The packs' parts of the players' snapshots (`GamePack.snapshotFields`) */
	readonly snapshotFields: readonly SnapshotField[]
	/** The game's rules with what each pack lays over them, in order */
	readonly settings: RuleSettingsInit
	/** The game's report of a player at the end, with each pack's beside it: none where none says */
	readonly report: ((world: World, player: PlayerId) => Record<string, unknown>) | null
	/** How it is won: the game's own where it says, else the last pack's that says, else the engine's (`lastTeamStanding`) */
	readonly victory: SystemDef | null | undefined
	/** What the game and its packs find wrong with a map, in the editor */
	readonly check: ((map: GameMap, registry: Registry) => MapProblem[]) | undefined
}

/** Each game's assembly, made once */
const assemblies = new WeakMap<Rules, AssembledGame>()

/**
 * A game with its packs put together (`AssembledGame`): what the registry, the systems, the hooks, the listeners and the
 * timers of a world of it are made of. Refuses a pack without one it says it goes with (`GamePack.requires`)
 *
 * @beta
 */
export function assembleGame(game: Rules): AssembledGame {
	const known = assemblies.get(game)
	if (known) return known
	const packs = game.packs ?? []
	for (const pack of packs)
		for (const needed of pack.requires ?? [])
			if (!packs.some((each) => each.id === needed))
				throw new Error(`The pack "${pack.id}" goes with the pack "${needed}", which "${game.id}" does not have`)
	const from = <T>(pick: (pack: GamePack) => readonly T[] | undefined): T[] => packs.flatMap((pack) => pick(pack) ?? [])
	const withoutCommands = new Set(game.withoutCommands ?? [])
	const withoutOrders = new Set(game.withoutOrders ?? [])
	const withoutHooks = new Set(game.withoutHooks ?? [])
	let settings: RuleSettingsInit = game.settings ?? {}
	for (const pack of packs) {
		if (!pack.settings) continue
		const over = pack.settings(resolveSettings(settings))
		settings = overSettings(settings, over)
	}
	const reports = [game.report, ...packs.map((pack) => pack.report?.bind(pack))].filter((each) => each !== undefined)
	const checks = [game.editor?.check, ...packs.map((pack) => pack.check?.bind(pack))].filter((each) => each !== undefined)
	const victories = packs.filter((pack) => pack.victory !== undefined)
	const assembly: AssembledGame = {
		rules: game,
		commands: [...from((pack) => pack.commands).filter((command) => !withoutCommands.has(command.type)), ...(game.commands ?? [])],
		orders: [...from((pack) => pack.orders).filter((order) => !withoutOrders.has(order.type)), ...(game.orders ?? [])],
		packSystems: from((pack) => pack.systems),
		hooks: [...from((pack) => pack.hooks).filter((hook) => !withoutHooks.has(hook.id)), ...(game.hooks ?? [])],
		listeners: [...from((pack) => pack.listeners), ...(game.listeners ?? [])],
		effects: [...from((pack) => pack.effects), ...(game.effects ?? [])],
		timers: [playedAtStart, ...from((pack) => pack.timers), ...(game.timers ?? [])],
		components: [...from((pack) => pack.components), ...(game.components ?? [])],
		events: [...from((pack) => pack.events), ...(game.events ?? [])],
		statFields: from((pack) => pack.statFields),
		stats: [...from((pack) => pack.stats), ...(game.stats ?? [])],
		replications: from((pack) => pack.replications),
		snapshotFields: from((pack) => pack.snapshotFields),
		settings,
		report: reports.length ? (world, player) => Object.assign({}, ...reports.map((report) => report!(world, player))) : null,
		victory: game.victory !== undefined ? game.victory : victories.at(-1)?.victory,
		check: checks.length ? (map, registry) => checks.flatMap((check) => check!(map, registry)) : undefined
	}
	assemblies.set(game, assembly)
	return assembly
}

/**
 * Everything a game module defines, looked up by id: with the engine's own components, and those an app keeps in its
 * worlds (`own`: `CreateWorldOptions.components`)
 *
 * @public
 */
export function createRegistry(game: Rules, own: readonly Component<unknown, unknown>[] = []): Registry {
	const registry = new Registry()
	registry.defineCore(coreComponents())
	const assembly = assembleGame(game)
	registry.assembly = assembly
	const withoutOrders = new Set(game.withoutOrders ?? [])
	for (const order of coreOrders) if (!withoutOrders.has(order.type)) registry.orders.define(order)
	for (const order of assembly.orders) registry.orders.define(order)
	for (const formation of coreFormations) registry.formations.define(formation)
	for (const formation of game.formations ?? []) registry.formations.define(formation)
	const withoutCommands = new Set(game.withoutCommands ?? [])
	for (const command of [
		...(coreCommands as readonly CommandDef[]).filter((command) => !withoutCommands.has(command.type)),
		...debugCommands,
		...foliageDebugCommands,
		tuneCommand,
		redefineCommand
	])
		registry.commands.define(command as CommandDef)
	for (const command of assembly.commands) registry.commands.define(command)
	for (const kind of [...coreEffects, ...summonEffects, ...dispelEffects, ...assembly.effects]) registry.effects.define(kind)
	for (const targeting of game.targetings ?? []) registry.targetings.define(targeting)
	for (const buff of game.buffs ?? []) registry.buffs.define(buff)
	for (const ability of game.abilities ?? []) registry.abilities.define(ability)
	for (const item of game.items ?? []) registry.items.define(itemTier(item) === item.tier ? item : { ...item, tier: itemTier(item) })
	for (const tag of game.tags ?? []) registry.tags.define(tag)
	for (const prefab of game.prefabs ?? []) registry.prefabs.define(prefab)
	registry.upkeep = [...(game.upkeep ?? [])].sort((a, b) => a.above - b.above)
	registry.game = game.id
	registry.module = game
	registry.day = game.day ?? null
	registry.settings = resolveSettings(assembly.settings)
	registry.score = resolveScore(registry.settings.score, game)
	registry.report = assembly.report
	registry.resources = [...(game.resources ?? [])]
	registry.currency = game.currency ?? game.resources?.[0]?.id ?? null
	registry.tiles = checkTiles(game.tiles ?? [])
	registry.cellLayers = game.cellLayers ?? []
	registry.tunables = [...(game.tunables ?? [])]
	registry.defineParts([...assembly.components, ...own], assembly.events)
	// what each part gives an entity as it is made, and calls off as it leaves its owner: the engine's, then the game's
	const parts = [...coreParts, ...assembly.components]
	registry.spawning = parts.filter((part) => part.onSpawn)
	registry.leaving = parts.filter((part) => part.onLeave)
	registry.passing = parts.filter((part) => part.passable)
	defineStats(registry, assembly.stats)
	registry.statFields = [...assembly.statFields]
	registry.replications = [...coreReplications, ...assembly.replications]
	registry.snapshotFields = [...coreSnapshotParts, ...assembly.snapshotFields]
	for (const race of game.races ?? []) registry.races.define(race)
	for (const file of game.files ?? []) registry.setFile(file, file.read(file.data))
	for (const unit of game.units) registry.units.define(unit)
	for (const upgrade of game.upgrades ?? []) registry.upgrades.define(upgrade)
	checkCosts(game)
	checkRaces(game)
	checkStats(game, new Set(registry.statKeys))
	checkSaves(game)
	return registry
}

/**
 * Throws when what a game says of its saves cannot be: a version that is no whole number from 1, or a step from a
 * version the game is not past yet, which would never run
 */
function checkSaves(game: Rules): void {
	const { version = 1, migrate } = game.saves ?? {}
	if (!Number.isInteger(version) || version < 1)
		throw new Error(`The version of the saves of "${game.id}" is a whole number from 1, not ${String(version)}`)
	if (typeof migrate !== 'object') return
	for (const from of Object.keys(migrate).map(Number)) {
		if (!Number.isInteger(from) || from < 1 || from >= version) {
			throw new Error(
				`"${game.id}" has a step for saves of version ${from}, and its saves are of version ${version}: the steps are from 1 to ${version - 1}, each to the version after it`
			)
		}
	}
}

/** The game's tiles, as they are: throws for one that is there twice, or for too many to keep in a byte */
function checkTiles(tiles: TileDef[]): TileDef[] {
	if (tiles.length > MAX_TILES) throw new Error(`A game has at most ${MAX_TILES} tiles, not ${tiles.length}`)
	const seen = new Set<string>()
	for (const tile of tiles) {
		if (seen.has(tile.id)) throw new Error(`The tile "${tile.id}" is there twice`)
		seen.add(tile.id)
	}
	return [...tiles]
}

/** The game's own stats next to the engine's, and what every unit starts with of them */
function defineStats(registry: Registry, stats: readonly StatDef[]): void {
	const defaults: Record<string, number> = { ...noStats() }
	for (const stat of stats) {
		if (stat.id in defaults) throw new Error(`The stat "${stat.id}" is there twice, or is one of the engine's`)
		defaults[stat.id] = stat.default ?? 0
	}
	registry.stats = [...stats]
	registry.statKeys = Object.keys(defaults)
	registry.statDefaults = Object.freeze(defaults) as Stats
}

/**
 * Throws when something changes or scales with a stat the game does not have: most likely a typo, which would
 * otherwise do nothing, or turn a stat into NaN. Stats are any text to the type checker, so this is where it is caught
 */
function checkStats(game: Rules, known: Set<string>): void {
	const check = (what: string, keys: object | undefined, also: string[] = []) => {
		for (const key in keys) if (!known.has(key) && !also.includes(key)) throw new Error(`${what} has the stat "${key}", which the game does not have`)
	}
	const change = (what: string, change: { stats?: object; percent?: object } | undefined) => {
		check(what, change?.stats)
		check(what, change?.percent)
	}
	// scaling can be anywhere in a tree of effects
	const scaling = (what: string, within: unknown): void => {
		if (typeof within !== 'object' || within === null) return
		for (const [key, value] of Object.entries(within)) {
			if (key === 'scaling' || key === 'shieldScaling') check(what, value as object, ['level', 'bonusAttackDamage'])
			else scaling(what, value)
		}
	}
	for (const unit of game.units) {
		check(`Unit type "${unit.id}"`, unit.stats)
		change(`The growth of "${unit.id}"`, unit.hero?.growth)
		for (const [i, attack] of (unit.attacks ?? []).entries())
			for (const stat of Object.values(attack.stats ?? {}))
				if (!known.has(stat)) throw new Error(`Attack ${i + 1} of "${unit.id}" reads the stat "${stat}", which the game does not have`)
	}
	for (const buff of game.buffs ?? []) {
		change(`Buff "${buff.id}"`, buff)
		scaling(`Buff "${buff.id}"`, buff)
	}
	for (const item of game.items ?? []) change(`Item "${item.id}"`, item.bonus)
	for (const upgrade of game.upgrades ?? []) for (const effect of upgrade.effects) change(`Upgrade "${upgrade.id}"`, effect)
	for (const ability of game.abilities ?? []) scaling(`Ability "${ability.id}"`, ability)
}

/**
 * Throws when something costs a resource the game does not have: a typo, or something that is not a resource at
 * all, like supply. Either would otherwise make it something nobody can ever afford, without a word
 */
function checkCosts(game: Rules): void {
	const known = new Set((game.resources ?? []).map((resource) => resource.id))
	if (game.currency !== undefined && !known.has(game.currency)) throw new Error(`The currency "${game.currency}" is not a resource of the game`)
	const check = (what: string, cost: Cost | undefined) => {
		for (const kind in cost) if (!known.has(kind)) throw new Error(`${what} costs "${kind}", which is not a resource of the game`)
	}
	for (const unit of game.units) check(`Unit type "${unit.id}"`, unit.cost)
	for (const upgrade of game.upgrades ?? []) check(`Upgrade "${upgrade.id}"`, upgrade.cost)
	for (const item of game.items ?? []) check(`Item "${item.id}"`, item.cost)
}

/**
 * How a game's worlds find their way (`Rules.navigation`): `RecastNavigationOptions`, with `radii` also `'auto'`
 * (the default) or `false`
 *
 * @beta
 */
export type GameNavigationOptions = Omit<RecastNavigationOptions, 'radii'> & {
	/**
	 * The sizes the ground is cut for. `'auto'` (when left out): the ground units' radii in three groups, up to 0.5, up
	 * to 0.75 and over, a navigation for each group the game has a unit type in (the first cut for 0.5 at least, the
	 * others for their group's largest radius), so an ogre keeps from walls as far as it needs where a footman still
	 * fits through a gap. `false`: one navigation cut for `agentRadius` (0.5), as it was. A list: a navigation for
	 * each size, a unit on the one for the biggest size it is not smaller than. Each size has its own crowd (see
	 * `SizedNavigation`)
	 */
	radii?: number[] | 'auto' | false
}

/** Where the groups of ground units' radii end (the last group is over the last edge) */
const BUCKET_EDGES = [0.5, 0.75]

/**
 * The sizes the ground units of a game are cut for (`radii: 'auto'`): their radii in groups (up to 0.5, up to 0.75,
 * over), each cut for its largest radius (the first for 0.5 at least), a group only where a unit type falls in it. Each
 * with the radius of the biggest unit it takes, `upTo`. What flies or sails has navigation of its own
 */
export function autoNavigationSizes(registry: Registry): { radius: number; upTo: number }[] {
	const largest: number[] = new Array(BUCKET_EDGES.length + 1).fill(0)
	for (const def of registry.units.all()) {
		if (def.kind !== 'unit' || def.flying || def.naval) continue
		const bucket = BUCKET_EDGES.findIndex((edge) => def.radius <= edge)
		const i = bucket < 0 ? BUCKET_EDGES.length : bucket
		largest[i] = Math.max(largest[i], def.radius)
	}
	const sizes: { radius: number; upTo: number }[] = []
	largest.forEach((radius, i) => {
		if (radius > 0) sizes.push({ radius: i === 0 ? Math.max(radius, 0.5) : radius, upTo: i < BUCKET_EDGES.length ? BUCKET_EDGES[i] : Infinity })
	})
	return sizes
}

/**
 * The ground's navigation: cut for a unit of ordinary size (0.5), for each size the game names (`radii`), or for each
 * group of sizes its unit types are in (`autoSizes`), each unit on the one for its size. Big ones on one cut for 0.5
 * fit through the same gaps and overlap walls a little, which is better than everyone keeping the distance from a wall
 * that the biggest unit in the game needs
 */
async function groundNavigationOf(
	terrain: Terrain,
	options: RecastNavigationOptions = {},
	autoSizes?: { radius: number; upTo: number }[]
): Promise<Navigation> {
	const named = [...new Set(options.radii ?? [])].sort((a, b) => a - b)
	const wanted: { radius: number; upTo?: number }[] = autoSizes ?? named.map((radius) => ({ radius }))
	// ground with nothing to walk on (a sea) is cut once: Recast cannot hold two navigations of an empty ground
	if (wanted.length < 2 || !terrain.buildMesh(true).indices.length) {
		return RecastNavigation.create(terrain, { agentRadius: wanted[0]?.radius ?? 0.5, ...options, radii: undefined })
	}
	// built side by side (a worker each, where the builder has them), kept in the order of their sizes
	const navigations = await allOrFreed(wanted.map(({ radius }) => () => RecastNavigation.create(terrain, { ...options, agentRadius: radius, radii: undefined })))
	return new SizedNavigation(wanted.map(({ radius, upTo }, i) => ({ radius, upTo, navigation: navigations[i] })))
}


/**
 * The navigations the sides plan their routes on (`Rules.paths: 'seen'`): one for each team that plays, cut for
 * the game's smallest unit. None where routes know everything
 */
async function sidePathsOf(
	game: Rules,
	terrain: Terrain,
	players: readonly { team: number; neutral?: boolean; creeps?: boolean }[],
	options: RecastNavigationOptions
): Promise<SidePaths | undefined> {
	if (game.paths !== 'seen') return undefined
	const teams = [...new Set(players.filter((player) => !player.neutral && !player.creeps).map((player) => player.team))].sort((a, b) => a - b)
	const radius = Math.min(...(options.radii?.length ? options.radii : [options.agentRadius ?? 0.5]))
	return SidePaths.create(terrain, teams, { ...options, agentRadius: radius })
}

/** Where boats go, on a map with deep water: a navigation of the water at its surface. Nothing on one without */
async function waterNavigationOf(terrain: Terrain, options?: RecastNavigationOptions): Promise<RecastNavigation | undefined> {
	if (!terrain.hasDeepWater) return undefined
	// boats are cut for one size: the smallest the game names
	return RecastNavigation.create(terrain, {
		agentRadius: 0.5,
		...options,
		...(options?.radii?.length && { agentRadius: Math.min(...options.radii) }),
		surface: 'water'
	})
}

/**
 * Makes a world from terrain, rules and players; resolves once it is ready to step
 *
 * @public
 */
export async function createWorld(options: CreateWorldOptions): Promise<World> {
	const { terrain, rules: game, players, seed } = options
	const registry = createRegistry(game, options.components)

	const world = await makeWorld(game, registry, terrain, {
		players: players.map((player) => ({ ...player, resources: startingResources(game, player) })),
		navigation: options.navigation,
		randomRaces: options.randomRaces,
		seed,
		tickRate: options.tickRate,
		log: options.log,
		onError: options.onError,
		checks: options.checks
	})
	// what each race starts its players with, once the races are settled (one drawn for those given random)
	raceResources(world, players)
	// what each side knows without seeing, as it is put down from now (`Rules.paths: 'seen'`)
	world.sidePaths?.attach(world)
	return world
}

/**
 * A world of a game on a terrain, its navigations built (freed again where what follows fails), its parts the game's put
 * together with its packs (`assembleGame`): what a world made new and a world loaded from a save have in common
 */
async function makeWorld(
	game: Rules,
	registry: Registry,
	terrain: Terrain,
	options: WorldChecks & {
		players: PlayerInit[]
		navigation?: GameNavigationOptions
		randomRaces?: readonly string[]
		seed?: number
		tickRate?: number
		log?: Logger
		onError?: ErrorPolicy
	}
): Promise<World> {
	const { radii, ...given } = { ...game.navigation, ...options.navigation }
	const navigationOptions: RecastNavigationOptions = {
		// slow ground weighed by the ways, where the game has any (EN2)
		...(hasGroundSpeeds(registry) && { speedAt: (x: number, z: number) => navigationSpeedOn(registry, terrain, x, z) }),
		...given,
		...(Array.isArray(radii) && { radii })
	}
	// the sizes of its ground units, where the game names none and no one size is asked for
	const auto = radii === undefined || radii === 'auto'
	const sizes = auto && given.agentRadius === undefined ? autoNavigationSizes(registry) : undefined
	// the ground's, the water's and the sides' built side by side: none waits on another (a worker each, where the
	// builder has them)
	const [navigation, waterNavigation, sidePaths] = (await allOrFreed<{ dispose(): void } | undefined>([
		() => groundNavigationOf(terrain, navigationOptions, sizes),
		() => waterNavigationOf(terrain, navigationOptions),
		() => sidePathsOf(game, terrain, options.players, navigationOptions)
	])) as [Navigation, RecastNavigation | undefined, SidePaths | undefined]
	const assembly = registry.assembly!
	return freedOnError(navigation, () =>
		freedOnError(
			waterNavigation,
			() =>
				new World({
					terrain,
					navigation,
					waterNavigation,
					sidePaths,
					registry,
					players: options.players,
					randomRaces: options.randomRaces,
					seed: options.seed,
					tickRate: options.tickRate,
					log: options.log,
					logLevel: game.log?.level,
					onError: game.onError ?? options.onError,
					checks: options.checks,
					systems: (world) => systemsOf(world, assembly),
					hooks: hooksOf(assembly),
					listeners: listenersOf(assembly),
					areas: game.areas,
					timers: timersOf(assembly),
					sequences: game.sequences
				})
		)
	)
}

/**
 * Runs what makes something of a navigation already made: the navigation is freed when it fails (WebAssembly memory,
 * which nothing else would free), and the error goes on
 */
async function freedOnError<T>(navigation: { dispose(): void } | undefined, make: () => T | Promise<T>): Promise<T> {
	try {
		return await make()
	} catch (error) {
		navigation?.dispose()
		throw error
	}
}

/** Runs what is done to a world just made: the world is disposed when it fails, and the error goes on */
async function disposedOnError(world: World, run: () => void | Promise<void>): Promise<World> {
	try {
		await run()
		return world
	} catch (error) {
		world.dispose()
		throw error
	}
}

/**
 * What a player starts with: what they were given, or else what the game starts everyone with (nothing, for the
 * neutral players). Every resource of the game is in it, at 0 at least
 */
function startingResources(game: Rules, player: PlayerInit): Purse {
	const purse: Purse = {}
	for (const resource of game.resources ?? []) {
		purse[resource.id] = player.resources ? (player.resources[resource.id] ?? 0) : player.neutral ? 0 : (resource.start ?? 0)
	}
	return { ...player.resources, ...purse }
}

/**
 * The engine's hook handlers without the ones the module does without, then the module's own
 *
 * @beta
 */
export interface LoadWorldOptions extends WorldChecks {
	/** The game module the save was made with, by id. A save holds no code: rules come from here */
	rules: Rules
	/**
	 * The map it is loaded on (a scene that opens its map again): its definitions are laid over the game's in place
	 * of those the save kept (`GameMap.definitions`). The save's own when left out
	 */
	map?: Pick<GameMap, 'definitions'>
	/** Options for how the world's units find their way, over the game's (`Rules.navigation`) */
	navigation?: GameNavigationOptions
	/** Components the app keeps in the world beside the game's own, as `CreateWorldOptions.components`: those of the world saved */
	components?: readonly Component<unknown, unknown>[]
	/**
	 * Loads a save made with other rules of the game (its code or its mods changed since) whatever the game says of
	 * those (`Rules.saves.onMismatch`). An older version of its saves is brought up to date all the same
	 */
	anyVersion?: boolean
	/** The logger the world's own is made under, as `CreateWorldOptions.log` */
	log?: Logger
	/** What becomes of a part of the game that throws, as `CreateWorldOptions.onError` */
	onError?: ErrorPolicy
	/** The maps a save's ground may be one of (S36): the game's own (`Rules.maps`) when left out */
	maps?: readonly GameMap[]
}

/**
 * A world from a save (see `saveWorld`), carrying on where it was. A save made before, by an older engine or by the
 * game before a patch, is brought up to date first (`updateSave`), or refused with a `SaveError` that says why.
 * Navigation is built again; units come back with the speed and destination they had, but the way they find around
 * each other is worked out anew, so the game from there on is close to, and not quite, the one that was saved
 *
 * @public
 */
export async function loadWorld(saved: WorldSave, options: LoadWorldOptions): Promise<World> {
	// the definitions of the map it was made from laid over the game again (RC8): the map's it is loaded on, where the
	// caller says one, else those the save kept. Its rules hash has them: a save of other definitions is the game's
	// mismatch (`SaveRules.onMismatch`)
	const kept = (saved.state?.[mapInfo.id] as { definitions?: GameData } | undefined)?.definitions
	const definitions = options.map ? options.map.definitions : kept
	const game = definitions ? layData(options.rules, definitions) : options.rules
	const registry = createRegistry(game, options.components)
	// as the game reads it now, or refused, before anything is built for it
	const save = updateSave(saved, registry, { anyVersion: options.anyVersion })
	// all of the ground, or the map the world was made from and what changed of it (S36): that map is one of the game's
	let ground: ReturnType<typeof groundOf>
	try {
		ground = groundOf(save.terrain, options.maps ?? game.maps, game)
	} catch (error) {
		if (error instanceof MissingGround) throw new SaveError(`Save: ${error.message}`, 'ground')
		throw error
	}
	const { terrain } = ground
	const world = await makeWorld(game, registry, terrain, {
		players: savedPlayers(save),
		navigation: options.navigation,
		tickRate: save.tickRate,
		log: options.log,
		onError: options.onError,
		checks: options.checks
	})
	// a save that is refused, or a game's afterLoad that throws, leaves nothing behind
	return disposedOnError(world, () => {
		// what it started as, for its next save
		world.ground = ground.base
		restoreWorld(world, save)
		// the gates as the save had them: the obstacles of shut ones are not in it
		if (save.state && gateStates.id in save.state) setUpGates(world)
		// the computer players the save remembers, seated again with their memory, before the game looks
		world.computers.restore()
		game.afterLoad?.(world)
	})
}

/** The systems of a world of the game: the core ones and its packs', but those it leaves out, then its own, then who wins */
function systemsOf(world: World, assembly: AssembledGame): System[] {
	const { rules: game } = assembly
	const make = (def: SystemDef) => (typeof def === 'function' ? def(world) : def)
	const without = new Set(game.withoutSystems ?? [])
	const systems = [...coreSystems, ...assembly.packSystems.map(make)].filter((system) => !without.has(system.name))
	for (const def of game.systems ?? []) {
		const system = make(def)
		const index = systems.findIndex((core) => core.name === system.name)
		if (index < 0) systems.push(system)
		// in place of the core one, and in its phase unless it says
		else
			systems[index] = system.phase
				? system
				: { ...system, phase: systems[index].phase, update: system.update?.bind(system), each: system.each?.bind(system) }
	}
	// what each side learns of the buildings in its way, right after the fog says what it sees
	if (game.paths === 'seen') systems.splice(systems.findIndex((system) => system.name === 'fog') + 1, 0, sideKnowledgeSystem)
	// where looks stop at woods: what who is on the move will see, worked out between the fog's updates
	if (world.registry.settings.fog.sightStops && systems.includes(fogSystem) && !without.has(lookAheadSystem.name)) systems.push(lookAheadSystem)
	// the score's gauges and timeline, in a game that counts
	if (world.registry.score) systems.push(scoreSystem(world))
	if (assembly.victory !== null) systems.push(make(assembly.victory ?? lastTeamStanding))
	return systems
}

function hooksOf(assembly: AssembledGame): HookDef[] {
	const without = new Set(assembly.rules.withoutHooks ?? [])
	return [...coreHooks.filter((hook) => !without.has(hook.id)), ...assembly.hooks, ...raceHooks(assembly.rules)]
}

/** How the world reacts to events: the engine's, the packs', the game's */
function listenersOf(assembly: AssembledGame): ListenerDef[] {
	return [dropFromTable, transportSank, regionCinematic, ...assembly.listeners]
}

/** What can be set to go off later: the packs' and the game's */
function timersOf(assembly: AssembledGame): TimerDef[] | undefined {
	return assembly.timers.length ? [...assembly.timers] : undefined
}

/**
 * What a world made from a map is made from: the map, the rules, and what the lobby chose for the players
 *
 * @beta
 */
export interface MapWorldOptions extends WorldChecks {
	/** The map the world is made from: its terrain, players and what it places */
	map: GameMap
	/** The game's rules the world runs */
	rules: Rules
	/**
	 * The race each player plays, by player (`Rules.races`): one of the game's, or `random`. Chosen in a lobby, a
	 * page's own menu. Those left out play what the map fixes for them (`MapPlayer.race`), or the game's first
	 */
	races?: Readonly<Record<PlayerId, string>>
	/** The team each player plays for, by player, over the map's (`MapPlayer.team`): chosen in a lobby */
	teams?: Readonly<Record<PlayerId, number>>
	/** The colour of each player, by player, over the map's (`MapPlayer.color`): chosen in a lobby */
	colors?: Readonly<Record<PlayerId, [number, number, number]>>
	/**
	 * Whether the world has the creeps player. When the map has something for it when left out: a camp, or something
	 * placed for the creeps. A world without camps that had one anyway would never be won: a team would always be left
	 */
	creeps?: boolean
	/** Seed of the world's random numbers: the same seed gives the same game */
	seed?: number
	/** Options for how the world's units find their way, over the game's (`Rules.navigation`) */
	navigation?: GameNavigationOptions
	/** Components the app keeps in the world beside the game's own, as `CreateWorldOptions.components` */
	components?: readonly Component<unknown, unknown>[]
	/** The logger the world's own is made under, as `CreateWorldOptions.log` */
	log?: Logger
	/** What becomes of a part of the game that throws, as `CreateWorldOptions.onError` */
	onError?: ErrorPolicy
}

/**
 * A world as a map lays it out: its ground, the players it has room for, and everything placed on it.
 * Players with a start location that the map places nothing for get what the game starts everyone with.
 * Throws for a map made for another game (`GameMap.game`).
 *
 * @public
 */
export async function createWorldFromMap(options: MapWorldOptions): Promise<World> {
	const { map } = options
	// the map's own definitions over the game's data (RC8): a footman of this map alone
	const game = map.definitions ? layData(options.rules, map.definitions) : options.rules
	if (map.game !== undefined && map.game !== game.id) throw new Error(`"${map.name}" is a map for the game "${map.game}", not for "${game.id}"`)
	const most = maxPlayersOf(game)
	const seated = map.players.filter((player) => player.id !== MAP_CREEPS && player.id !== MAP_NEUTRAL).length
	if (seated > most) throw new Error(`"${map.name}" has ${seated} players, and ${game.name} allows ${most} (\`Rules.maxPlayers\`)`)
	const creeps = options.creeps ?? (map.camps.length > 0 || map.objects.some((object) => object.owner === MAP_CREEPS))
	const players: PlayerInit[] = [
		{ id: MAP_NEUTRAL, name: 'Neutral', team: 0, color: [0.8, 0.75, 0.4], neutral: true },
		...map.players.map((player) => ({
			id: player.id,
			name: player.name,
			team: options.teams?.[player.id] ?? player.team,
			color: options.colors?.[player.id] ?? player.color,
			...(player.resources && { resources: { ...player.resources } }),
			// as the code says, or else as the map fixes it
			...((options.races?.[player.id] ?? player.race) !== undefined && { race: options.races?.[player.id] ?? player.race })
		})),
		...(creeps ? [{ id: MAP_CREEPS, name: 'Creeps', team: 1000, color: [0.42, 0.36, 0.3] as [number, number, number], creeps: true }] : [])
	]
	// painted as the game's tiles go: what is painted with a tile the game does not have is plain ground. The ground
	// it starts as is kept with the world: a save of it keeps only what changed, where the game has the map (S36)
	const terrain = startingTerrain(map, game)
	const base = startedOn(map.name, cloneTerrain(terrain))
	const world = await createWorld({
		terrain,
		rules: game,
		players,
		// random draws from what the map offers
		...(map.races?.length && { randomRaces: map.races }),
		seed: options.seed,
		navigation: options.navigation,
		...(options.components && { components: options.components }),
		log: options.log,
		onError: options.onError,
		checks: options.checks
	})
	// what the map puts in the world, and what the game does with it: a failure leaves nothing behind
	world.ground = base
	return disposedOnError(world, () => {
		// a copy: the world is its own, and so is its save
		world.setState(mapInfo, {
			name: map.name,
			// the map's own fields with what they are when not set, a region, a point or a path by its name
			data: fieldValues(mapFields(world.registry), structuredClone(map.data), map),
			points: structuredClone(map.points),
			paths: structuredClone(map.paths),
			...(map.environment && { environment: structuredClone(map.environment) }),
			...(map.doodads.length > 0 && { doodads: structuredClone(map.doodads) }),
			...(map.regions.length > 0 && { regions: structuredClone(map.regions) }),
			...(map.cameras.length > 0 && { cameras: structuredClone(map.cameras) }),
			players: map.players.map((player) => ({
				id: player.id,
				...(player.controller && { controller: player.controller }),
				data: mapPlayerData(world.registry, player, map)
			})),
			...(map.forces?.length && { forces: structuredClone(map.forces) }),
			...(map.itemTables?.length && { itemTables: structuredClone(map.itemTables) }),
			...(map.definitions && { definitions: structuredClone(map.definitions) })
		})
		// the gates, shut ones in the way
		setUpGates(world)
		// a force that shares control: every player of it may command the others' units
		for (const force of map.forces ?? []) {
			if (!force.sharedControl) continue
			const members = map.players.filter((player) => player.team === force.team)
			for (const one of members) for (const other of members) if (one !== other) world.sides.shareControl(one.id, other.id)
		}
		// the whole map explored from the start, as the map says, else as the game's rules do (`FogSettings.startExplored`)
		world.fog.exploreFromStart(map.explored ?? world.settings.fog?.startExplored ?? false)
		// the time of day the map starts at, and whether it moves
		if (map.day?.start !== undefined) world.clock.setHour(map.day.start)
		if (map.day?.still) world.clock.stop()
		// the regions first: what is placed may be inside one from the start, and the game's hooks may ask
		for (const region of map.regions) {
			if (world.areas.has(region.name)) throw new Error(`The region "${region.name}" of "${map.name}" has the name of an area of the game`)
			const area = { id: region.name, shape: { ...region.shape } }
			world.areas.add(area)
			if (world.hooks.has('mapRegion')) world.hooks.run('mapRegion', { area, region, data: mapRegionData(world.registry, region, map) })
		}
		const known = new Set(players.map((player) => player.id))
		const placed = new Set<PlayerId>()
		// what is drawn from a random group is drawn now, once, from the world's own numbers: the same for the same seed
		const groups = new Map((map.randomGroups ?? []).map((group) => [group.name, group]))
		const drawn = (type: string, random: string | undefined) => {
			const group = random === undefined ? undefined : groups.get(random)
			return (group && drawFromGroup(group, world.registry, world.rng)) ?? type
		}
		// what stands still goes first, so that units find their way around it
		const objects = map.objects
			.map((object) => (object.random ? { ...object, type: drawn(object.type, object.random) } : object))
			.filter((object) => world.registry.units.has(object.type) && known.has(object.owner))
		// and of that, resources before buildings: what goes up on a resource (`builtOn`) finds it there
		const rank = (type: string) => ({ resource: 0, building: 1, unit: 2 })[world.registry.unit(type).kind] ?? 1
		objects.sort((a, b) => rank(a.type) - rank(b.type))
		// every structure's obstacle made into the ground's tiles together, as a load does (RV42): a wooded tile once, not
		// once a tree. Let go before the first unit, which is put on the ways with every structure in them
		let held = true
		world.nav.holdObstacles?.(true)
		const letGo = () => {
			if (held) world.nav.holdObstacles?.(false)
			held = false
		}
		/** Units of the map with orders of their own, given once everything stands (a path's ends, a guard's post) */
		const ordered: [Entity, MapObjectOrder[]][] = []
		for (const object of objects) {
			if (held && rank(object.type) === 2) letGo()
			const entity = spawnMapObject(world, object, map)
			if (object.orders?.length) ordered.push([entity, object.orders])
			placed.add(object.owner)
		}
		letGo()
		for (const [entity, orders] of ordered) giveMapOrders(world, entity, orders)
		for (const camp of map.camps) {
			// a unit of a camp is one of a random group when it says `@group`
			const units = camp.units
				.map((type) => (type.startsWith('@') ? drawn('', type.slice(1)) : type))
				.filter((type) => world.registry.units.has(type))
			if (!units.length) continue
			const made = spawnCamp(world, MAP_CREEPS, camp, units)
			if (camp.name) made.name = camp.name
			if (camp.respawn !== undefined) made.respawn = camp.respawn
			if (world.hooks.has('mapCamp')) world.hooks.run('mapCamp', { camp: made, from: camp, data: mapCampData(world.registry, camp, map) })
		}
		// a player's race has a start of its own, in place of the game's
		const raceDef = (player: PlayerId) => {
			const race = world.players.get(player)?.race
			return race === undefined ? undefined : world.registry.race(race)
		}
		for (const player of map.players) {
			if (player.start && !placed.has(player.id)) spawnStartingBase(world, raceDef(player.id)?.startingBase ?? game.startingBase, player.id, player.start)
		}
		// a copy of a race keeps the original's `onStart` unless it says not to (`RaceDef.inherits`)
		for (const player of map.players) {
			const race = raceDef(player.id)
			if (race && race.inherits?.onStart !== false) race.onStart?.(world, player.id)
		}
		// what a pack starts of its own from the map: the objectives it gives at the start (`mapObjectives`)
		if (world.hooks.has('mapStart')) world.hooks.run('mapStart', { map })
	})
}

/**
 * Players a map of the game may have (`Rules.maxPlayers`): 8 when it says nothing, never more than the fog keeps apart
 *
 * @beta
 */
export const maxPlayersOf = (game: Rules): number => Math.max(1, Math.min(Math.floor(game.maxPlayers ?? DEFAULT_MAX_PLAYERS), MAX_MAP_PLAYERS))
