/**
 * What stands over everybody's head. A hero's is wide, with a mark at every hundred of health, so that how much is left is read and not guessed;
 * a minion's turns gold as soon as the player's next plain blow would take it. Whose they are is in the colour: green, blue, red
 */
import type { BarWidget, EntityView, UnitHudContext, UnitHudPlate, UnitHudSource, Widget } from '@v12-engine/client'
import { snapshotOf } from '@v12-engine/engine'
import { mirrored } from '../heroes/malcor'
import { LAST_HIT } from '../numbers'

/** The player's own, their side's, who is against them, and what is nobody's */
export const SIDE_COLORS = { self: '#74c24a', ally: '#4f9be0', enemy: '#d8402f', neutral: '#d9a441' } as const
const BACK = 'rgb(10 8 7 / 0.82)'
const MANA = '#3f8fd0'
const NOW = '#ffd75a'

/** What the player's hero deals with one plain blow, by who is looking (`hand.ts` says it each frame) */
const blows = new WeakMap<object, number>()
export const setBlow = (state: object, damage: number): void => void blows.set(state, damage)

/** Whether the player's next plain blow takes this minion */
export const inReach = (entity: EntityView, state: object): boolean => {
	const blow = blows.get(state)
	return !!blow && entity.health * (1 + Math.max(entity.stats.armor ?? 0, 0) / 100) <= blow + LAST_HIT.more
}

const health = (width: number, height: number, color: string, more: Partial<BarWidget> = {}): BarWidget => ({
	bar: 'health',
	width,
	height,
	color,
	background: BACK,
	...more
})

/** The plates, each made once for its kind and side: the widgets read the unit as they are drawn */
const made = new Map<string, UnitHudPlate>()
const kept = (key: string, make: () => UnitHudPlate): UnitHudPlate => {
	let plate = made.get(key)
	if (!plate) made.set(key, (plate = make()))
	return plate
}

/** An image of Malcor wears his plate, or everybody would know which one is he */
const imageOf = (entity: EntityView) => snapshotOf(entity.state, mirrored)
const nameOf = (entity: EntityView) => (entity.likeness ? entity.game.unit(entity.likeness.type) : entity.def).name

const heroPlate = (color: string): UnitHudPlate => ({
	show: true,
	gap: 2,
	lift: 8,
	items: [
		{ text: nameOf, size: 13, bold: true, color: '#f2e8d2' },
		{
			row: [
				{
					badge: (entity) => imageOf(entity)?.level ?? entity.level ?? 1,
					shape: 'square',
					size: 20,
					color: '#f2e8d2',
					background: '#15100c',
					border: color
				},
				{
					column: [
						health(112, 12, color, { ticks: 100, ghost: { color: '#f4e3c0', seconds: 0.6 } }),
						{
							bar: (entity) => imageOf(entity)?.mana ?? (entity.maxMana ? (entity.state.mana ?? 0) / entity.maxMana : 0),
							width: 112,
							height: 5,
							color: MANA,
							background: BACK
						}
					],
					gap: 1
				} satisfies Widget
			],
			gap: 2
		}
	]
})

const minionPlate = (color: string, state: object | undefined): UnitHudPlate => ({
	show: true,
	lift: 5,
	items: [health(58, 7, color, state && { color: (entity: EntityView) => (inReach(entity, state) ? NOW : color) })]
})

const stoodPlate = (color: string): UnitHudPlate => ({ show: true, lift: 6, items: [health(150, 11, color, { ticks: 500 })] })
const bigPlate = (color: string): UnitHudPlate => ({
	show: true,
	lift: 6,
	items: [{ text: nameOf, size: 13, bold: true, color: '#f2e8d2' }, health(150, 11, color, { ticks: 250 })]
})

const minions = new WeakMap<object, UnitHudPlate>()

export const plates: UnitHudSource = (entity: EntityView, { relation, state, ...context }: UnitHudContext) => {
	const { tags = [] } = entity.def
	const color = SIDE_COLORS[relation]
	if (entity.def.hero || imageOf(entity)) return kept(`hero ${relation}`, () => heroPlate(color))
	if (tags.includes('structure')) return entity.def.ignored || context.remembered ? null : kept(`stood ${relation}`, () => stoodPlate(color))
	if (['guardian', 'gaol', 'host', 'giant'].some((tag) => tags.includes(tag))) return kept(`big ${relation}`, () => bigPlate(color))
	if (tags.includes('beast')) return kept('beast', () => ({ show: true, lift: 5, items: [health(84, 8, color, { ticks: 250 })] }))
	if (!tags.includes('minion')) return context.default()
	if (relation !== 'enemy') return kept(`minion ${relation}`, () => minionPlate(color, undefined))
	let plate = minions.get(state)
	if (!plate) minions.set(state, (plate = minionPlate(color, state)))
	return plate
}
