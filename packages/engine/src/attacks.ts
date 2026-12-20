import { layerOf } from '#engine/abilities/buffs'
import type { AttackDef, AttackStats, Layer, Stats, UnitTypeDef } from '#engine/defs'
import { edgeDistance, type Entity } from '#engine/entity'
import { statsOf } from '#engine/stats'
import type { World } from '#engine/world'

/*
 * A unit's attacks (`UnitTypeDef.attacks`, the classic RTS two weapons): what each reaches, which one it uses against
 * a target, and its numbers by the stats it reads. Apart from the combat system, for what counts room and reach
 * (`engagement.ts`, the stances pack) to ask without loading it
 */

const KINDS = ['unit', 'building', 'resource']

/**
 * Whether an attack that is for these targets is for this one
 *
 * @beta
 */
export function reaches(targets: AttackDef['targets'], target: { def: UnitTypeDef }, layer?: Layer): boolean {
	const flying = layer ? layer === 'air' : target.def.flying === true
	if (!targets) return !flying
	if (flying ? !targets.includes('air') : targets.includes('air') && !targets.includes('ground')) return false
	// kinds only count when some are named
	return targets.includes(target.def.kind) || !targets.some((entry) => KINDS.includes(entry))
}

/**
 * The stats an attack reads when it names none of its own (`AttackDef.stats`)
 *
 * @internal
 */
export const ATTACK_STATS: Readonly<Required<AttackStats>> = Object.freeze({ damage: 'attackDamage', speed: 'attackSpeed', range: 'attackRange' })

/**
 * How hard, how fast or how far an attack hits, from the attacker's stats: the stat the attack names
 * (`AttackDef.stats`), or the unit's own (`attackDamage`, `attackSpeed`, `attackRange`). The unit's own for no attack
 *
 * @beta
 */
export function attackStat(stats: Readonly<Stats>, attack: AttackDef | undefined, which: keyof AttackStats): number {
	return stats[attack?.stats?.[which] ?? ATTACK_STATS[which]] ?? 0
}

/**
 * The first of an attacker's attacks that reaches the target where it is (its `targets`), by place, or -1 for none:
 * the engine's `RuleSettings.combat.pickAttack`
 *
 * @beta
 */
export function defaultPickAttack(world: World, attacker: Entity, target: Entity): number {
	const attacks = attacker.def.attacks
	if (!attacks) return -1
	const layer = target.flying ? layerOf(world, target) : 'ground'
	// the first that reaches where it is and of which it is not too near (`AttackDef.minRange`); else the first that
	// reaches where it is, too near or not (the unit steps back to use it)
	let reaching = -1
	let distance = -1
	for (let i = 0; i < attacks.length; i++) {
		if (!reaches(attacks[i].targets, target, layer)) continue
		const near = attacks[i].minRange
		if (!near) return i
		if (distance < 0) distance = edgeDistance(attacker, target)
		if (distance >= near) return i
		if (reaching < 0) reaching = i
	}
	return reaching
}

/**
 * Whether a target is too near for one of an attacker's attacks (`AttackDef.minRange`), by place in its attacks: within
 * its dead zone, edge to edge
 *
 * @beta
 */
export function tooNear(attacker: Entity, target: Entity, weapon: number): boolean {
	const near = attacker.def.attacks?.[weapon]?.minRange
	return !!near && edgeDistance(attacker, target) < near
}

/**
 * Which of an attacker's attacks it uses against a target, by place in `UnitTypeDef.attacks`, as the game's rules pick
 * it (`RuleSettings.combat.pickAttack`): -1 for none, its attacks reach not where the target is
 *
 * @beta
 */
export function pickAttack(world: World, attacker: Entity, target: Entity): number {
	return attacker.def.attacks?.length ? world.settings.combat.pickAttack(world, attacker, target) : -1
}

/**
 * The farthest any attack of a type looks for enemies by itself (`AttackDef.acquisitionRange`): the engine's
 * `RuleSettings.combat.acquisitionRange`. 0 for what does not attack
 *
 * @beta
 */
export function farthestAcquisition(def: UnitTypeDef): number {
	let most = 0
	for (const attack of def.attacks ?? []) if (attack.acquisitionRange > most) most = attack.acquisitionRange
	return most
}

/**
 * How far the farthest of a unit's attacks reaches, by its stats (its `attackRange`, or a stat an attack names): what
 * it may hit anything from. 0 for what does not attack
 *
 * @beta
 */
export function farthestReach(def: UnitTypeDef, stats: Readonly<Stats>): number {
	const attacks = def.attacks
	if (!attacks?.length) return 0
	let most = attackStat(stats, attacks[0], 'range')
	for (let i = 1; i < attacks.length; i++) most = Math.max(most, attackStat(stats, attacks[i], 'range'))
	return most
}

/**
 * How far an attacker's attack reaches a target: the range of the one it uses against it (`pickAttack`), the first's
 * when none does
 *
 * @beta
 */
export function rangeAgainst(world: World, attacker: Entity, target: Entity): number {
	const attacks = attacker.def.attacks
	const attack = attacks && attacks.length > 1 ? attacks[Math.max(pickAttack(world, attacker, target), 0)] : attacks?.[0]
	return attackStat(statsOf(world, attacker), attack, 'range')
}

/**
 * The first of a type's attacks that can be told to attack the ground (`AttackDef.ground`), by place, or -1 for none
 *
 * @beta
 */
export function groundAttack(def: UnitTypeDef): number {
	return def.attacks?.findIndex((attack) => attack.ground) ?? -1
}
