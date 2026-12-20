/**
 * Where a ground's texture made in code is made, and kept (world plan T4). A texture is made once for what it is made
 * of (its pattern, colour, seed, size and recipe) and kept for the page's life, so a look changed again, a map opened
 * again or a slider dragged back to where it was costs nothing the second time.
 *
 * The client's patterns (named: `'grass'`, `'cobbles'`) can be made in a worker of the page's own, so that the page
 * goes on while they are made: the app gives one (`groundWorker` of `startApp` and `launch`), whose file calls
 * `serveGroundTextures()`, as the navigation's worker does. A game's own pattern (`GameView.ground.patterns`, a `PatternDef`
 * or a `PatternMaker`) is code of the page: made here, and kept the same way. Without a worker, everything is made
 * here, and kept. Both are an app's (`ClientRuntime.ground`, C8): two apps of a page each have their own
 */
import { type GroundRecipe, groundTexture, heightNormals, type PatternDef, type PatternMaker, TEXTURE_SIZE } from './groundTextures'
import type { Rgb } from '#client/client/render/kit'
import { skyClouds } from './skyClouds'

/**
 * What a texture is made of, sent to the worker: one of the client's patterns, by name
 *
 * @internal
 */
export interface GroundJob {
	/** The name of the client's pattern the texture is made from */
	pattern: string
	/** The texture's colour */
	color: Readonly<Rgb>
	/** The seed it is made from; the same seed gives the same texture */
	seed: number
	/** The texture's size in pixels, across */
	size: number
	/** The recipe of layers the texture is made of, where it is more than a pattern */
	recipe?: GroundRecipe
}

/**
 * The normals of the ground's layers asked of the worker (`heightNormals`): their pixels (RGBA, their heights in their
 * alpha), how many and how large, and which of them to leave (a file's own normals are laid over them)
 *
 * @internal
 */
export interface NormalsJob {
	pixels: Uint8Array
	count: number
	size: number
	keep: readonly boolean[]
}

/**
 * The picture of a sky's clouds asked of the worker (`skyClouds`): its cover and its size
 *
 * @internal
 */
export interface CloudsJob {
	cover: number
	width: number
	height: number
}

/**
 * What a worker that makes ground textures is to the page (a `Worker`, or anything that answers as one)
 *
 * @beta
 */
export interface GroundWorkerLike {
	/** Sends a message to the worker, handing over the transferables */
	postMessage(message: unknown, transfer?: Transferable[]): void
	/** Listens for the worker's answers */
	addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void
	/** Used to let go of the worker as its works are let go of (`GroundWorks.dispose`) */
	removeEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void
}

/** Where a worker's file hears and answers: its own scope, or a port of Node's */
interface GroundPort {
	postMessage(message: unknown, transfer?: Transferable[]): void
	addEventListener?(type: 'message', listener: (event: { data: unknown }) => void): void
	on?(type: 'message', listener: (data: unknown) => void): void
}

/**
 * What a ground worker's file does: it makes the textures it is asked for and sends them back. `port` is where it
 * hears: the worker's own scope when left out (a page's worker)
 *
 *     // ground.worker.ts
 *     // the client's ground entry, alone (`@v12-engine/client/ground`)
 *     serveGroundTextures()
 *
 * @beta
 */
export function serveGroundTextures(port: GroundPort = globalThis as unknown as GroundPort): void {
	const asked = (message: unknown) => {
		const { id, job, normals, sky } = message as { id: number; job?: GroundJob; normals?: NormalsJob; sky?: CloudsJob }
		try {
			const pixels = normals
				? heightNormals(normals.pixels, normals.count, normals.size, undefined, (layer) => normals.keep[layer])
				: sky
					? skyClouds(sky.cover, sky.width, sky.height)
					: groundTexture(job!.pattern, job!.color, job!.seed, job!.size, job!.recipe)
			port.postMessage({ id, pixels }, [pixels.buffer])
		} catch (error) {
			port.postMessage({ id, error: error instanceof Error ? error.message : String(error) })
		}
	}
	if (port.on) port.on('message', asked)
	else port.addEventListener?.('message', (event) => asked(event.data))
}

/**
 * A ground's file as it was loaded (`GroundWorks.keepFile`): its pixels, and the bytes of the files they were made of
 * (its picture, its height's), to tell whether a file fetched again is another
 *
 * @internal
 */
export interface KeptFile {
	readonly pixels: Uint8Array
	/** The picture's file as it was fetched, and its height's: none where it has none, or that did not load */
	readonly sources: readonly (Uint8Array | undefined)[]
}

/** About 48 MB: some 190 textures of 256 by 256 */
const KEPT_BYTES = 48 * 1024 * 1024
/** A number for each pattern of a game's own, which cannot be said in words, for its textures' keys */
const ids = new WeakMap<object, number>()
let nextId = 1

const keyOf = (pattern: string | PatternDef | PatternMaker, color: Readonly<Rgb>, seed: number, size: number, recipe: GroundRecipe | undefined) => {
	let name: string
	if (typeof pattern === 'string') name = pattern
	else {
		let id = ids.get(pattern)
		if (id === undefined) ids.set(pattern, (id = nextId++))
		name = `#${id}`
	}
	return JSON.stringify([name, color, seed, size, recipe ?? null])
}

