/**
 * Rules the simulation and a player's screen both need, written once. Each works on plain facts that a world
 * entity and a client's view of one can both give, so the screen greys out a button for the very reason the
 * simulation would refuse it, and a game's own rules (items 9 to 11) reach both alike.
 *
 * The simulation has the last word all the same: the screen may know less than it does (a buff it is not told
 * of, a step it has not seen yet), and only uses these to say something sooner.
 */
import { type AbilityDef, at, type Cost, type EntityKind, type Layer, supplyOf, supplyPoolsOf, type UnitTypeDef } from './defs'
import { currencyOf } from './player'
import { engineMessage, type Message } from './messages'
import { type Purse, shortOf } from './player'
import type { Registry } from './registry'

// ---- targets

/**
 * Who a target is to the one using an ability on it
 *
 * @beta
 */
export type Relation = 'self' | 'ally' | 'enemy' | 'neutral'

/**
 * What there is to know about a target, for whether an ability may be used on it
 *
 * @beta
 */
export interface TargetFacts {
	/** The target's entity kind, such as unit or structure */
	kind: EntityKind
	/** The layer the target is on (ground, air, water), which an ability's `targets` may name */
	layer: Layer
	/** Whether the target is a hero */
	hero: boolean
	/** Whether the target cannot be hurt: its type (`UnitTypeDef.invulnerable`) or a buff on it (`BuffDef.invulnerable`) */
	invulnerable: boolean
	/** The abilities that alone may target it (`UnitTypeDef.targetableBy`) */
	targetableBy?: readonly string[]
	/** A buff puts it out of everyone else's reach (`BuffDef.untargetable`): nothing but its own abilities is cast on it @beta */
	untargetable?: boolean
	/** The tags of its type (`UnitTypeDef.tags`), for an ability that targets only some (`targets.tags`) @beta */
	tags?: readonly string[]
	/** What the target is to the caster: self, ally, enemy or neutral */
	relation: Relation
	/** Immune to spells (see `UnitTypeDef.spellImmune`): no ability touches it but its own, and those that get through */
	spellImmune?: boolean
}

/**
 * Why an ability may not be used on a target, or undefined when it may
 *
 * @beta
 */
export function targetRefusal(ability: AbilityDef, target: TargetFacts): Message | undefined {
	const rules = ability.targets ?? {}
	if (target.targetableBy && !target.targetableBy.includes(ability.id)) return engineMessage('cannotTargetThat')
	if (target.untargetable && target.relation !== 'self') return engineMessage('cannotTargetThat')
	if (!(rules.kinds ?? ['unit']).includes(target.kind)) return engineMessage('cannotTargetThat')
	if (rules.layers && !rules.layers.includes(target.layer)) return engineMessage(target.layer === 'air' ? 'cannotTargetAir' : 'mustTargetAir')
	if (rules.heroes && !target.hero) return engineMessage('mustTargetHero')
	if (rules.heroes === false && target.hero) return engineMessage('cannotTargetHero')
	if (rules.tags && !rules.tags.some((tag) => target.tags?.includes(tag))) return engineMessage('cannotTargetThat')
	// one that gets through in code: the simulation knows it, and says so in its facts of the target
	if (target.spellImmune && target.relation !== 'self' && ability.piercesImmunity !== true) return engineMessage('targetSpellImmune')
	switch (target.relation) {
		case 'self':
			return (rules.self ?? rules.allies ?? false) ? undefined : engineMessage('cannotTargetSelf')
		case 'ally':
			return rules.allies ? undefined : engineMessage('cannotTargetFriends')
		// neutral things are fair game for whatever can hit enemies
		case 'enemy':
		case 'neutral':
			return rules.enemies && !target.invulnerable ? undefined : engineMessage('cannotTargetThat')
	}
}

/**
 * How far away the target of an ability may be: what it says, and for some as far as the caster's attacks reach on top
 *
 * @beta
 */
export const abilityReach = (ability: AbilityDef, level: number, attackRange: number): number =>
	at(ability.range, level) + (ability.attackRange ? attackRange : 0)

// ---- abilities

/**
 * What there is to know about an ability and its user, for whether it can be used right now
 *
 * @beta
 */
