import { type DamageType, type ItemDef, type Stats, supplyOf, type UnitTypeDef } from './defs'
import type { MessageRef } from './messages'
import type { Registry } from './registry'
import { orderSays } from './orders/facts'
import { clamp } from './math'
import { damageScale, healingScale, mitigation } from './stats'
import { cleaveOf, type CleaveNow, shootsUphill, SWING_SLACK, UPHILL_MISS } from './systems/combat'
import { defaultPickAttack, farthestAcquisition } from './attacks'
import type { Entity, PlayerId } from './entity'
import { type Upkeep, upkeepOf } from './upkeep'
import { defaultEngageLayer, defaultEngageRoom, defaultQueueDistance } from './engagement'
import type { World } from './world'
import type { OrderInit } from './registry'
import { groundSpeedAt } from './groundSpeed'
import type { ScoreSettings } from './score'
import { defaultHeroSettings, type HeroSettings } from './hero'
import { moving } from './entity'
import { type AttackModifier, bySlot } from './abilities/triggers'

/**
 * A rule of `HudSharing`: one value for every unit, or a function deciding it for each (only heroes', only a boss's)
 *
 * @beta
 */
export type HudShareRule<T> = T | ((world: World, entity: Entity) => T)

/**
 * What of a unit the players who see it are told beyond what they always are (`RuleSettings.hud`), each for the plates
 * over it to show. What is not shared never reaches a player, so no screen can show it. A game's own data goes in a
 * component with `replicate` (the client's `hudData` reads it)
 *
 * @beta
 */
export interface HudSharing {
	/**
	 * The seconds left of its buffs (`EntityState.buffTimes`): to everyone who sees it (`true`), to its owner and their
	 * allies (`'allies'`), or to no one (`false`, when left out)
	 */
	shareBuffTimes?: HudShareRule<boolean | 'allies'>
	/**
	 * Its abilities (`EntityState.abilities`) to everyone who sees it, its side's or not: those it has learned and
	 * their levels (`'icons'`), with how much of their cooldowns is left too (`'cooldowns'`), or none (`'none'`, when
	 * left out: its side has them in `own` all the same)
	 */
	shareAbilities?: HudShareRule<'none' | 'icons' | 'cooldowns'>
	/** A hero's experience (`HeroSent.xp`) to everyone who sees it. Its side's alone when left out */
	shareXp?: HudShareRule<boolean>
}

/**
 * A unit in a queue, not made yet, as the supply it will take is asked of it (`RuleSettings.supply.of`)
 *
 * @beta
 */
export interface QueuedUnit {
	/** The unit type being queued */
	readonly def: UnitTypeDef
	/** The player who queued it */
	readonly owner: PlayerId
	/** Always true: tells a queued unit from an `Entity` where the supply it takes is asked */
	readonly queued: true
}

/**
 * How the fog of war keeps what was seen (`RuleSettings.fog`)
 *
 * @beta
 */
export interface FogSettings {
	/** Part of its sight a unit has at night, for types that do not say (`UnitTypeDef.sightNight`) */
	nightSight: number
	/**
	 * What is kept of what was seen once: `remembered`, ground drawn dim and buildings as they were last seen (when left
	 * out); `nothing`, out of sight is as never seen (ground black again, buildings forgotten; building there is still
	 * allowed)
	 */
	explored?: 'remembered' | 'nothing'
	/**
	 * The whole map explored from the start, the fog over it all the same (as classic RTS melee maps are): the ground drawn
	 * dim, and what stands on it and belongs to no player (trees, mines, rocks, neutral buildings: shops, taverns, the
	 * creeps' own) seen from the first moment, as it stood then; units, and players' buildings, only once in sight. A map
	 * says otherwise (`MapDef.explored`). No when left out
	 */
	startExplored?: boolean
	/**
	 * What stands on the map and belongs to no player (as `startExplored` has it) known from the start, the ground itself
	 * not: the screen draws it where a film shows the land, and in what the fog leaves to be guessed, so a wood does not
	 * grow as it comes into sight. The player is told of none of it: it cannot be picked before its ground was seen, nor is
	 * it on the minimap under the fog. No when left out
	 */
	startKnown?: boolean
	/** How ground never seen is drawn: `black` (when left out), or `dim` as explored ground is */
	mask?: 'black' | 'dim'
	/**
	 * What a look stops at besides cliffs, so that a path through a wood is lit as a path and what lies behind the trees stays dark:
	 * `trees` (what can be felled, `UnitTypeDef.fellable`); `blocked`, those and all scenery one cannot walk through
	 * (`MapDoodad.blocks: 'walk'`, and cells shut by hand); or `{ layer }`, the trees and the cells of a layer of the game's
	 * (`CellLayerDef`), for a game that says itself what is tall. The first of what stands in the way is seen, not past it. Only where
	 * it stands close together (`sightGap`): a tree on its own hides nothing. Flyers, and who stands a level higher, see over it, and so
	 * does what is revealed (`World.reveal`); a tree that falls opens the view. On one level, who sees is seen as far as both look.
	 * Attacks, searches for a target and the computer players go by it, as by all the fog. Nothing stops a look when left out
	 */
	sightStops?: 'trees' | 'blocked' | { layer: string }
	/** How far apart, in cells, trees stand and still make one wood nobody looks through (`sightStops`): 3 when left out */
	sightGap?: number
}

