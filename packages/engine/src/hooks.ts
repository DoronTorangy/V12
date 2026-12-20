import type { ChatAudience } from './talk'
import type { AbilityDef, BuffDef, Cost, DamageType, EffectDef, StatChange, Stats, UnitTypeDef } from './defs'
import type { Camp } from './camps'
import type { BuffInstance, Entity, EntityId, ItemInstance, Order, PlayerId } from './entity'
import type { FormationDef } from './formation'
import type { AreaDef } from './areas'
import type { GameMap, MapCamp, MapObject, MapRegion } from './map'
import type { Rect, Vec2 } from './math'
import { engineMessage, type MessageRef } from './messages'
import type { DeathCause, DeathReason, Missile, World } from './world'

/**
 * Hooks are how game modules and mods take part in what the engine does, while it does it: make an attack
 * hit harder, keep a unit from dying, pay for a kill, refuse an order. A hook is a list of handlers that run
 * in order, each getting the same event object; handlers before damage or death can change it or call it off.
 *
 * Events (`World.events`) are different: they tell whoever watches (a player's session, a test) what has
 * happened, once the tick is over, and cannot change anything. Code that is part of the rules uses hooks.
 */

/**
 * Damage about to be dealt, before armor and shields. Change `amount` or `type`, or `cancel()`
 *
 * @beta
 */
