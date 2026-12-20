/**
 * The layers of the ground's textures laid from its looks (`TerrainView.ts`' `applyLooks`, as it was, on a surface
 * that is not Babylon's): the rock of cliff faces first, then the tiles, the unpainted ground, the borders, the walls
 * of the tiles with their own and the looks painted on walls. What is made in code comes kept, at once, or from the
 * ground's worker; files as they load; the surface is handed all of them again as they come, once a frame at most.
 */
import { errorFields, type Logger } from '@v12-engine/engine'
import type { GroundLayout } from '#client/client/groundMaterial'
import {
	adjustPixels,
	adjusts,
	fileNormals,
	type GroundAdjust,
	type GroundLayerPixels,
	layGround,
	mixPixels,
	opaque,
	seamlessPixels,
	TEXTURE_SIZE,
	withHeight
} from '#client/client/groundTextures'
import type { GroundWorks, KeptFile } from '#client/client/groundWorks'
import type { Rgb } from '#client/client/render/kit'
import type { GroundLayerSource, GroundLooks, TileTexture } from '#client/client/groundLooks'
import { CLIFF, GROUND, repeatTexel, textureSizeOf } from './looks'

/** What the layers are laid on: the ground's material */
export interface LayerSurface {
	/** Every layer's pixels, `count` of them `size` across, which is what, and their normals where the ground is lit by them */
	setLayers(pixels: Uint8Array, count: number, layout: GroundLayout, size: number, relief?: { normals: Uint8Array; depth: number }): void
	/** The layers' normals again, as they were made after the layers were laid */
	setNormals(normals: Uint8Array, count: number, size: number): void
	/** Whether these looks are still the ones drawn: what comes in for looks gone by is dropped */
	current(): boolean
	/** Runs once before the next frame is drawn; what it gives back calls it off */
	beforeFrame(run: () => void): () => void
}

/** What laying the looks' layers gives at once */
export interface LaidLayers {
	/** The layer of the first of the pictures of the looks painted on walls */
	firstLook: number
	/** Which of those pictures each look's is, from 1, by its id */
	lookWallOf: Map<number, number>
	/** Settles once every texture of the looks is drawn: those made in a worker, and the files */
	ready: Promise<void>
}

/** A kept texture adjusted as a look says: a copy, as the kept one is another's too */
const adjusted = (pixels: Uint8Array, adjust: GroundAdjust | undefined): Uint8Array =>
	adjusts(adjust) ? adjustPixels(pixels.slice(), adjust) : pixels

