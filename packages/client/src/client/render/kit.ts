/**
 * What a game's own renderers are written with (`GameView.renderers`): a renderer made from the render kit of the
 * client (`LiteRenderKit`, `lite/kit`), and the few types the looks share with it: a colour, the ring under what is
 * selected, a number the same for the same entity
 */
import type { LiteFeatureRenderer, LiteRendererFactory } from '../../lite/kit/kit'

/**
 * A colour as red, green and blue, each 0 to 1 (and over, for a glow past white)
 *
 * @public
 */
export type Rgb = [number, number, number]

/**
 * One thing a game draws by itself (`GameView.renderers`), made from the render kit: told what each snapshot changed,
 * drawn every frame, taken away with the client
 *
 * @beta
 */
export type FeatureRenderer = LiteFeatureRenderer

/**
 * Makes a renderer of a game's own from the render kit (`LiteRenderKit`), see `GameView.renderers`
 *
 * @beta
 */
export type RendererFactory = LiteRendererFactory

/**
 * The ring under a selected entity (`GameView.units.ring`): its colour, its width across, or none
 *
 * @beta
 */
export interface RingLook {
	/** The ring's colour, 0 to 1 per channel; the look's own when left out */
	color?: Rgb
	/** The ring's width across, in cells; the look's own when left out */
	size?: number
	/** Whether the ring is not drawn at all */
	hidden?: boolean
}

export { polymorphsOf, typeDrawnAs } from '../lookModels'

/** A number from 0 to 1 that is always the same for the same entity, and another one for every `salt` */
export function chance(id: number, salt: number): number {
	let h = Math.imul(id ^ (salt * 0x9e3779b9), 0x85ebca6b)
	h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
	return ((h ^ (h >>> 16)) >>> 0) / 0xffffffff
}
