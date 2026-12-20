import { attackStat, baseStats, type StatKey, type Stats, swingTiming } from '@v12-engine/engine'
import type { EntityView } from '#client/client/GameState'
import type { StatLine } from '#client/client/ui'

/** The stat sheet of a unit, the way the panels show it: which stats, how each is put, and whether it went up or down */

type Format = 'number' | 'decimal' | 'percent' | 'distance'

/** Distances and speeds are shown the way players of hero arena games know them: 80 to one unit of the map */
const DISTANCE_SCALE = 80

/**
 * The stats in the order the panel shows them, the MOBA pack's among them (`mobaStatsPack`), for a game that has them.
 * `always` ones are shown even when there is nothing of them
 */
const STAT_LINES: { key: StatKey; label: string; short?: string; tone?: string; hint: string; format: Format; always?: boolean }[] = [
	{
		key: 'attackDamage',
		label: 'Attack',
		short: 'AD',
		tone: 'physical',
		hint: 'Attack damage: what a basic attack deals, before armor',
		format: 'number'
	},
	{ key: 'abilityPower', label: 'Power', short: 'AP', tone: 'magic', hint: 'Ability power: makes abilities stronger', format: 'number' },
	{ key: 'attackSpeed', label: 'Atk speed', short: 'AS', hint: 'Attacks per second', format: 'decimal' },
	{ key: 'attackRange', label: 'Range', short: 'RNG', hint: 'How far attacks reach', format: 'distance' },
	{ key: 'critChance', label: 'Crit', short: 'CRIT', hint: 'Chance of an attack to strike critically', format: 'percent' },
	{ key: 'critDamage', label: 'Crit dmg', short: 'CDMG', hint: 'What a critical strike deals, compared to a plain one', format: 'percent' },
	{ key: 'armorPenetration', label: 'Armor pen', hint: 'Part of the armor of targets that is ignored', format: 'percent' },
	{ key: 'lethality', label: 'Lethality', hint: 'Armor of targets that is ignored', format: 'number' },
	{ key: 'magicPenetrationPercent', label: 'Magic pen %', hint: 'Part of the magic resist of targets that is ignored', format: 'percent' },
	{ key: 'magicPenetration', label: 'Magic pen', hint: 'Magic resist of targets that is ignored', format: 'number' },
	{ key: 'lifeSteal', label: 'Life steal', hint: 'Part of the damage of attacks that comes back as health', format: 'percent' },
	{ key: 'omnivamp', label: 'Omnivamp', hint: 'Part of all damage dealt that comes back as health', format: 'percent' },
	{ key: 'armor', label: 'Armor', short: 'ARM', tone: 'defense', hint: 'Holds off physical damage', format: 'number', always: true },
	{ key: 'magicResist', label: 'Magic res', short: 'MR', tone: 'resist', hint: 'Holds off magic damage', format: 'number', always: true },
	{ key: 'incomingDamage', label: 'Dmg taken', hint: 'Damage it takes is this much more, or less, after armor', format: 'percent' },
	{ key: 'incomingPhysicalDamage', label: 'Phys taken', hint: 'Physical damage it takes is this much more, or less', format: 'percent' },
	{ key: 'incomingMagicDamage', label: 'Magic taken', hint: 'Magic damage it takes is this much more, or less', format: 'percent' },
	{ key: 'incomingTrueDamage', label: 'True taken', hint: 'True damage it takes is this much more, or less', format: 'percent' },
	{ key: 'outgoingDamage', label: 'Dmg dealt', hint: 'All the damage it deals is this much more, or less', format: 'percent' },
	{ key: 'incomingHealing', label: 'Healing', hint: 'Healing it gets is this much more, or less (an anti-heal)', format: 'percent' },
	{ key: 'tenacity', label: 'Tenacity', hint: 'Stuns and slows are this much shorter', format: 'percent' },
	{ key: 'slowResist', label: 'Slow res', hint: 'Slows are this much weaker', format: 'percent' },
	{ key: 'healthRegen', label: 'HP regen', hint: 'Health regained per second', format: 'decimal' },
	{ key: 'manaRegen', label: 'Mana regen', hint: 'Mana regained per second', format: 'decimal' },
	{ key: 'healShieldPower', label: 'Heal power', hint: 'Heals and shields given are this much stronger', format: 'percent' },
	{ key: 'moveSpeed', label: 'Speed', short: 'MS', hint: 'Movement speed', format: 'distance' },
	{ key: 'abilityHaste', label: 'Haste', short: 'AH', hint: 'Ability haste: shortens cooldowns, 100 halve them', format: 'number' },
	{ key: 'sight', label: 'Sight', hint: 'How far it sees. Less far at night', format: 'distance' }
]

/** The stats the sheet has words of its own for */
const WORDED = new Set<string>(STAT_LINES.map((line) => line.key))

function formatStat(value: number, format: Format): string {
	if (format === 'percent') return `${Math.round(value * 100)}%`
	if (format === 'distance') return String(Math.round(value * DISTANCE_SCALE))
	if (format === 'decimal') return String(Math.round(value * 100) / 100)
	return String(Math.round(value))
}

/**
 * A line for each of its attacks past the first (`UnitTypeDef.attacks`: a second weapon, for the air): what it deals,
 * and in its hint what it hits, how fast and how far, by the stats it reads (`AttackDef.stats`)
 */
