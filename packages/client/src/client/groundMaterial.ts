import { TEXTURE_SIZE } from './groundTextures'

/** Which layers of the array are what, past the rock of cliff faces and the tiles */
export interface GroundLayout {
	/**
	 * How each layer's picture lies on the ground, RGBA a layer (`repeatTexel`), and how deep its edge blends by height
	 * (blue): every one as `TEXTURE_CELLS`, `BLEND_DEPTH` deep, when left out
	 */
	repeats?: Uint8Array
	/** The layer of the unpainted ground */
	ground: number
	/** Whether it is drawn as it is (a file), or laid over the colours of slope and height (made in grey) */
	groundDrawn: boolean
	/**
	 * The borders of tiles drawn with a texture: a table of every tile by every tile (`size` across, 0 is no paint),
	 * RGBA, red the layer of the border's texture (0 for none) and green how far it reaches. None when no border is
	 */
	pairs?: { pixels: Uint8Array; size: number }
}

/**
 * The ground painted with textures, on the ground's material, in both of Babylon's shading languages: WebGL's and
 * WebGPU's. Each point of the ground is the tiles of the four cells around it, blended by how near it is to each and
 * by how high each picture stands there (its alpha, `heightBlend`): the higher over the lower, within a depth of the
 * highest (`repeatTexel`'s blue), so that grass reaches over dirt in tufts, a crisp, ragged edge, not a fade. The border
 * also wanders a little (`GroundBorders.wander`) so that it is no straight line along the cells. Where a cell has no
 * paint, the ground is what it was: the colour of its slope and height.
 *
 * The tiles are a texture of their own, a byte per cell (`tiles`), so that painting is a change to that texture, not
 * to the mesh; their textures are layers of one array (`layers`): the first is the rock of cliff faces, then the tiles,
 * the first tile in the second.
 *
 * The walls of cliffs are the cells below a level's edge (`cliffCells`, a byte a cell as the tiles are): there the
 * ground is rock from the foot up, and the top's ground hangs over the lip, ragged, as far down as a noise and its
 * picture's height say (the classic RTS look). The rock is the top tile's own walls where its look gives them
 * (`TileLook.cliff`, `MapCliff.tiles`: the layer in `groundRepeats`' alpha), else the first layer's; it is laid on
 * from the three planes, each as much as the face looks along it, so that it is not stretched down a wall nor smeared
 * over its rim. A slope that is no cliff, a hill, keeps its paint until it is as steep as a wall. Flat ground pays
 * five more reads of a byte (its cell and the four it blends): the samples of the walls are taken on them only
 */
/**
 * A circle laid on the ground as it is drawn (`TerrainView.rings`): on flat ground, up and down the walls of cliffs and
 * over their rocks alike, so none of it is hidden by a wall or floats over a drop. The brush's, what is aimed, the rings
 * under what is selected
 *
 * @beta
 */
export interface GroundRing {
	/** The ring's middle, x in cells */
	x: number
	/** The ring's middle, z in cells */
	z: number
	/** The ring's radius in cells */
	radius: number
	/** How wide its line is, in cells: 0.12 when left out */
	width?: number
	/** The ring's colour, 0..1 each */
	color: readonly [number, number, number]
	/** How much it shows, 0..1: 0.9 when left out */
	alpha?: number
}

/**
 * How many circles the ground draws at once (`GroundRing`)
 *
 * @beta
 */
export const GROUND_RINGS_MAX = 16

/** The vertex buffer of a cliff's shaped wall (`CliffPieces.cliff`): how far up the wall, and the middle of its cell */
export const GROUND_CLIFF_KIND = 'groundCliff'

/**
 * Every size of the textures of an array, from the whole down to a pixel: each half the one before, a pixel of it the
 * average of four. The first is `pixels` itself
 */
export function mipLevels(pixels: Uint8Array, count: number, size = TEXTURE_SIZE): Uint8Array[] {
	const levels = [pixels]
	for (let from = size; from > 1; from /= 2) {
		const source = levels[levels.length - 1]
		const to = from / 2
		const level = new Uint8Array(to * to * 4 * count)
		for (let layer = 0; layer < count; layer++) {
			const a = layer * from * from * 4
			const b = layer * to * to * 4
			for (let y = 0; y < to; y++) {
				for (let x = 0; x < to; x++) {
					for (let c = 0; c < 4; c++) {
						const at = (sx: number, sy: number) => source[a + (sy * from + sx) * 4 + c]
						level[b + (y * to + x) * 4 + c] = (at(x * 2, y * 2) + at(x * 2 + 1, y * 2) + at(x * 2, y * 2 + 1) + at(x * 2 + 1, y * 2 + 1) + 2) >> 2
					}
				}
			}
		}
		levels.push(level)
	}
	return levels
}
