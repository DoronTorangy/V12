/**
 * What a model's material glows with in the renderer's glow layer (`Batch.glow`): the client's `WorldGlow`
 * (`client/glow.ts`) as far as a material goes. A material glows where its maker made it shine (its emissive colour
 * is not black: `shines`); how much is its model's say (`ModelDef.glow`: 1 as made when left out, a number, or by day
 * and by night in a colour of its own), the night being how far the lamps are up (`nightOf`). The layer's own
 * strength and spread (`renderer.glow`) are the world's (`MapGlow`), not a model's.
 */
import type { ModelDef } from '#client/client/looks'

/** How much a model's glow is of what it was made to shine, at an hour (`night`: 0 by day, 1 once the lamps are fully up) */
export function glowAmount(glow: ModelDef['glow'], night: number): number {
	if (glow === undefined) return 1
	if (glow === false) return 0
	if (typeof glow === 'number') return glow
	const day = glow.day ?? 1
	return day + ((glow.night ?? day) - day) * night
}

/** Whether a material is made to shine: its emissive colour is not black (the client's `shines`, as its standard material is made) */
export const shines = (emissive: readonly number[]): boolean => emissive[0] > 0 || emissive[1] > 0 || emissive[2] > 0

/**
 * The colour a material glows with (the client's `colorOf`): its emissive colour times its model's amount and the
 * model's own colour for it. Nothing where it does not shine, or its model says none
 */
export function glowColour(emissive: readonly number[], glow: ModelDef['glow'], night: number): [number, number, number] | undefined {
	if (!shines(emissive)) return undefined
	const amount = glowAmount(glow, night)
	if (!(amount > 0)) return undefined
	const tint = (typeof glow === 'object' && glow.color) || WHITE
	return [emissive[0] * amount * tint[0], emissive[1] * amount * tint[1], emissive[2] * amount * tint[2]]
}

const WHITE = [1, 1, 1] as const
