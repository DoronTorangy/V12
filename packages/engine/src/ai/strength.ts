import { baseStats, type DamageType, type EntityKind, type Layer, type Stats, type UnitTypeDef } from '#engine/defs'
import type { Registry } from '#engine/registry'
import type { EntityState } from '#engine/session/protocol'
import type { AiView, UnitSet } from './view'
import { heroOfState } from '#engine/hero'
import { attackStat, farthestReach } from '#engine/attacks'

/*
 * How strong things are, to a computer player (AI plan, A4). A brain asks three questions of a fight: how strong is this
 * unit, how strong is this group, and who would win. The old melee player answered the first two with health alone and
 * the third with three ifs; this file answers them from the definitions, one documented formula a game can replace.
 *
 * The idea, in plain words. A unit's **strength** is how much it can take times how much it deals, under a square root
 * so that the number adds up: two footmen are twice one. That is Lanchester's square law in a form a brain can sum: when
 * two groups of linear strength A and B fight to the end, the odds of A are A² / (A² + B²), and the mirror is 0.5. What
 * a unit can take is its health, more of it where its armour turns damage away (the engine's `mitigation`); what it
 * deals is its damage a second, a little more where it reaches farther and moves faster (it picks fights and leaves
 * them). A hero is worth more than its numbers for the spells it brings, and more as it levels. Nothing here is of
 * one game: the numbers are the engine's stats as the definitions give them, with what the snapshot shows of a seen
 * unit's own (its upgrades, items, levels and buffs are in `EntityState.stats`), scaled by the health it has left.
 *
 * A **matchup** reads the same numbers against an opponent: what a unit cannot hit (footmen under gryphons) counts for
 * nothing of its damage; what its damage meets is the opponent's armour or magic resist, by the engine's own formula;
 * what hits it is the opponent's mix of damage, against its own armour; and what a game declares a type good against
 * (`UnitTypeDef.ai.counters`) weighs it up. `odds(a, b)` turns two matchups into a chance of winning, an **estimate**
 * said so in its doc: it knows nothing of spells, terrain, focus fire or who shoots first (E3 checks it against fights
 * played out; a game that knows better replaces the formula with `AiOptions.strength`, or declares a type's strength
 * with `UnitTypeDef.ai.strength`). `counterFor` ranks what to train against what was seen, by the same arithmetic
 */

/**
 * A force to weigh: a set of entities as the view gives them (`view.enemies.fighters()`), a plain array of them, or
 * types with counts (`{ footman: 6, gryphon: 2 }`), as the knowledge keeps an army it saw (`ArmySighting.types`,
 * `TypeSeen`): those are taken at full health with the stats their type starts with
 *
 * @beta
 */
export type Force = UnitSet | readonly EntityState[] | Readonly<Record<string, number>>

/**
 * What a strength formula is given of one unit or type: its definition, its stats as they stand (the type's, with what
 * the snapshot shows of a seen unit's own: upgrades, items, levels, buffs), the entity where there is one (its health,
 * its level) and the view, for the roles and the registry
 *
 * @beta
 */
export interface StrengthInput {
	/** The unit type */
	def: UnitTypeDef
	/** The stats as they stand: the type's, with a seen unit's own over them */
	stats: Readonly<Stats>
	/** The unit, where one is weighed; none for a type */
	entity?: EntityState
	/** 0..1: the health it has left, as a part of its most; 1 for a type */
	health: number
	/** The picture it is weighed in: for the roles (`view.roles`) and the definitions (`view.registry`) */
	view: AiView
}

/**
 * How strong a unit or a type is, as a number that adds up over a group: the kit's formula (`defaultStrength`), or a
 * game's own in its place (`AiOptions.strength`, `BrainDef.strength`). Given the unit's definition and stats as they
 * stand, the entity where there is one, and the health it has left as a part of its most. Must give a finite number,
 * 0 for what does not fight
 *
 * @beta
 */
export type StrengthFormula = (input: StrengthInput) => number

/**
 * What one side of a matchup is worth against the other, with how (`Strength.matchup`): the strength of each of its
 * units against the opponent, summed
 *
 * @beta
 */
