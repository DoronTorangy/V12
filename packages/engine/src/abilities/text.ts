import {
	type AbilityDef,
	anyEffect,
	at,
	type BuffDef,
	type EffectDef,
	innerEffects,
	type EffectValue,
	type EffectValueContext,
	type Scaled,
	type Scaling,
	type StatKey,
	type Stats
} from '#engine/defs'

/*
 * What an ability says it does, worked out for the one who has it: "deals 80 (50 + 60% ability power)", not "deals
 * 50/100/150 plus 60% of ability power". Its description is a template with values in braces (`{damage}`), each worked
 * out from the caster's stats as they are now, the same way the simulation does it (`scaled`, `stats.ts`). The values
 * are the ability's own (`AbilityDef.values`), or found in its effects (`damage`, `heal`, `duration`...); and an ability
 * can say all of it in code instead (`AbilityDef.describe`).
 */

/**
 * What the caster brings to an ability's numbers: its stats now, its level as a hero, and the attack damage of its own
 *
 * @beta
 */
export interface CasterFacts {
	/** The stats of the caster now, which the numbers of an ability scale from */
	stats: Readonly<Stats>
	/** 1 for what is not a hero */
	heroLevel: number
	/** The attack damage it has from its type and its levels, without what it carries or what is on it */
	ownAttackDamage: number
}

/**
 * What the text of an ability is worked out from: the ability at a level, its caster, and the buffs it puts on
 *
 * @beta
 */
export interface AbilityTextContext {
	/** The ability the text is worked out for */
	ability: AbilityDef
	/** The level of the ability: 1 for one that has no levels */
	level: number
	/** What the caster brings to the ability's numbers: its stats, hero level and own attack damage */
	caster: CasterFacts
	/** A buff by id, for how long the ones the ability puts on last */
	buff?: (id: string) => BuffDef | undefined
	/** A value of the ability, by name, worked out (see `abilityValues`) */
	value(name: string): AbilityValue | undefined
}

/**
 * A part of a value that comes from a stat of the caster: 60% of ability power
 *
 * @beta
 */
export interface ValuePart {
	/** The stat, `level` for each level of a hero past the first, `bonusAttackDamage` for what is added to its own */
	stat: StatKey | 'level' | 'bonusAttackDamage'
	/** How much of it: 0.6 */
	ratio: number
	/** What that comes to now */
	amount: number
}

/**
 * A number of an ability, worked out: its total, and what it is made of
 *
 * @beta
 */
export interface AbilityValue {
	/** The value in full: `base` and every part added up */
	total: number
	/** What it is without the stats of the caster */
	base: number
	/** The stat-scaled parts of the value, one for each stat of the caster that adds to it */
	parts: ValuePart[]
	/** What follows the number: `s` for seconds, `%`. Nothing when left out */
	unit?: string
}

/**
 * How a game gives a value of an ability: an amount and what scales it, or worked out in code
 *
 * @beta
 */
export type AbilityValueDef =
	{ amount?: Scaled; scaling?: Scaling; unit?: string; percent?: boolean } | ((context: AbilityTextContext) => number | AbilityValue)

/**
 * A piece of the text of an ability: words, or a value to show as one (bold, its parts in their colours)
 *
 * @beta
 */
export type TextSegment = string | { name: string; value: AbilityValue }

/**
 * An amount with what the stats of the caster add to it, and the parts that come from each: the same arithmetic as
 * the simulation (`scaled`)
 *
 * @internal
 */
export function scaledParts(amount: number, scaling: Scaling | undefined, level: number, caster: CasterFacts): AbilityValue {
	const parts: ValuePart[] = []
	let total = amount
	if (scaling) {
		for (const key in scaling) {
			const stat = key as ValuePart['stat']
			const ratio = at(scaling[stat], level)
			if (!ratio) continue
			const of =
				stat === 'level'
					? caster.heroLevel - 1
					: stat === 'bonusAttackDamage'
						? Math.max(caster.stats.attackDamage - caster.ownAttackDamage, 0)
						: caster.stats[stat]
			const part = of * ratio
			total += part
			parts.push({ stat, ratio, amount: part })
		}
	}
	return { total, base: amount, parts }
}

/**
 * The value of an amount for an ability's text (`abilityValues`): at the level, or what its code says for the caster
 * as it is, with no effect landing and no target
 *
 * @beta
 */
export function valueFor(value: EffectValue | undefined, level: number, caster: CasterFacts, fallback = 0): number {
	if (typeof value !== 'function') return at(value, level, fallback)
	const asked: EffectValueContext = { level, caster }
	return value(asked)
}

/** The effects of an ability, those inside others (a missile's, a delay's) too, in order */
function* allEffects(effects: readonly EffectDef[] | undefined): Iterable<EffectDef> {
	for (const effect of effects ?? []) {
		yield effect
		yield* allEffects(innerEffects(effect))
	}
}

/**
 * The values of an ability at a level, for a caster, by name: its own (`AbilityDef.values`), and what its effects say
 * when it does not name them itself: `damage`, `heal`, `shield` and `amount` (the first effect of each kind with an
 * amount), `duration`, `radius`, `chance` (in percent), `range`, `cooldown`, `charges` and `refill`, `mana`, `window` (a recast's), `count` and `distance`
 *
 * @beta
 */
