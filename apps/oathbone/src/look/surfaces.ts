/**
 * What the scenery is made of, seen from close: pictures that repeat, laid over every model whose file says what of it is
 * of which. Drawn by `art/scenery/surfaces.py`, asked for by `art/scenery/close.py` under these names. `depth` is as they
 * are laid: a joint two or three centimetres deep in a picture two metres and a half wide is 0.012 of it
 */
import type { SurfacesLook } from '@v12-engine/client'

export const surfaces: SurfacesLook = {
	wood: { picture: 'surfaces/wood.webp', depth: 0.004 },
	board: { picture: 'surfaces/board.webp', depth: 0.006 },
	end: { picture: 'surfaces/end.webp', depth: 0.006 },
	masonry: { picture: 'surfaces/masonry.webp', depth: 0.012 },
	brick: { picture: 'surfaces/brick.webp', depth: 0.008 },
	stone: { picture: 'surfaces/stone.webp', depth: 0.014 },
	plaster: { picture: 'surfaces/plaster.webp', depth: 0.006 },
	thatch: { picture: 'surfaces/thatch.webp', depth: 0.012, strength: 0.85 },
	shingles: { picture: 'surfaces/shingles.webp', depth: 0.016 },
	iron: { picture: 'surfaces/iron.webp', depth: 0.004 },
	weave: { picture: 'surfaces/weave.webp', depth: 0.003 },
	silk: { picture: 'surfaces/silk.webp', depth: 0.005 },
	bark: { picture: 'surfaces/bark.webp', depth: 0.018 },
	hide: { picture: 'surfaces/hide.webp', depth: 0.008 },
	felt: { picture: 'surfaces/felt.webp', depth: 0.006 },
	bone: { picture: 'surfaces/bone.webp', depth: 0.007 },
	slag: { picture: 'surfaces/slag.webp', depth: 0.01 },
	reef: { picture: 'surfaces/reef.webp', depth: 0.014 },
	horn: { picture: 'surfaces/horn.webp', depth: 0.01 },
	earth: { picture: 'surfaces/earth.webp', depth: 0.012, strength: 0.7 }
}
