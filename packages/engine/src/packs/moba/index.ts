/**
 * The stats of a MOBA (`mobaStatsPack`): ability power, critical strikes, armor and magic penetration, life steal and
 * omnivamp, tenacity, slow resistance, heal and shield power, ability haste. The hero arena games' vocabulary and their
 * formulas, a pack a game opts into: one without it has none of these stats, and the engine's rules are the plainer
 * ones (no crits, mitigation by armor and magic resist alone, cooldowns as they are)
 */
import { isCrowdControl } from '#engine/abilities/buffs'
import type { DamageType, StatDef, Stats } from '#engine/defs'
import { clamp } from '#engine/math'
import { defineHook } from '#engine/hooks'
import type { GamePack } from '#engine/packs/pack'
import { type CombatSettings, defaultSettings, type RuleSettings } from '#engine/rules'
import { resisted, statsOf } from '#engine/stats'

/**
 * The MOBA stats pack's id
 *
 * @beta
 */
export const MOBA_STATS = 'core.mobaStats'

/**
 * What the MOBA stats pack is made with (`mobaStatsPack`)
 *
 * @beta
 */
export interface MobaStatsOptions {
	/** What a critical strike multiplies the damage by, for units that do not say: 1.75 when left out */
	critDamage?: number
	/** Tenacity no unit goes past: what is left of a stun or a slow at the very least. 0.9 when left out */
	maxTenacity?: number
}

/** The stats the pack brings, in the order a stat sheet shows them; `critDamage`'s default is the pack's option */
const mobaStatDefs = (critDamage: number): StatDef[] => [
	{ id: 'abilityPower', name: 'Ability power', description: 'Makes abilities stronger, as far as they scale with it' },
	{ id: 'critChance', name: 'Critical chance', description: 'Chance of a basic attack to strike critically, 0..1', format: 'percent' },
	{
		id: 'critDamage',
		name: 'Critical damage',
		description: 'What a critical strike multiplies the damage with',
		default: critDamage,
		format: 'percent'
	},
	{ id: 'armorPenetration', name: 'Armor penetration', description: "Part of the target's armor that is ignored, 0..1", format: 'percent' },
	{ id: 'lethality', name: 'Lethality', description: 'Armor of the target that is ignored, taken off after the part above' },
	{
		id: 'magicPenetrationPercent',
		name: 'Magic penetration %',
		description: "Part of the target's magic resist that is ignored, 0..1",
		format: 'percent'
	},
	{ id: 'magicPenetration', name: 'Magic penetration', description: 'Magic resist of the target that is ignored, taken off after the part above' },
	{ id: 'lifeSteal', name: 'Life steal', description: 'Part of the damage of basic attacks that comes back as health', format: 'percent' },
	{ id: 'omnivamp', name: 'Omnivamp', description: 'Part of all damage dealt that comes back as health', format: 'percent' },
	{ id: 'tenacity', name: 'Tenacity', description: 'Part by which stuns, slows and the like are cut short, 0..1', format: 'percent' },
	{ id: 'slowResist', name: 'Slow resist', description: 'Part by which slows are weakened, 0..1', format: 'percent' },
	{
		id: 'healShieldPower',
		name: 'Heal and shield power',
		description: 'Part by which the heals and shields this unit gives are stronger',
		format: 'percent'
	},
	{ id: 'abilityHaste', name: 'Ability haste', description: 'Shortens cooldowns: 100 of it halve them' }
]

/**
 * What is left of damage once the target's armor or magic resist, less what the source's penetration ignores, had its
 * say: the pack's `settings.combat.mitigation`
 *
 * @beta
 */
export function penetratingMitigation(type: DamageType, target: Readonly<Stats>, source?: Readonly<Stats>): number {
	if (type === 'true') return 1
	let resist = type === 'physical' ? target.armor : target.magicResist
	if (source && resist > 0) {
		const part = type === 'physical' ? source.armorPenetration : source.magicPenetrationPercent
		const flat = type === 'physical' ? source.lethality : source.magicPenetration
		// what is ignored can take the resistance away, not turn it into a weakness
		resist = Math.max(resist * (1 - part) - flat, 0)
	}
	return resisted(resist)
}

/** Health back for damage dealt: omnivamp of everything, life steal of basic attacks. Before the engine's own handlers */
const lifeSteal = defineHook({
	hook: 'afterDamage',
	id: 'mobaStats.lifeSteal',
	priority: -1,
	run(world, { target, source, taken, attack }) {
		if (!source?.alive || taken <= 0 || source === target) return
		const stats = statsOf(world, source)
		// omnivamp works on everything, life steal on basic attacks only
		const back = taken * (stats.omnivamp + (attack ? stats.lifeSteal : 0))
		if (back > 0) world.heal(source, back)
	}
})

/** Stuns, slows and the like cut short by the target's tenacity: before what the game decides of a buff */
const tenacity = defineHook({
	hook: 'beforeBuff',
	id: 'mobaStats.tenacity',
	priority: -1,
	run(world, event) {
		if (event.duration !== Infinity && isCrowdControl(event.buff)) event.duration *= 1 - statsOf(world, event.target).tenacity
	}
})

/**
 * The stats of a MOBA, for a game that has them: ability power (what `scaling: { abilityPower }` reads), critical
 * strikes, armor and magic penetration, life steal and omnivamp, tenacity, slow resistance, heal and shield power,
 * ability haste, with the hero arena games' formulas for each. A game without it has none of these stats
 *
 * @beta
 */
export function mobaStatsPack(options: MobaStatsOptions = {}): GamePack {
	const { critDamage = 1.75, maxTenacity = 0.9 } = options
	return {
		id: MOBA_STATS,
		options,
		stats: mobaStatDefs(critDamage),
		hooks: [lifeSteal, tenacity],
		// what the game says of its own wins: the pack's formulas go where the engine's would be
		settings: (settings: Readonly<RuleSettings>) => {
			const { combat } = settings
			const engine = defaultSettings.combat
			const own = <K extends keyof CombatSettings>(key: K, pack: CombatSettings[K]): CombatSettings[K] => (combat[key] === engine[key] ? pack : combat[key])
			const keep = combat.clampStats
			return {
				combat: {
					// the dice are only rolled for those who have a chance
					critical: own('critical', (world, _attacker, stats) =>
						stats.critChance > 0 && world.rng.next() < stats.critChance ? stats.critDamage : undefined
					),
					mitigation: own('mitigation', penetratingMitigation),
					// the game's own limits kept, the pack's put on them
					clampStats(stats, all) {
						stats.critChance = clamp(stats.critChance, 0, 1)
						stats.tenacity = clamp(stats.tenacity, 0, maxTenacity)
						stats.slowResist = clamp(stats.slowResist, 0, 1)
						stats.armorPenetration = clamp(stats.armorPenetration, 0, 1)
						stats.magicPenetrationPercent = clamp(stats.magicPenetrationPercent, 0, 1)
						keep(stats, all)
					},
					cooldown: own('cooldown', (seconds, stats) => (stats.abilityHaste > 0 ? (seconds * 100) / (100 + stats.abilityHaste) : seconds)),
					slowTaken: own('slowTaken', (stats, slow) => slow * (1 - stats.slowResist)),
					healPower: own('healPower', (world, source) => 1 + statsOf(world, source).healShieldPower)
				}
			}
		}
	}
}
