import type { MapTile } from '@v12-engine/engine'
import type { Rgb } from '@v12-engine/client'
import { type GroundRecipe, type PatternDef, type PatternMaker, groundTexture, opaque } from '@v12-engine/client/common'

/** The pictures made, by what they are made of: the same recipe is drawn once */
const made = new Map<string, string>()
/** As many as are kept: a slider dragged makes one a step */
const KEPT = 64

/**
 * A ground made in code (`MapTile.pattern`) as a picture to show on the page, `size` across: what its swatch and the
 * Ground editor's preview show, made as the ground's own texture is; `patterns` are the game's own, for a kind that
 * names one
 *
 * @beta
 */
export function patternPicture(
	pattern: NonNullable<MapTile['pattern']>,
	color: Rgb,
	size = 64,
	patterns?: Readonly<Record<string, PatternDef>>
): string {
	// a pattern of the game's own is not in the key: a game's new version of it is a new page
	const key = JSON.stringify([pattern, color, size])
	const known = made.get(key)
	if (known) return known
	// shown as it looks: its alpha is its height
	const pixels = opaque(groundTexture(pattern.kind, color, pattern.seed ?? 1, size, pattern, patterns))
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = size
	// a page that cannot draw (a test's) shows no picture
	const context = canvas.getContext('2d')
	if (!context) return ''
	context.putImageData(new ImageData(new Uint8ClampedArray(pixels), size, size), 0, 0)
	const url = canvas.toDataURL()
	if (made.size >= KEPT) made.delete(made.keys().next().value!)
	made.set(key, url)
	return url
}

/**
 * A picture of a tile of the game's as its look makes its texture in code (`TileLook.pattern`, `recipe`, its colour),
 * with the seed the ground makes it with: its swatch shows the ground as it is painted. Kept by what it is made of, but
 * for a pattern made in code, kept by the tile's id
 */
export function lookPicture(
	id: string,
	pattern: string | PatternDef | PatternMaker,
	color: Rgb,
	seed: number,
	recipe?: GroundRecipe,
	size = 64,
	patterns?: Readonly<Record<string, PatternDef>>
): string {
	const key = JSON.stringify(['look', typeof pattern === 'string' ? pattern : id, color, seed, recipe ?? null, size])
	const known = made.get(key)
	if (known) return known
	const pixels = opaque(groundTexture(pattern, color, seed, size, recipe ?? {}, patterns))
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = size
	const context = canvas.getContext('2d')
	if (!context) return ''
	context.putImageData(new ImageData(new Uint8ClampedArray(pixels), size, size), 0, 0)
	const url = canvas.toDataURL()
	if (made.size >= KEPT) made.delete(made.keys().next().value!)
	made.set(key, url)
	return url
}
