/**
 * Loading ahead, for a loading screen (LD5): what a game names to have before a scene shows (`GameClient.preload`),
 * and the pictures among it, fetched and decoded so the first draw does not wait on them
 */
import type { ModelDef } from './looks'

/**
 * What to load ahead (`GameClient.preload`): each list is optional, and only what is named is loaded
 *
 * @beta
 */
export interface PreloadWhat {
	/** Unit types, whose models (its other looks, its shot, its stages) are loaded; or models by themselves */
	models?: readonly (string | ModelDef)[]
	/** Sounds by name, every take of each */
	sounds?: readonly string[]
	/** Pictures by address, fetched and decoded: a splash, an icon sheet, a texture a game's own code draws with */
	textures?: readonly string[]
}

/** How many of how many files of one kind are there */
export interface PreloadCount {
	done: number
	total: number
}

/**
 * How far a load ahead is, in all and by kind of file: a loading screen that says "sounds" while the sounds come
 *
 * @beta
 */
export interface PreloadProgress extends PreloadCount {
	/** Each kind of file, how far it is (`ground`: the ground's textures, made where a worker does) */
	parts: Record<'models' | 'sounds' | 'textures' | 'ground', PreloadCount>
}

/**
 * Fetches and decodes pictures, settling once each is there or failed (said by `failed`): the browser keeps them, so
 * a texture or an `<img>` of the same address is drawn at once. Tells `progress` how many of how many are there
 *
 * @internal
 */
export async function preloadTextures(
	urls: Iterable<string>,
	progress?: (done: number, total: number) => void,
	failed: (url: string, error: unknown) => void = () => {}
): Promise<void> {
	const wanted = [...new Set(urls)]
	let done = 0
	progress?.(done, wanted.length)
	await Promise.all(
		wanted.map(async (url) => {
			try {
				const image = new Image()
				image.decoding = 'async'
				image.src = url
				// (a picture the browser cannot decode ahead is still fetched: it was asked for, and the cache has it)
				if (image.decode) await image.decode()
				else
					await new Promise<void>((ok, bad) => {
						image.onload = () => ok()
						image.onerror = () => bad(new Error(`${url} did not load`))
					})
			} catch (error) {
				failed(url, error)
			}
			progress?.(++done, wanted.length)
		})
	)
}

/**
 * Adds up the kinds of file as each tells its own count, and tells `report` the whole after each
 *
 * @internal
 */
export function preloadCounter(report?: (progress: PreloadProgress) => void): (kind: keyof PreloadProgress['parts']) => (done: number, total: number) => void {
	const parts: PreloadProgress['parts'] = {
		models: { done: 0, total: 0 },
		sounds: { done: 0, total: 0 },
		textures: { done: 0, total: 0 },
		ground: { done: 0, total: 0 }
	}
	return (kind) => (done, total) => {
		parts[kind] = { done, total }
		const all = Object.values(parts)
		report?.({
			done: all.reduce((sum, part) => sum + part.done, 0),
			total: all.reduce((sum, part) => sum + part.total, 0),
			parts: { ...parts }
		})
	}
}