/**
 * The numbers and formulas of a kind of game that are not about any one unit: the supply cap, what selling gives
 * back, how a hit is mitigated. In groups, each about one thing: supply, production, the economy, combat, movement,
 * the fog, talk, the camps, heroes, what the HUD is told, the score. A game module changes the ones it wants
 * (`Rules.settings`: any of a group, the rest of it the engine's) and a pack the ones it brings (`GamePack.settings`).
 *
 * Read them from `world.settings` in the simulation, and from `session.registry.settings` on a player's screen.
 *
 * @beta
 */
export interface RuleSettings {
	/** What armies cost in supply, and how much a player may have (`SupplySettings`) */
	supply: SupplySettings
	/** What buildings make and how they go up (`ProductionSettings`) */
	production: ProductionSettings
	/** What is paid back, paid for and given away (`EconomySettings`) */
	economy: EconomySettings
	/**
	 * What a hero may carry and how what it carries works (`ItemSettings`): the limits of groups of items (one pair of
	 * boots), unique passives counted once, the game's own rule of what may be carried
	 *
	 * @beta
	 */
	items: ItemSettings
	/**
	 * Shops (`ShopSettings`): the seconds within which a purchase is taken back
	 *
	 * @beta
	 */
	shop: ShopSettings
	/** How a hit lands and how much of it is felt, and who fights whom (`CombatSettings`) */
	combat: CombatSettings
	/** How units find their way among each other (`MovementSettings`) */
	movement: MovementSettings
	/** What is seen and kept of what was (`FogSettings`) */
	fog: FogSettings
	/** Pings, chat and pauses (`TalkSettings`) */
	talk: TalkSettings
	/**
	 * Creeps' camps (`camps.ts`, `CampSettings`): how far from its centre a camp fights (`leash`), how long a creep chases
	 * without a blow (`chaseTime`), how long after the last blow the camp goes home (`resetAfter`), whether all of it
	 * answers a hit at once (`helpAtOnce`), whether creeps sleep at home at night until attacked (`sleep`), and the
	 * seconds after a camp is cleared that it comes back (`respawn`; never when left out). What makes creeps keep to them,
	 * sleep and come back is the heroes pack's (`heroesPack`). See docs/creeps.md
	 */
	camps: CampSettings
	/**
	 * Heroes' numbers (`HeroSettings`): how many a player may have, the experience a level takes, what bringing one back
	 * costs. The heroes pack's to change (`heroesPack(rules)`); the classic RTS numbers when left out
	 */
	heroes: HeroSettings
	/**
	 * What of a unit the players who see it are told beyond what they always are (its health, mana, level, buffs and
	 * their stacks), for the plates over it to show (indicators-plan U3): the seconds left of its buffs, its abilities,
	 * a hero's experience. Nothing more than that when left out
	 *
	 * @beta
	 */
	hud: HudSharing
	/**
	 * What the game counts of its players for its score (a classic RTS score screen): kills, losses, damage, healing,
	 * resources, its own (`ScoreSettings`, `presetScore()`, `defineStat`). Counted by the rules as the game goes, kept in
	 * saves, told to the players as it says. Nothing is counted when left out
	 *
	 * @beta
	 */
	score?: ScoreSettings
	/**
	 * Whether a player may command an entity: its owner, and whoever the owner shares control with
	 * (`world.sides.shareControl`, a force's `sharedControl`), when left out. What every command is checked against, and
	 * what decides whose units a player is told the own state of (orders, the queue, the bag)
	 */
	mayCommand(world: World, player: PlayerId, entity: Entity): boolean
}