/** A pattern named by id: the game's own where it has one by that name, the client's otherwise */
const resolve = (pattern: string | PatternDef | PatternMaker, patterns?: Readonly<Record<string, PatternDef>>) =>
	typeof pattern === 'string' ? (patterns?.[pattern] ?? pattern) : pattern

/**
 * Where an app's ground textures made in code are made and kept (`ClientRuntime.ground`): in its worker where it has
 * one (the client's patterns; `serveGroundTextures` in its file), here otherwise, and kept for the app's life, the
 * oldest let go past about 48 MB. Given what makes the worker (`() => new Worker(…)`), the worker is made when the
 * first texture is asked of it: a page's menu fetches none of it (OF2)
 *
 * @beta
 */
export class GroundWorks {
	private worker: GroundWorkerLike | (() => GroundWorkerLike) | null
	private next = 1
	/** What the worker was asked and has not answered yet */
	private readonly waiting = new Map<number, { resolve: (pixels: Uint8Array) => void; reject: (error: Error) => void }>()
	/** The worker that is listened to now, and by which listener */
	private heard: { worker: GroundWorkerLike; listener: (event: { data: unknown }) => void } | null = null
	/** The textures made, by what they are made of: made, or being made. The oldest go past `KEPT_BYTES` */
	private readonly kept = new Map<string, Uint8Array | Promise<Uint8Array>>()
	private keptBytes = 0
	/** The files loaded, by what they were loaded as (`keepFile`). The oldest go past `KEPT_BYTES` */
	private readonly files = new Map<string, KeptFile>()
	private fileBytes = 0
	/** Let go of (`dispose`): what is made after is given and not kept */
	private disposed = false

	constructor(worker: GroundWorkerLike | (() => GroundWorkerLike) | null = null) {
		this.worker = worker
		if (worker && typeof worker !== 'function') this.listen(worker)
	}

	/**
	 * A ground's texture made in code, as it is kept or made at once: the pixels, or nothing where it is being made in
	 * the worker (then `pixels` says when it is). Without a worker it is always made at once. Not to be changed: it is
	 * kept for whoever asks next
	 */
	pixelsNow(
		pattern: string | PatternDef | PatternMaker,
		color: Readonly<Rgb>,
		seed: number,
		size = TEXTURE_SIZE,
		recipe?: GroundRecipe,
		patterns?: Readonly<Record<string, PatternDef>>
	): Uint8Array | undefined {
		const made = resolve(pattern, patterns)
		const key = keyOf(made, color, seed, size, recipe)
		const known = this.kept.get(key)
		if (known instanceof Uint8Array) {
			// the newest again: it is the last to go
			this.kept.delete(key)
			this.kept.set(key, known)
			return known
		}
		if (known) return undefined
		if (typeof made === 'string' && this.worker) {
			void this.pixels(made, color, seed, size, recipe)
			return undefined
		}
		return this.keep(key, groundTexture(made, color, seed, size, recipe))
	}

	/**
	 * A ground's texture made in code: kept, made in the worker (the client's patterns, where there is one) or made
	 * here. Not to be changed: it is kept for whoever asks next
	 */
	pixels(
		pattern: string | PatternDef | PatternMaker,
		color: Readonly<Rgb>,
		seed: number,
		size = TEXTURE_SIZE,
		recipe?: GroundRecipe,
		patterns?: Readonly<Record<string, PatternDef>>
	): Promise<Uint8Array> {
		const made = resolve(pattern, patterns)
		const key = keyOf(made, color, seed, size, recipe)
		const known = this.kept.get(key)
		if (known) return Promise.resolve(known)
		const worker = typeof made === 'string' ? this.made() : null
		if (typeof made !== 'string' || !worker) return Promise.resolve(this.keep(key, groundTexture(made, color, seed, size, recipe)))
		const id = this.next++
		const job: GroundJob = { pattern: made, color, seed, size, ...(recipe && { recipe }) }
		const asked = new Promise<Uint8Array>((resolve, reject) => this.waiting.set(id, { resolve, reject })).then(
			(pixels) => this.keep(key, pixels),
			() => {
				// the worker could not: made here, as without one
				this.kept.delete(key)
				return this.keep(key, groundTexture(made, color, seed, size, recipe))
			}
		)
		this.kept.set(key, asked)
		worker.postMessage({ id, job })
		return asked
	}

	/**
	 * The normals of the ground's layers by their heights (`heightNormals`; those `keep` says left at 0): made in the
	 * worker where there is one, the page going on (the Well's 31 layers of 512: 65 ms), at once here otherwise. A copy
	 * of the pixels is what the worker is handed: they may change meanwhile
	 *
	 * @internal
	 */
	normals(pixels: Uint8Array, count: number, size: number, keep: readonly boolean[]): Uint8Array | Promise<Uint8Array> {
		const here = () => heightNormals(pixels, count, size, undefined, (layer) => keep[layer])
		const worker = this.made()
		if (!worker) return here()
		const id = this.next++
		const copy = pixels.slice()
		const asked = new Promise<Uint8Array>((resolve, reject) => this.waiting.set(id, { resolve, reject })).catch(() => here())
		worker.postMessage({ id, normals: { pixels: copy, count, size, keep: [...keep] } satisfies NormalsJob }, [copy.buffer])
		return asked
	}

