/**
 * What a game burns, as the screen asks it before the code that draws a fire is fetched (`foliageFire.ts`, with the grass
 * it burns: `loadFoliage`): whether its rules burn grass or trees, and an effect of the fire by its name
 */
import { BURNING, FOLIAGE, type FoliageOptions, type Registry } from '@v12-engine/engine'
import { PRESET_FX } from './fx/presets'
import type { FxDef } from './fx/types'

/**
 * Whether a game's rules burn grass (a foliage pack whose fire is on), and trees (the burning pack): what the warm-up
 * makes the fire's effects ahead for
 *
 * @internal
 */
export function firesOf(registry: Pick<Registry, 'assembly'>): { grass: boolean; trees: boolean } {
	const packs = registry.assembly?.rules.packs ?? []
	const foliage = packs.find((each) => each.id === FOLIAGE)
	return { grass: !!foliage && (foliage.options as FoliageOptions).fire !== false, trees: packs.some((each) => each.id === BURNING) }
}

/**
 * An effect as the fire plays it, by its name: the game's of that name (`GameView.fx.defs`), else a ready-made one, else
 * the name as it is (which plays nothing)
 *
 * @internal
 */
export function fireEffect(fx: { get(name: string): FxDef | undefined }, name: string | FxDef): string | FxDef {
	if (typeof name !== 'string') return name
	return fx.get(name) ?? (PRESET_FX as Record<string, FxDef>)[name] ?? name
}