function weaponLines(entity: EntityView, base: Readonly<Stats>): StatLine[] {
	const { stats } = entity
	return (entity.def.attacks ?? []).slice(1).map((attack, i): StatLine => {
		const damage = attackStat(stats, attack, 'damage')
		const was = attackStat(base, attack, 'damage')
		const hits = attack.targets ? ` at ${attack.targets.join(' and ')}` : ''
		const speed = formatStat(attackStat(stats, attack, 'speed'), 'decimal')
		const range = formatStat(attackStat(stats, attack, 'range'), 'distance')
		return {
			id: `attack${i + 2}`,
			label: `Attack ${i + 2}`,
			value: formatStat(damage, 'number'),
			hint: `What its attack ${i + 2} deals${hits}, ${speed} times a second, as far as ${range}.`,
			change: Math.abs(damage - was) < 1e-6 ? undefined : damage > was ? 'up' : 'down',
			tone: 'physical'
		}
	})
}

/**
 * The timing of its first attack (GF6): the windup to the blow and the recovery after it, in seconds at the attack
 * speed it has now (`AttackDef.damagePoint`, `AttackDef.recovery`). None for what does not attack
 */
function timingLine(entity: EntityView, base: Readonly<Stats>): StatLine | undefined {
	const attack = entity.def.attacks?.[0]
	if (!attack) return undefined
	const speed = attack.stats?.speed ?? 'attackSpeed'
	const now = swingTiming(attack.damagePoint, base[speed] ?? 0, entity.stats[speed] ?? 0, attack.recovery)
	const was = swingTiming(attack.damagePoint, base[speed] ?? 0, base[speed] ?? 0, attack.recovery)
	if (!now || !was) return undefined
	const seconds = (value: number) => String(Math.round(value * 100) / 100)
	return {
		id: 'attackTiming',
		label: 'Windup / Recovery',
		value: `${seconds(now.swing)} / ${seconds(now.recovery)} s`,
		hint:
			'Seconds from the start of an attack to its blow, and after the blow before it may move again' +
			(now.recovery ? '' : ': none, it may walk away the moment the blow lands'),
		// a shorter windup is better
		change: Math.abs(now.swing - was.swing) < 1e-6 ? undefined : now.swing < was.swing ? 'up' : 'down'
	}
}

/**
 * The stats a hero's panel shows when the game names none (`GameView.hud.heroStats`): attack damage and ability power,
 * armor and magic resist, attack speed and crit, move speed and range, two to a row
 */
export const HERO_STATS: readonly StatKey[] = [
	'attackDamage',
	'abilityPower',
	'armor',
	'magicResist',
	'attackSpeed',
	'critChance',
	'moveSpeed',
	'attackRange'
]

/**
 * The lines of the stat sheet of an entity. What it has nothing of is left out, unless `only` names the ones to show:
 * then they are in its order
 */
export function describeStats(entity: EntityView, only?: readonly StatKey[]): StatLine[] {
	const { stats } = entity
	const base = baseStats(entity.def, entity.game)
	const lines: StatLine[] = []
	for (const { key, label, short, tone, hint, format, always } of STAT_LINES) {
		// a stat of a pack the game does not have (the MOBA stats: `mobaStatsPack`)
		if (!(key in base)) continue
		const value = stats[key]
		if (only) {
			if (!only.includes(key)) continue
		} else {
			// everyone strikes critically for the same, until something changes that
			if (key === 'critDamage' ? value === base[key] && !stats.critChance : !value && !always) continue
			if (always && !value && !entity.isUnit && !stats.armor && !stats.magicResist) continue
		}
		// what gets through, by the game's own formula
		const type = key === 'armor' ? 'physical' : key === 'magicResist' ? 'magic' : undefined
		const mitigated = type ? ` Takes ${Math.round(entity.game.settings.combat.mitigation(type, stats) * 100)}% of it` : ''
		lines.push({
			id: key,
			label,
			value: formatStat(value, format),
			hint: hint + mitigated,
			change: Math.abs(value - base[key]) < 1e-6 ? undefined : value > base[key] ? 'up' : 'down',
			...(short && { short }),
			...(tone && { tone })
		})
		// its other attacks after its first's damage
		if (key === 'attackDamage' && !only) lines.push(...weaponLines(entity, base))
		// how its attack is timed after how fast it attacks
		if (key === 'attackSpeed' && !only) {
			const timing = timingLine(entity, base)
			if (timing) lines.push(timing)
		}
	}
	// the game's own stats, after the engine's, when there is anything of them: those worded above (a pack's) once
	for (const { id, name, description, format } of entity.game.stats) {
		if (WORDED.has(id)) continue
		const value = stats[id]
		if (only ? !only.includes(id) : !value) continue
		lines.push({
			id,
			label: name,
			value: formatStat(value, format ?? 'number'),
			hint: description ?? name,
			change: Math.abs(value - base[id]) < 1e-6 ? undefined : value > base[id] ? 'up' : 'down'
		})
	}
	// in the order asked for
	if (only) lines.sort((a, b) => only.indexOf(a.id as StatKey) - only.indexOf(b.id as StatKey))
	return lines
}