export function layLayers(looks: GroundLooks, works: GroundWorks, log: Logger, surface: LayerSurface): LaidLayers {
	let normalsMade: Promise<void> = Promise.resolve()
	// the rock of cliff faces first, then the tiles: tile 1 is the second layer; then the unpainted ground, the
	// borders, the walls of the tiles with their own
	const ground = looks.ground ?? GROUND
	const transitions = looks.transitions ?? []
	const walls = looks.walls ?? []
	const lookWalls = looks.lookWalls ?? []
	const textures = [
		looks.cliff ?? CLIFF,
		...looks.textures,
		ground,
		...transitions.map((transition) => transition.texture),
		...walls.map((wall) => wall.texture),
		...lookWalls.map((wall) => wall.texture)
	]
	const groundLayer = looks.textures.length + 1
	const firstWall = groundLayer + transitions.length + 1
	const firstLook = firstWall + walls.length
	// which of them each look painted on walls is, from 1, in the high bits of a wall's cell (`wallBytes`)
	const lookWallOf = new Map(lookWalls.map((wall, i) => [wall.id, i + 1]))
	// which layer the border of each two tiles is, and how wide: a table of every tile by every tile, 0 for none;
	// the unpainted ground first, water last
	const size = looks.textures.length + 2
	const pairs = new Uint8Array(size * size * 4)
	transitions.forEach((transition, i) => {
		const [a, b] = transition.between
		for (const at of [a * size + b, b * size + a]) {
			pairs[at * 4] = groundLayer + 1 + i
			pairs[at * 4 + 1] = Math.round(Math.min(Math.max(transition.width, 0), 1) * 255)
		}
	})
	// how each layer's picture lies on the ground: the tiles' as they say, the rest as every picture does
	const repeatOf = (layer: number) =>
		layer === 0
			? looks.cliffRepeat
			: layer <= looks.textures.length
				? looks.repeats?.[layer - 1]
				: layer >= firstLook
					? lookWalls[layer - firstLook].repeat
					: layer >= firstWall
						? walls[layer - firstWall].repeat
						: layer > groundLayer
							? transitions[layer - groundLayer - 1]?.repeat
							: looks.groundRepeat
	// and a tile's: the layer of the walls of cliffs on top of which it is
	const wallOf = new Map(walls.map((wall, i) => [wall.tile, firstWall + i]))
	const repeats = new Uint8Array(textures.length * 4)
	for (let layer = 0; layer < textures.length; layer++) repeats.set(repeatTexel(repeatOf(layer), wallOf.get(layer)), layer * 4)
	const layout: GroundLayout = {
		repeats,
		ground: groundLayer,
		groundDrawn: 'file' in ground,
		pairs: transitions.length ? { pixels: pairs, size } : undefined
	}
	const side = textureSizeOf(looks.textureSize)
	const layer = side * side * 4
	const pixels = new Uint8Array(layer * textures.length)
	// what is made in code: kept, or made at once, or in the worker; files as they come. Each in the colour of its
	// tile until then
	const made: Promise<void>[] = []
	// a ground with layers is adjusted once they are laid over it: its picture goes in as it is until then
	const adjustOf = (texture: TileTexture) => (texture.layers ? undefined : texture.adjust)
	// a border's alpha is how much of it shows, not a height (`GroundLayout.pairs`): one made in code shows all of it
	const finish = (made: Uint8Array, i: number) => {
		const done = adjusted(made, adjustOf(textures[i]))
		return i > groundLayer ? opaque(done === made ? made.slice() : done) : done
	}
	// a file's pixels as its layer has them: seamless and adjusted as its texture says, what is kept left as it is
	const fileLayer = (loaded: Uint8Array, texture: TileTexture) => {
		const seamless = seamlessPixels(loaded, side, texture.seamless)
		const adjust = adjustOf(texture)
		return adjustPixels(seamless === loaded && adjusts(adjust) ? loaded.slice() : seamless, adjust)
	}
	// the files loaded for looks before, of this ground's or another's of the app (the menu's scene behind, then a
	// mission's): as they were, at once, not their colour while they are fetched again
	const keptFiles = textures.map((texture, i) => ('file' in texture ? works.fileNow(fileKey(texture, i > groundLayer, side)) : undefined))
	textures.forEach((texture, i) => {
		const kept = keptFiles[i]
		if (kept) return pixels.set(fileLayer(kept.pixels, texture), i * layer)
		if (!('pattern' in texture)) return pixels.set(flat(texture.color, side), i * layer)
		const now = works.pixelsNow(texture.pattern, texture.color, texture.seed, side, texture.recipe)
		pixels.set(now ? finish(now, i) : flat(texture.color, side), i * layer)
		if (!now)
			made.push(
				works.pixels(texture.pattern, texture.color, texture.seed, side, texture.recipe).then((pixelsMade) => {
					if (surface.current()) pixels.set(finish(pixelsMade, i), i * layer)
				})
			)
	})
	// the grounds mixed of two others: made again of them as each comes, a tile's layer being its index in the paint
	const remix = () =>
		textures.forEach((texture, i) => {
			if (!('mix' in texture)) return
			const { first, second } = texture.mix
			const of = (index: number) =>
				index > 0 && index <= looks.textures.length ? pixels.slice(index * layer, (index + 1) * layer) : flat(texture.color, side)
			pixels.set(adjustPixels(mixPixels(of(first), of(second), texture.mix, side), adjustOf(texture)), i * layer)
		})
	remix()
	// the layers' normals, where the ground is lit by them: a file's own normal map as it comes, else made from the
	// layer's height (its alpha) each time the layers are laid. In the ground worker where the app has one: laid as
	// they come, the ones before (flat, at first) until then
	const depth = looks.relief ?? 0
	const ownNormals: (Uint8Array | undefined)[] = []
	const normals = depth > 0 ? flatNormals(pixels.length) : undefined
	let normalsAsked = 0
	const relief = () => {
		if (!normals) return undefined
		const asked = ++normalsAsked
		const take = (made: Uint8Array) => {
			normals.set(made)
			ownNormals.forEach((own, i) => own && normals.set(own, i * layer))
		}
		const made = works.normals(
			pixels,
			textures.length,
			side,
			textures.map((_, i) => !!ownNormals[i])
		)
		if (made instanceof Uint8Array) take(made)
		else {
			ownNormals.forEach((own, i) => own && normals.set(own, i * layer))
			normalsMade = made.then((fresh) => {
				if (asked !== normalsAsked || !surface.current()) return
				take(fresh)
				surface.setNormals(normals, textures.length, side)
			})
		}
		return { normals, depth }
	}
	surface.setLayers(pixels, textures.length, layout, side, relief())
	// what comes in later is laid once a frame at most, before it is drawn (RV48: each file's load handed the card the
	// whole array of layers, a dozen times a load): or at once, as the last of them is in (`texturesReady`)
	let waiting: (() => void) | null = null
	const layNow = () => {
		waiting?.()
		waiting = null
		if (surface.current()) surface.setLayers(pixels, textures.length, layout, side, relief())
	}
	const lay = () => {
		waiting ??= surface.beforeFrame(layNow)
	}
	// what the worker made, all at once: the layers are laid again once
	if (made.length)
		void Promise.all(made).then(() => {
			if (!surface.current()) return
			remix()
			lay()
		})
	// the files of these looks, fetched again: laid where they are not what was kept of them (the editor wrote one), else
	// left as they were laid, with nothing made again of them (the Well's 13 files after the menu's scene: a second lay
	// of every layer, 190 ms)
	const loads = textures.map((texture, i) => {
		if (!('file' in texture)) return undefined
		// a tile's file stands as its height says (how light it is, or its own picture of it); a border's alpha is its own
		const border = i > groundLayer
		const key = fileKey(texture, border, side)
		return loadFile(texture.file, border ? false : texture.height, side, keptFiles[i], log).then(
			(loaded) => {
				if (loaded === keptFiles[i]) return
				works.keepFile(key, loaded)
				if (!surface.current()) return
				pixels.set(fileLayer(loaded.pixels, texture), i * layer)
				remix()
				lay()
			},
			(error) =>
				log.warn('assets', `the texture ${texture.file} did not load: its tile is drawn in its colour`, {
					texture: texture.file,
					error: errorFields(error)
				})
		)
	})
	// a file's own normal map, where it has one and the ground is lit by them; made from its height where it does not load
	const normalLoads = textures.map((texture, i) => {
		if (!normals || !('file' in texture) || !texture.normal) return undefined
		return loadPixels(texture.normal, side).then(
			(loaded) => {
				if (!surface.current()) return
				ownNormals[i] = fileNormals(seamlessPixels(loaded, side, texture.seamless))
				lay()
			},
			(error) =>
				log.warn('assets', `the normals ${texture.normal} did not load: its tile is lit by its height`, {
					texture: texture.normal,
					error: errorFields(error)
				})
		)
	})
	// the grounds with layers, once what is under them is in: laid over it, then adjusted, and the mixes made again of them
	const bases = Promise.all([...made, ...loads])
	const layered = textures.some((texture) => texture.layers)
		? bases.then(async () => {
				const layOver = (which: (texture: TileTexture) => boolean) =>
					Promise.all(
						textures.map(async (texture, i) => {
							if (!texture.layers || !which(texture)) return
							const laid = await layeredPixels(pixels.slice(i * layer, (i + 1) * layer), texture.layers, works, side)
							if (surface.current()) pixels.set(adjusted(laid, texture.adjust), i * layer)
						})
					)
				// the grounds of their own first, then the mixes made again of them, then the mixes' own layers over those
				await layOver((texture) => !('mix' in texture))
				if (!surface.current()) return
				remix()
				await layOver((texture) => 'mix' in texture)
				if (!surface.current()) return
				lay()
			})
		: undefined
	const ready = Promise.all([bases, layered, ...normalLoads])
		.then(() => {
			if (waiting) layNow()
		})
		// the normals of the last lay, where the worker makes them
		.then(() => normalsMade)
	return { firstLook, lookWallOf, ready }
}

