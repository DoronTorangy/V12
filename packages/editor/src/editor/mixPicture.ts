import type { MapTile } from '@v12-engine/engine'
import { layMapTiles } from '@v12-engine/client/common'
import { adjustPixels, opaque } from '@v12-engine/client/common'
import { mixPixels } from '@v12-engine/client/common'
import { TEXTURE_SIZE } from '@v12-engine/client/common'
import type { EditorClient } from './EditorClient'

/** How the client's ground makes a tile's picture (`groundLooks`, `texturePixels`): fetched as a picture is first asked for */
const groundWorks = () => import('@v12-engine/client/common')

/**
 * What a ground’s picture reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type GroundPictureHost = Pick<EditorClient, 'assets' | 'map' | 'options' | 'registry' | 'runtime' | 'view'>

/**
 * A ground mixed of two others (`MapTile.mix`) as a picture to show on the page: their pictures as the ground draws
 * them, mixed as it mixes them. What the Ground editor's preview shows
 *
 * @beta
 */
export async function mixPicture(client: GroundPictureHost, mix: NonNullable<MapTile['mix']>): Promise<string> {
	const { groundLooks, texturePixels } = await groundWorks()
	const looks = layMapTiles(client.options.view.ground?.tiles, client.map.environment)
	const { textures } = groundLooks(client.registry, {
		looks,
		tileset: [mix.first, mix.second],
		assets: client.assets,
		patterns: client.view.ground?.patterns
	})
	const [first, second] = await Promise.all(textures.map((texture) => texturePixels(texture, client.runtime.ground)))
	// shown as it looks: its alpha is its height
	const pixels = opaque(mixPixels(first, second, mix, TEXTURE_SIZE))
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = TEXTURE_SIZE
	canvas.getContext('2d')!.putImageData(new ImageData(new Uint8ClampedArray(pixels), TEXTURE_SIZE, TEXTURE_SIZE), 0, 0)
	return canvas.toDataURL()
}

/**
 * A ground of the map's own as a picture to show on the page, as the ground draws it: its picture, pattern or mix,
 * with its layers over it, adjusted. What the Ground editor's preview shows of a ground with layers
 *
 * @beta
 */
export async function groundPicture(client: GroundPictureHost, id: string): Promise<string> {
	const { groundLooks, layeredPixels, texturePixels } = await groundWorks()
	const looks = layMapTiles(client.options.view.ground?.tiles, client.map.environment)
	const tileset = [...client.map.tileset]
	const { textures } = groundLooks(client.registry, { looks, tileset, assets: client.assets, patterns: client.view.ground?.patterns })
	const texture = textures[tileset.indexOf(id)]
	if (!texture) return ''
	let pixels: Uint8Array
	if ('mix' in texture) {
		// a mix is of the two it is mixed of, as they draw; then its own layers, then its adjustments
		const none = new Uint8Array(TEXTURE_SIZE * TEXTURE_SIZE * 4)
		const of = (index: number) =>
			index > 0 && textures[index - 1] ? texturePixels(textures[index - 1], client.runtime.ground) : Promise.resolve(none)
		const mixed = mixPixels(await of(texture.mix.first), await of(texture.mix.second), texture.mix, TEXTURE_SIZE)
		const laid = texture.layers ? await layeredPixels(mixed, texture.layers, client.runtime.ground) : mixed
		pixels = adjustPixels(laid, texture.adjust)
	} else pixels = (await texturePixels(texture, client.runtime.ground)).slice()
	// shown as it looks: its alpha is its height
	opaque(pixels)
	const canvas = document.createElement('canvas')
	canvas.width = canvas.height = TEXTURE_SIZE
	const context = canvas.getContext('2d')
	if (!context) return ''
	context.putImageData(new ImageData(new Uint8ClampedArray(pixels), TEXTURE_SIZE, TEXTURE_SIZE), 0, 0)
	return canvas.toDataURL()
}