export interface ReadyFacts {
	/** 0 for one not learned yet */
	level: number
	/** Seconds until it can be used again */
	cooldown: number
	/** Uses left, of an ability with charges (`chargesLeft`): none, and it is not ready */
	charges?: number
	/** The caster's mana now, to meet the ability's mana cost */
	mana: number
	/** The caster's health now, for abilities that cost health */
	health: number
	/** The caster's largest health, which a health cost may not take below */
	maxHealth: number
	/** It comes from something carried: items ask for no mana, and silence does not stop them */
	item?: boolean
	/** One of the spells the hero brought along rather than learned: silence does not stop those either */
	spell?: boolean
	/** Whether the caster is silenced, which stops its spells but not items or brought-along spells */
	silenced?: boolean
	/** A buff keeps it from rushing or jumping of its own (`BuffDef.grounded`), and the ability would (a `dash`, a `blink`) */
	grounded?: boolean
	/** The debug switch that makes abilities cost nothing */
	noManaCosts?: boolean
	/**
	 * Health it pays for each point of mana an ability costs, in place of the mana (`BuffDef.paysWithHealth`): none, or
	 * left out, for one that pays with mana
	 */
	healthPerMana?: number
	/** What the simulation's `canCast` hook decided instead, when it told the screen: a reason, or null for none */
	decided?: Message | null
}

/**
 * How many uses an ability with charges has left (`AbilityDef.charges`), at its level: what its state says, or all it
 * holds when that says nothing. Undefined for an ability without charges
 *
 * @beta
 */
export function chargesLeft(ability: AbilityDef, state: { level: number; charges?: number }): number | undefined {
	if (!ability.charges) return undefined
	return state.charges ?? Math.max(Math.round(at(ability.charges.count, Math.max(state.level, 1))), 1)
}

/**
 * Why an ability cannot be used right now, or undefined when it can
 *
 * @beta
 */
export function abilityRefusal(ability: AbilityDef, facts: ReadyFacts): Message | undefined {
	if (facts.decided !== undefined) return facts.decided ?? undefined
	if (facts.level < 1) return engineMessage('cannotDoThat')
	if (facts.cooldown > 0 || facts.charges === 0) return engineMessage('notReady')
	if (facts.grounded) return engineMessage('grounded')
	if (facts.item) return undefined
	const mana = facts.noManaCosts ? 0 : at(ability.manaCost, facts.level)
	// one that pays with health (`BuffDef.paysWithHealth`) pays the mana in health too, and needs more than it all left
	const inHealth = facts.healthPerMana ? mana * facts.healthPerMana : 0
	if (!inHealth && mana > facts.mana) return engineMessage('notEnoughMana')
	const health = inHealth + (ability.healthCost === undefined ? 0 : at(ability.healthCost, facts.level) * facts.maxHealth)
	if ((ability.healthCost !== undefined || inHealth > 0) && facts.health <= health) return engineMessage('notEnoughHealth')
	if (!facts.spell && facts.silenced) return engineMessage('silenced')
	return undefined
}

// ---- making things

/**
 * What there is to know about a player, for whether they can make something
 *
 * @beta
 */
export interface PlayerFacts {
	/** What the player has of each resource, to meet a cost */
	resources: Readonly<Purse>
	/** Supply the player's units and queued units take up now */
	supplyUsed: number
	/** The most supply the player may use */
	supplyCap: number
	/** The game's other pools of supply, by name (`RuleSettings.supply.pools`): left out in a game with none */
	supplies?: Readonly<Record<string, { used: number; cap: number }>>
	/** Unit types they have, finished, which is what requirements ask for */
	tech: ReadonlySet<string> | readonly string[]
	/** Types of the heroes they have, fallen ones and ones being made included */
	heroes: readonly string[]
	/**
	 * What the simulation's `requirement` hook decided, where it differs from what the requirements say: by unit or
	 * structure type, and `upgrade:<id>` for the next level of research. A reason, or null for "may, for all that"
	 */
	unlocks?: Record<string, Message | null>
	/** The race they play (`raceOf`): left out in a game without races */
	race?: string
	/**
	 * What the simulation's `available` hook decided, where it differs from what their race says (`availableTo`): by
	 * unit or structure type, and `upgrade:<id>`
	 */
	availability?: Record<string, boolean>
}

/**
 * Whether a worker gathers a kind of resource at all (`harvester.ids`): the game's `canHarvest` hook may refuse it a
 * resource all the same (`canHarvest`)
 *
 * @beta
 */
export const gathers = (def: Pick<UnitTypeDef, 'harvester'>, kind: string): boolean =>
	!!def.harvester && (!def.harvester.ids || def.harvester.ids.includes(kind))