/**
 * Supply (`RuleSettings.supply`)
 *
 * @beta
 */
export interface SupplySettings {
	/** Supply no player can go past, however much they build to provide it */
	max: number
	/**
	 * Pools of supply besides the one there always is (`supply`, food), by name, each with what it is called and its
	 * most: a cap on commanders, on vehicles. A unit takes of one with `supply`, a building provides with
	 * `supplyGiven`. None when left out
	 */
	pools?: Record<string, { name: string; max: number }>
	/**
	 * Supply a unit takes: summons taking none, an aura that lowers it. Its type's `supply`, when left out. Asked of the
	 * units there are, and of those in a queue, which are not yet (`QueuedUnit`: their type and owner)
	 */
	of(world: World, unit: Entity | QueuedUnit): number
}

/**
 * Production and construction (`RuleSettings.production`)
 *
 * @beta
 */
export interface ProductionSettings {
	/** Things a building can have waiting to be made */
	queue: number
	/** Part of what a structure cost that comes back when it is called off while being built */
	cancelRefund: number
	/** Part of its health a structure starts being built with */
	constructionHealth: number
	/** How fast a structure goes up with so many builders at it, as a part of its build time a second: the first builder all of it, every other half, when left out */
	buildRate(world: World, structure: Entity, builders: number): number
}

/**
 * Selling, repairing, giving and upkeep (`RuleSettings.economy`)
 *
 * @beta
 */
export interface EconomySettings {
	/** Part of an item's price a shop pays for it */
	sellPrice: number
	/** Part of what a building cost that mending all of its health costs */
	repairCost: number
	/** The part of what a player gives an ally that is lost on the way, 0..1 (see `give`). Nothing when left out */
	tradeTax: number
	/** What a player's army costs them in income. The game's upkeep tiers by supply used, when left out */
	upkeep(world: World, player: PlayerId): Upkeep
}

/**
 * What a hero may carry, and how what it carries works (`RuleSettings.items`)
 *
 * @beta
 */
export interface ItemSettings {
	/**
	 * The most of a group of items (`ItemDef.group`) one carrier may have, by group: `{ boots: 1 }` when left out. An
	 * item's own `groupLimit` comes first; a group named nowhere is 1
	 */
	groups: Record<string, number>
	/** Whether the passives of items sharing a `unique` name work once for all of them (yes), or each (no) */
	unique: boolean
	/**
	 * The game's own rule of what a carrier may take, asked after the engine's (a group's limit) as it buys an item, picks
	 * one up or is handed one: a reason to refuse (a `MessageRef`, told to the player), nothing to let it. `uses` are
	 * the parts buying it uses up, by id (none for a pick-up or a hand-over). Everything may when left out
	 */
	mayCarry?: (world: World, carrier: Entity, item: ItemDef, uses: readonly string[]) => MessageRef | undefined
}

/**
 * Shops (`RuleSettings.shop`): taking a purchase back, and whether the fallen trade
 *
 * @beta
 */
export interface ShopSettings {
	/**
	 * Seconds within which a purchase is undone (`undoBuy`, the `undoBuy` command: the shop window's Undo) for all it
	 * cost, as long as the buyer stands at the shop still and has not used the item: what it took is given back, the
	 * parts it used up come back, the shop has it back in stock. 10 when left out; 0 for no undoing
	 */
	undo: number
	/**
	 * Whether a fallen hero waiting to come back may buy, sell and undo at a shop, as in a MOBA: asked of each shop in
	 * place of how near the hero stands (it stands nowhere). What it buys is on it as it comes back. None may when left out
	 */
	fallen?: (world: World, hero: Entity, shop: Entity) => boolean
}

/**
 * Fighting (`RuleSettings.combat`)
 *
 * @beta
 */
