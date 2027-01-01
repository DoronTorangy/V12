/** What the client says of a hero, from the rules themselves: their place, what they can do, their numbers by level; and who was picked last */
import { abilityText, describeAbility, type Stats } from '@v12-engine/engine'
import { HEROES, type Place, PLACES } from '../heroes/index'
import type { HeroPart } from '../heroes/part'
import type { Pick } from '../match'
import { LAST_LEVEL } from '../numbers'
import { vows } from '../vows'

export const TITLES: Record<Place, string> = { top: 'Top', jungle: 'Jungle', middle: 'Middle', bottom: 'Bottom', support: 'Support' }
export const PLACE_IDS = Object.keys(PLACES) as Place[]
export const face = (hero: string) => `/images/folk/${hero}.webp`

const PARTS = new Map(HEROES.map((part) => [part.unit.id, part]))
export const partOf = (hero: string): HeroPart => PARTS.get(hero) ?? HEROES[0]
export const nameOf = (hero: string): string => partOf(hero).unit.name

/** The place a hero is made for, and by it the seat of who plays them */
export const placeOf = (hero: string | undefined): number =>
	Math.max(
		0,
		Object.values(PLACES).findIndex((parts) => parts.some(({ unit }) => unit.id === hero))
	)
export const madeFor = (hero: string): Place => PLACE_IDS[placeOf(hero)]

/** What a hero can do, each with its key and its words, the numbers as they are at level one */
export function kitOf({ unit, abilities, buffs }: HeroPart) {
	const stats = { attackDamage: 0, abilityPower: 0, armor: 0, magicResist: 0, ...unit.stats } as Stats
	const facts = { stats, heroLevel: 1, ownAttackDamage: stats.attackDamage }
	const { innate, learns = [] } = unit.hero!
	return [innate, ...learns].flatMap((id, i) => {
		const ability = abilities.find((one) => one.id === id)
		return ability
			? [
					{
						id: ability.id,
						key: ['', 'Q', 'W', 'E', 'R'][i],
						name: ability.name,
						says: abilityText(describeAbility(ability, 1, facts, (id) => buffs.find((buff) => buff.id === id)))
					}
				]
			: []
	})
}

/** The numbers worth comparing, in the order they are read, and how each is written */
const SHOWN: readonly [keyof Stats, string, (value: number) => string][] = [
	['health', 'Health', (value) => String(Math.round(value))],
	['healthRegen', 'Health each second', (value) => value.toFixed(1)],
	['mana', 'Mana', (value) => String(Math.round(value))],
	['manaRegen', 'Mana each second', (value) => value.toFixed(1)],
	['attackDamage', 'Attack', (value) => String(Math.round(value))],
	['attackSpeed', 'Attacks each second', (value) => value.toFixed(2)],
	['attackRange', 'Range', (value) => value.toFixed(1)],
	['armor', 'Armor', (value) => String(Math.round(value))],
	['magicResist', 'Magic resist', (value) => String(Math.round(value))],
	['moveSpeed', 'Speed', (value) => value.toFixed(1)]
]

/** What of a number a hero has at a level: what they start with, and as much more for each level since */
export function statAt({ unit }: HeroPart, stat: keyof Stats, level: number): number {
	const { stats = {}, percent = {} } = (unit.hero?.growth ?? {}) as { stats?: Partial<Stats>; percent?: Partial<Stats> }
	const more = Math.min(level, LAST_LEVEL) - 1
	return (((unit.stats as Partial<Stats>)[stat] ?? 0) + (stats[stat] ?? 0) * more) * (1 + (percent[stat] ?? 0) * more)
}

export const numbersOf = (part: HeroPart, level: number) =>
	SHOWN.filter(([stat]) => statAt(part, stat, LAST_LEVEL) > 0).map(([stat, label, write]) => ({
		id: stat,
		label,
		says: write(statAt(part, stat, level)),
		grows: statAt(part, stat, LAST_LEVEL) > statAt(part, stat, 1)
	}))

const KEPT = 'centuries:pick'

/** Who was played last, and with which vow: the first of each where nothing is kept */
export function kept(): Pick {
	try {
		const { hero, vow } = JSON.parse(localStorage.getItem(KEPT) ?? '{}') as Partial<Pick>
		if (hero && PARTS.has(hero) && vows.some(({ id }) => id === vow)) return { hero, vow: vow! }
	} catch {
		// (what is kept is no pick: the first of each)
	}
	return { hero: HEROES[0].unit.id, vow: vows[0].id }
}
export function keep(pick: Pick): void {
	try {
		localStorage.setItem(KEPT, JSON.stringify(pick))
	} catch {
		// (not kept, then)
	}
}
