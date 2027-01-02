/**
 * The public API of the engine: everything a game module, a mod, a client or a server may use.
 * Imported as `@v12-engine/engine`.
 *
 * What is not listed here is the engine's own business and can change at any time. Tests may reach
 * further in; nothing else should, and the architecture tests check that.
 */

// ---- Games and worlds: what a game module is, and how a world is made from one

export type { CreateWorldOptions, Rules, GameNavigationOptions, GameResult, LobbySetting, MapWorldOptions, ServerHooks, ServerSeat } from './game'
export { spawnStartingBase, type StartingBaseCode, type StartingBaseData, type StartingBase, placeStartingBase } from './start'
export type { LoadWorldOptions } from './game'
export type { Collection, GameBuilder, ModDef } from './mods'
export { composeGame, compositionOf, gameHash, isMadeOf, ModError, recompose, satisfies } from './mods'
export { type AssembledGame, assembleGame, coreSystems, createRegistry, createWorld, createWorldFromMap, loadWorld, maxPlayersOf } from './game'
export type { EntitySave, SaveHeader, SaveMigration, SaveMissing, SaveRefusal, SaveRules, WorldSave } from './save'
export { loadTerrain, saveTerrain, type TerrainSave } from './terrainSave'
export {
	decodeSave,
	encodeSave,
	ENTITY_DERIVED,
	ENTITY_SAVE,
	SAVE_FORMAT,
	SaveError,
	saveHeader,
	saveProblem,
	saveWorld,
	type SaveWorldOptions,
	updateSave
} from './save'
export {
	applyTerrainPatch,
	cloneTerrain,
	findGround,
	type GroundBase,
	type GroundChanges,
	type GroundLayer,
	groundBase,
	groundDifference,
	groundHash,
	groundOf,
	isGroundChanges,
	MissingGround,
	savedGround,
	type SavedGround,
	startedOn,
	startingTerrain,
	terrainPatch,
	type TerrainPatch,
	terrainPatchProblem,
	applyGroundChanges
} from './ground'
export type {
	CampSettings,
	FogSettings,
	ItemSettings,
	ShopSettings,
	RuleSettings,
	HudShareRule,
	HudSharing,
	QueuedUnit,
	RuleSettingsInit
} from './rules'
export { defaultSettings, resolveSettings } from './rules'
export type { EngineMessages, Message, MessageParams, MessageRef } from './messages'
export { engineMessage, toMessage } from './messages'
export type { OrderBehavior, OrderFact, OrderInit, OrderStatus, System, SystemDef, SystemOver, SystemPhase } from './registry'
export type { NoState, OrderInitOf, OrderInits, OrderParams, OrderStateOf, OrderStates } from './registry'
export type { AdvanceState, AlongPath, AttackGroundState, AttackState, FollowState, HoldState, PatrolState } from './orders/basic'
export { holdOff, waitBy, type WaitState } from './orders/waiting'
export type { BuildState, RepairState, WorkState } from './orders/build'
export type { CastChannel, CastState } from './orders/cast'
export type { HarvestGathering, HarvestKept, HarvestPhase, HarvestState, HarvestToDropOff, HarvestToResource } from './orders/harvest'
export type { ItemOrderState } from './orders/items'
export type { BoardState, LoadState, UnloadState } from './transport'
export type { SystemTiming } from './scheduler'
export { PHASES, Scheduler } from './scheduler'
export type {
	Available,
	CanHarvest,
	AfterCast,
	AfterDamage,
	BeforeBuff,
	BeforeCast,
	BeforeEffect,
	EffectLanded,
	BeforeDamage,
	BeforeDeath,
	BeforeHeal,
	BeforeOrder,
	BeforePause,
	BeforeSurrender,
	SupplyCap,
	BeforeProduce,
	BuffEnd,
	CanPlace,
	Death,
	FromMap,
	FromMapCamp,
	FromMapObject,
	FallenHero,
	FromMapRegion,
	Morphed,
	AnyHook,
	HookDef,
	HookEvents,
	HookHandler,
	HookKey,
	HookName,
	Idle,
	Hooks,
	ProductionKind,
	TargetScore,
	MakeWay,
	Detour,
	Formation
} from './hooks'
export { type Cancellable, cancellable, defineHook, defineHookType, refusalOf } from './hooks'
export type { EventAudience, EventKey, ListenerDef } from './events'
export { type ReplicatedEvent, replicateEvent, type SessionEventOf, SessionView, type SnapshotField, snapshotField } from './replication'
export { defineEvent, defineListener, eventById, replicatedEvents } from './events'
/** The engine's events, a key each (design review E7) */
export * from './engineEvents'
export type { PrefabArea, PrefabCamp, PrefabContents, PrefabDef, PrefabInside, PrefabObject, SpawnedPrefab, SpawnPrefabOptions } from './prefabs'
export { definePrefab, nestedPartId, prefabsFrom, spawnPrefab } from './prefabs'
export type { AreaDef, AreaRef, AreaShape } from './areas'
export { Areas, areaShapeOf, defineArea, inShape, shapeArea, shapeAsBox, shapeAt, shapeBounds, shapeReach } from './areas'
export type { EveryOptions, ShownTimer, TimerDef, TimerInfo } from './timers'
export { defineTimer, Timers } from './timers'
export type { SequenceDef, Step } from './sequences'
export { defineSequence, Sequences, wait, waitFor, waitUntil } from './sequences'
export type { ObjectiveDef, ObjectiveState, ObjectiveStatus } from './objectives'
export { defineObjective, objectiveVictory, Objectives } from './objectives'
export type { MapObjective } from './mapObjectives'
export {
	checkMapObjectives,
	giveMapObjective,
	MAP_OBJECTIVES,
	MAP_OBJECTIVES_KEY,
	mapObjectivePlayers,
	mapObjectives,
	mapObjectivesOf
} from './mapObjectives'
export type { MissionActionData, MissionRule, MissionRuleState } from './missionRules'
export { checkMissionRules, MAP_RULES_KEY, MISSION_RULES, missionRulesOf, missionRuleState, ruleFired, tellRules } from './missionRules'
export type { Audience as LineAudience, LineDef, SaidLine } from './dialog'
export { Dialog, LINE_SECONDS, talk } from './dialog'
export type { CinematicChoice, CinematicCue, CinematicCueSent, CinematicEnded, CinematicOptions, CinematicOutcome, CinematicWait } from './cinematics'
export type { DeathCause, DeathReason, PlayerRelation } from './world'
export { cinematic, cinematicCue, cueCinematic, playCinematic, regionCinematic } from './cinematics'
export type { CameraOrder, CameraRect, SeatCamera } from './cameraOrders'
export { cameraFor, cameraStep } from './cameraOrders'
export type { FxCue, FxOptions } from './effects'
export { playFx, stopFx } from './effects'
export { coreHooks } from './features'
export { Registry, UnlistedError } from './registry'