	/**
	 * The picture of a sky's clouds for a cover (`skyClouds`), kept for the app as the textures made are (a mission
	 * after another of the same sky, a menu's again): as it is kept, else made in the worker where there is one (63 ms
	 * on the Well), at once here otherwise. Not to be changed: it is kept for whoever asks next
	 *
	 * @internal
	 */
	clouds(cover: number, width: number, height: number): Uint8Array | Promise<Uint8Array> {
		const key = JSON.stringify(['sky', cover, width, height])
		const known = this.kept.get(key)
		if (known instanceof Uint8Array) {
			this.kept.delete(key)
			this.kept.set(key, known)
			return known
		}
		if (known) return known
		const worker = this.made()
		if (!worker) return this.keep(key, skyClouds(cover, width, height))
		const id = this.next++
		const asked = new Promise<Uint8Array>((resolve, reject) => this.waiting.set(id, { resolve, reject })).then(
			(pixels) => this.keep(key, pixels),
			() => {
				this.kept.delete(key)
				return this.keep(key, skyClouds(cover, width, height))
			}
		)
		this.kept.set(key, asked)
		worker.postMessage({ id, sky: { cover, width, height } satisfies CloudsJob })
		return asked
	}

	/**
	 * A ground's file as it was loaded last in the app (`keepFile`), by what it was loaded as: none where it was not, or
	 * was let go of. Not to be changed: it is kept for whoever asks next
	 *
	 * @internal
	 */
	fileNow(key: string): KeptFile | undefined {
		const known = this.files.get(key)
		if (!known) return undefined
		// the newest again: it is the last to go
		this.files.delete(key)
		this.files.set(key, known)
		return known
	}

	/**
	 * Keeps a ground's file as it was loaded (its pixels, with what they were made of) for the app's other grounds: the
	 * menu's scene, then the mission's of the same looks. The oldest go past about 48 MB, as the textures made do
	 *
	 * @internal
	 */
	keepFile(key: string, file: KeptFile): void {
		if (this.disposed) return
		const before = this.files.get(key)
		if (before) this.fileBytes -= before.pixels.byteLength
		this.files.delete(key)
		this.files.set(key, file)
		this.fileBytes += file.pixels.byteLength
		for (const [oldest, value] of this.files) {
			if (this.fileBytes <= KEPT_BYTES) break
			if (oldest === key) continue
			this.fileBytes -= value.pixels.byteLength
			this.files.delete(oldest)
		}
	}

	/** How many textures are kept: for the stats and the tests */
	get count(): number {
		return [...this.kept.values()].filter((value) => value instanceof Uint8Array).length
	}

	/** How many bytes the textures kept take */
	get bytes(): number {
		return this.keptBytes
	}

	/** Lets every texture kept go, and every file */
	clear(): void {
		this.kept.clear()
		this.keptBytes = 0
		this.files.clear()
		this.fileBytes = 0
	}

	/** Lets go of the textures and the worker: what it was asked and did not answer is made here, as without one, and not kept */
	dispose(): void {
		this.disposed = true
		if (this.heard) this.heard.worker.removeEventListener?.('message', this.heard.listener)
		this.heard = null
		this.worker = null
		const orphans = [...this.waiting.values()]
		this.waiting.clear()
		for (const orphan of orphans) orphan.reject(new Error('the ground worker was let go of'))
		this.clear()
	}

	/** The worker, made now if it was given as what makes it */
	private made(): GroundWorkerLike | null {
		if (typeof this.worker !== 'function') return this.worker
		const made = this.worker()
		this.worker = made
		this.listen(made)
		return made
	}

	private listen(worker: GroundWorkerLike): void {
		const listener = (event: { data: unknown }) => {
			const { id, pixels, error } = event.data as { id: number; pixels?: Uint8Array; error?: string }
			const waiting = this.waiting.get(id)
			if (!waiting) return
			this.waiting.delete(id)
			if (pixels) waiting.resolve(pixels)
			else waiting.reject(new Error(error ?? 'the ground worker made nothing'))
		}
		this.heard = { worker, listener }
		worker.addEventListener('message', listener)
	}

	private keep(key: string, pixels: Uint8Array): Uint8Array {
		if (this.disposed) return pixels
		this.kept.delete(key)
		this.kept.set(key, pixels)
		this.keptBytes += pixels.byteLength
		for (const [oldest, value] of this.kept) {
			if (this.keptBytes <= KEPT_BYTES) break
			if (oldest === key) continue
			if (value instanceof Uint8Array) this.keptBytes -= value.byteLength
			this.kept.delete(oldest)
		}
		return pixels
	}
}