export interface CombatSettings {
	/**
	 * Whether a basic attack of `attacker` strikes critically, and what it multiplies the damage by then: a number for a
	 * critical strike, nothing for none. Asked as the attack goes off, before whether it misses. None when left out (a
	 * game's crits: `mobaStatsPack`, or its own)
	 */
	critical(world: World, attacker: Entity, stats: Readonly<Stats>): number | undefined
	/**
	 * What is left of damage once the defences of the target had their say, as a part of it. `source` is the stats
	 * of whoever deals it, when someone does. Armor and magic resist, with penetration, when left out
	 */
	mitigation(type: DamageType, target: Readonly<Stats>, source?: Readonly<Stats>): number
	/**
	 * What damage is multiplied by once mitigated, before shields, for the stats of who takes it and of who deals it
	 * (when someone does): their `incomingDamage` (and of the type: `incomingMagicDamage`) and `outgoingDamage`, never
	 * below none, when left out (`damageScale`)
	 */
	damageScale(type: DamageType, target: Readonly<Stats>, source?: Readonly<Stats>): number
	/**
	 * What healing is multiplied by, for the stats of who gets it, before the `beforeHeal` hook: its `incomingHealing`,
	 * never below none, when left out (`healingScale`)
	 */
	healingScale(target: Readonly<Stats>, source?: Readonly<Stats>): number
	/**
	 * Keeps stats within what the game allows, once everything that changes them was added up. Changes them in place.
	 * The default keeps attack speed within its limits (below)
	 */
	clampStats(stats: Stats, rules: Readonly<RuleSettings>): void
	/** Seconds an ability takes to be ready again, for a unit with these stats. Its cooldown as it is, when left out */
	cooldown(seconds: number, stats: Readonly<Stats>): number
	/**
	 * How much of a slow a unit with these stats takes: `slow` is what slows it, added up, below 0 (-0.3 for 30% slower).
	 * All of it, when left out
	 */
	slowTaken(stats: Readonly<Stats>, slow: number): number
	/** What the heals and shields `source` gives are multiplied by. 1, when left out */
	healPower(world: World, source: Entity): number
	/**
	 * What a blow from up close of `attacker`'s weapon at that place cleaves: the part of its damage the enemies round
	 * `target` take, how far round it, how wide a cone. Its attack's own or a buff's, the larger part, when left out
	 * (`cleaveOf`); nothing for none
	 */
	cleave(world: World, attacker: Entity, target: Entity, weapon: number): CleaveNow | undefined
	/**
	 * Which of what an attack of `attacker` sets off go off (its attack modifiers: the `onHit` of its abilities, items
	 * and buffs that can now), of those it is given, in their order. One a slot, the highest `priority`, and all of
	 * those of no slot, when left out (`bySlot`); `(world, attacker, target, modifiers) => modifiers` for all of them
	 */
	attackModifiers(world: World, attacker: Entity, target: Entity, modifiers: readonly AttackModifier[]): readonly AttackModifier[]
	/** Nobody attacks slower or faster than this, whatever they carry: [lowest, highest] attack speed */
	attackSpeedLimits: [number, number]
	/** Seconds a corpse lies where a unit of flesh died, for spells to use (see `raiseDead`). None at all for 0 */
	corpseTime: number
	/** The chance, 0..1, that an attack of `attacker` at `target` goes wide. A quarter up a cliff, when left out */
	missChance(world: World, attacker: Entity, target: Entity): number
	/**
	 * What part of an attack that hits an area an entity standing there gets, 0..1: 0 spares it. `source` is who fired
	 * it, `distance` how far from the middle the entity is. Everyone there but whoever fired it, all of it in the inner
	 * half and half outside, when left out
	 */
	splash(world: World, source: Entity | undefined, other: Entity, distance: number, radius: number): number
	/** How far a unit looks for enemies by itself, and chases them. The farthest `acquisitionRange` of its attacks, when left out */
	acquisitionRange(world: World, entity: Entity): number
	/**
	 * Which of its attacks (`UnitTypeDef.attacks`, by place) an attacker uses against a target, or -1 for none: it cannot
	 * attack it. The first whose `targets` reach the target where it is, when left out (`defaultPickAttack`): a siege
	 * weapon for what is on the ground, a second for the air. Asked for every target looked at: keep it cheap
	 */
	pickAttack(world: World, attacker: Entity, target: Entity): number
	/**
	 * The layer an attacker fights from, around a target: room is counted apart for each (see `engageRoom`). The air
	 * for what flies, the water for boats, the ground for the rest, when left out; any name of the game's own besides
	 */
	engageLayer(world: World, attacker: Entity): string
	/**
	 * How many attackers like this one (of its layer, reaching as far) may fight a target at once. A full target is
	 * picked last, and the melee spread around it on as many spots. As many as stand side by side around it, out where
	 * they reach, when left out: few for swords around a footman, all of them for long guns
	 */
	engageRoom(world: World, target: Entity, attacker: Entity): number
	/**
	 * Seconds a unit that picked a target by itself closes in on it without getting closer before it lets it go and
	 * fights something else (blocked by its own in a pass, say). A target it was told to attack it never lets go. One,
	 * when left out; Infinity never
	 */
	giveUpChase(world: World, attacker: Entity, target: Entity): number
	/**
	 * How far from the middle of a target an attacker waits for room there, when it was told to attack it and it has no
	 * room for it or no way to it (`holdOff`): on its own side, out of the way of those fighting it. Just behind them
	 * when left out (`defaultQueueDistance`): the target's size, two of the attacker, its reach and half a cell
	 */
	queueDistance(world: World, attacker: Entity, target: Entity): number
	/**
	 * Whether an order given to a unit in the recovery after its blow (`AttackDef.recovery`) cuts the recovery short and
	 * is carried out at once. Nothing is given back of the attack: its cooldown runs on. Never, when left out: the order
	 * waits until the recovery is over
	 */
	recoveryCancels(world: World, entity: Entity): boolean
	/**
	 * How far from an ally that is hit an idle unit of the same owner comes to its help: it takes the attacker, as a
	 * camp's creeps do (`helpAtOnce`). Asked of each helper, with the ally hit: how far apart they are (centre to centre)
	 * it must be at most. Never more than `HELP_SEARCH` (20) is looked for. 0 turns it off. The helper's acquisition range
	 * and 4 more, when left out
	 */
	helpRange(world: World, helper: Entity, victim: Entity): number
	/**
	 * Whether a unit told to stop (the `stop` command) stands there and fights nobody, not even whoever hits it, until its
	 * next order, as a hero of an arena game does. Never, when left out: it fights what comes near again at once
	 */
	stopStands(world: World, entity: Entity): boolean
	/**
	 * Whether an attacker goes straight at what it attacks and strikes from the first place it reaches it from, as a hero
	 * of an arena game does, rather than take a place of its own in the ring round it, or wait its turn there. Never, when
	 * left out: a crowd spreads round what it fights
	 *
	 * @beta
	 */
	straightIn(world: World, attacker: Entity): boolean
	/**
	 * Seconds before its blow from which a swing is not called off any more: an order given then waits for the blow to
	 * land and is carried out in the same tick, and the target stepping away or out of sight does not save it. Stop,
	 * hold, a cast, a stun and whatever else takes its orders still call it off. `windup` is how long the whole swing
	 * takes until the blow, as fast as it attacks now. 0 when left out: a swing is called off up to its last moment. Not
	 * for an attack on the ground, nor one that fires on the move
	 *
	 * @beta
	 */
	swingCommit(world: World, attacker: Entity, windup: number): number
	/**
	 * How far past its reach a target gets away from a swing under way, in cells, before the swing is called off: 0.75
	 * when left out
	 *
	 * @beta
	 */
	swingSlack(world: World, attacker: Entity): number
}