export interface Matchup {
	/** The side's strength against the opponent: 0 where none of it can hit any of them */
	strength: number
	/** The side's strength on its own, against no one in particular */
	plain: number
	/** How many fought: units with health left and an attack */
	count: number
}

/**
 * How well a type answers a force (`Strength.counterFor`): its strength against them over its plain strength. 1 is as
 * good as it is against anyone, 0 is useless (it cannot hit them), above 1 it is the answer
 *
 * @beta
 */
export interface Counter {
	/** The type ranked */
	def: UnitTypeDef
	/** Its strength against the force over its plain strength */
	score: number
}

/**
 * What a game declares a type good against (`UnitTypeDef.ai.counters`): a tag (`'air'`), a role (`'siege'`) or a type
 * id, as a word, or with how much it counts (`weight`, 0.5 when left out: a unit whose whole opponent it counters is
 * worth half again)
 *
 * @beta
 */
export type CounterHint = string | { target: string; weight?: number }

/** How much a hero is worth over its numbers at level 1, and what each level adds: the spells and the items it brings */
const HERO = 1.1
const HERO_LEVEL = 0.1
/** How far reach counts, and how much: a unit that shoots this far deals a quarter more, for the first hits are its */
const REACH = 10
const REACH_WORTH = 0.25
/** The same for speed: it picks its fights and leaves them */
const SPEED = 8
const SPEED_WORTH = 0.1
/** What a declared counter is worth when its weight is left out */
const COUNTER_WEIGHT = 0.5

/**
 * The kit's formula for how strong a unit is, under a square root so that it adds up over a group (Lanchester):
 *
 * `sqrt(toughness × offence) × hero`, where
 *
 * - `toughness` is the health it has left, more by its armour and magic resist (the middle of the two, since no
 *   opponent is in question: 100 of armour doubles it, as the engine's `mitigation` halves what arrives),
 * - `offence` is its damage a second (`attackDamage × attackSpeed`), up to a quarter more for reach (at 10 of range)
 *   and a tenth for speed (at 8),
 * - `hero` is 1 for a unit, and `1.1 + 0.1 × (level − 1)` for a hero: its spells, and more as they level.
 *
 * 0 for what has no attack: a building that does not shoot, a worker with no weapon. A declared strength
 * (`UnitTypeDef.ai.strength`) is taken in its place by `Strength`, before this is asked
 *
 * @beta
 */
export const defaultStrength: StrengthFormula = ({ def, stats, entity, health }) => {
	if (!def.attacks?.length) return 0
	// of its attacks, the one that deals the most
	let dps = 0
	for (const attack of def.attacks) dps = Math.max(dps, attackStat(stats, attack, 'damage') * attackStat(stats, attack, 'speed'))
	if (dps <= 0 || stats.health <= 0) return 0
	const resist = Math.max(0, (stats.armor + stats.magicResist) / 2)
	const toughness = stats.health * health * (1 + resist / 100)
	const offence = dps * reachFactor(def, stats)
	let strength = Math.sqrt(toughness * offence)
	if (def.hero) strength *= HERO + HERO_LEVEL * (((entity && heroOfState(entity)?.level) ?? def.level ?? 1) - 1)
	return strength
}

/** What reach (of its farthest attack) and speed add to what a unit deals: the first hits, the fights it picks */
const reachFactor = (def: UnitTypeDef, stats: Readonly<Stats>): number =>
	(1 + (Math.min(farthestReach(def, stats), REACH) / REACH) * REACH_WORTH) * (1 + (Math.min(stats.moveSpeed, SPEED) / SPEED) * SPEED_WORTH)

const KINDS: readonly EntityKind[] = ['unit', 'building', 'resource']

/** What of a type a matchup reads, worked out once a type and kept (`Strength`): where it is, what it hits, how */
interface Profile {
	def: UnitTypeDef
	stats: Readonly<Stats>
	layer: Layer
	kind: EntityKind
	/** Its attacks, in the order of its type's: none for what does not fight */
	weapons: readonly Weapon[]
	/** What the game declares it good against, by target word */
	counters: readonly { target: string; weight: number }[]
}

