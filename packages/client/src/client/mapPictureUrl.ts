import type { GameMap, Registry } from '@v12-engine/engine'
import { mapPicture, type PictureOptions } from './mapPicture'
import type { GameView } from './view'

/**
 * A picture of a map seen from above (`mapPicture`, with the game's tiles and ground colours), at most `size` across,
 * as an address for the page: what the editor's lists of maps, its generator's preview and the start screen's random
 * map show. `more` draws more over the ground (its scenery as dots: `doodads`). With a `key` (what the map is known by and
 * when it changed: `file:fort:1728000000`), it is kept, and asked again it is not drawn again
 *
 * @beta
 */
export function mapPictureUrl(
	map: GameMap,
	registry: Registry,
	view: Pick<GameView, 'ground'>,
	size = 128,
	more: Omit<PictureOptions, 'tiles' | 'groundColors' | 'scale'> = {},
	key?: string
): string {
	// kept by what the caller knows the map by and when it changed: a list of twenty maps draws them once
	const kept = key && `${key}:${size}:${JSON.stringify(more)}`
	if (kept) {
		const url = pictures.get(kept)
		if (url !== undefined) {
			pictures.delete(kept)
			pictures.set(kept, url)
			return url
		}
	}
	const url = drawn(map, registry, view, size, more)
	if (kept) {
		pictures.set(kept, url)
		while (pictures.size > KEPT) pictures.delete(pictures.keys().next().value!)
	}
	return url
}

/** The pictures made, by key, the last used last: as many as `KEPT` */
const pictures = new Map<string, string>()
const KEPT = 64

/**
 * The picture of a map kept by its key, without the map: what a list shows at once, before it reads a map to draw
 *
 * @beta
 */
export function keptMapPicture(key: string, size = 128, more: Omit<PictureOptions, 'tiles' | 'groundColors' | 'scale'> = {}): string | undefined {
	return pictures.get(`${key}:${size}:${JSON.stringify(more)}`)
}

/** How many pictures of maps are kept now: for the tests */
export const keptMapPictures = (): number => pictures.size

function drawn(
	map: GameMap,
	registry: Registry,
	view: Pick<GameView, 'ground'>,
	size: number,
	more: Omit<PictureOptions, 'tiles' | 'groundColors' | 'scale'>
): string {
	const picture = mapPicture(map, registry, { tiles: view.ground?.tiles, groundColors: view.ground?.colors, regions: false, paths: false, ...more })
	const canvas = document.createElement('canvas')
	canvas.width = picture.width
	canvas.height = picture.height
	const context = canvas.getContext('2d')
	if (!context) return ''
	context.putImageData(new ImageData(new Uint8ClampedArray(picture.pixels), picture.width, picture.height), 0, 0)
	const scale = Math.min(size / picture.width, size / picture.height, 1)
	if (scale === 1) return canvas.toDataURL()
	const small = document.createElement('canvas')
	small.width = Math.max(1, Math.round(picture.width * scale))
	small.height = Math.max(1, Math.round(picture.height * scale))
	small.getContext('2d')?.drawImage(canvas, 0, 0, small.width, small.height)
	return small.toDataURL()
}
