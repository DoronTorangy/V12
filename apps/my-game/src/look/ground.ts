import type { TileLook } from '@v12-engine/client'
import type { WardenTile } from '../ids'

/**
 * How each tile of the ground looks (`assets.md` §3): the Lowmarch's own each one of the client's code patterns in a
 * colour, with a recipe; the woods', the villages' and the mountain's a picture each (`painted`).
 * Water is the engine's own, coloured per map by its environment
 */
export const tileLooks: Record<WardenTile, TileLook> = {
	saltMud: { color: [0.42, 0.4, 0.38], pattern: 'mud', recipe: { second: [0.5, 0.52, 0.55], strength: 0.8, speckles: 0.2 } },
	saltCrust: { color: [0.74, 0.72, 0.66], pattern: 'cracked', recipe: { second: [0.88, 0.88, 0.86], speckles: 0.5 } },
	wetEarth: { color: [0.3, 0.26, 0.2], pattern: 'dirt', recipe: { second: [0.24, 0.2, 0.16], speckles: 0.15 } },
	field: { color: [0.55, 0.6, 0.3], pattern: 'grass', recipe: { second: [0.62, 0.6, 0.32], strength: 0.7, fineness: 1.4 }, turn: 0 },
	stubble: { color: [0.76, 0.66, 0.4], pattern: 'sand', recipe: { second: [0.5, 0.42, 0.3], speckles: 0.4 } },
	meadow: { color: [0.6, 0.66, 0.45], pattern: 'grass', recipe: { second: [0.7, 0.72, 0.6], speckles: 0.35 } },
	hillTurf: { color: [0.4, 0.47, 0.28], pattern: 'grass', recipe: { second: [0.45, 0.42, 0.35], speckles: 0.2 } },
	heather: { color: [0.45, 0.34, 0.42], pattern: 'moss', recipe: { second: [0.3, 0.25, 0.22], speckles: 0.3 } },
	bog: { color: [0.28, 0.3, 0.25], pattern: 'mud', recipe: { second: [0.14, 0.15, 0.13], strength: 1.2 } },
	scree: { color: [0.5, 0.48, 0.46], pattern: 'gravel', recipe: { second: [0.4, 0.39, 0.38] } },
	torStone: { color: [0.2, 0.18, 0.17], pattern: 'rock', recipe: { second: [0.12, 0.11, 0.1], strength: 1.2 } },
	cobble: { color: [0.6, 0.58, 0.54], pattern: 'cobbles', recipe: { second: [0.42, 0.48, 0.36] } },
	dykeStone: { color: [0.55, 0.53, 0.48], pattern: 'flagstones', recipe: { second: [0.7, 0.66, 0.55] } },
	marble: { color: [0.85, 0.82, 0.72], pattern: 'flagstones', recipe: { second: [0.6, 0.72, 0.62], fineness: 1.5 } },
	corvaneRoad: { color: [0.78, 0.75, 0.68], pattern: 'gravel', recipe: { second: [0.86, 0.84, 0.78], strength: 0.6 } },
	sand: { color: [0.8, 0.74, 0.56], pattern: 'sand', recipe: { second: [0.7, 0.64, 0.48] } },
	snow: { color: [0.86, 0.88, 0.92], pattern: 'snow' },
	track: { color: [0.46, 0.4, 0.31], pattern: 'dirt', recipe: { second: [0.38, 0.33, 0.25], speckles: 0.25 } },
	// painted from ambientCG's pictures (`scripts/textures.mjs`), each with its height beside it: what its edges blend by
	grass: painted('grass', [0.38, 0.43, 0.19], { scale: 5 }),
	patchyGrass: painted('patchyGrass', [0.6, 0.58, 0.34], { scale: 6 }),
	forestFloor: painted('forestFloor', [0.41, 0.35, 0.29], { scale: 5 }),
	mossHeath: painted('mossHeath', [0.43, 0.36, 0.17], { scale: 6 }),
	leafLitter: painted('leafLitter', [0.62, 0.51, 0.07], { scale: 4, adjust: { saturation: -0.35, brightness: -0.12 } }),
	dirtRoad: painted('dirtRoad', [0.59, 0.44, 0.28], { scale: 4, adjust: { saturation: -0.3, brightness: -0.15 } }),
	oldCobbles: painted('oldCobbles', [0.46, 0.43, 0.28], { scale: 3 }),
	mossRock: painted('mossRock', [0.46, 0.45, 0.38], { scale: 6 }),
	snowDeep: painted('snowDeep', [0.78, 0.79, 0.79], { scale: 8 }),
	snowTrodden: painted('snowTrodden', [0.68, 0.7, 0.75], { scale: 6 }),
	greyRock: painted('greyRock', [0.31, 0.3, 0.27], { scale: 7 }),
	darkRock: painted('darkRock', [0.06, 0.1, 0.12], { scale: 7, adjust: { brightness: 0.12 } }),
	paleScree: painted('paleScree', [0.85, 0.84, 0.81], { scale: 4, adjust: { brightness: -0.18, saturation: -0.2 } })
}

/** A tile painted from its picture in `textures/ground/`, its height beside it (`<id>_h.jpg`) */
function painted(id: string, color: [number, number, number], look: Partial<TileLook> = {}): TileLook {
	return { color, texture: `ground/${id}.jpg`, height: `ground/${id}_h.jpg`, blendDepth: 0.25, ...look }
}
