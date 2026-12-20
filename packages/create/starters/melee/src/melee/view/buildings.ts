/**
 * Melee's buildings drawn with the shared art (@v12-engine/assets): a model of its packs made as wide as the building
 * stands, by the size the package says it has (its `sizes.json`), with a lamp over its door at night
 */
import sizesByPath from '@v12-engine/assets/sizes.json'
import type { ModelDef, ModelLightDef } from '@v12-engine/client'

/** Every model of the package by its path in `models/`, with its size in its own units: across, up, deep */
const sizes = new Map<string, number[]>(Object.entries(sizesByPath as Record<string, number[]>))

/** The size a model of the package has, in its own units, or nothing for one it does not have */
export const sizeOf = (src: string): number[] | undefined => sizes.get(src)

/**
 * A model of the package (`rts/barracks.glb`) made `width` across at its widest, its lamp over the door: a third of
 * the way up its front (the packs' buildings face +z)
 */
export function building(src: string, width: number, own: Partial<ModelDef> = {}): ModelDef {
	const size = sizes.get(src)
	if (!size) throw new Error(`@v12-engine/assets has no model ${src}`)
	const lamp: ModelLightDef = {
		name: 'door',
		offset: [0, size[1] * 0.3, size[2] / 2 + 0.12],
		color: [1, 0.74, 0.45],
		intensity: 1.3,
		range: 5,
		flicker: 0.06
	}
	const scale = width / Math.max(size[0], size[2])
	// over its roof, where it smokes and burns when hurt (`damaged` in looks.ts)
	const roof = { offset: [0, size[1] * 0.8, 0] as [number, number, number] }
	return { src, scale, lights: [lamp], ...own, points: { roof, ...own.points } }
}