/** Normals of `length` bytes that face straight out, as `heightNormals` makes those of a level picture */
function flatNormals(length: number): Uint8Array {
	const normals = new Uint8Array(length)
	// four bytes at a time, in the order the machine keeps them
	new Uint32Array(normals.buffer).fill(new Uint32Array(Uint8Array.of(128, 128, 255, 255).buffer)[0])
	return normals
}

/** A texture of one colour, for a tile whose picture has not come yet */
function flat(color: Rgb, size = TEXTURE_SIZE): Uint8Array {
	const pixels = new Uint8Array(size * size * 4)
	for (let i = 0; i < pixels.length; i += 4) {
		pixels[i] = Math.round(color[0] * 255)
		pixels[i + 1] = Math.round(color[1] * 255)
		pixels[i + 2] = Math.round(color[2] * 255)
		pixels[i + 3] = 255
	}
	return pixels
}

/**
 * A ground's picture with its layers laid over it (`TileLook.layers`, `MapGroundLayer`), as a new array: each layer's
 * own picture made (kept, or in the ground worker: `ground`, the app's) or loaded, then laid. A layer whose picture
 * does not load is left out
 */
export async function layeredPixels(
	base: Uint8Array,
	layers: readonly GroundLayerSource[],
	ground: GroundWorks,
	size = TEXTURE_SIZE
): Promise<Uint8Array> {
	const made = await Promise.all(
		layers.map(async (layer): Promise<GroundLayerPixels | undefined> => {
			const { blend, amount, mask, repeat } = layer
			try {
				const pixels =
					'file' in layer
						? withHeight(seamlessPixels(await loadPixels(layer.file, size), size, undefined))
						: await ground.pixels(layer.pattern, layer.color, layer.seed, size, layer.recipe)
				return { pixels, blend, amount, mask, repeat }
			} catch {
				return undefined
			}
		})
	)
	return layGround(
		base,
		made.filter((layer): layer is GroundLayerPixels => !!layer),
		size
	)
}