// ---- The world and what is in it

export type {
	DamageOptions,
	Delayed,
	MessageKind,
	Missile,
	Projectile,
	Reveal,
	SpawnAt,
	SpawnOptions,
	WorldEvents,
	WorldChecks,
	WorldOptions,
	WorldWatcher,
	Zone
} from './world'
export { World } from './world'
export type { Camp, CampAggro, CampMember } from './camps'
export {
	aggroCamp,
	campHooks,
	campLayout,
	campListeners,
	campMember,
	campNamed,
	campRespawnSystem,
	camps,
	campsOf,
	campTarget,
	resetCamp,
	respawnCamp,
	RETURN_GRACE,
	spawnCamp
} from './camps'
export type { MapInfo, MapPlayerInfo } from './names'
export { WorldMap } from './names'
export type { Spot } from './paths'
export { Path } from './paths'
export { mapFileStem, mapNamesSource, mapText } from './mapFile'
export type { GameIdSources } from './idsFile'
export { gameIds, gameIdsSource } from './idsFile'
export { type MapMerge, mergeMaps } from './mapMerge'
export type {
	MapEditorDef,
	MapEraseKind,
	MapFieldDef,
	MapFieldKind,
	MapFieldOption,
	MapPaletteGroup,
	MapProblem,
	MapRef,
	MapRefTarget,
	MapRefUse,
	MapTarget,
	MapThing
} from './mapFields'
export type { TileDef } from './tiles'
export { defineTile, LEGACY_TILESET, MAX_TILES, tileRemap } from './tiles'
export {
	type CellLayerDef,
	type CellLayerValue,
	cellLayerValues,
	cellsIn,
	dataCellLayersProblem,
	type DataCellLayer,
	type DataCellLayerValue,
	defineCellLayer,
	layCellLayerData,
	rememberedCells
} from './cellLayers'
export {
	burningCells,
	clearFoliage,
	extinguish,
	firebreak,
	FOLIAGE,
	FOLIAGE_STATE,
	foliageAt,
	foliageBurnt,
	type FoliageCause,
	type FoliageCell,
	type FoliageConceal,
	type FoliageFire,
	foliageFireOut,
	type FoliageIgnite,
	foliageIgnite,
	foliageIgnited,
	foliageLayerOfState,
	type FoliageLayerOptions,
	foliageLayers,
	type FoliageOptions,
	foliagePack,
	foliageRegrown,
	type FoliageRuin,
	foliageRuined,
	type FoliageState,
	foliageStateLayer,
	foliageStateOf,
	foliageStyle,
	type FoliageStyleDef,
	foliageStyleProblem,
	type FoliageWhere,
	gust,
	ignite,
	regrow,
	ruin,
	setFoliage,
	stopFire,
	type WindGust
} from './foliage'
export {
	BURNING,
	type BurnCause,
	type BurningInfo,
	burningOf,
	type BurningOptions,
	burningPack,
	type BurningSpread,
	burningThings,
	type BurnsDef,
	burnPutOut,
	burnStart,
	type BurnStart,
	burnStarted,
	burnt,
	canBurn,
	type FireShown,
	isBurning,
	onFire,
	putOut,
	setAlight
} from './burning'
export { presetBlight, presetTiles } from './presetGround'
export { growOnTiles, presetFoliageStyles } from './presetFoliage'
export { type MarketRate, presetFountain, presetMarket, type PresetMarketOptions } from './presetBuildings'
export { type ConcealmentOptions, patchAt, concealmentPack } from './concealment'
export { patchCells, type PatchCellsOptions } from './cellPatches'
export { homeOf } from './home'
export { recallAbility, type RespawnOptions, respawnPack } from './packs/heroes/respawn'
export { DEFAULT_STANCE, stance, stanceCommand, type StanceDef, stanceOf, STANCES, type StancesOptions, stancesPack } from './stances'
export {
	CAPTURE_FIELDS,
	CAPTURE_KIND,
	captureAreaOf,
	captured,
	captureOf,
	type CaptureOptions,
	capturePoint,
	type CapturePoint,
	captures,
	capturesOf,
	type CaptureState,
	capturing,
	type Contested,
	capturePack
} from './capture'
export { FRIENDLY_FIRE, type FriendlyFireOptions, friendlyFirePack } from './friendlyFire'
export { denying, type DenyOptions, type LastHitOptions, lastHitsOf, mayDeny, lastHitsPack } from './denying'
export {
	checkLanes,
	coreVictory,
	defaultWave,
	heroStrike,
	type LaneWave,
	laneMinion,
	type LanesOptions,
	sendWave,
	wavesSent,
	lanesPack,
	LANE_END_REACH,
	LANE_SPAWNER_FIELDS,
	LANE_SPAWNER_KIND,
	LANE_SPAWNERS,
	type Lane,
	type LaneEnd,
	lanesOf,
	mapLanes
} from './lanes'
export {
	campFields,
	DEFAULT_HEIGHTS,
	defineMapField,
	fieldOptions,
	mapCampData,
	mapFields,
	mapObjectData,
	mapPlayerData,
	mapRegionData,
	mapThings,
	objectFields,
	playerFields,
	reachedByDefault,
	regionFields
} from './mapFields'
export type { IdOf } from './ids'
export { defineIds } from './ids'
export type { Audience, Component, ComponentFieldDef, ComponentOptions, SavedRefs, SnapshotView } from './components'
export { defineComponent, snapshotOf } from './components'
export type {
	AbilityState,
	RecastWindow,
	BuffInstance,
	CombatState,
	ConstructionState,
	Dash,
	EntityId,
	HarvesterState,
	ItemInstance,
	Likeness,
	MovementState,
	MoveStatus,
	Order,
	Placed,
	PlayerId,
	ProductionItem,
	ProductionState,
	RallyPoint,
	ResourceState,
	StockState
} from './entity'
export { deposit, detection, distanceToEdge, edgeDistance, Entity, exposure, fighting, moving } from './entity'
export type { OrderOptions } from './entity'
export { dashing, type DashSight } from './dashing'
export { orderSays } from './orders/facts'
export {
	type DebugAsk,
	type GameCommandMessage,
	type GameHostMessage,
	type HostToPlayer,
	type LobbyPlayerMessage,
	type LobbyServerMessage,
	type PlayerToHost,
	isServerMessage,
	readHostMessage,
	type ServerToPlayer,
	readPlayerMessage
} from './session/wire'
export { defineGameFile, type GameFileDef } from './gameFiles'
export type { PlayerInit } from './player'
export type { Purse } from './player'
export { currencyOf, earn, giveBack, pay, Player, refund, shortOf, spend, type SpentOn } from './player'
export {
	defineStat,
	engineStats,
	presetScore,
	type PresetScoreOptions,
	Score,
	type ScoreAudience,
	type ScoreCount,
	type ScoreCounted,
	scoreData,
	type ScoreData,
	type ScoreFormat,
	type ScoreKind,
	type ScoreLineState,
	scoreOn,
	type ScoreSettings,
	type ScoreSource,
	type ScoreState,
	type ScoreStatDef,
	type ResolvedScore
} from './score'
export type { Command, CommandDef, Commands, DefinedCommand, IssuedCommand, ModCommand } from './commands'
export { buyCommand, heroCommands, hireCommand, learnCommand, moveItemCommand, reviveCommand, sellCommand } from './packs/heroes/commands'
export {
	attackCommand,
	autocastCommand,
	cancelConstructionCommand,
	cancelTrainCommand,
	castCommand,
	steerCommand,
	coreCommands,
	defineCommand,
	orderCommand,
	pauseCommand,
	cinematicCommand,
	cinematicChoiceCommand,
	rallyCommand,
	researchCommand,
	smartCommand,
	stopCommand,
	surrenderCommand,
	trainCommand,
	upgradeBuildingCommand
} from './commands'
export type { Check, Checked, Fields } from './fields'
export { bool, id, ids, index, Invalid, isObject, list, number, object, oneOf, optional, point, rgb, seconds, string, text } from './fields'