/**
 * How units move among each other (`RuleSettings.movement`)
 *
 * @beta
 */
export interface MovementSettings {
	/**
	 * Whether an ally standing in the way of a unit on its way steps aside when asked (see `makeWay`). Those standing
	 * about with nothing to do, or waiting by a fight for a spot in it, when left out: not those fighting, walking or
	 * with orders of their own
	 */
	makesWay(world: World, mover: Entity, other: Entity): boolean
	/**
	 * How far ahead, in ground units, a unit on its way looks for others standing in it, to go round them
	 * (`goesAround`) or, where it cannot, ask them to step aside (`makesWay`) before it reaches them. 0 looks no
	 * further than its nose: it then goes round nothing, and asks only once it is held up. 3 when left out
	 */
	lookAhead(world: World, mover: Entity): number
	/**
	 * Whether a unit goes round the units standing in its way (`around`), where the way round is `longer` ground units
	 * more than the `straight` way to the next corner of its path, rather than through them, which slows it until they
	 * step aside or it has pushed past. Yes for up to a unit and a half more, and a quarter of the straight way, when
	 * left out. Where the way round is found is the `detour` hook's
	 */
	goesAround(world: World, mover: Entity, around: readonly Entity[], longer: number, straight: number): boolean
	/**
	 * Whether a group sent somewhere with a right-click moves at the pace of its slowest (`OrderParams.together`), so
	 * that it arrives together: no when left out, each at its own speed. Attack-moves are each at their own always
	 */
	together?: boolean
	/**
	 * The formation units ordered to a point together take, by id (`FormationDef`), where the order names none
	 * (`OrderInit.formation`): `rows` when left out, which keeps a tight group's shape and lines a scattered one up
	 */
	formation(world: World, units: readonly Entity[], init: OrderInit): string
	/**
	 * How fast a unit goes where it is, from its `moveSpeed`: slower in shallow water, faster on roads. Asked every
	 * tick for every unit that moves: keep it cheap. Its speed as it is, when left out
	 */
	moveSpeed(world: World, entity: Entity, speed: number): number
	/**
	 * How fast a unit turns, in radians a second, where its type says nothing of its own (`UnitTypeDef.turnRate`): on
	 * its way, to face what it attacks, works on or casts at. 12 when left out, which is all but at once (a half turn
	 * in a quarter of a second); 2 or 3 for units that visibly come round, as a classic RTS's do, less for ships
	 */
	turnRate: number
	/**
	 * Whether a unit sent to where nobody can stand (off the map, into rock) goes to the nearest place one can, however
	 * far that is, and is there once it is there. Never, when left out: it goes as near as it gets where the place is
	 * within a few cells of walkable ground, and nowhere where it is not
	 *
	 * @beta
	 */
	toNearest(world: World, mover: Entity): boolean
	/**
	 * Whether a unit goes round others at its full speed, as a hero of an arena game does: it turns aside early for who
	 * will be in its way, where they are going and not where they stand, slows down for nobody who will not, and slides
	 * along who it touches. It walks through nobody: boxed in, it stops. Never, when left out: units of a crowd slow
	 * down for each other. Asked as it sets out
	 *
	 * @beta
	 */
	nimble(world: World, mover: Entity): boolean
	/**
	 * Whether a unit that fights its way along a path (`attackPath`) marches, as the minions of a lane do: it walks past
	 * each bend without stopping there, as far to the side of the path as it started, so that a wave keeps its rows and
	 * its pace. Never, when left out: it goes to each bend in turn, and gathers there
	 *
	 * @beta
	 */
	marches(world: World, mover: Entity): boolean
}