export interface BeforeDamage {
	/** The entity about to take the damage */
	readonly target: Entity
	/** The entity that deals it, left out when nothing does (the rules, a trap) */
	readonly source?: Entity
	/** The damage in hit points before armor and shields; a handler may change it */
	amount: number
	/** The damage type, which armor and resistance read; a handler may change it */
	type: DamageType
	/** A basic attack, not an ability */
	readonly attack: boolean
	/** Whether the blow is a critical hit */
	readonly crit: boolean
	/** The ability that deals it, by id. Left out for a basic attack */
	readonly ability?: string
	/** Words of the game's own about it, see `DamageOptions.tags` */
	readonly tags?: readonly string[]
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Damage that was dealt. The target may have died of it
 *
 * @beta
 */
export interface AfterDamage {
	/** The entity that took the damage */
	readonly target: Entity
	/** The entity that dealt it, left out when nothing did */
	readonly source?: Entity
	/** What came off its health, after armor and shields */
	readonly dealt: number
	/** The part of that it had health for: overkill left out */
	readonly taken: number
	/** The damage type it was dealt as */
	readonly type: DamageType
	/** Whether it was a basic attack, not an ability */
	readonly attack: boolean
	/** Whether the blow was a critical hit */
	readonly crit: boolean
	/** The ability that dealt it, by id; left out for a basic attack */
	readonly ability?: string
	/** Words of the game's own about it (`DamageOptions.tags`) */
	readonly tags?: readonly string[]
}

/**
 * Health about to be given back. Change `amount`, or `cancel()`
 *
 * @beta
 */
export interface BeforeHeal {
	/** The entity about to be healed */
	readonly target: Entity
	/** The entity that heals it, left out when nothing does */
	readonly source?: Entity
	/** How much health is given; a handler may change it */
	amount: number
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Something is about to die. `cancel()` keeps it alive: it is then up to the handler what health it has
 *
 * @beta
 */
export interface BeforeDeath {
	/** The entity about to die */
	readonly entity: Entity
	/** The entity that killed it, left out when nothing did */
	readonly killer?: Entity
	/** An attack of the killer did it */
	readonly attack: boolean
	/** It ran out of health, rather than being removed by the rules (felled, expired, cancelled) */
	readonly fromDamage: boolean
	/** The blow that did it, when it ran out of health */
	readonly cause?: DeathCause
	/** Why it dies (`DeathReason`): `damage`, or what the rules said (`cancelled`, `expired`, a game's own word) */
	readonly reason: DeathReason
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Something dies. In `death` it still stands where it was; in `afterDeath` it is gone from the world
 *
 * @beta
 */
export interface Death {
	/** The entity that died */
	readonly entity: Entity
	/** The entity that killed it, left out when nothing did */
	readonly killer?: Entity
	/** Whether an attack of the killer did it */
	readonly attack: boolean
	/** The blow that did it, when it ran out of health: its damage type, the ability, how much too much */
	readonly cause?: DeathCause
	/** Why it dies (`DeathReason`): `damage`, or what the rules said (`cancelled`, `expired`, a game's own word) */
	readonly reason: DeathReason
	/**
	 * What the rules make of the death, for the screen (`'exploded'`, `'burned'`): what the blow says (`AttackDef.how`,
	 * `AbilityDef.how`) to start with, changed in the `death` hook as the game likes. The view gets it with the death
	 * (`SessionEvent` `death`) to show it its way (`UnitLook.death`). Nothing when left out
	 */
	how?: string
	/**
	 * The buffs it carried as it fell, in `afterDeath` (where they are taken off it already): an `onKill`'s effects ask
	 * them of the one killed (B44). Left out when it carried none
	 */
	readonly carried?: readonly BuffInstance[]
}

/**
 * An order about to be given to a unit. Set `rejected` to refuse it. A cast that goes off at once, in the middle of
 * what the unit is doing (a potion drunk on the way, a leap), is asked here too, as the cast order it stands for
 *
 * @beta
 */
export interface BeforeOrder {
	/** The entity the order is for */
	readonly entity: Entity
	/** The order about to be given */
	readonly order: Order
	/** Added to the end of what it does, rather than in place of it */
	readonly queued: boolean
	/** Whether a handler refuses the order; it is then not given */
	rejected: boolean
}

/**
 * How much a unit wants to attack something, as it looks for a target by itself. Higher is picked first:
 * raise or lower `score`, or make it `-Infinity` to pass the target over. Towers of a tower defense go for
 * the creep furthest along its way like this; a taunt makes everyone go for one unit.
 *
 * Runs for every candidate of every search, which is often: the same object is handed out again and again,
 * so keep nothing of it.
 *
 * @beta
 */
export interface TargetScore {
	/** The unit looking for a target */
	attacker: Entity
	/** The candidate it is scoring */
	target: Entity
	/** Edge to edge */
	distance: number
	/** Attackers like this one (its layer, its reach) the target has already, and how many it has room for (`RuleSettings.combat.engageRoom`) */
	engaged: number
	/** How many attackers like it the target has already (`RuleSettings.combat.engageRoom`) */
	room: number
	/** What the engine makes of it: things that fight back first, then the closest, and a full one only when nothing else is near */
	score: number
}

/**
 * Where an attacker goes to fight a target from: its spot around it (see `engagement.ts`), or the target itself, in
 * `point`, to change. A flank for cavalry, behind for assassins. Asked every time the target moves a little: keep it cheap
 */
export interface Approach {
	readonly attacker: Entity
	readonly target: Entity
	point: Vec2
}

/**
 * An ally standing in a unit's way is asked to step aside, to `point` (see `RuleSettings.movement.makesWay`, `lookAhead`): change
 * where it goes, or make it null to leave it standing. `mover` is on its way, heading the way of `direction`
 *
 * @beta
 */
export interface MakeWay {
	/** The unit that is on its way */
	readonly mover: Entity
	/** The ally standing in its way, asked to step aside */
	readonly other: Entity
	/** Where the mover is heading, a unit long */
	readonly direction: Vec2
	/** Where the other unit goes; change it, or null to leave it standing */
	point: Vec2 | null
}

/**
 * A unit is about to go round units standing in its way (`around`), by `point`, which is `longer` ground units more
 * than the `straight` way to the next corner of its path (see `RuleSettings.movement.goesAround`): change the point, or make it
 * null to have it go straight through, asking them aside. Asked as it comes up to them: keep it cheap
 *
 * @beta
 */
export interface Detour {
	/** The unit about to go round the others */
	readonly entity: Entity
	/** The units standing in its way */
	readonly around: readonly Entity[]
	/** The distance of the straight way to the next corner of its path, in ground units */
	readonly straight: number
	/** How many ground units longer the way by `point` is than the straight way */
	readonly longer: number
	/** The point it goes by round the others; change it, or null to go straight through */
	point: Vec2 | null
}

/**
 * Units ordered to a point together have their places in a formation worked out (`FormationDef`, `formationPoints`):
 * change any in `points`, by the unit's id, or add or remove some. `units` are those that walk, or those that fly:
 * each is laid out apart
 *
 * @beta
 */
export interface Formation {
	/** The units ordered, those that walk or those that fly, each laid out apart */
	readonly units: readonly Entity[]
	/** The point they are ordered to */
	readonly target: Vec2
	/** The formation the units are laid out in */
	readonly formation: FormationDef
	/** Where each unit goes, by entity id; a handler may change, add or remove places */
	readonly points: Map<EntityId, Vec2>
}

/**
 * Whether a structure may be placed. `cancel(reason)` refuses it, with what the player is told
 *
 * @beta
 */
export interface CanPlace {
	/** The unit type of the structure to be placed */
	readonly def: UnitTypeDef
	/** The ground it would cover */
	readonly site: Rect
	/** Who would build it. Left out when the engine asks for itself */
	readonly player?: PlayerId
	/** Whether a handler has refused the placing; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told of why it was refused */
	reason?: MessageRef
}

/**
 * An ability about to go off, before it is paid for. Change what it costs, or call it off with a `reason`.
 * Whether the caster has the mana was already checked against the ability's own cost before it wound up:
 * a lower cost here does not let it cast with less than that
 *
 * @beta
 */
export interface BeforeCast {
	/** The unit that casts */
	readonly caster: Entity
	/** The ability being cast */
	readonly ability: AbilityDef
	/** The level of the ability it is cast at */
	readonly level: number
	/** The unit it is cast on, left out for a point or no target */
	readonly target?: Entity
	/** The point it is cast at (the target's place for a unit target) */
	readonly point: Vec2
	/** What it is cast from, for an item's ability */
	readonly item?: ItemInstance
	/** The mana it costs; a handler may change it */
	manaCost: number
	/** Seconds until it can be used again */
	cooldown: number
	/** Whether a handler has called the cast off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told of why it was called off */
	reason?: MessageRef
}

/**
 * An ability that went off
 *
 * @beta
 */
export interface AfterCast {
	/** The unit that cast */
	readonly caster: Entity
	/** The ability that went off */
	readonly ability: AbilityDef
	/** The level it was cast at */
	readonly level: number
	/** The unit it was cast on, left out for a point or no target */
	readonly target?: Entity
	/** The point it was cast at */
	readonly point: Vec2
	/** The item it was cast from, for an item's ability */
	readonly item?: ItemInstance
	/** It went off charged, and spent the charge */
	readonly charged: boolean
}

/**
 * A buff about to be put on, or put on again. Change how long it lasts or how strong it is, or call it off (immunity)
 *
 * @beta
 */
export interface BeforeBuff {
	/** The unit about to get the buff */
	readonly target: Entity
	/** The buff to be put on */
	readonly buff: BuffDef
	/** The unit that puts it on, left out when nothing does */
	readonly source?: Entity
	/** The level the buff is put on at; a handler may change it */
	level: number
	/** Seconds, after tenacity. Infinity for one that stays */
	duration: number
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * A buff that came off: it ran out (`expired`), or was taken off. Not called for the buffs of something that dies
 *
 * @beta
 */
export interface BuffEnd {
	/** The entity the buff was on */
	readonly entity: Entity
	/** The buff instance that ended, with its level and source */
	readonly buff: BuffInstance
	/** Whether the buff ran out its duration; false when it was taken off */
	readonly expired: boolean
}

/**
 * One of the five things that are made: a unit trained, an upgrade researched, a building morphed, a hero revived, a structure put down
 *
 * @beta
 */
export type ProductionKind = 'unit' | 'upgrade' | 'morph' | 'revive' | 'structure'

/**
 * Something about to be made: a unit trained, an upgrade researched, a building upgraded, a hero brought back,
 * a structure put down by a worker. Change what it costs and how long it takes, or call it off with a `reason`
 *
 * @beta
 */
export interface BeforeProduce {
	/** The player the production is for */
	readonly player: PlayerId
	/** The building it is made in, or the worker putting down a structure */
	readonly producer: Entity
	/** What is being made: `unit`, `upgrade`, `morph`, `revive` or `structure` */
	readonly kind: ProductionKind
	/** Unit type, upgrade, the type a building becomes, the id of a hero, or a structure type */
	readonly id: string
	/** What it costs the player; a handler may change it */
	cost: Cost
	/** Seconds it takes */
	time: number
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told of why it was called off */
	reason?: MessageRef
}

/** Every hook, and what its handlers get */
/**
 * A unit with nothing to do, this tick: no orders. Set `handled` and do what it does instead of what idle units do
 * (fight back, go for enemies that come close, which is only for those that fight): a healer that goes to the
 * wounded, a worker that goes back to work. Asked often: keep it cheap
 *
 * @beta
 */
export interface Idle {
	/** The unit with nothing to do */
	readonly entity: Entity
	/** Seconds the tick lasts */
	readonly dt: number
	/** Whether it fights by itself: it has an attack and is not told to stand down. The engine only does that */
	readonly fights: boolean
	/** Whether a handler took over the idle unit; set it to stop the engine's own idle behaviour */
	handled: boolean
}

/**
 * Whether an attacker may attack a target: what the engine makes of it (its attack's targets, whether they are
 * enemies) is in `cancelled`, to change. A buff that lets a unit hit what flies; a truce. Asked very often, the same
 * object handed out again and again: keep nothing of it
 */
export interface CanAttack {
	attacker: Entity
	target: Entity
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/**
	 * Whether a player told the attacker to attack this one (an attack order): what a game lets of its own side, as a
	 * deny (`denying`). Never when a unit picks a target by itself or fights back, so nothing turns on its own side
	 * unless told: a unit looking for a target by itself is not asked about its own side's at all (they are passed over
	 * before the hook, as most of what stands around a unit in a crowd is its own)
	 */
	ordered: boolean
}

/**
 * An attack going off, as the engine has it: change what it does, or call it off. `target` is left out for an attack
 * at the ground. `splash` is the radius of an attack that hits an area; `projectileSpeed` 0 is a blow, more a shot
 * (`look` what the shot looks like, for the screen). Damage, the critical strike and the miss are already rolled
 */
export interface BeforeAttack {
	readonly attacker: Entity
	readonly target?: Entity
	readonly point: Vec2
	/** Which of the attacker's attacks goes off, by place (`UnitTypeDef.attacks`) */
	readonly weapon: number
	damage: number
	type: DamageType
	crit: boolean
	miss: boolean
	splash?: number
	projectileSpeed: number
	look?: string
	/** Words of the game's own about it, which the damage carries, see `DamageOptions.tags` */
	tags?: string[]
	/** How what it kills dies, for the screen (`AttackDef.how`, worked out for this blow): changed as the game likes */
	how?: string
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * The stats of an entity being added up, once what the engine knows of (its type, levels, research, items, buffs) is
 * in: `add` more, as a stat change (`{ stats: { armor: 2 } }`, `{ percent: { moveSpeed: 0.1 } }`). Asked only when
 * something they come from changed: call `invalidateStats` when what a handler reads changes
 */
export interface StatsHook {
	readonly entity: Entity
	/** What its type starts with */
	readonly base: Readonly<Stats>
	add(change: StatChange, times?: number): void
}

/**
 * Whether an ability can be used now: what the engine makes of it (level, cooldown, mana, silence) is `cancelled` with its
 * `reason`: `cancelled = false` clears it ("free while Clearcasting"), `cancel(reason)` sets it ("not while carrying the flag"). The cost itself is `beforeCast`'s: one
 * that is let through for free sets its `manaCost` to 0 there too. The player's screen is told what this decided for
 * the abilities of their own units
 */
export interface CanCast {
	readonly caster: Entity
	readonly ability: AbilityDef
	readonly level: number
	/** What it is used from, for an item's ability */
	readonly item?: ItemInstance
	reason?: MessageRef
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Whether an ability may be used on a target: what the engine makes of it (the ability's `targets`) is `cancelled`, with its `reason`: `cancelled = false` to
 * clear ("can target allied buildings below half health") or to set. The screen only knows the declared targets: what
 * this changes, the simulation says when the order comes
 */
export interface CanTarget {
	readonly caster: Entity
	readonly ability: AbilityDef
	readonly target: Entity
	reason?: MessageRef
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * An effect of an ability about to reach one target (`beforeEffect`): who it is from, the effect, whom it reaches, where
 * it went off from. Cancelled, it does not reach that one, and only that one: the rest of an area are reached, a missile
 * passes it by (it is in its `hit`, so it is not asked again). Asked wherever any effect reaches any target: who an
 * effect applies to (`effectTargets`, so a `damage`, `heal`, `buff`, `knockback`, `pull`, `dispel`, a game's own that
 * asks), a missile's hit (with `missile`: a shield that eats it takes it out with `removeMissile`), what a game's own
 * effect asks (`mayReach`). Not for an aura's buff, which is kept up rather than landed. Asked only where a handler
 * is there: a game without one pays nothing
 *
 * @beta
 */
export interface BeforeEffect {
	/** Whose the effect is */
	readonly caster: Entity
	/** The ability the effect belongs to */
	readonly ability: AbilityDef
	/** The level it was cast at */
	readonly level: number
	/** The effect, as it runs (a chain lowered: `lowerChain`) */
	readonly effect: EffectDef
	/** Whom it is about to reach */
	readonly target: Entity
	/** What it went off from, when not the caster (`EffectContext.origin`) */
	readonly origin?: Entity | Vec2
	/** Where it landed */
	readonly point: Vec2
	/** The missile that reached the target, for a missile's hit */
	readonly missile?: Missile
	/** Whether a handler has called it off for this target; set by `cancel()` */
	cancelled: boolean
	/** It does not reach this target */
	cancel(): void
}

/**
 * An effect of an ability has reached one target (`effectLanded`), after its handler ran: what a game does with each
 * one an ability reached (a passive's stack for each hit, an execute below a threshold). For every target the
 * handler's `effectTargets` gave; asked only where a handler is there
 *
 * @beta
 */
export interface EffectLanded {
	/** The unit that cast the ability the effect is from */
	readonly caster: Entity
	/** The ability the effect is from */
	readonly ability: AbilityDef
	/** The level the ability was cast at */
	readonly level: number
	/** The effect that reached the target, as it runs */
	readonly effect: EffectDef
	/** Whom it reached: dead now, maybe, of it */
	readonly target: Entity
	/** What it went off from, when not the caster: an entity or a point */
	readonly origin?: Entity | Vec2
	/** Where the effect landed */
	readonly point: Vec2
}

/**
 * Whether a team sees an entity of someone else's: what the fog and invisibility make of it in `visible`, to change.
 * Units in brush seen only from up close; a watchtower. Asked very often: keep it cheap
 */
export interface Visible {
	readonly entity: Entity
	readonly team: number
	visible: boolean
}

/**
 * Whether a player may make something, as far as what it requires goes: a unit, a level of research (`level`), what a
 * building upgrades to, a structure. What the engine makes of it (the finished buildings it requires: `missing`) is in
 * `cancelled` with its `reason`, to clear (`cancelled = false`) or set (`cancel(reason)`): "needs Blacksmith upgrade 2", "needs a level 5 hero", "locked until the objective". The
 * player's screen is told what this decided, for what they could make
 */
export interface Requirement {
	readonly player: PlayerId
	readonly kind: 'unit' | 'upgrade'
	readonly id: string
	/** The level being researched, for an upgrade */
	readonly level?: number
	/** Required building types the player does not have */
	readonly missing: readonly string[]
	reason?: MessageRef
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Whether a player may make a unit type or research an upgrade at all, before what it requires (see `isAvailable`):
 * by default (`available`), what is of no race or of theirs (`race`). Set it otherwise for a game's own way: what a
 * mode takes away, a roster that grows as a campaign goes, a unit only one player may have. What is not available is
 * not on the player's buttons, and an order for it is refused; their screen is told where this decided otherwise
 *
 * @beta
 */
export interface Available {
	/** The player who would make it */
	readonly player: PlayerId
	/** Whether it is for a `unit` type or an `upgrade` */
	readonly kind: 'unit' | 'upgrade'
	/** The unit type or upgrade being asked about */
	readonly id: string
	/** The race the player plays, if the game has races */
	readonly race: string | undefined
	/** Whether the player may make it at all; the engine sets it from the race, a handler may change it */
	available: boolean
}

/**
 * A player about to ping the map or say a line (see `ping`, `chat`): change the words (`text`) or who hears them (`to`),
 * or call it off: a muted player, a word filter, no talking in a cinematic. On the rules' side, for every screen alike
 */
export interface BeforeTalk {
	readonly player: PlayerId
	readonly kind: 'ping' | 'chat'
	/** A line's words */
	text?: string
	/** Who a line or a ping is for */
	to?: ChatAudience
	/** Where a ping is, and of what kind */
	readonly point?: Vec2
	readonly pingKind?: string
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/**
 * Resources about to be given to an ally (see `give`): change how much arrives (`received`), or call it off with a
 * `reason`: no trading in the first minutes, a cap on what goes to one player
 */
export interface BeforeTrade {
	readonly from: PlayerId
	readonly to: PlayerId
	readonly resource: string
	readonly sent: number
	received: number
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	reason?: MessageRef
}

/**
 * A player is about to give up (see `surrender`): call it off with a `reason`, as a game that does not let them before a time
 *
 * @beta
 */
export interface BeforeSurrender {
	/** The player about to give up */
	readonly player: PlayerId
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told of why they cannot give up */
	reason?: MessageRef
}

/**
 * A player asks for a pause (see `askPause`): how many they have left before this one (`left`), and how long it lasts
 * at most (`seconds`, which can be changed); call it off with a `reason`
 *
 * @beta
 */
export interface BeforePause {
	/** The player asking for the pause */
	readonly player: PlayerId
	/** How many pauses the player has left before this one */
	readonly left: number
	/** How long the pause lasts at most, in seconds; a handler may change it */
	seconds: number
	/** Whether a handler has called it off; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told of why the pause was refused */
	reason?: MessageRef
}

/**
 * A player's cap of a pool of supply, once what their buildings provide is added up (see the supply system): change
 * `cap` (a starting amount, an upgrade, a rule of the game's own). The game's most (`RuleSettings.supply.max`, a pool's
 * `max`) still holds after
 *
 * @beta
 */
export interface SupplyCap {
	/** The player whose supply cap it is */
	readonly player: PlayerId
	/** `supply` for the one there always is, or the name of one of the game's own (`RuleSettings.supply.pools`) */
	readonly pool: string
	/** The cap of the pool in supply points, once buildings are added up; a handler may change it */
	cap: number
}

/**
 * Whether a worker may gather from a resource: by default, a resource of a kind it gathers (`harvester.ids`). Refuse
 * it for a game's own rule: a mine only its owner's cursed mine stands on, a tree of a sacred grove. Asked when it is
 * told to, and of every resource it would go on to by itself
 *
 * @beta
 */
export interface CanHarvest {
	/** The worker that would gather */
	readonly worker: Entity
	/** The resource entity it would gather from */
	readonly source: Entity
	/** Whether a handler has refused it; set by `cancel()` */
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	/** What the player is told when it is refused */
	reason?: MessageRef
}

/** Resources a worker hands in: change `amount` (more from mines near the keep), or call it off */
export interface BeforeDeposit {
	readonly worker: Entity
	readonly player: PlayerId
	readonly kind: string
	amount: number
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/** An item about to be bought at a shop: change what it costs, or call it off with a `reason` */
export interface BeforeBuy {
	readonly buyer: Entity
	readonly shop: Entity
	readonly item: string
	cost: Cost
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	reason?: MessageRef
}

/** An item about to be picked up off the ground (`ground` its id there): call it off with a `reason` */
export interface BeforePickUp {
	readonly entity: Entity
	readonly item: string
	readonly ground: number
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	reason?: MessageRef
}

/** An item about to be put down: call it off with a `reason` (a cursed blade) */
export interface BeforeDrop {
	readonly entity: Entity
	readonly item: ItemInstance
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
	reason?: MessageRef
}

/** Experience about to go to a hero: change `amount` (the killer gets more), or make it 0. `from` is what was killed, when that is where it comes from */
export interface BeforeXp {
	readonly hero: Entity
	readonly from?: Entity
	amount: number
}

/** Whether a hero may put a point into an ability: what the engine makes of it in `cancelled`, to change. The screen hears of it with what the hero can learn */
export interface CanLearn {
	readonly hero: Entity
	readonly ability: string
	cancelled: boolean
	/** Stops it. The reason is what the player is told, where this hook tells them (`reason`) */
	cancel(reason?: MessageRef): void
}

/** Something was made: a unit trained (`unit`), research done (`level`), a building upgraded, a hero brought back */
export interface Produced {
	readonly producer: Entity
	readonly kind: ProductionKind
	readonly id: string
	readonly unit?: Entity
	readonly level?: number
}

/**
 * Something that has just become another type where it stands (`morph`): a building upgraded, a unit transformed. Its
 * new type's parts are set (stats, abilities, slots, and every `Component.onSpawn` of a part it did not have yet): what
 * a pack gives it of its own for the type it is now, as the heroes pack makes a hero of what became a hero's type and
 * stocks what became a shop. Run before the `entityMorphed` event
 *
 * @beta
 */
export interface Morphed {
	/** What changed type, as it is now */
	readonly entity: Entity
	/** The type it was */
	readonly from: string
}

/**
 * What was placed on a map, and the entity it has become
 *
 * @beta
 */
export interface FromMapObject {
	/** The entity that was placed on the map and has become this entity */
	readonly entity: Entity
	/** As the map has it: where, whose, its name */
	readonly object: Readonly<MapObject>
	/** The game's own fields for it (see `defineMapField`), with what was not set at its default */
	readonly data: Readonly<Record<string, unknown>>
}

/**
 * A camp that was placed on a map, and the camp it has become
 *
 * @beta
 */
export interface FromMapCamp {
	/** The camp in the world that the map's camp has become */
	readonly camp: Camp
	/** The camp as the map has it: where, its units */
	readonly from: Readonly<MapCamp>
	/** The game's own fields for camps, see `FromMapObject.data` */
	readonly data: Readonly<Record<string, unknown>>
}

/**
 * Something that has died, before it leaves the world: whether it stays (`stays`), out of the world, in the world's
 * entities, to be brought back. No when nothing says so; the heroes pack says yes for a hero (`heroesPack`), and a
 * handler after it (a higher `priority`) can say no for a game where heroes fall for good
 *
 * @beta
 */
export interface FallenHero {
	/** What died */
	readonly entity: Entity
	/** What killed it, when something did */
	readonly killer?: Entity
	/** Whether it stays, out of the world, to be brought back: no, unless a handler says yes */
	stays: boolean
}

/**
 * A region of a map, and the area it has become
 *
 * @beta
 */
export interface FromMapRegion {
	/** The area of the world that the map's region has become */
	readonly area: AreaDef
	/** The region as the map has it: its name and shape */
	readonly region: Readonly<MapRegion>
	/** The game's own fields for regions, see `FromMapObject.data` */
	readonly data: Readonly<Record<string, unknown>>
}

/**
 * A world made from a map, everything the map places in it there and every race's start done: what a pack or the game
 * starts of its own from the map's data, as the map objectives pack gives the objectives a map gives at the start
 * (`mapObjectives`). Not for a world loaded from a save, which has them already
 *
 * @beta
 */
export interface FromMap {
	/** The map it was made from */
	readonly map: Readonly<GameMap>
}

/**
 * The map of hooks the engine runs, by name, to the event each one hands its handlers
 *
 * @beta
 */
export interface HookEvents {
	/** Its handlers get a `BeforeDamage`: damage about to be dealt, before armor and shields. Change `amount` or `type`, or `cancel()` */
	beforeDamage: BeforeDamage
	/** Its handlers get a `AfterDamage`: damage that was dealt. The target may have died of it */
	afterDamage: AfterDamage
	/** Its handlers get a `BeforeHeal`: health about to be given back. Change `amount`, or `cancel()` */
	beforeHeal: BeforeHeal
	/** Its handlers get a `BeforeDeath`: something is about to die. `cancel()` keeps it alive: it is then up to the handler what health it has */
	beforeDeath: BeforeDeath
	/** Its handlers get a `Death`: something dies. In `death` it still stands where it was; in `afterDeath` it is gone from the world */
	death: Death
	/** Its handlers get a `Death`: something dies. In `death` it still stands where it was; in `afterDeath` it is gone from the world */
	afterDeath: Death
	/** Whether what died stays in the world's entities, out of the world, to be brought back (`FallenHero`). @beta */
	fallenHero: FallenHero
	/**
	 * Something just made, its type's parts set (abilities, an inventory, an attack), not in the world yet: what a pack
	 * gives it of its own, as the heroes pack makes a hero of a hero's type (`makeHero`) and stocks a shop. @beta
	 */
	made: Entity
	/** Something became another type where it stands (`morph`): what a pack gives it of its own for the new type (`Morphed`). @beta */
	morphed: Morphed
	/** Something came into the world, and is in it now */
	spawn: Entity
	/** Something left the world for good, at the end of the tick it died in */
	remove: Entity
	/** Its handlers get a `BeforeOrder`: an order about to be given to a unit. Set `rejected` to refuse it */
	beforeOrder: BeforeOrder
	/** Its handlers get a `TargetScore`: how much a unit wants to attack something, as it looks for a target by itself. Higher is picked first: raise or lower `score`, or make it `-Infinity` to pass the target over. Towers... */
	targetScore: TargetScore
	/** Its handlers get a `Approach`: where an attacker goes to fight a target from: its spot around it (see `engagement.ts`), or the target itself, in `point`, to change. A flank for cavalry, behind for assassins. Asked... */
	approach: Approach
	/** Its handlers get a `MakeWay`: an ally standing in a unit's way is asked to step aside, to `point` (see `RuleSettings.movement.makesWay`, `lookAhead`): change where it goes, or make it null to leave it standing.... */
	makeWay: MakeWay
	/** Its handlers get a `Detour`: a unit is about to go round units standing in its way (`around`), by `point`, which is `longer` ground units more than the `straight` way to the next corner of its path (see `RuleSettings.movement.goesAround`):... */
	detour: Detour
	/** Its handlers get a `Formation`: units ordered to a point together have their places in a formation worked out (`FormationDef`, `formationPoints`): change any in `points`, by the unit's id, or add or remove some. `units`... */
	formation: Formation
	/** Its handlers get a `CanPlace`: whether a structure may be placed. `cancel(reason)` refuses it, with what the player is told */
	canPlace: CanPlace
	/** Its handlers get a `BeforeCast`: an ability about to go off, before it is paid for. Change what it costs, or call it off with a `reason`. Whether the caster has the mana was already checked against the ability's own... */
	beforeCast: BeforeCast
	/** Its handlers get a `AfterCast`: an ability that went off */
	afterCast: AfterCast
	/** Its handlers get a `BeforeBuff`: a buff about to be put on, or put on again. Change how long it lasts or how strong it is, or call it off (immunity) */
	beforeBuff: BeforeBuff
	/** Its handlers get a `BuffEnd`: a buff that came off: it ran out (`expired`), or was taken off. Not called for the buffs of something that dies */
	buffEnd: BuffEnd
	/** Its handlers get a `BeforeProduce`: something about to be made: a unit trained, an upgrade researched, a building upgraded, a hero brought back, a structure put down by a worker. Change what it costs and how long it takes,... */
	beforeProduce: BeforeProduce
	/** Its handlers get a `Idle`: a unit with nothing to do, this tick: no orders. Set `handled` and do what it does instead of what idle units do (fight back, go for enemies that come close, which is only for those... */
	idle: Idle
	/** Its handlers get a `CanAttack`: whether an attacker may attack a target: what the engine makes of it (its attack's targets, whether they are enemies) is in `cancelled`, to change. A buff that lets a unit hit what... */
	canAttack: CanAttack
	/** Its handlers get a `BeforeAttack`: an attack going off, as the engine has it: change what it does, or call it off. `target` is left out for an attack at the ground. `splash` is the radius of an attack that hits an area;... */
	beforeAttack: BeforeAttack
	/** Its handlers get a `StatsHook`: the stats of an entity being added up, once what the engine knows of (its type, levels, research, items, buffs) is in: `add` more, as a stat change (`{ stats: { armor: 2 } }`, `{ percent:... */
	stats: StatsHook
	/** Its handlers get a `CanCast`: whether an ability can be used now: what the engine makes of it (level, cooldown, mana, silence) is `cancelled` with its `reason`: `cancelled = false` clears it ("free while Clearcasting"),... */
	canCast: CanCast
	/** Its handlers get a `CanTarget`: whether an ability may be used on a target: what the engine makes of it (the ability's `targets`) is `cancelled`, with its `reason`: `cancelled = false` to clear ("can target allied... */
	canTarget: CanTarget
	/** An effect about to reach one target: cancel it for that one (`BeforeEffect`). @beta */
	beforeEffect: BeforeEffect
	/** An effect reached one target, its handler done (`EffectLanded`). @beta */
	effectLanded: EffectLanded
	/** Its handlers get a `Visible`: whether a team sees an entity of someone else's: what the fog and invisibility make of it in `visible`, to change. Units in brush seen only from up close; a watchtower. Asked very often: keep it cheap */
	visible: Visible
	/** Its handlers get a `Requirement`: whether a player may make something, as far as what it requires goes: a unit, a level of research (`level`), what a building upgrades to, a structure. What the engine makes of it (the... */
	requirement: Requirement
	/** Its handlers get a `Available`: whether a player may make a unit type or research an upgrade at all, before what it requires (see `isAvailable`): by default (`available`), what is of no race or of theirs (`race`).... */
	available: Available
	/** Its handlers get a `BeforeDeposit`: resources a worker hands in: change `amount` (more from mines near the keep), or call it off */
	beforeDeposit: BeforeDeposit
	/** Its handlers get a `CanHarvest`: whether a worker may gather from a resource: by default, a resource of a kind it gathers (`harvester.ids`). Refuse it for a game's own rule: a mine only its owner's cursed mine stands... */
	canHarvest: CanHarvest
	/** Its handlers get a `BeforeTalk`: a player about to ping the map or say a line (see `ping`, `chat`): change the words (`text`) or who hears them (`to`), or call it off: a muted player, a word filter, no talking in a... */
	beforeTalk: BeforeTalk
	/** Its handlers get a `BeforeTrade`: resources about to be given to an ally (see `give`): change how much arrives (`received`), or call it off with a `reason`: no trading in the first minutes, a cap on what goes to one player */
	beforeTrade: BeforeTrade
	/** Its handlers get a `BeforeSurrender`: a player is about to give up (see `surrender`): call it off with a `reason`, as a game that does not let them before a time */
	beforeSurrender: BeforeSurrender
	/** Its handlers get a `SupplyCap`: a player's cap of a pool of supply, once what their buildings provide is added up (see the supply system): change `cap` (a starting amount, an upgrade, a rule of the game's own). The... */
	supplyCap: SupplyCap
	/** Its handlers get a `BeforePause`: a player asks for a pause (see `askPause`): how many they have left before this one (`left`), and how long it lasts at most (`seconds`, which can be changed); call it off with a `reason` */
	beforePause: BeforePause
	/** Its handlers get a `BeforeBuy`: an item about to be bought at a shop: change what it costs, or call it off with a `reason` */
	beforeBuy: BeforeBuy
	/** Its handlers get a `BeforePickUp`: an item about to be picked up off the ground (`ground` its id there): call it off with a `reason` */
	beforePickUp: BeforePickUp
	/** Its handlers get a `BeforeDrop`: an item about to be put down: call it off with a `reason` (a cursed blade) */
	beforeDrop: BeforeDrop
	/** Its handlers get a `BeforeXp`: experience about to go to a hero: change `amount` (the killer gets more), or make it 0. `from` is what was killed, when that is where it comes from */
	beforeXp: BeforeXp
	/** Its handlers get a `CanLearn`: whether a hero may put a point into an ability: what the engine makes of it in `cancelled`, to change. The screen hears of it with what the hero can learn */
	canLearn: CanLearn
	/** Its handlers get a `Produced`: something was made: a unit trained (`unit`), research done (`level`), a building upgraded, a hero brought back */
	produced: Produced
	/** Something placed on a map has become an entity, as the world is made from the map: what the game does with its own fields */
	mapObject: FromMapObject
	/** A camp placed on a map is in the world, see `mapObject` */
	mapCamp: FromMapCamp
	/** A region of a map is an area of the world, see `mapObject` */
	mapRegion: FromMapRegion
	/** The world made from a map is all there, about to start (`FromMap`): what a pack starts from the map's own data. @beta */
	mapStart: FromMap
}

/**
 * The name of one of the engine's hooks, a key of `HookEvents`
 *
 * @beta
 */
export type HookName = keyof HookEvents

/**
 * The function a handler for the hook `K` is, taking the world and the hook's event
 *
 * @beta
 */
export type HookHandler<K extends HookName> = (world: World, event: HookEvents[K]) => void

/**
 * A hook of a game's own, made with `defineHookType`: a moment of its rules others can take part in, the way the
 * engine's hooks are for its own
 *
 * @beta
 */
export interface HookKey<T> {
	/** The hook's id, shared by every game, which `Hooks` lists it by */
	readonly id: string
	/** Only there for the type of the event */
	readonly event?: T
}

/**
 * A hook of a game's own: `const lifeLost = defineHookType<{ invader: Entity; lives: number } & Cancellable>({ id: 'td.lifeLost' })`.
 * The game runs it where the moment is (`world.hooks.run(lifeLost, { ... })`) and reads back what the handlers made
 * of the event; handlers are written with `defineHook({ hook: lifeLost, ... })`, by the game or by a mod on it.
 * Ids are shared by every game: give them a prefix of the game's
 *
 * @beta
 */
export function defineHookType<T>(def: { id: string }): HookKey<T> {
	return { id: def.id }
}

/**
 * A hook: one of the engine's by name, or a game's own
 *
 * @beta
 */
export type AnyHook = HookName | HookKey<any>

/**
 * What a hook that may be stopped carries: `cancel(reason?)` stops it, `cancelled` says whether it was, and `reason` is
 * what the player is told, for the hooks that tell them (`canPlace`, `canHarvest`, `canCast`, `canTarget`,
 * `requirement`). The engine's own refusal comes in as `cancelled` already true, with its `reason`: `cancelled = false`
 * lets it through
 *
 * @beta
 */
export interface Cancellable {
	/** Whether a handler has stopped the event; `cancel()` sets it */
	cancelled: boolean
	/** What the player is told of why it was stopped, for the hooks that tell them */
	reason?: MessageRef
	/** Stops the event, with the `reason` the player is told when given */
	cancel(reason?: MessageRef): void
}

/** An event of a hook that may be stopped, as whoever runs the hook puts it together: `cancel` is given as it runs (`Hooks.run`) @beta */
export type Uncancelled<T> = T extends Cancellable ? Omit<T, 'cancel'> & { cancel?: Cancellable['cancel'] } : T

/** What `cancellable` gives an event: one function and one description for all, so that a hook run makes neither */
const CANCEL: PropertyDescriptor = {
	value(this: Cancellable, reason?: MessageRef) {
		this.cancelled = true
		if (reason !== undefined) this.reason = reason
	},
	enumerable: false,
	configurable: true,
	writable: true
}

/** Gives an event `cancel` (not enumerable: a save, a snapshot or a clone leaves it out), unless it has one @internal */
export function cancellable<T extends { cancelled: boolean }>(event: T): T & Cancellable {
	if (typeof (event as { cancel?: unknown }).cancel !== 'function') Object.defineProperty(event, 'cancel', CANCEL)
	return event as T & Cancellable
}

/** What a hook that tells the player refuses with: its reason, or the engine's word where a handler gave none; nothing where it lets through @beta */
export function refusalOf(event: { cancelled: boolean; reason?: MessageRef }): MessageRef | undefined {
	return event.cancelled ? (event.reason ?? engineMessage('cannotDoThat')) : undefined
}

/**
 * A handler and the hook it is for. Its `id` is how others take it out or put something in its place
 *
 * @public
 */
export type HookDef = {
	hook: AnyHook
	id: string
	/** Lower runs first. 0 when left out; handlers with the same priority run in the order they were added */
	priority?: number
	run: (world: World, event: any) => void
}

/**
 * Typed help for writing a hook: `defineHook({ hook: 'death', id: 'bounty', run(world, { entity }) { ... } })`
 *
 * @public
 */
export function defineHook<K extends HookName>(def: { hook: K; id: string; priority?: number; run: HookHandler<K> }): HookDef
/**
 * Typed help for a handler of a game's own hook (`HookKey`), taking the world and the hook's event
 *
 * @public
 */
export function defineHook<T>(def: { hook: HookKey<T>; id: string; priority?: number; run: (world: World, event: T) => void }): HookDef
export function defineHook(def: HookDef): HookDef {
	return def
}

/** The name a hook goes by in the lists */
const nameOf = (hook: AnyHook): string => (typeof hook === 'string' ? hook : hook.id)

interface Entry {
	id: string
	priority: number
	run: (world: World, event: never) => void
}

/**
 * The handlers of every hook of one world
 *
 * @beta
 */
export class Hooks {
	private readonly lists = new Map<string, Entry[]>()

	constructor(private readonly world: World) {}

	/** Adds a handler. One with the same id on the same hook is replaced */
	add(def: HookDef): void {
		const name = nameOf(def.hook)
		let list = this.lists.get(name)
		if (!list) this.lists.set(name, (list = []))
		const index = list.findIndex((entry) => entry.id === def.id)
		const entry: Entry = { id: def.id, priority: def.priority ?? 0, run: def.run as Entry['run'] }
		if (index >= 0) list[index] = entry
		else list.push(entry)
		// a stable sort: equal priorities keep the order they were added in
		list.sort((a, b) => a.priority - b.priority)
	}

	/** Takes the handler with the id off the hook; nothing happens when there is none */
	remove(hook: AnyHook, id: string): void {
		const list = this.lists.get(nameOf(hook))
		const index = list?.findIndex((entry) => entry.id === id) ?? -1
		if (index >= 0) list!.splice(index, 1)
	}

	/** Whether a hook has any handlers. For hooks run very often, to not even put the event together when nobody listens */
	has(hook: AnyHook): boolean {
		return (this.lists.get(nameOf(hook))?.length ?? 0) > 0
	}

	/** Ids of the handlers of a hook, in the order they run */
	handlers(hook: AnyHook): string[] {
		return (this.lists.get(nameOf(hook)) ?? []).map((entry) => entry.id)
	}

	/** Runs the handlers of a hook on the event, in order, and hands the event back for the caller to read */
	run<K extends HookName>(hook: K, event: Uncancelled<HookEvents[K]>): HookEvents[K]
	/** Runs the handlers of a game's own hook on the event in order and returns the event */
	run<T>(hook: HookKey<T>, event: Uncancelled<T>): T
	run(hook: AnyHook, event: unknown): unknown {
		const list = this.lists.get(nameOf(hook))
		if (!list) return event
		// a hook that may be stopped carries `cancel`, whoever put the event together
		if (typeof event === 'object' && event !== null && 'cancelled' in event) cancellable(event as { cancelled: boolean })
		const name = nameOf(hook)
		this.world.trace?.hook(name, list, typeof hook !== 'string', event)
		for (let i = 0; i < list.length; i++) {
			const entry = list[i]
			try {
				;(entry.run as (world: World, event: unknown) => void)(this.world, event)
			} catch (error) {
				// what the world says of errors (`World.caught`): it throws, or the handler is switched off and the rest run
				this.world.caught(error, { kind: 'hook', id: entry.id, hook: name })
				const at = list.indexOf(entry)
				if (at >= 0) list.splice(at, 1)
				i = Math.min(i, at) - 1
			}
		}
		return event
	}
}
