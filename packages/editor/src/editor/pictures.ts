import type { Assets } from '@v12-engine/client'
import type { Store } from '@v12-engine/client'
import { indexedStore } from '@v12-engine/client/common'
import type { ModelDef } from '@v12-engine/client'

/*
 * Pictures of models, for the editor's Content (S29): each model drawn once, alone, by the editor's stage
 * (`EditorLiteStage.pictures`), from the front, a little to the side and above; one at a time, with a frame between, so the editor never
 * waits for them. Kept in the browser (IndexedDB) by what the model is (its address, how it is set up) and what its
 * file holds (the server's ETag, or its size and date): a second visit has them at once, and a model changed on disk is
 * drawn again.
 */

/** How big a picture is, in pixels: drawn at that, shown at any size up to it */
export const PICTURE_SIZE = 160
/**
 * Changes when the way pictures are drawn does: the ones kept before are not used. 2: no longer seen from below. 3: seen
 * from the front (a model faces +Z, and the camera was on the -Z side, seeing its back), a Z-up file stood up
 */
const VERSION = 3
/** Where the camera looks from: the front of the model (it faces +Z, `docs/world/assets.md`), from above, a little to its side */
export const ALPHA = Math.PI / 2 - 0.6

interface KeptPicture {
	id: string
	picture: Blob
}

const nextFrame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))

/** What makes one picture of a model another: its file and how it is set up */
const keyOf = (model: ModelDef) => JSON.stringify([model.src, model.node, model.scale, model.turn, model.up, model.hide, model.team])

/**
 * Draws models to pictures and keeps them. `picture(model)` gives the address of its picture (an object URL), or
 * nothing when the model cannot be drawn. Lazy: nothing is made until the first picture is asked for
 */
export class ModelPictures {
	private readonly made = new Map<string, Promise<string | undefined>>()
	private readonly urls: string[] = []
	/** The pictures to draw, in turn: of which model file, and what draws it (or says it was dropped) */
	private queue: { key: string; src: string; draw: () => Promise<void>; drop: () => void }[] = []
	/** How many ask for each picture now (`picture`, less `forget`): one asked for by nobody is not drawn */
	private readonly waiting = new Map<string, number>()
	/** How many pictures were drawn, and dropped before their turn (for the measures) */
	readonly counts = { drawn: 0, dropped: 0 }
	private working = false
	private gone = false
	private readonly store: Store<KeptPicture>

	/** What draws a picture (the editor's stage's `pictures`) */
	private readonly drawn: (model: ModelDef) => Promise<Blob | undefined>

	constructor(
		private readonly assets: Assets,
		/** `draw`: what draws a model's picture (the editor's stage's) */
		options: { store?: Store<KeptPicture>; draw: (model: ModelDef) => Promise<Blob | undefined> }
	) {
		this.store = options.store ?? indexedStore<KeptPicture>('editor-pictures', 'pictures')
		this.drawn = options.draw
	}

	private readonly changedListeners = new Set<(src: string) => void>()

	/**
	 * A model's file changed on disk (`hotFiles`): the pictures remembered of it are forgotten, so the next one asked for
	 * is drawn from the file as it is (its stamp is another). Those showing one are told (`onChanged`)
	 */
	changed(src: string): void {
		for (const key of [...this.made.keys()]) if (key.startsWith(`[${JSON.stringify(src)},`)) this.made.delete(key)
		for (const listener of this.changedListeners) listener(src)
	}

	/** Calls `listener` with the file of each model that changed on disk; gives back what stops it */
	onChanged(listener: (src: string) => void): () => void {
		this.changedListeners.add(listener)
		return () => this.changedListeners.delete(listener)
	}

	/** The picture of a model: kept, or drawn when its turn comes. The same promise for the same model */
	picture(model: ModelDef): Promise<string | undefined> {
		const key = keyOf(model)
		this.waiting.set(key, (this.waiting.get(key) ?? 0) + 1)
		let found = this.made.get(key)
		if (!found) {
			found = this.find(key, model)
			this.made.set(key, found)
		}
		return found
	}

	private async find(key: string, model: ModelDef): Promise<string | undefined> {
		const id = `${VERSION}:${key}:${await this.stamp(model.src)}`
		const kept = await this.store.read(id).catch(() => undefined)
		if (kept?.picture) return this.url(kept.picture)
		// nobody waits for it now (its tile went while its file was asked after): not drawn; asked for again, it is then
		if (!this.waiting.has(key)) {
			this.made.delete(key)
			this.counts.dropped++
			return undefined
		}
		const drawn = await new Promise<Blob | undefined>((resolve) => {
			this.queue.push({
				key,
				src: model.src,
				draw: async () => resolve(await this.draw(model).catch(() => undefined)),
				drop: () => resolve(undefined)
			})
			void this.work()
		})
		// dropped before its turn, nobody waiting: asked for again, it is drawn then
		if (!drawn && !this.made.has(key)) return undefined
		if (!drawn) return undefined
		void this.store.write({ id, picture: drawn }).catch(() => undefined)
		return this.url(drawn)
	}

	private url(blob: Blob): string {
		const url = URL.createObjectURL(blob)
		this.urls.push(url)
		return url
	}

	/** What the file of a model holds, as its server says without sending it: its ETag, or its size and date */
	private async stamp(src: string): Promise<string> {
		try {
			const response = await fetch(this.assets.modelUrl(src), { method: 'HEAD' })
			if (!response.ok) return ''
			const headers = response.headers
			return headers.get('etag') ?? `${headers.get('content-length') ?? ''}/${headers.get('last-modified') ?? ''}`
		} catch {
			// no version to tell it by: its picture is drawn again rather than taken from what was kept
			return ''
		}
	}

	/**
	 * Who asked for a picture no longer waits for it (a tile gone: its list filtered, scrolled past). A picture nobody
	 * waits for is not drawn when its turn comes (OD4: a list scrolled through queued every picture in it)
	 */
	forget(model: ModelDef): void {
		const key = keyOf(model)
		const left = (this.waiting.get(key) ?? 0) - 1
		if (left > 0) return void this.waiting.set(key, left)
		this.waiting.delete(key)
		const at = this.queue.findIndex((job) => job.key === key)
		if (at < 0) return
		const [job] = this.queue.splice(at, 1)
		this.made.delete(key)
		this.counts.dropped++
		job.drop()
	}

	/** One picture at a time, a frame between: the editor goes on drawing itself meanwhile */
	private async work(): Promise<void> {
		if (this.working) return
		this.working = true
		while (this.queue.length && !this.gone) {
			const next = this.queue.shift()!
			await next.draw()
			this.counts.drawn++
			this.waiting.delete(next.key)
			await nextFrame()
		}
		this.working = false
	}

	/** Draws a model alone, filling the picture */
	private async draw(model: ModelDef): Promise<Blob | undefined> {
		if (this.gone) return undefined
		return this.drawn(model)
	}

	dispose(): void {
		this.gone = true
		for (const job of this.queue) job.drop()
		this.queue = []
		for (const url of this.urls) URL.revokeObjectURL(url)
	}
}
