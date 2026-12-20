import type { EntityView } from '#client/client/GameState'

/**
 * How the bars over an entity look, decided in code (`GameView.units.hud.bars`), for each entity in view every frame: nothing
 * for the usual. Kept cheap: the same object may be given every time
 *
 * @beta
 */
export interface BarsLook {
	/** None over it, whatever it is */
	hide?: boolean
	/** Its bars, even when it is not hurt, selected or a hero */
	show?: boolean
	/** The words over it, in place of a hero's level and name: `null` for none */
	label?: string | null
	/** CSS colour of the label's words; the client's when left out */
	labelColor?: string
	/** Colours of its bars, by kind, over the client's */
	colors?: Partial<Record<'health' | 'progress' | 'mana' | 'shield', string>>
	/** Bars of the game's own under the rest: a charge, a timer, ammunition. `value` is 0..1 */
	extra?: readonly { value: number; color: string }[]
}

/**
 * Picks a bars look for an entity, or `undefined` to leave it to the client's rules
 *
 * @beta
 */
export type BarsChooser = (entity: EntityView) => BarsLook | undefined

export type { ProjectTo } from './unitHud'