// ---- Definitions: the data a game module is made of

export type {
	AbilityDef,
	AbilityTarget,
	AbilityRecast,
	AbilityTargetings,
	AimShape,
	AttackDef,
	AttackStats,
	BuffBreak,
	BuffControl,
	BuffDef,
	Cleave,
	ControlKind,
	Cost,
	DamageType,
	DayCycle,
	EffectValue,
	EffectValueContext,
	AmountFormula,
	AnyEffect,
	EffectCommon,
	EffectDef,
	EffectFields,
	EffectMoment,
	EffectShape,
	ProxyOrigin,
	KnockbackDirection,
	UnitCondition,
	UnitConditionCheck,
	GroundTrigger,
	GroundUse,
	PoolDef,
	PoolThreshold,
	HoldDef,
	SpawnLine,
	EffectOf,
	EffectTypes,
	EntityKind,
	FormCooldowns,
	HeroDef,
	HeroForm,
	ItemDef,
	ItemRefill,
	ItemTier,
	TagDef,
	Layer,
	MorphBack,
	ResourceDef,
	ResourceId,
	Scaled,
	ScaledStatChange,
	Scaling,
	StatChange,
	StatDef,
	StatKey,
	Stats,
	CoreStatKey,
	CoreStats,
	StatSource,
	UnitTypeDef,
	UpgradeDef,
	UpgradeEffect,
	UpkeepTier
} from './defs'
export {
	aimOf,
	at,
	declaredAt,
	baseStats,
	constructionOf,
	CORE_STAT_KEYS,
	footprintOf,
	upgradesOf,
	hourOf,
	isNight,
	isScenery,
	noStats,
	anyEffect,
	innerEffects,
	lowerChain,
	EFFECT_MOMENTS,
	passiveEffects,
	MAIN_SUPPLY,
	supplyOf,
	supplyPoolsOf,
	supplyGivenOf,
	supplyPoolsGivenOf
} from './defs'