/**
 * Pings, chat and pauses (`RuleSettings.talk`)
 *
 * @beta
 */
export interface TalkSettings {
	/**
	 * Pings (see `ping`): how many a player may send `within` so many seconds, the kinds there are (a hero arena game's
	 * when left out; a game adds its own), and what each kind asks of a computer ally (indicators-plan P4): a request on
	 * its team's board (`help`, which computers answer by sending fighters; `attack`, `defend` and `rally`, put on the
	 * board for the brains that read them), or nothing. A kind not named is heard and not acted on. `kinds` may be
	 * worked out from the registry as the game plays (`(registry) => …`): from a file of the game's (`registry.file`),
	 * one the editor writes, so a kind added there is let go at once (see `pingKinds`)
	 */
	pings: {
		most: number
		within: number
		kinds: readonly string[] | ((registry: Registry) => readonly string[])
		meanings: Readonly<Record<string, 'help' | 'attack' | 'defend' | 'rally' | 'ignore'>>
	}
	/** Lines of chat: how many a player may send `within` so many seconds, and how long one may be */
	lines: { most: number; within: number; length: number }
	/** Pauses in a game on a server (see `askPause`): how many each player may ask for (none at 0), and how many seconds one lasts at most */
	pauses: { each: number; seconds: number }
}

/**
 * The engine's rules: those of a classic RTS melee game
 *
 * @beta
 */