export function abilityValues(
	ability: AbilityDef,
	level: number,
	caster: CasterFacts,
	buff?: (id: string) => BuffDef | undefined
): Map<string, AbilityValue> {
	const values = new Map<string, AbilityValue>()
	const context: AbilityTextContext = { ability, level, caster, buff, value: (name) => values.get(name) }
	const plain = (total: number, unit?: string): AbilityValue => ({ total, base: total, parts: [], unit })
	const found = (name: string, value: AbilityValue | undefined) => {
		if (value && !values.has(name)) values.set(name, value)
	}

	// what the effects say, first
	for (const effect of [...allEffects([...ability.effects, ...(ability.passive ?? [])])].map(anyEffect)) {
		if (effect.amount !== undefined || effect.scaling) {
			const value = scaledParts(valueFor(effect.amount, level, caster), effect.scaling, level, caster)
			if (effect.type === 'damage' || effect.type === 'heal') found(effect.type, value)
			found('amount', value)
		}
		if (effect.duration !== undefined) found('duration', plain(valueFor(effect.duration, level, caster), 's'))
		else if (effect.buff && buff) {
			const lasting = buff(effect.buff)?.duration
			if (lasting !== undefined) found('duration', plain(at(lasting as Scaled, level), 's'))
		}
		if (effect.radius !== undefined) found('radius', plain(valueFor(effect.radius, level, caster)))
		if (effect.chance !== undefined) found('chance', plain(valueFor(effect.chance, level, caster) * 100, '%'))
		if (effect.count !== undefined) found('count', plain(at(effect.count, level)))
		if (effect.distance !== undefined) found('distance', plain(at(effect.distance, level)))
	}
	if (ability.range !== undefined) found('range', plain(at(ability.range, level)))
	if (ability.cooldown !== undefined) found('cooldown', plain(at(ability.cooldown, level), 's'))
	if (ability.charges) {
		found('charges', plain(at(ability.charges.count, level)))
		found('refill', plain(at(ability.charges.refill, level), 's'))
	}
	if (ability.manaCost !== undefined) found('mana', plain(at(ability.manaCost, level)))
	if (ability.recast) found('window', plain(at(ability.recast.window, level), 's'))

	// the ability's own, over what was found: in the order given, so one may use another
	for (const [name, def] of Object.entries(ability.values ?? {})) {
		let value: AbilityValue
		if (typeof def === 'function') {
			const made = def(context)
			value = typeof made === 'number' ? plain(made) : made
		} else {
			value = scaledParts(at(def.amount, level), def.scaling, level, caster)
			if (def.percent) {
				value = {
					total: value.total * 100,
					base: value.base * 100,
					parts: value.parts.map((part) => ({ ...part, ratio: part.ratio * 100, amount: part.amount * 100 }))
				}
				value.unit = '%'
			}
			if (def.unit) value.unit = def.unit
		}
		values.set(name, value)
	}
	return values
}

/**
 * What the ability says it does, for this caster now: its description with each `{value}` worked out (or its own
 * `describe`), as words and values. A name it has no value for is left as it is written, braces and all
 *
 * @beta
 */
export function describeAbility(ability: AbilityDef, level: number, caster: CasterFacts, buff?: (id: string) => BuffDef | undefined): TextSegment[] {
	const values = abilityValues(ability, level, caster, buff)
	const context: AbilityTextContext = { ability, level, caster, buff, value: (name) => values.get(name) }
	const said = ability.describe ? ability.describe(context) : (ability.description ?? '')
	if (typeof said !== 'string') return said
	const segments: TextSegment[] = []
	let from = 0
	for (const match of said.matchAll(/\{([a-zA-Z][\w.]*)\}/g)) {
		const value = values.get(match[1])
		if (!value) continue
		if (match.index > from) segments.push(said.slice(from, match.index))
		segments.push({ name: match[1], value })
		from = match.index + match[0].length
	}
	if (from < said.length) segments.push(said.slice(from))
	return segments
}

/**
 * How a stat is called in the text of an ability
 *
 * @beta
 */
export const STAT_WORDS: Partial<Record<ValuePart['stat'], string>> = {
	abilityPower: 'ability power',
	attackDamage: 'attack damage',
	bonusAttackDamage: 'bonus attack damage',
	health: 'max health',
	mana: 'max mana',
	armor: 'armor',
	magicResist: 'magic resist',
	moveSpeed: 'move speed',
	attackSpeed: 'attack speed',
	level: 'per level'
}

/**
 * A number as an ability's text shows it: whole, or with one decimal when it is small and has one
 *
 * @beta
 */
export function formatNumber(value: number): string {
	const rounded = Math.abs(value) < 10 ? Math.round(value * 10) / 10 : Math.round(value)
	return String(rounded)
}

/**
 * A value in words: `80`, or `80 (50 + 60% ability power)` when stats add to it
 *
 * @beta
 */
export function valueText(value: AbilityValue): string {
	const total = `${formatNumber(value.total)}${value.unit ?? ''}`
	if (value.parts.length === 0) return total
	const parts = value.parts.map((part) =>
		part.stat === 'level' ? `${formatNumber(part.ratio)} per level` : `${formatNumber(part.ratio * 100)}% ${STAT_WORDS[part.stat] ?? part.stat}`
	)
	// nothing of its own: all of it comes from the stats
	return `${total} (${[...(value.base ? [formatNumber(value.base)] : []), ...parts].join(' + ')})`
}

/**
 * The text of an ability as plain words: for a tooltip of words only, a log, a test
 *
 * @beta
 */
export function abilityText(segments: readonly TextSegment[]): string {
	return segments.map((segment) => (typeof segment === 'string' ? segment : valueText(segment.value))).join('')
}
