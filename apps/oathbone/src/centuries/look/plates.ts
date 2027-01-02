/**
 * What stands over everybody's head. A hero's is wide, with a mark at every hundred of health, so that how much is left is read and not guessed;
 * a minion's turns gold as soon as the player's next plain blow would take it. Whose they are is in the colour: green, blue, red
 */
import type { BarWidget, EntityView, UnitHudContext, UnitHudPlate, UnitHudSource, Widget } from '@v12-engine/client'
import { snapshotOf } from '@v12-engine/engine'
import { mirrored } from '../heroes/malcor'
import { LAST_HIT } from '../numbers'
import { inGrass } from './grass'
import { heldBy } from './resource'
import { MANA_COLOR } from '../resources'

/** The player's own, their side's, who is against them, and what is nobody's */
export const SIDE_COLORS = { self: '#74c24a', ally: '#4f9be0', enemy: '#d8402f', neutral: '#d9a441' } as const
const BACK = 'rgb(10 8 7 / 0.82)'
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

/** An eye shut, beside the name of one of one's own side whom nobody of the other sees */
const SHUT = `data:image/svg+xml,${encodeURIComponent(
	"<svg xmlns='http://www.w3.org/2000/svg' width='48' height='48' viewBox='0 0 24 24' fill='none' stroke-linecap='round'><g stroke='#0c1414' stroke-width='5.5'><path d='M3 9.5c3 4 6 5.5 9 5.5s6-1.5 9-5.5M6 13.5L4 16m8-.5V19m6-5.5l2 2.5'/></g><path stroke='#a4f2e4' stroke-width='2.6' d='M3 9.5c3 4 6 5.5 9 5.5s6-1.5 9-5.5M6 13.5L4 16m8-.5V19m6-5.5l2 2.5'/></svg>"
)}`

/** And its colour */
const paysIn = (entity: EntityView): string => (imageOf(entity) ? MANA_COLOR : heldBy(entity).resource.color)
/** How full the thin bar under a hero's health is, by what they pay with */
const paysOf = (entity: EntityView): number => {
	const { value, max } = heldBy(entity)
	return imageOf(entity)?.mana ?? (max ? value / max : 0)
}

const heroPlate = (color: string, hidden = false, pays = true): UnitHudPlate => ({
	show: true,
	gap: 2,
	lift: 8,
	items: [
		hidden
			? {
					row: [
						{ icon: SHUT, size: 20 },
						{ text: (entity) => `${nameOf(entity)}, hidden`, size: 13, bold: true, color: '#b4f4e8' }
					],
					gap: 4
				}
			: { text: nameOf, size: 13, bold: true, color: '#f2e8d2' },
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
						// (none for who pays with nothing)
						...(pays ? [{ bar: paysOf, width: 112, height: 5, color: paysIn, background: BACK }] : [])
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
	if (entity.def.hero || imageOf(entity)) {
		const hidden = inGrass(entity)
		const pays = !!imageOf(entity) || heldBy(entity).resource.scheme !== 'none'
		return kept(`hero ${relation}${hidden ? ' hidden' : ''}${pays ? '' : ' bare'}`, () => heroPlate(color, hidden, pays))
	}
	if (tags.includes('structure')) return entity.def.ignored || context.remembered ? null : kept(`stood ${relation}`, () => stoodPlate(color))
	if (['guardian', 'gaol', 'host', 'giant'].some((tag) => tags.includes(tag))) return kept(`big ${relation}`, () => bigPlate(color))
	if (tags.includes('beast')) return kept('beast', () => ({ show: true, lift: 5, items: [health(84, 8, color, { ticks: 250 })] }))
	if (tags.includes('dummy')) return kept(`dummy ${relation}`, () => ({ show: true, lift: 6, items: [health(112, 10, color, { ticks: 250 })] }))
	if (!tags.includes('minion')) return context.default()
	if (relation !== 'enemy') return kept(`minion ${relation}`, () => minionPlate(color, undefined))
	let plate = minions.get(state)
	if (!plate) minions.set(state, (plate = minionPlate(color, state)))
	return plate
}