export const defaultSettings: Readonly<RuleSettings> = Object.freeze({
	supply: {
		max: 100,
		// none besides food: a game names its own
		pools: undefined,
		of: (_world: World, unit: Entity | QueuedUnit) => supplyOf(unit.def)
	},
	production: {
		queue: 7,
		cancelRefund: 0.75,
		constructionHealth: 0.1,
		buildRate: (_world: World, _structure: Entity, builders: number) => 1 + (builders - 1) * 0.5
	},
	economy: {
		sellPrice: 0.7,
		repairCost: 0.35,
		tradeTax: 0,
		upkeep: (world: World, player: PlayerId) => upkeepOf(world, player)
	},
	// one pair of boots a hero, a unique passive once
	items: { groups: { boots: 1 }, unique: true, mayCarry: undefined },
	// a purchase is taken back within ten seconds
	shop: { undo: 10, fallen: undefined },
	combat: {
		critical: () => undefined,
		mitigation,
		damageScale,
		healingScale,
		clampStats(stats: Stats, rules: Readonly<RuleSettings>) {
			const { attackSpeedLimits } = rules.combat
			if (stats.attackSpeed > 0) stats.attackSpeed = clamp(stats.attackSpeed, attackSpeedLimits[0], attackSpeedLimits[1])
		},
		cooldown: (seconds: number) => seconds,
		slowTaken: (_stats: Readonly<Stats>, slow: number) => slow,
		healPower: () => 1,
		cleave: cleaveOf,
		attackModifiers: bySlot,
		attackSpeedLimits: [0.1, 5] as [number, number],
		corpseTime: 60,
		missChance: (world: World, attacker: Entity, target: Entity) => (shootsUphill(world, attacker, target) ? UPHILL_MISS : 0),
		splash: (_world: World, source: Entity | undefined, other: Entity, distance: number, radius: number) =>
			other === source ? 0 : distance <= radius / 2 ? 1 : 0.5,
		acquisitionRange: (_world: World, entity: Entity) => farthestAcquisition(entity.def),
		pickAttack: defaultPickAttack,
		engageLayer: defaultEngageLayer,
		engageRoom: defaultEngageRoom,
		giveUpChase: () => 1,
		queueDistance: defaultQueueDistance,
		recoveryCancels: () => false,
		helpRange: (world: World, helper: Entity) => world.settings.combat.acquisitionRange(world, helper) + 4,
		stopStands: () => false,
		straightIn: () => false,
		swingCommit: () => 0,
		swingSlack: () => SWING_SLACK
	},
	movement: {
		makesWay: (world: World, _mover: Entity, other: Entity) =>
			other.get(moving)?.status !== 'moving' && !other.get(moving)?.anchored && (other.orders.length === 0 || orderSays(world, other, 'waiting')),
		lookAhead: () => 3,
		goesAround: (_world: World, _mover: Entity, _around: readonly Entity[], longer: number, straight: number) => longer <= 1.5 + straight * 0.25,
		formation: () => 'rows',
		// slowed by the ground it stands on (a tile's or a layer of cells' `speed`), unless it flies or sails
		moveSpeed: (world: World, entity: Entity, speed: number) => speed * groundSpeedAt(world, entity),
		turnRate: 12,
		together: false,
		toNearest: () => false,
		marches: () => false,
		nimble: () => false
	},
	fog: {
		nightSight: 0.6,
		explored: undefined,
		startExplored: undefined,
		startKnown: undefined,
		mask: undefined,
		sightStops: undefined,
		sightGap: undefined
	},
	talk: {
		pings: {
			most: 4,
			within: 5,
			kinds: ['look', 'danger', 'assist', 'onMyWay'],
			meanings: { danger: 'help', assist: 'help', push: 'attack', hold: 'defend', retreat: 'rally' } as TalkSettings['pings']['meanings']
		},
		lines: { most: 5, within: 5, length: 160 },
		pauses: { each: 3, seconds: 60 }
	},
	// creeps fight up to 14 cells from their camp, let a chase go after 5 seconds without a blow, go home 6 seconds after
	// the last, come all at once; they sleep at night, and a camp cleared stays cleared, as in classic RTS games
	camps: { leash: 14, chaseTime: 5, resetAfter: 6, helpAtOnce: true, sleep: true, respawn: undefined },
	heroes: defaultHeroSettings,
	// what everyone who sees a unit is told and no more
	hud: {},
	score: undefined,
	mayCommand: (world: World, player: PlayerId, entity: Entity) => entity.owner === player || world.sides.controlOf(entity.owner).includes(player)
})

/**
 * Creeps' camps' rules (`RuleSettings.camps`)
 *
 * @beta
 */