// ---- Rules: what game modules use to write effects, orders and systems

export {
	attackTiming,
	changedStats,
	cooldownOf,
	damageScale,
	healingScale,
	INCOMING_DAMAGE,
	mitigation,
	refreshVitals,
	resisted,
	type StatField,
	type StatSum,
	statsOf,
	swingTiming
} from './stats'
export { casterFacts, scaled } from './abilities/scaled'
export { effectAmount, valueOf } from './abilities/amounts'
export {
	AURA_LINGER,
	applyBuff,
	avoids,
	controlOf,
	hasBuff,
	holdsUp,
	isCleansable,
	isControlled,
	isGrounded,
	isPhasing,
	buffsTagged,
	healthPerMana,
	overheal,
	isUnstoppable,
	isRooted,
	isSilenced,
	isSpellImmune,
	isInvulnerable,
	isUntargetable,
	healthFloor,
	isStunned,
	layerOf,
	removeBuff,
	shieldOf,
	silences
} from './abilities/buffs'
export type { EffectContext, EffectHandler, EffectType } from './abilities/effects'
export {
	AIM_KINDS,
	type AimKind,
	aimKind,
	type AimPiece,
	type AimView,
	type CastAim,
	type CastAimed,
	defineTargeting,
	type Targeting,
	targetingOf
} from './targeting'
export {
	defineEffect,
	type EffectTypeOptions,
	effectTargets,
	endZone,
	mayReach,
	removeMissile,
	splitMissile,
	startDash,
	steerMissile
} from './abilities/effects'
export { launchMissile } from './abilities/effects/missile'
export { buffEnded, effectOrigin, landEffects, runEffects } from './abilities/land'
export { areaReach, type EffectArea, effectArea, effectHeading, inArea } from './abilities/shapes'
export { effectAt, effectIndex, effectOfList } from './abilities/effectIndex'
export { reduceCooldown, restoreCharges, setCooldown } from './abilities/charges'
export { type AttackModifier, attacksCounted, breakBuffs, bySlot, removeStacks, type TriggerType } from './abilities/triggers'
export { byChance, conditionHolds, hasTag, unitMatches } from './abilities/chance'
export { queryWorld, sortTargets, type WorldQuery } from './query'
export type { TargetOrder } from './defs'
export { abilityAsCast, endRecast, markedBy } from './abilities/recast'
export { controlled } from './abilities/control'
export { castRange, castTimeOf, declaredRefusal, isSpell, notReady, validTarget } from './orders/cast'
export { attackReaches, canAttack, cleaveOf, type CleaveNow, fireOnTheMove, shootsUphill, UPHILL_MISS } from './systems/combat'
export {
	ATTACK_STATS,
	attackStat,
	defaultPickAttack,
	farthestAcquisition,
	farthestReach,
	groundAttack,
	pickAttack,
	rangeAgainst,
	reaches,
	tooNear
} from './attacks'
export type { EngageLayer } from './engagement'
export {
	attackersOf,
	bandOf,
	defaultEngageLayer,
	defaultEngageRoom,
	defaultQueueDistance,
	engagedLike,
	engagedWith,
	engageLayer,
	engageWith,
	freeSpot,
	isBlocked,
	isCrowded,
	isShunned,
	queuePoint,
	release,
	roomFor,
	SHUN_TIME,
	shun,
	spotFor
} from './engagement'
export type { MoveOptions } from './systems/movement'
export {
	ARRIVE_RANGE,
	faceTowards,
	halt,
	isMovingTo,
	lookAhead,
	makeWay,
	moveTo,
	moveToEntity,
	REPATH_SPREAD,
	setAnchored,
	setGhost,
	standsInWay,
	stepAside
} from './systems/movement'
export type { FormationContext, FormationDef, FormationUnit } from './formation'
export {
	circleFormation,
	coreFormations,
	fitToPlaces,
	FORMATION_GAP,
	formationContext,
	formationPoints,
	formationPreview,
	noneFormation,
	rowsFormation,
	squareFormation
} from './formation'
export { EXPOSED_FOR, expose, viewLevel } from './systems/fog'
export { lastTeamStanding } from './systems/victory'
export { canPlaceStructure, canRepair, placementCells, placementProblem, siteOf } from './orders/build'
export { BuildGrid, footprintCell } from './grid'
export { playerFacts, upgradeLevel } from './systems/production'
export { productionOf, productionQueue, queueOf, upgradeOf } from './systems/productionQueue'
export { builtSoFar, constructionSite, underConstruction } from './systems/construction'
export type { PlayerFacts, ReadyFacts, Relation, TargetFacts } from './shared'
export {
	abilityReach,
	abilityRefusal,
	chargesLeft,
	costRefusal,
	availableTo,
	availableToPlayer,
	gathers,
	missingTech,
	requirementRefusal,
	sellValue,
	targetRefusal,
	trainRefusal
} from './shared'
export { targetFacts } from './orders/cast'
export {
	canLearn,
	defaultHeroSettings,
	boughtBack,
	grantXp,
	heroAssisted,
	heroKillWorth,
	heroShutdown,
	killStreak,
	innateLevel,
	keepInnate,
	HEROES,
	heroesOf,
	heroOf,
	heroOfState,
	heroState,
	learn,
	levelNeeded,
	maxLevelOf,
	respawning,
	respawnIn,
	reviveCost,
	reviveHero,
	setHeroLevel,
	xpWorth
} from './hero'
export type { HeroesPack, HeroSettings, HeroSent, HeroState } from './hero'
export { hasPack, type GamePack } from './packs/pack'
export { heroesPack } from './packs/heroes'
export { defaultHeroSpellBuffs, defaultHeroSpells } from './packs/heroes/spells'
export { defaultCallingSet, defaultHeroSpellSet } from './packs/heroes/sets'
export { type CallingDef, callingsOf, type CallingStrength, callingStrength, defaultCallings, heroCallings, withCallings } from './callings'
export { fallen, fallenHeroes, type FallenRecord } from './packs/heroes/fallen'
export {
	type AssistLog,
	assistLog,
	buyBack,
	buybackRefusal,
	foundAssists,
	heroAssists,
	heroBehind,
	type HeroTally,
	heroTally,
	settleHeroKill
} from './packs/heroes/loop'
export {
	cinematicPlayingCommand,
	DIRECTOR,
	DIRECTOR_ACTIONS,
	DIRECTOR_ORDERS,
	type DirectorAction,
	directorCommand,
	directorInvulnerable,
	type DirectorOptions,
	directing,
	directorPack
} from './packs/director'
export { MOBA_STATS, type MobaStatsOptions, penetratingMitigation, mobaStatsPack } from './packs/moba'
export {
	DEFAULT_ITEMS,
	defaultItemAbilities,
	defaultItemBuffs,
	defaultItems,
	defaultItemSet,
	defaultItemsPack,
	defaultItemTags,
	defaultItemUnits
} from './packs/items'
export {
	type AnySetChoice,
	type ChosenDefaults,
	chooseSet,
	type DataSetChoice,
	type DeepPart,
	type DefaultSet,
	overChoice,
	dataDefaultsProblem,
	type SetChoice,
	type SetKind,
	type SetPick,
	type SetUses,
	useDefaults
} from './defaultSets'
export { makeHero } from './packs/heroes/making'
export type { GroundItem, Purchase } from './items'
export { carriedPassives, freeSlot, inventorySlots, slotsOf } from './inventory'
export {
	atShop,
	buy,
	carryRefusal,
	createItem,
	expirePurchases,
	groupLimitOf,
	groupRefusal,
	itemTier,
	itemsTagged,
	hasRoomFor,
	dropOnGround,
	findItem,
	giveItem,
	moveItem,
	pickUp,
	priceOf,
	REACH,
	sell,
	SHOP_RANGE,
	shopNear,
	spendCharge,
	takeItem,
	shopStock,
	purchases,
	undoable,
	undoBuy,
	undoRefusal
} from './items'
export { meets, missing, morph, type MorphOptions, techOf, unlocked, unlockRefusal } from './tech'
export { type FormOptions, formSystem, leaveForm, takeForm } from './forms'
export { type Form, type FormSent, form, formOf, learnsOf } from './formState'
export { type TechEdge, type TechNode, techTree } from './techTree'
export { canHarvest, gathering, harvesterOf } from './orders/harvest'
export { checkRaces, defineRace, isAvailable, RANDOM_RACE, type RaceDef, type RaceHookDef, raceOf, setRace } from './races'
export type { Upkeep } from './upkeep'
export { upkeepOf } from './upkeep'