/**
 * Whether something of a race (`UnitTypeDef.race`, `UpgradeDef.race`) is a player's to make as their race goes: what is
 * of no race is everyone's, and a player of none (the neutral players, the creeps, any in a game without races) may
 * make anything. The `available` hook has the last word (`isAvailable`)
 *
 * @beta
 */
export const availableTo = (def: { readonly race?: string }, race: string | undefined): boolean =>
	def.race === undefined || race === undefined || def.race === race

/**
 * Whether a player may make something at all, as the simulation decided (`availability`, by `key`) or else as their
 * race goes: what is not is left off their buttons
 *
 * @beta
 */
export function availableToPlayer(def: { readonly race?: string }, player: Pick<PlayerFacts, 'race' | 'availability'>, key: string): boolean {
	return player.availability?.[key] ?? availableTo(def, player.race)
}

/**
 * Why something may not be made as far as what it requires goes: as the simulation decided (`unlocks`), or by the finished buildings it requires
 *
 * @beta
 */
export function requirementRefusal(
	requires: readonly string[] | undefined,
	player: Pick<PlayerFacts, 'tech' | 'unlocks'>,
	key: string
): Message | undefined {
	const decided = player.unlocks?.[key]
	if (decided !== undefined) return decided ?? undefined
	const lacking = missingTech(requires, player.tech)
	return lacking.length ? engineMessage('requires', { units: lacking }) : undefined
}

/**
 * The requirements a player does not meet, by unit type
 *
 * @internal
 */
export function missingTech(requires: readonly string[] | undefined, tech: PlayerFacts['tech']): string[] {
	// asked about every button of a card, ten times a second, and nearly always nothing is missing: nothing is made then
	if (!requires?.length) return NOTHING_MISSING
	let lacking: string[] | undefined
	for (const id of requires) if (!('has' in tech ? tech.has(id) : tech.includes(id))) (lacking ??= []).push(id)
	return lacking ?? NOTHING_MISSING
}

/** What `missingTech` gives when nothing is missing: the same one every time, and frozen, so nobody adds to it */
const NOTHING_MISSING = Object.freeze([]) as unknown as string[]

/**
 * What stands in the way of a cost, or undefined when the player can pay it
 *
 * @beta
 */
export function costRefusal(resources: Readonly<Purse>, cost: Cost | undefined): Message | undefined {
	const short = shortOf(resources, cost)
	return short ? engineMessage('notEnough', { resource: short }) : undefined
}

/**
 * Why a player cannot have a unit made, or undefined when they can, as far as they and the unit type go: whether
 * the building has room, and what a game's hooks say (they can change the cost), is for the simulation. In the order the
 * player is told
 *
 * @beta
 */
export function trainRefusal(
	registry: Registry,
	def: UnitTypeDef,
	player: PlayerFacts,
	options?: { cost?: boolean; tech?: boolean }
): Message | undefined {
	const locked = options?.tech === false ? undefined : requirementRefusal(def.requires, player, def.id)
	if (locked) return locked
	const { settings: rules } = registry
	if (def.hero) {
		if (player.heroes.includes(def.id)) return engineMessage('alreadyHaveHero')
		if (player.heroes.length >= registry.settings.heroes.maxHeroes) return engineMessage('tooManyHeroes')
	}
	const supply = supplyOf(def)
	if (supply > 0 && player.supplyUsed + supply > player.supplyCap) {
		return engineMessage(player.supplyCap >= rules.supply.max ? 'supplyLimit' : 'supplyBlocked')
	}
	// and of each of the game's other pools it takes of
	const pools = supplyPoolsOf(def)
	for (const name in pools) {
		const taken = pools[name]
		const pool = player.supplies?.[name]
		const most = rules.supply.pools?.[name]?.max
		if (taken > 0 && pool && pool.used + taken > pool.cap)
			return engineMessage(most !== undefined && pool.cap >= most ? 'supplyLimit' : 'supplyBlocked', { pool: name })
	}
	// the simulation checks the cost itself, once the game's hooks have had their say about it
	return options?.cost === false ? undefined : costRefusal(player.resources, def.cost)
}

// ---- items and attacks

/**
 * What a shop pays for an item: a part of its price (the item's `sellRate`, or the game's `sellPrice`), and of what is
 * left of it for what runs out (a stack counts each of it)
 *
 * @beta
 */
export function sellValue(registry: Registry, item: string, charges: number): number {
	const def = registry.item(item)
	const part = def.charges ? charges / def.charges : 1
	return Math.round(currencyOf(registry, def.cost) * (def.sellRate ?? registry.settings.economy.sellPrice) * part)
}
