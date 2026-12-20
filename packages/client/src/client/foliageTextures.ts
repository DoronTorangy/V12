/**
 * The two small textures grass is drawn with besides its copies (`FoliageLayer`, `FoliagePlugin`), read by the vertex
 * shader a copy at a time, never filtered:
 *
 * - the state of each cell (`FoliageStateTexture`): what happened to it (`FOLIAGE_STATE`), a texel a cell of the map,
 *   written as the rules change the layer's state (`CellLayerView.layState`) and by the screen's own (a trail), sent to
 *   the card by the squares that changed. A fire front, a trail, a cut is a few texels, never a copy laid again
 * - the styles (`FoliageStyleTable`): what a style of the layer says that is the same for every copy of it and is read
 *   as it draws (how it sways), a column a style (its value, 0 to 255), a row a group
 */

/**
 * What each channel of a cell's texel of the state is (`FoliageStateTexture`): `state` the cell's state as the rules
 * say it (`FOLIAGE_STATE`: whole, flattened, cut, burning, burnt, growing); `time` when it began or how far it has gone
 * (a burn's, a growing back's); `flat` how far its grass is laid down on this screen, 0 standing to 255 flat, held as
 * it is set: the client writes nothing to it (walked grass, trails and `FoliageHandle.flatten` are `FoliageWalk`'s,
 * which stand up again by themselves), a part's own code may; `spare` for what comes
 *
 * @beta
 */
export const FOLIAGE_STATE_CHANNEL = { state: 0, time: 1, flat: 2, spare: 3 } as const

/**
 * A channel of a cell's state (`FOLIAGE_STATE_CHANNEL`)
 *
 * @beta
 */
export type FoliageStateChannel = (typeof FOLIAGE_STATE_CHANNEL)[keyof typeof FOLIAGE_STATE_CHANNEL]

/**
 * Rows of the style table (`FoliageStyleTable`), a group of what a style says a row: the wind's first (red: how much it
 * sways, a 32nd a step; the rest for the stiffness, the waves and the flutter), then its colours and light
 * (`FOLIAGE_STYLE_ROW`), its ruined look, how much of it is seen
 *
 * @beta
 */
export const FOLIAGE_STYLE_ROWS = 9

/**
 * What each row of the style table holds (`FoliageStyleTable`): `wind` how it sways; `colors` the colour at the foot of
 * its blades as a part of the tip's (red, green, blue: a byte of 127.5 a whole, up to twice), alpha 255 where its look
 * has colours up its blades (`FoliageColors.stops`) and 0 where each copy's colour is shaded up the blade as the grass
 * always was; `stops` and the row after, a colour up the blade each (as a part of the tip's, the same way) and how far
 * up (alpha, 255 the tip); `light` how much light comes through its tips, how much it shines and how far up it fades
 * into the ground (`FoliageLight`: red, green, blue, 255 a whole); `ruin` and the row after how it looks ruined
 * (`FoliageRuined`: the crushed colour with the stubble's share in alpha, then the burnt colour, 255 a whole);
 * `opacity` and the row after how much of it is not seen (`FoliageColor`'s fourth, turned about: 0 all of it seen, 255
 * none, so that a style never written is whole): the foot's, the tip's, the whole style's (its tint's) and the burnt's,
 * then the two colours up the blade's and the crushed's
 *
 * @beta
 */
export const FOLIAGE_STYLE_ROW = { wind: 0, colors: 1, stops: 2, light: 4, ruin: 5, opacity: 7 } as const

/**
 * How much of a style's sway a step of the style table's byte is: up to 8 the most
 *
 * @internal
 */
export const SWAY_STEP = 32