// ---- Maps, terrain, fog and navigation

export { plain as plainData } from './plain'
export type {
	CellRect,
	GameMap,
	MapResize,
	MapResizer,
	MapSides,
	MapCamp,
	MapFile,
	LazyMaps,
	MapMigration,
	MapCamera,
	MapDay,
	MapForce,
	MapItemTable,
	MapItemTableEntry,
	MapRandomGroup,
	MapDoodad,
	MapDetail,
	MapDetailLevel,
	MapDoodadDetail,
	MapEnvironment,
	MapObject,
	MapObjectOrder,
	MapPath,
	PathProfile,
	MapPlayer,
	MapPoint,
	MapRegion,
	MapRegionCinematic,
	MapDoodadLight,
	NewMapOptions
} from './map'
export {
	cloneMap,
	createMap,
	withoutEditor,
	MAP_CREEPS,
	MAP_FORMAT,
	MAP_NEUTRAL,
	mapCell,
	mapTerrain,
	blockByDoodads,
	BLOCKS_BUILD,
	BLOCKS_WALK,
	BRIDGE,
	type MapTile,
	mapTileIds,
	playTileset,
	heightsFromPixels,
	heightsToPixels,
	MAX_MAP_SIZE,
	MIN_MAP_SIZE,
	resizeMap,
	MAX_LEVEL,
	DEFAULT_MAX_PLAYERS,
	MAX_MAP_PLAYERS,
	adoptTileset,
	mapsFrom,
	migrateMap,
	parseMap,
	PLAYER_COLORS,
	PROFILE_SMOOTH,
	profileReach,
	playerSlot,
	RAMP_REACH,
	serializeMap,
	tilesFor,
	updateMapTerrain
} from './map'
export type { PlateauSpec, RampSpec, TerrainGenOptions, TerrainMesh, TerrainSurface } from './terrain'
export { generateTerrain, Terrain, WATER_DEEP, WATER_NONE, WATER_SHALLOW } from './terrain'
export { FOG_EXPLORED, FOG_UNEXPLORED, FOG_VISIBLE, FogOfWar, MAX_FOG_TEAMS } from './fog'
export type { AgentSave, CellArea, NavDebugGeometry, Navigation } from './navigation/navigation'
export type { AvoidanceLevel, AvoidanceParams, RecastNavigationOptions } from './navigation/recast'
export { AVOIDANCE_LEVELS, DEFAULT_AVOIDANCE, SOFT_WALLS } from './navigation/recast'
export { SizedNavigation } from './navigation/sized'