/** One of a profile's attacks, for a matchup */
interface Weapon {
	/** Whether it reaches the ground, the air */
	hitsGround: boolean
	hitsAir: boolean
	/** The kinds it names, where it names any: a worker that hits units and buildings, not trees */
	kinds: readonly EntityKind[] | undefined
	damageType: DamageType
	/** Damage a second */
	dps: number
}

/** One group of a force: a profile, how many of it, their health left as a part of their most, summed, and their strength */
interface Group {
	profile: Profile
	count: number
	/** Σ health left, 0..1 each: what the group can take, as a part of `count` */
	health: number
	/** Σ strength by the formula: with the health each has left and its own stats */
	strength: number
}

/** The first of an attacker's attacks that reaches something where it is and of its kind: the engine's `reaches` and `defaultPickAttack`, over profiles */
function hits(attacker: Profile, target: Profile): Weapon | undefined {
	for (const weapon of attacker.weapons) {
		if (target.layer === 'air' ? !weapon.hitsAir : !weapon.hitsGround) continue
		if (!weapon.kinds || weapon.kinds.includes(target.kind)) return weapon
	}
	return undefined
}

/**
 * How strong things are, to a brain (`AiView.strength`, `Brain.strength`): one unit or type (`of`), a group (`sum`,
 * what `UnitSet.strength()` asks), one force against another (`matchup`, `odds`), and what to train against what was
 * seen (`counterFor`). The formula is the kit's (`defaultStrength`) unless the brain was given one
 * (`AiOptions.strength`, `BrainDef.strength`); a type's declared strength (`UnitTypeDef.ai.strength`) goes before
 * either. What a type's numbers come to is worked out once and kept across thinks; a seen unit's own stats
 * (`EntityState.stats`: its upgrades, items, levels, buffs) are read each time
 *
 * @beta
 */
export class Strength {
	private readonly profiles = new Map<string, Profile>()
	private readonly plainByType = new Map<string, number>()

	constructor(
		/** The game's definitions */
		readonly registry: Registry,
		/** The formula a unit's strength comes from: the kit's unless the brain was given one */
		readonly formula: StrengthFormula = defaultStrength
	) {}

	/** @internal The view the questions are asked through: set by the view that holds this, each think */
	view!: AiView

	/**
	 * How strong a unit is, with the health it has left and its own stats as the snapshot shows them; or a type at full
	 * health with the stats it starts with. 0 for what does not fight. A finite number always
	 */
	of(what: EntityState | UnitTypeDef | string): number {
		if (typeof what === 'string') return this.ofType(this.registry.unit(what))
		if ('id' in what && typeof what.id === 'string') return this.ofType(what as UnitTypeDef)
		const entity = what as EntityState
		const def = this.registry.unit(entity.type)
		if (!def.attacks?.length) return 0
		const stats = this.statsOf(entity, def)
		return this.evaluate(def, stats, entity, healthOf(entity, stats))
	}

	/** A type at full health: worked out once */
	private ofType(def: UnitTypeDef): number {
		let found = this.plainByType.get(def.id)
		if (found === undefined) this.plainByType.set(def.id, (found = this.evaluate(def, baseStats(def, this.registry), undefined, 1)))
		return found
	}

	/** The formula asked, the declared strength first; whatever comes back made finite */
	private evaluate(def: UnitTypeDef, stats: Readonly<Stats>, entity: EntityState | undefined, health: number): number {
		const declared = def.ai?.strength
		const strength = declared !== undefined ? declared * Math.sqrt(health) : this.formula({ def, stats, entity, health, view: this.view })
		return Number.isFinite(strength) && strength > 0 ? strength : 0
	}

	/** The stats of a seen unit as they stand: its type's, with its own over them (`EntityState.stats`: upgrades, items, levels, buffs) */
	statsOf(entity: EntityState, def = this.registry.unit(entity.type)): Readonly<Stats> {
		const base = baseStats(def, this.registry)
		return entity.stats ? ({ ...base, ...entity.stats } as Stats) : base
	}