/**
 * A ground's file loaded: a tile's picture with its height in its alpha (`loadWithHeight`: its `height` picture's, or
 * its own lightness), a border's as it is (`height` false). Where the files fetched are the ones `kept` was made of,
 * `kept` itself, nothing decoded again
 */
async function loadFile(url: string, height: string | undefined | false, size: number, kept?: KeptFile, log?: Logger): Promise<KeptFile> {
	const sources = await Promise.all([
		fetchBytes(url),
		height
			? fetchBytes(height).catch((error) => {
					log?.warn('assets', `the height ${height} did not load: its tile stands as light as its picture is`, {
						texture: height,
						error: errorFields(error)
					})
					return undefined
				})
			: undefined
	])
	if (kept && kept.sources.length === sources.length && kept.sources.every((source, i) => sameBytes(source, sources[i]))) return kept
	const [pixels, heights] = await Promise.all([
		decodePixels(sources[0], size),
		sources[1] &&
			decodePixels(sources[1], size).catch((error) => {
				log?.warn('assets', `the height ${height} did not load: its tile stands as light as its picture is`, {
					texture: height,
					error: errorFields(error)
				})
				return undefined
			})
	])
	return { pixels: height === false ? pixels : withHeight(pixels, heights), sources }
}

/** Whether two files fetched are the same bytes (or both none) */
function sameBytes(a: Uint8Array | undefined, b: Uint8Array | undefined): boolean {
	if (!a || !b) return a === b
	if (a.length !== b.length) return false
	// (a fetch's bytes start on a word: four at a time)
	let from = 0
	if (a.byteOffset % 4 === 0 && b.byteOffset % 4 === 0) {
		const words = a.length >> 2
		const x = new Uint32Array(a.buffer, a.byteOffset, words)
		const y = new Uint32Array(b.buffer, b.byteOffset, words)
		for (let i = 0; i < words; i++) if (x[i] !== y[i]) return false
		from = words << 2
	}
	for (let i = from; i < a.length; i++) if (a[i] !== b[i]) return false
	return true
}

/** What a texture's file was loaded as: its file, its height's, how large, and whether it is a border's (no height) */
const fileKey = (texture: TileTexture & { file: string }, border: boolean, side: number) =>
	`${border ? 'border' : 'tile'}|${texture.file}|${(!border && 'height' in texture && texture.height) || ''}|${side}`

async function loadPixels(url: string, size = TEXTURE_SIZE): Promise<Uint8Array> {
	return decodePixels(await fetchBytes(url), size)
}

/** A file's bytes, as fetched */
async function fetchBytes(url: string): Promise<Uint8Array> {
	const response = await fetch(url)
	if (!response.ok) throw new Error(`${url} is not there`)
	return new Uint8Array(await response.arrayBuffer())
}

/** A picture's pixels from its file's bytes, `size` across */
async function decodePixels(bytes: Uint8Array, size: number): Promise<Uint8Array> {
	const image = await createImageBitmap(new Blob([bytes as Uint8Array<ArrayBuffer>]), {
		resizeWidth: size,
		resizeHeight: size,
		resizeQuality: 'high'
	})
	const canvas = new OffscreenCanvas(size, size)
	const context = canvas.getContext('2d')!
	context.drawImage(image, 0, 0)
	image.close?.()
	return new Uint8Array(context.getImageData(0, 0, size, size).data.buffer)
}