// ---- Sessions: what a player's screen (or a computer player) holds instead of the world

export type {
	AbilityInfo,
	SharedAbility,
	CampInfo,
	GameKindListing,
	GameListing,
	MineInfo,
	CarriedItem,
	GatheringInfo,
	ProductionInfo,
	InventoryInfo,
	EntityState,
	FogState,
	GameSession,
	CorpseState,
	GroundItemState,
	XpInfo,
	HeroSummary,
	LearnableInfo,
	MissileState,
	AreaState,
	Outcome,
	OwnEntityState,
	PlayerCommand,
	PlayerState,
	ProjectileState,
	QueueItemState,
	RevealState,
	SessionEvent,
	SessionEvents,
	SessionCan,
	SessionDebug,
	SessionPace,
	SessionSaves,
	SessionTiming,
	SessionComputer,
	Snapshot,
	StockInfo,
	PurchaseInfo
} from './session/protocol'
export { isCommand, isFiniteNumber, PROTOCOL_VERSION, protocolMismatch, readMessage } from './session/protocol'
export { LocalSession } from './session/local'
export { CellMemory, type TeamMemory, teamMemory } from './session/memory'
export type { MotionReport, UnitMotion } from './session/motion'
export type { PredictedPlace, PredictUnits } from './session/predict'
export type { ConnectOptions, HostTiming, LoopbackEnd, LoopbackOptions, SessionHostOptions, Transport } from './session/remote'
export { connect, fromRuns, loopback, RemoteSession, SessionHost, SessionRefused, toRuns } from './session/remote'
export { delayed } from './session/delay'
export {
	type ServeWorldOptions,
	serveWorld,
	type WorkerGame,
	type WorkerGameContext,
	WorkerSession,
	workerSession,
	type WorkerSessionOptions,
	type WorldPort,
	type WorldWorkerLike
} from './session/worker'
export { openSocket } from './session/socket'
export { type RelayNotice, type RelayRequest, type SharedGame, shareGame, type ShareOptions } from './session/share'
export type { Delta, EntityChange, FogMessage, Frame, WirePatch } from './session/delta'
export { apply as applyDelta, diff as diffFrames, quantize } from './session/delta'
export type { AbilityAiView } from './ai/micro'
export type { AiHints, AiRole } from './ai/roles'
// the seats are the world's (`world.computers`); seating a brain, and the brains, are the AI kit's (`@v12-engine/engine/ai`)
export type { Computers } from './computers'
export type { ComputerPlayer, ComputerSystem } from './ai/computer'
// a brain's definition is what a seat and `Rules.brains` take; the brains themselves are `@v12-engine/engine/ai`
export type { BrainDef } from './ai/brain'

