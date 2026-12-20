/**
 * The client's ready-made looks laid into a view for the renderer of our own: `presetView` (`client/presetView.ts`)
 * as far as this path draws them, from files that reach no module of Babylon's. The weather (`PRESET_WEATHER`), the
 * rally flag and the buff's ball as data (the units' view draws the pole, the cloth and the ball: `units/marks.ts`),
 * the looks of the engine's tiles, the ready-made marks on the ground. The abilities' styles are the lite client's
 * own (`lite/spells`): a view names none.
 */
import { DIRT, ROCK, type TileLook } from '#client/client/groundColors'
import { TILE_PATTERNS } from '#client/client/groundTextures'
import type { DecalLook } from '#client/client/mapDecals'
import type { GameView } from '#client/client/view'
import { PRESET_WEATHER } from '../fx'

/**
 * The looks of the engine's tiles (the client's `TILE_LOOKS`, `TerrainView.ts`): held equal to it by a test
 *
 * @beta
 */
export const LITE_TILE_LOOKS: Readonly<Record<string, TileLook>> = {
	grass: { color: [0.33, 0.55, 0.22], pattern: TILE_PATTERNS.grass },
	darkGrass: { color: [0.22, 0.4, 0.17], pattern: TILE_PATTERNS.darkGrass },
	dirt: { color: DIRT, pattern: TILE_PATTERNS.dirt },
	road: { color: [0.62, 0.55, 0.43], pattern: TILE_PATTERNS.road },
	sand: { color: [0.8, 0.72, 0.5], pattern: TILE_PATTERNS.sand },
	rock: { color: ROCK, pattern: TILE_PATTERNS.rock },
	snow: { color: [0.9, 0.92, 0.95], pattern: TILE_PATTERNS.snow }
}

/**
 * The ground drawn sharper (the client's `SHARP_GROUND`): held equal to it by a test
 *
 * @beta
 */
export const LITE_SHARP_GROUND = { textureSize: 1024, relief: 1, tint: { amount: 1 }, cliffShape: {} } as const

/**
 * The ready-made marks on the ground (the client's `presetDecals()`): held equal to it by a test
 *
 * @beta
 */
export const LITE_PRESET_DECALS: Readonly<Record<string, DecalLook>> = {
	scorch: { name: 'Scorch', texture: 'fx/scorch.png', fallback: 'stain', tint: [0.08, 0.06, 0.05], opacity: 0.85, size: 3 },
	blood: { name: 'Blood', texture: 'stain', tint: [0.4, 0.02, 0.03], opacity: 0.9, size: 1.5 },
	crack: { name: 'Crack', texture: 'crack', tint: [0.14, 0.11, 0.09], opacity: 0.8, size: 3 },
	ruts: { name: 'Road marks', texture: 'fx/dirt.png', fallback: 'stain', tint: [0.3, 0.22, 0.14], opacity: 0.7, size: 2.5 },
	rune: { name: 'Rune', texture: 'fx/rune.png', fallback: 'ring', tint: [0.45, 0.75, 1], size: 2.5, blend: 'add' },
	glyph: { name: 'Glyph', texture: 'fx/glyph.png', fallback: 'ring', tint: [1, 0.7, 0.3], size: 2, blend: 'add' }
}

/**
 * A view with the ready-made looks laid in, each under what the view says of its own: the weather
 * (`world.weather`), the rally flag and the buff's ball (`units.rallyFlag`, `units.buffMarker`, as data) and the
 * tiles (`ground.tiles`)
 *
 * @beta
 */
export function litePresetView<U extends string = string, R extends string = string, M extends string = string>(
	view: NoInfer<GameView<U, R, M>>
): GameView<U, R, M> {
	const units = { ...view.units }
	units.rallyFlag ??= {}
	units.buffMarker ??= {}
	return {
		...view,
		units,
		world: { ...view.world, weather: { ...PRESET_WEATHER, ...view.world?.weather } },
		ground: { ...view.ground, tiles: { ...LITE_TILE_LOOKS, ...view.ground?.tiles } }
	}
}