	/** How strong a group is: the strength of each, summed */
	sum(force: Force): number {
		let total = 0
		if (isCounts(force)) {
			for (const type in force) if (this.registry.units.has(type)) total += this.of(type) * force[type]
			return total
		}
		for (const entity of force) total += this.of(entity)
		return total
	}

	/**
	 * One force against another: the strength of each of `a`'s units against `b` (what it cannot hit counts for nothing
	 * of its damage; its damage meets their armour, theirs meets its; what it is declared to counter weighs it up),
	 * summed. `matchup(a, b).strength / matchup(b, a).strength` is how `a` compares; `odds` turns it into a chance
	 */
	matchup(a: Force, b: Force): Matchup {
		const mine = this.groups(a)
		const theirs = this.groups(b)
		let strength = 0
		let plain = 0
		let count = 0
		for (const group of mine) {
			count += group.count
			plain += group.strength
			if (group.strength > 0) strength += group.strength * this.edge(group.profile, theirs)
		}
		return { strength, plain, count }
	}

	/**
	 * The chance that `a` beats `b` in a fight to the end, 0..1: `A² / (A² + B²)` of the two matchups (Lanchester's
	 * square law: numbers count twice, since each unit both deals and takes). 0.5 for a mirror, and when neither can hit
	 * the other. **An estimate**: it reads stats, layers, armour and declared counters, and knows nothing of spells,
	 * terrain, focus fire, who shoots first or who runs; the plan's E3 checks it against fights played out, and a game
	 * that knows better gives its own formula (`AiOptions.strength`)
	 */
	odds(a: Force, b: Force): number {
		const mine = this.matchup(a, b).strength
		const theirs = this.matchup(b, a).strength
		const total = mine * mine + theirs * theirs
		return total > 0 ? (mine * mine) / total : 0.5
	}

	/**
	 * What answers a force best among some types: each with its strength against them over its plain strength (1 is as
	 * good as against anyone, 0 cannot hit them, above 1 is the answer), the best first, equals in the order given.
	 * Against nothing, every type scores 1
	 */
	counterFor(enemies: Force, candidates: readonly (UnitTypeDef | string)[]): Counter[] {
		const theirs = this.groups(enemies)
		const ranked = candidates.map((candidate) => {
			const def = typeof candidate === 'string' ? this.registry.unit(candidate) : candidate
			const profile = this.profile(def)
			const score = this.ofType(def) > 0 ? (theirs.length ? this.edge(profile, theirs) : 1) : 0
			return { def, score }
		})
		return ranked.sort((x, y) => y.score - x.score)
	}

	/** What a game declares a type good against, as `{ target, weight }` each */
	countersOf(type: UnitTypeDef | string): readonly { target: string; weight: number }[] {
		return this.profile(typeof type === 'string' ? this.registry.unit(type) : type).counters
	}

	/**
	 * A profile's strength against a force over its plain strength: what its damage comes to against them (what it can
	 * hit, through their armour) and what theirs comes to against it (through its armour), each as a part of the
	 * plain, under the same square root, times what it is declared to counter. 1 against nothing
	 */
	private edge(profile: Profile, theirs: readonly Group[]): number {
		if (!theirs.length) return 1
		const { settings: rules } = this.registry
		// what its damage meets: the share of them it can hit, each through their armour, weighted by the health to chew
		let health = 0
		let hittable = 0
		let countered = 0
		// what hits it: their damage, each through its armour, as a part of all their damage
		let dps = 0
		let through = 0
		for (const group of theirs) {
			const other = group.profile
			const weight = other.stats.health * group.health
			health += weight
			const mine = hits(profile, other)
			if (mine) {
				hittable += weight * rules.combat.mitigation(mine.damageType, other.stats, profile.stats)
				for (const counter of profile.counters) if (this.matches(counter.target, other)) countered += weight * counter.weight
			}
			const theirs = hits(other, profile)
			if (theirs && theirs.dps > 0) {
				const theirDps = theirs.dps * group.count
				dps += theirDps
				through += theirDps * rules.combat.mitigation(theirs.damageType, profile.stats, other.stats)
			}
		}
		if (!health) return 1
		// its damage against them, as a part of the plain (the plain met the middle of armour and magic resist)
		const plainResist = Math.max(0, (profile.stats.armor + profile.stats.magicResist) / 2)
		const offence = hittable / health
		// what it can take against them, as a part of the plain: what they get through, against the middle it was read at
		const toughness = dps > 0 ? 1 / (through / dps) / (1 + plainResist / 100) : 1
		return Math.sqrt(offence * toughness) * (1 + countered / health)
	}

