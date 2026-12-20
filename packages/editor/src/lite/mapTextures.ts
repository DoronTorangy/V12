/**
 * The renderer as the editor's world is given it: its fog of war and its cloud mask are textures as big as the map
 * the renderer was made for (`RendererOptions.map`), and the editor opens maps of other sizes in the same renderer.
 * What is written of another size is left out and said once: the editor shows everything (no fog of war is read),
 * and a cloud layer's patches on such a map are the whole layer. To go once the renderer sizes them again
 * (asked of `packages/render`: the map's size at run time).
 */
import type { Renderer } from './client'

type MapTexture = Renderer['fogOfWar']

/** A map's texture that takes what fits it: `data` for all of it of its size, or a rectangle inside it */
export function fitting(texture: MapTexture, refused: () => void): MapTexture {
	const texel = texture.format === 'rgba8unorm' ? 4 : 1
	return {
		...texture,
		write(data, region = {}) {
			const width = region.width ?? texture.width
			const height = region.height ?? texture.height
			const fits = (region.x ?? 0) + width <= texture.width && (region.y ?? 0) + height <= texture.height && data.length >= width * height * texel
			// (all of it asked with the bytes of another size: the map is not the one the texture was made for)
			if (!fits || (region.width === undefined && data.length !== texture.width * texture.height * texel)) return refused()
			texture.write(data, region)
		},
		mips: (layer) => texture.mips(layer),
		dispose: () => texture.dispose()
	}
}

export function guardedMapTextures(renderer: Renderer, notYet: (what: string) => void): Renderer {
	const refused = () => notYet("a cloud layer's patches on a map of another size than the one the editor opened with")
	return Object.create(renderer, {
		fogOfWar: { value: fitting(renderer.fogOfWar, () => {}) },
		cloudMask: { value: fitting(renderer.cloudMask, refused) }
	}) as Renderer
}