// ---- Tools

export type { Rect, Vec2 } from './math'
export {
	angleDiff,
	angleTo,
	clamp,
	closestPointOnRect,
	dist,
	distSq,
	distToRect,
	hashInts,
	lerp,
	lerpAngle,
	rotateTowards,
	smoothstep,
	TAU,
	vec2
} from './math'
export { exactMath } from './exactMath'
export { type KnownBuilding, sideKnowledge, SidePaths } from './navigation/sidePaths'
export { Rng } from './rng'
export { randomSeed } from './session/seed'
export { layeredNoise, type Noise2, tilingNoise } from './noise'
export { type GeneratedMap, type MapGenerating, mapGeneratorWorker, serveMapGenerator } from './generateWorker'
export {
	generateMap,
	type GeneratedWith,
	type GeneratorContext,
	type GeneratorOptions,
	type GeneratorParamDef,
	type GeneratorPass,
	type MapGenerator,
	type MapSymmetry,
	type GeneratorMark,
	presetGenerator,
	type PresetGeneratorOptions,
	resourcesPass,
	type ResourcesPassOptions,
	roadsPass,
	type RoadsPassOptions,
	scatterPass,
	type ScatterPassOptions,
	startsPass,
	type StartsPassOptions,
	symmetricPlaces,
	terrainPass,
	type TerrainPassOptions,
	tilesPass,
	type TilesPassOptions,
	basinShape,
	type BasinShapeOptions,
	clearGround,
	nearestDryGround
} from './generate'
export { invalidateStats } from './stats'
export type { EntityRow, InspectedSection, Inspection, InspectTarget, LoggedEvent, PlayerRow, Trace, WorldListing } from './inspect'
export type { WaitingTimer } from './timers'
export { checkMap, MAP_RULES, type MapCheckContext, mapCells, type MapRule } from './mapCheck'
export { checkRules, editDistance, type RulesProblem } from './rulesCheck'
export {
	grantVeterancy,
	rankedUp,
	rankOf,
	veterancy,
	VETERANCY_RANKS,
	type VeterancyOptions,
	type VeterancyRank,
	type VeterancyState,
	veterancyPack
} from './veterancy'
export { burnMana, type BurnOptions, MANA_BURN, manaBurnPack } from './manaBurn'
export { DESTRUCTIBLES, type DestructiblesOptions, destructiblesPack } from './destructibles'
export { GROUND_OBJECTS, groundObject, type GroundObjectState, groundObjectsPack, type MadeBy, madeBy, useObject } from './groundObjects'
export {
	ABILITY_CHANGES,
	abilityChangesPack,
	type AbilityGrant,
	abilityGrants,
	type Converted,
	converted,
	grantAbility,
	type GrantOptions,
	type GrantSent,
	removeAbility,
	swapAbility,
	upgradeAbility,
	upgradeAbilityCommand
} from './abilityChanges'
export { type Aiming, aimAt, aimCommand, aiming, heldShare, HOLDS, holdsPack, releaseCommand, releaseHold, walkingChannel } from './holds'
export { changePool, poolCosts, poolOf, pools, RESOURCES, resourcesPack, type UnitPools } from './unitResources'
export { letGo, MOVES, type Moved, movedBy, movesPack, type Riding, riding } from './moves'
export { proxiesOf } from './proxies'
export { camouflageOf, revealUnit, VISION, visionPack } from './vision'
export { portal, PORTALS, portalUsed, setWaygate, townPortal, waygate, waygateTarget, portalsPack } from './portals'
export { RUNES, type RunesOptions, usePowerUp, runesPack } from './runes'
export { gainedStats, gainStats, type GainedStats, TOMES, tomesPack } from './tomes'
export { pileOf, pileTaken, pileType, type RemainsOptions, type RemainsSpec, rubbleType, remainsPack } from './remains'
export {
	buildLineCommand,
	setWallGate,
	wallGate,
	wallGateChanged,
	wallGateCommand,
	wallJoined,
	wallLine,
	type WallShape,
	wallShapeOf,
	wallsPack
} from './walls'
export {
	BUILD_REACH,
	FAIR_MARGIN,
	type GameMeasure,
	type MapReport,
	measureMap,
	type StartMeasure,
	walkBetween,
	type Walk,
	walkingTime
} from './mapMeasure'
export { defineTunable, type TunableDef, tunableChanged, tuneCommand, tunings, layTuning } from './tunables'
export {
	buildNavigationData,
	memoryNavigationCache,
	type NavigationBuild,
	type NavigationBuildConfig,
	type NavigationBuilder,
	type NavigationBuilds,
	type NavigationSpeeds,
	type NavigationCache,
	navigationKey,
	type NavigationPort,
	navigationWorker,
	type NavigationWorkerLike,
	serveNavigationBuilds
} from './navigation/builds'
export {
	DATA_KINDS,
	type DataDefs,
	type DataField,
	type DataKind,
	type DataValue,
	type DataValues,
	COPY_OF,
	copyDefinition,
	type FieldValue,
	definitionChanged,
	definitionIn,
	definitionsIn,
	type EditableData,
	type EditableField,
	type EditableFields,
	editableFields,
	blankDefinition,
	effectFields,
	effectTypesOf,
	editableValues,
	fitValue,
	type GameData,
	mergeValues,
	nested,
	NEW_DEFINITION,
	redefineIn,
	redefinitions,
	removeDefinition,
	REQUIRED_FIELDS,
	valueAt,
	layData,
	layValues
} from './gameData'
export { checkPack, checkPackSchema, PackError, packFromJson, packsOf } from './packs'
export type { DataCalling, DataRules, DataTag } from './gameData'
export { dataEntriesProblem, dataRulesProblem } from './gameData'
export type { PackFile, PackMod } from './packs'
export { readScenario, SCENARIO_FORMAT, type ScenarioFile, scenarioOfMap, scenarioOfWorld, scenarioWorld } from './scenario'
export { drawFromGroup, drawFromTable, groupChoices, mapDrops, tableItems } from './randomGroups'
export { gateChanged, gateStates, isGateOpen, setGate } from './gates'
export { changeScenery, type SceneryChange, sceneryChanged, type SceneryFall } from './scenery'
export { gameReloaded, type HotContext, hotMod, hotRules, onNewGameVersion, onNewModVersion, reloadGame, replaceIn } from './hotReload'
// one root object a game is made of, which every host takes (AP4)
export {
	createGame,
	type Game,
	type GameInit,
	type GameMaps,
	type GameStart,
	type GameStartContext,
	type HandlerOptions,
	hotGame,
	isGame,
	type Mission,
	rulesOf,
	startOf
} from './createGame'
export { applyHeroRecord, heroFromRecord, type HeroItem, heroRecord, type HeroRecord, readHeroRecord } from './packs/heroes/carry'
export {
	CAMPAIGN_FORMAT,
	type CampaignProgress,
	carryIn,
	carryOut,
	carryResearch,
	carryResources,
	carryUnits,
	giveResearch,
	giveResources,
	type MissionResult,
	missionWon,
	newCampaignProgress,
	placeUnits,
	readCampaignProgress,
	type UnitRecord
} from './packs/heroes/campaign'
export {
	board,
	BOARD_REACH,
	boardOrder,
	canBoard,
	type Cargo,
	cargo,
	garrisonHooks,
	loadOrder,
	roomIn,
	shoreNear,
	unload,
	UNLOAD_REACH,
	unloadOrder
} from './transport'
export { hire, hirerAt, hireRefusal } from './packs/heroes/hire'
export { allowed, CHAT_LENGTH, chat, type ChatAudience, ping, PING_KINDS, pingKinds, type PingId as PlayerPingKind } from './talk'
export { type Summoned, type SummonAggro, summonsOf } from './summoned'
export { type Corpse, corpseSystem, corpses, disguise, illusion, summoned, summonEffects, summonHooks, takeCorpses, worthless } from './summons'
export { dispelBuffs, dispelEffects } from './abilities/dispel'
export { exchange, give, shareWith } from './trade'
export { askPause, pausesLeft, surrender } from './endings'
export { type FramesReplay, type RecordOptions, type Replay, type ReplayPlayer, type ReplayRecorder, playReplay, recordGame } from './session/replay'
export { type CommandRecorder, type CommandReplay, playCommands, recordCommands, REPLAY_SLICE, runReplay } from './session/commandReplay'
export { type Apart, type Difference, saveDifference } from './determinism'
export type { AbilityTextContext, AbilityValue, AbilityValueDef, CasterFacts, TextSegment, ValuePart } from './abilities/text'
export { abilityText, abilityValues, describeAbility, formatNumber, scaledParts, STAT_WORDS, valueFor, valueText } from './abilities/text'
export {
	consoleSink,
	createLogRing,
	errorFields,
	LOG_LEVELS,
	type LogContext,
	type LogEntry,
	Logger,
	type LoggerOptions,
	type LogLevel,
	logLine,
	type LogRing,
	type LogSink,
	rootConsole,
	rootLogger
} from './log'
export { type ErrorAnswer, type ErrorPolicy, type ErrorSite, type RejectedKind, siteKey, siteWords, type WorldFailure } from './errors'

/** The engine's orders that go along a path of the map, for a game's own to be made of (`followRoad` of the tower defense) */
export { attackPathOrder, followPathOrder, patrolPathOrder } from './orders/basic'
export { groundSpeedAt, groundSpeedOfCell } from './groundSpeed'