	/** Whether a declared counter's word is one of a profile's: its type, a role or a tag of it */
	private matches(target: string, profile: Profile): boolean {
		const { roles } = this.view
		return profile.def.id === target || roles.has(profile.def.id, target) || roles.hasTag(profile.def.id, target)
	}

	/** What a type comes to for a matchup, kept */
	private profile(def: UnitTypeDef, stats?: Readonly<Stats>): Profile {
		const own = stats !== undefined
		if (!own) {
			const found = this.profiles.get(def.id)
			if (found) return found
		}
		const read = stats ?? baseStats(def, this.registry)
		const profile: Profile = {
			def,
			stats: read,
			layer: def.flying ? 'air' : 'ground',
			kind: def.kind,
			weapons: (def.attacks ?? []).map((attack) => {
				const { targets } = attack
				const kinds = targets?.filter((entry): entry is EntityKind => KINDS.includes(entry as EntityKind))
				return {
					hitsGround: !targets || targets.some((entry) => entry !== 'air'),
					hitsAir: !!targets?.includes('air'),
					kinds: kinds?.length ? kinds : undefined,
					damageType: attack.damageType ?? 'physical',
					dps: attackStat(read, attack, 'damage') * attackStat(read, attack, 'speed')
				}
			}),
			counters: (def.ai?.counters ?? []).map((hint) =>
				typeof hint === 'string' ? { target: hint, weight: COUNTER_WEIGHT } : { target: hint.target, weight: hint.weight ?? COUNTER_WEIGHT }
			)
		}
		if (!own) this.profiles.set(def.id, profile)
		return profile
	}

	/** A force as groups: a profile and how many, those with health left and an attack. Units with stats of their own stand apart */
	private groups(force: Force): Group[] {
		const groups: Group[] = []
		if (isCounts(force)) {
			for (const type in force) {
				const count = force[type]
				if (!(count > 0) || !this.registry.units.has(type)) continue
				const def = this.registry.unit(type)
				if (def.attacks?.length) groups.push({ profile: this.profile(def), count, health: count, strength: this.ofType(def) * count })
			}
			return groups
		}
		const byType = new Map<string, Group>()
		for (const entity of force) {
			if (entity.health <= 0) continue
			const def = this.registry.unit(entity.type)
			if (!def.attacks?.length) continue
			if (entity.stats) {
				const stats = this.statsOf(entity, def)
				const health = healthOf(entity, stats)
				groups.push({ profile: this.profile(def, stats), count: 1, health, strength: this.evaluate(def, stats, entity, health) })
				continue
			}
			let group = byType.get(def.id)
			if (!group) {
				byType.set(def.id, (group = { profile: this.profile(def), count: 0, health: 0, strength: 0 }))
				groups.push(group)
			}
			const health = healthOf(entity, group.profile.stats)
			group.count++
			group.health += health
			group.strength += this.evaluate(def, group.profile.stats, entity, health)
		}
		return groups
	}
}

/** Whether a force is given as types with counts */
const isCounts = (force: Force): force is Readonly<Record<string, number>> => !(Symbol.iterator in force)

/** The health a seen unit has left, as a part of its most: 1 for one at full health or whose most is not known */
function healthOf(entity: EntityState, stats: Readonly<Stats>): number {
	const most = entity.maxHealth ?? stats.health
	if (!(most > 0)) return 1
	return Math.max(0, Math.min(1, entity.health / most))
}
