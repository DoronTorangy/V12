import { at, baseStats, type CasterFacts, describeAbility, type Registry, type TextSegment } from '@v12-engine/engine'
import type { EntityView } from './GameState'

/*
 * What a tooltip of an ability shows: its picture, name, key and level, what it costs and how long it takes to come
 * back (with the caster's haste), and what it does in words worked out for the caster as it is now (see
 * `describeAbility`). The HUD draws it; a game changes any of it, or draws its own (`GameView.hud.abilityTip`).
 */

/**
 * What a tooltip of an ability shows, worked out for its caster; the HUD draws it, and `GameView.hud.abilityTip` replaces the drawing
 *
 * @beta
 */
export interface AbilityTip {
	/** The ability's id (`AbilityDef.id`) */
	id: string
	/** The ability's name shown at the top of the tooltip */
	name: string
	/** The ability's picture, by an icon's name or a URL; none when it has none */
	icon?: string
	/** The key that casts it, none for what is always on */
	hotkey?: string
	/** Its level now (0 for one not learned yet), and the most it goes to */
	level: number
	/** The highest level the ability can be learned to */
	maxLevel: number
	/** Whether the ability is always on rather than cast, so that it has no hotkey, cost or cooldown */
	passive: boolean
	/** What a cast costs, at its level */
	mana?: number
	/** Health a cast costs at its level; none when it costs none */
	health?: number
	/** Seconds until it can be cast again after a cast, with the caster's haste */
	cooldown?: number
	/** How far the target may be for a cast, in cells; none for an ability with no range */
	range?: number
	/** Seconds it takes to cast */
	castTime?: number
	/** What it does, worked out for the caster: words, and values to show as values */
	text: TextSegment[]
	/** Lines under it: why it cannot be cast now, what the next level does */
	notes: string[]
}

/**
 * What the caster brings to the numbers of an ability, as its player's screen knows it
 *
 * @internal
 */
export function casterFactsOf(caster: EntityView, registry: Registry): CasterFacts {
	const level = caster.level ?? 1
	const own = baseStats(caster.def, registry).attackDamage + (level - 1) * (caster.def.hero?.growth.stats?.attackDamage ?? 0)
	return { stats: caster.stats, heroLevel: level, ownAttackDamage: own }
}

/**
 * The tooltip of an ability of a caster: at its level now, or at `level` (the next one, when a point may go into it).
 * `extra` fills in what the HUD knows and the ability does not (its picture, its key, why it cannot be cast)
 *
 * @beta
 */
export function abilityTip(
	registry: Registry,
	caster: EntityView,
	id: string,
	level: number,
	extra: Partial<Pick<AbilityTip, 'icon' | 'hotkey' | 'maxLevel' | 'notes'>> = {}
): AbilityTip {
	const def = registry.ability(id)
	// an ability not learned yet says what its first level does
	const shown = Math.max(level, 1)
	const facts = casterFactsOf(caster, registry)
	const cooldown = at(def.cooldown, shown)
	return {
		id,
		name: def.name,
		icon: extra.icon,
		hotkey: extra.hotkey,
		level,
		maxLevel: extra.maxLevel ?? def.maxLevel ?? 1,
		passive: def.target === 'passive',
		mana: at(def.manaCost, shown) || undefined,
		health: at(def.healthCost, shown) || undefined,
		cooldown: cooldown ? registry.settings.combat.cooldown(cooldown, facts.stats) : undefined,
		range: def.range !== undefined ? at(def.range, shown) : undefined,
		castTime: def.castTime || undefined,
		// a buff that is not there has no duration to tell, rather than no tooltip
		text: describeAbility(def, shown, facts, (buff) => (registry.buffs.has(buff) ? registry.buff(buff) : undefined)),
		notes: extra.notes ?? []
	}
}
