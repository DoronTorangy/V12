/**
 * Heroes grow: they are called at the first level, and are what the roster says (`FIGHTERS`) and what their abilities say of themselves
 * at the seventh, with all of it learnt. The two small ones of each have three levels, the last one a single one, from the hero's sixth.
 *
 *     const herdfather = world.spawn('herdfather', { at, owner })
 *     season(world, herdfather, 5) // at the fifth level, his points put where they do the most
 */
import {
	type AbilityDef,
	defineHook,
	type EffectDef,
	type Entity,
	heroOf,
	type HookDef,
	learn,
	setHeroLevel,
	type UnitTypeDef,
	type World
} from '@v12-engine/engine'

/** The level a hero is whole at, and the last there is */
export const WHOLE = 7
export const LAST = 10
/** What a hero called just now has of what the roster says of it */
const YOUNG = { health: 0.55, attackDamage: 0.6, mana: 0.7 } as const
/** What each level of an ability does of what the ability says of itself */
const PARTS = [0.6, 0.8, 1] as const

const isUltimate = (ability: AbilityDef) => ability.tags?.includes('ultimate') ?? false

/** An effect with what it hurts and mends said for each level, and every effect inside it so */
function leveled<T>(effect: T): T {
	if (Array.isArray(effect)) return effect.map(leveled) as T
	if (typeof effect !== 'object' || effect === null) return effect
	const { type, amount } = effect as { type?: EffectDef['type']; amount?: unknown }
	const grown = Object.fromEntries(Object.entries(effect).map(([key, value]) => [key, leveled(value)]))
	if ((type === 'damage' || type === 'heal') && typeof amount === 'number') grown.amount = PARTS.map((part) => Math.round(amount * part))
	return grown as T
}

/** A hero's ability, with its levels */
export function withLevels(ability: AbilityDef): AbilityDef {
	if (isUltimate(ability)) return { ...ability, ultimate: true, maxLevel: 1 }
	return {
		...ability,
		maxLevel: PARTS.length,
		description: `${ability.description}. Its first level does six tenths of that, its second eight`,
		effects: leveled(ability.effects)
	}
}

/** How many things a hero can carry */
const CARRIES = 6

/** A hero of the roster as one who is called young and grows, and can carry things */
export function growing(unit: UnitTypeDef): UnitTypeDef {
	const { abilities = [], stats, ...rest } = unit
	const young: UnitTypeDef['stats'] = { ...stats }
	const growth: Record<string, number> = {}
	for (const [stat, part] of Object.entries(YOUNG) as [keyof typeof YOUNG, number][]) {
		const whole = stats[stat] ?? 0
		young[stat] = Math.round(whole * part)
		growth[stat] = (whole - young[stat]) / (WHOLE - 1)
	}
	return { ...rest, stats: young, inventory: CARRIES, hero: { growth: { stats: growth }, learns: abilities, maxLevel: LAST } }
}

/** Puts a hero at a level, and its points into what it can learn: what it is known by as soon as it may, else what it has least of */
export function season(world: World, hero: Entity, level: number = WHOLE): void {
	setHeroLevel(world, hero, level)
	const { learns } = hero.def.hero!
	const levelOf = (id: string) => hero.abilities.find((state) => state.id === id)?.level ?? 0
	while (heroOf(hero)!.points > 0) {
		const wanted = [learns[2], ...[learns[0], learns[1]].sort((a, b) => levelOf(a) - levelOf(b))]
		if (!wanted.some((id) => learn(world, hero, id))) return
	}
}

/** For a game with nothing to grow by (a trial, a place to look at them): every hero comes into the world whole */
export const heroesComeWhole: HookDef = defineHook({
	hook: 'spawn',
	id: 'folk.whole-heroes',
	run(world, unit) {
		if (heroOf(unit)) season(world, unit)
	}
})
