/*
 * `@v12-engine/engine/ai`: the kit a computer player is made of, and the players made of it (AI plan). A brain is
 * modules run in order over the picture of the game its seat sees (`defineBrain`, `brain.ts`); the engine's melee
 * player is one (`meleeBrain`). The seat itself (`world.computers`, `createComputerSystem`, `defineComputer`) is in
 * `@v12-engine/engine`, with the rest of the world: a game that does not import this name carries none of the kit.
 * The items of the plan add to this file as they land: the view (A2), knowledge (A3), strength and the threat map
 * (A4), the goals (B1), the report (E1), rules and words (B2), the plans and the purse (B3), squads and their tasks (C1),
 * micro (C2), the economy and the defence (C4), scouting (C3), team play (C5), profiles (D1), waves (D2), the melee brain
 * assembled from them (D3, `melee/`), the invariants every think keeps (E3, `checks.ts`), the mission brain and its parts
 * (D4, `mission.ts`), the lanes brain (D5, `lanes.ts`)
 */
export { Brain, type BrainContext, type BrainDef, type BrainExtension, type BrainMemory, type BrainWatcher, createBrain, type Told } from './brain'
export { AI_PHASES, type AiModule, type AiModuleDef, type AiPhase, defineModule, type ModuleKey, moduleKey } from './module'
export { defineBrain, type DefinedBrain } from './define'
export { an, pair, plural, point, where } from './geometry'
export { BASE_REACH, CELL, ENGAGED, FIGHT_REACH, HALL_REACH, LANE_ENGAGED, RESEND } from './reach'
export {
	aiTeams,
	type ComputerPlayer,
	type ComputerSave,
	type ComputerSystem,
	type ComputerSeatOptions,
	type ComputerTiming,
	createBrainSystem,
	createComputerSystem,
	defineComputer,
	type MapAi,
	mapAiOptions
} from './computer'
export type { AiOptions } from './options'
// the seats are the world's (`world.computers`, `Computers`, on the main entry); what a seat is asked with, here
export type { BrainSeat, ComputerSeat, SeatRequest } from '../computers'
export { ThinkBudget, type ThinkBudgetOptions } from './budget'
export { AI_INVARIANTS, type AiCheckOptions, type AiEndLimits, type AiInvariant, type AiViolation, BrainChecks, checkBrain } from './checks'
export {
	MELEE_LADDER,
	MeleeArmy,
	type MeleeArmyMemory,
	type MeleeArmyModule,
	MELEE_ARMY,
	type MeleeArmyOptions,
	meleeArmy,
	meleeArmyOf,
	meleeBrain,
	meleeBuild,
	type MeleeBuildOptions,
	meleeHeroes,
	type MeleeHeroesOptions,
	meleeProduction,
	meleeSurrender,
	type MeleeSurrenderOptions,
	type MeleeWant
} from './melee'
export {
	ambush,
	type AmbushThen,
	fleeWhen,
	guard,
	holdPosition,
	missionBrain,
	type MissionBrainDef,
	type MissionPartMemory,
	type MissionPartOptions,
	type MissionPlace,
	type MissionTarget,
	type MissionUnits,
	type MissionUnitsData,
	patrol,
	surrenderWhen,
	waveFrom
} from './mission'
export {
	lanesBrain,
	lanesBrainOf,
	laneAt,
	type LaneSide,
	LANES,
	type LanesModule,
	LanesPlay,
	type LanesPlayMemory,
	type LanesPlayOptions,
	type LaneState,
	lanesPlay,
	lanesTargets,
	onLane
} from './lanes'
export { DEFEND, defence, Defence, type DefenceMemory, type DefenceOptions, type DefenceReport, type Raid } from './defence'
export { type Look, SCOUT, scouting, Scouting, type ScoutingMemory, type ScoutingOptions, type ScoutingReport } from './scouting'
export {
	economy,
	Economy,
	type EconomyBase,
	type EconomyMemory,
	type EconomyOptions,
	type EconomyReport,
	EXPAND_WANT,
	type WorkersPer
} from './economy'
export {
	type Claimed,
	consider,
	type Consideration,
	curve,
	type Curve,
	defineGoal,
	type GoalClaims,
	type GoalDef,
	type GoalReport,
	goals,
	Goals,
	type GoalScope,
	type GoalsMemory,
	type Hold,
	type PickingOptions,
	type StopReason
} from './goals'
export {
	type ArmySighting,
	type AttackSent,
	type DamageSeen,
	type DeathSeen,
	type EnemyBase,
	EnemyKnowledge,
	HeardEvents,
	Knowledge,
	type KnowledgeMemory,
	type KnowledgeOptions,
	type Loss,
	MapKnowledge,
	OwnKnowledge,
	type PingHeard,
	type StructureSeen,
	type TypeSeen,
	type UnitSeen
} from './knowledge'
export {
	type AiHints,
	type AiRole,
	findRoles,
	inferRoles,
	reachableTypes,
	type RoleEntry,
	Roles,
	type RolesFinder,
	type RolesPlayer,
	type RoleTable
} from './roles'
export {
	type Counter,
	type CounterHint,
	defaultStrength,
	type Force,
	type Matchup,
	Strength,
	type StrengthFormula,
	type StrengthInput
} from './strength'
export {
	type AiAction,
	type AiActionData,
	type AiCondition,
	type AiConditionData,
	type AiConditionTest,
	type AiRange,
	type AiRule,
	type AiWhose,
	evaluate,
	type RuleBuilder,
	type RuleReport,
	rules,
	when,
	type WordData,
	words
} from './rules'
export {
	build,
	BuildPlan,
	type BuildPlanMemory,
	type BuildPlanOptions,
	type BuildPlanReport,
	type PromisedSite,
	type Want,
	type WantData,
	type WantReport
} from './plans/build'
export {
	DEFAULT_PLACEMENT,
	enemyDirection,
	type PlacementName,
	placementNamed,
	placements,
	type PlacementStrategy,
	type PlacementTable,
	rings,
	type SiteRequest
} from './plans/placement'
export { type BuildOrderItem, Plans, type PlansMemory, type PlansOptions, type PlansReport } from './plans/plans'
export {
	type Composition,
	type CompositionReport,
	production,
	ProductionPlan,
	type ProductionPlanMemory,
	type ProductionPlanOptions,
	type ProductionPlanReport,
	UPKEEP_SPARE,
	UPKEEP_TIER
} from './plans/production'
export { Purse, type PurseReport } from './plans/purse'
export { makerOf, techPath, type TechPath, type TechStep, techTrouble } from './plans/tech'
export {
	type AiDecision,
	type AiReport,
	type AiStats,
	Decisions,
	DECISIONS_KEPT,
	explainGoal,
	type KnowledgeReport,
	type ThreatReport
} from './report'
export {
	type AbilityAiView,
	type HeroPlan,
	type HiringItem,
	micro,
	Micro,
	type MicroMemory,
	type MicroOptions,
	type MicroReport,
	type ShoppingItem,
	type SpellAim,
	type TargetPicker,
	type TargetRule
} from './micro'
export {
	Squad,
	type SquadData,
	SquadGroup,
	type SquadOptions,
	type SquadReport,
	squads,
	Squads,
	type SquadsMemory,
	type SquadsOptions
} from './squads'
export { defineTask, type TaskCommon, type TaskData, type TaskDef, type TaskDone, type TaskMemory, type TaskOrder, type TaskState } from './task'
export {
	ATTACK,
	CAPTURE,
	type CaptureData,
	CREEP,
	type CreepData,
	DEFEND_TASK,
	type DefendData,
	type DefendMemory,
	ESCORT,
	type EscortData,
	type FightData,
	type FightMemory,
	GATHER,
	type GatherData,
	HARASS,
	HOLD,
	type HoldData,
	MOVE,
	type MoveData,
	PATROL,
	RETREAT,
	type RetreatData,
	type RoundData,
	type RoundMemory,
	SCOUT_TASK
} from './tasks'
export {
	type AiFlag,
	type AiFlags,
	type AiHandicap,
	type AiProfile,
	type AiProfileTable,
	DEFAULT_PROFILE,
	DIFFICULTIES,
	difficultiesOf,
	flagOf,
	type GameAi,
	PERSONALITIES,
	personalitiesOf,
	type ResolvedProfile,
	resolveProfile
} from './profiles'
export { type AiSettings, resolveSettings } from './settings'
export {
	type AttackPlan,
	emptyTeam,
	HELP,
	team,
	Team,
	type TeamBoard,
	type TeamOptions,
	type TeamPlayMemory,
	type TeamReport,
	type TeamRequest
} from './team'
export { type AttackGroup, type AttackWave, type WaveTarget, waves, Waves, type WavesMemory, type WavesOptions, type WavesReport } from './waves'
export { type Threat, type ThreatCell, ThreatMap, type ThreatQuery } from './threat'
export { AiView, type Base, type Me, UnitSet, ViewEvents, type ViewOptions } from './view'
export { missionRules } from './missionRules'