export interface CampSettings {
	/**
	 * How far from the camp's centre its creeps fight, in cells: what goes past it is let go of, and a creep led past it
	 * turns back. 14 by default. A camp's own is `Camp.leash` (`spawnCamp`'s `leash`)
	 */
	leash: number
	/**
	 * Seconds a creep chases what has neither hit it nor been hit by it before it lets it go for the next of the camp's
	 * list (`Camp.aggro`): a kiting archer is not followed round the camp for ever. 5 by default. A camp's own is
	 * `Camp.chaseTime`
	 */
	chaseTime: number
	/**
	 * Seconds without a blow (none of the camp's creeps hitting or hit) before the camp gives up the fight and goes home:
	 * until then its creeps wait where they stand for what comes next. 6 by default. A camp's own is `Camp.resetAfter`;
	 * `resetCamp` sends one home now
	 */
	resetAfter: number
	/**
	 * Whether every creep of a camp answers a hit on one of them at once, as it lands, rather than at its next look round
	 * (every fourth tick). True by default. A camp's own is `Camp.helpAtOnce`
	 */
	helpAtOnce: boolean
	/** Whether creeps sleep at home at night, until attacked */
	sleep: boolean
	/** Seconds after a camp is cleared that it comes back, for every camp (see `Camp.respawn`). Never when left out */
	respawn?: number
}

/** What is said of a group of the rules: any of it, a group in it in part as well. A function, a list and a table whole */
export type SettingsPart<T> = T extends (...args: never[]) => unknown
	? T
	: T extends readonly unknown[]
		? T
		: T extends object
			? { [K in keyof T]?: SettingsPart<T[K]> }
			: T

/**
 * What a game says of its rules (`Rules.settings`), or a pack (`GamePack.settings`): any of them, a group in part
 * (`{ supply: { max: 200 } }`), the engine's for the rest. The score and the HUD's sharing are
 * given whole
 *
 * @beta
 */
export type RuleSettingsInit = { [K in Exclude<keyof RuleSettings, 'score' | 'hud'>]?: SettingsPart<RuleSettings[K]> } & {
	score?: ScoreSettings
	hud?: HudSharing
}

/** Whether a value is a group of the rules to be laid over in part: a plain object of named parts, not a table or a list */
const isGroup = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null && !Array.isArray(value) && Object.getPrototypeOf(value) === Object.prototype

/**
 * Lays what is said of rules over rules, group by group: a group of named parts (`supply`, `talk.pings`) part by part,
 * everything else whole. A name the rules have not got is refused: a typo would otherwise change nothing, without a word
 *
 * @internal
 */
export function laySettings<T extends object>(under: T, over: object, path = ''): T {
	const laid: Record<string, unknown> = { ...(under as Record<string, unknown>) }
	for (const [key, value] of Object.entries(over)) {
		if (value === undefined) continue
		if (!(key in under)) throw new Error(`"${path}${key}" is not a game rule`)
		const before = (under as Record<string, unknown>)[key]
		laid[key] = isGroup(before) && Object.keys(before).length && isGroup(value) ? laySettings(before, value, `${path}${key}.`) : value
	}
	return laid as T
}

/**
 * What is said of rules laid over what was said before (a pack's over the game's, a mod's over the game's), group by
 * group as `laySettings` does, neither of them whole
 *
 * @internal
 */
export function overSettings(under: RuleSettingsInit, over: RuleSettingsInit): RuleSettingsInit {
	const laid: Record<string, unknown> = { ...under }
	for (const [key, value] of Object.entries(over)) {
		if (value === undefined) continue
		const before = laid[key]
		laid[key] = isGroup(before) && isGroup(value) ? overSettings(before as RuleSettingsInit, value as RuleSettingsInit) : value
	}
	return laid as RuleSettingsInit
}

/**
 * The names of the rules what is said of them changes, group by group (`supply.max`, `talk.pings.most`): what two
 * mods are found to both change by
 *
 * @internal
 */
export function rulesSaid(said: object, path = ''): string[] {
	return Object.entries(said).flatMap(([key, value]) =>
		value === undefined ? [] : isGroup(value) && Object.keys(value).length ? rulesSaid(value, `${path}${key}.`) : [`${path}${key}`]
	)
}

/**
 * The rules of a game: what its module changes, over the engine's
 *
 * @internal
 */
export function resolveSettings(changes: RuleSettingsInit = {}): Readonly<RuleSettings> {
	return Object.freeze(laySettings(defaultSettings, changes))
}
