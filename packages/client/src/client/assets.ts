/**
 * Where the files of a game are. The engine's own are shared by every game: models in `public/models`, sounds in
 * `public/sounds` with `sounds.json` saying how many takes each has. A game can bring its own in a folder of its own
 * (`GameView.files.assets`, like `games/td`), laid out the same way, with an `assets.json` that says what is in it:
 *
 * ```json
 * { "sounds": { "chime": 1, "rattle": 3 }, "models": ["units/lich.glb"], "music": ["theme"] }
 * ```
 *
 * What is in the game's folder is taken from there, the rest from the shared folders: a game can have a sound of its
 * own by a name the engine uses too, and two games never clash over one.
 *
 * A map can bring files of its own too (`MapPack`, see `setPack`), laid out the same way: those come first of all.
 *
 * A path that is an address already (`https://cdn.example.com/lich.glb`, `/models/lich.glb`, `./lich.glb`, a `blob:` or a
 * `data:` one, or what a bundler gives for `new URL('./lich.glb', import.meta.url)`) is used as it is, wherever a model,
 * a texture, an icon or a picture is named: a game's files need not be in any folder, nor in a manifest
 */
import { errorFields, type Logger } from '@v12-engine/engine'
import { type AssetCategory, declaredCategories } from './assetCategories'
import { clientLog } from './log'

/** Whether a path is an address of its own, used as it is: with a scheme, or from the root or this folder */
export const isAddress = (path: string): boolean => /^([a-z][a-z\d+.-]*:|\/|\.\.?\/)/i.test(path)

/**
 * Where the app is served from, as the bundler says (Vite's `BASE_URL`), or the root of the site
 *
 * @beta
 */
export const appBase = (): string => (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/'

/**
 * The files a map brings with it, by their path as in a game's folder (`sounds/wind.mp3`, `models/rock.glb`): what it
 * uses that is not the game's. Travels with it in a `.vgmap` file
 *
 * @beta
 */
export type MapPack = Record<string, Uint8Array>

/** The kinds of file a pack holds, by where they are in it */
const PACK_FILE =
	/^(models\/.+\.(glb|gltf)|sounds\/music\/[^/]+\.mp3|sounds\/[^/]+\.mp3|textures\/.+\.(png|jpe?g|webp)|icons\/.+\.(png|jpe?g|webp|svg)|images\/.+\.(png|jpe?g|webp)|videos\/.+\.(mp4|webm))$/i

/**
 * What a model's file is read as, by its path: a glTF (one file, everything inside it) or a GLB, the usual
 *
 * @beta
 */
export const modelExtension = (src: string): '.glb' | '.gltf' => (/\.gltf$/i.test(src) ? '.gltf' : '.glb')

/**
 * Whether a path is one a pack can hold: a file of a kind, where its kind goes
 *
 * @beta
 */
export const isPackPath = (path: string): boolean =>
	PACK_FILE.test(path) && !path.split('/').some((part) => !part || part === '..' || part.startsWith('.'))

/**
 * What a game's folder says it holds
 *
 * @beta
 */
export interface AssetManifest {
	/** Sounds, by name: how many takes of each, `name_1.mp3`... or `name.mp3` for one */
	sounds?: Record<string, number>
	/** Models, by the path a `ModelDef.src` gives them */
	models?: string[]
	/** Music tracks, by name, in `music/` */
	music?: string[]
	/**
	 * The models that have lighter levels made beside them (`npm run lod`: `<model>.lod1.glb` and on), by their path, and
	 * how many: what the client draws them with from farther away (`DetailLevel.ratio`)
	 */
	levels?: Record<string, number>
	/** Textures, of the ground and the like, by their path in `textures/` */
	textures?: string[]
	/** Pictures of buttons, by their path in `icons/` */
	icons?: string[]
	/** Other pictures, of loading screens and the like, by their path in `images/` */
	images?: string[]
	/** Videos (MP4, WebM), of a cinematic's video lane, by their path in `videos/` */
	videos?: string[]
	/**
	 * The game's categories of files, by id (`{ "my-weapons": { "name": "My weapons", "files": ["models/blades/*"] } }`):
	 * what the editor sorts them into, and writes when a file is put in one. See `AssetCategory`
	 */
	categories?: Record<string, Omit<AssetCategory, 'id'>>
	/** Words the game's own files are found by in the editor, by path */
	tags?: Record<string, string[]>
	/** Who made the game's own files, under which licence: by path, or by a folder's prefix (`models/orcs/`) */
	credits?: Record<string, string>
}

type Fetch = (url: string) => Promise<{ ok: boolean; json(): Promise<unknown> }>

/** A level of a model, made beside it: `pine_1.lod1.glb` */
const LEVEL_FILE = /\.lod(\d+)\.glb$/i

/** What the files kept between visits are kept under: one cache a version, the ones before taken away */
const KEPT = 'vg-files:'

/**
 * Keeping a game's files between visits (S42): its models and sounds are kept by the browser (the Cache API) by their
 * address, under a version (`GameView.files.keepFiles`), and taken from there the next time, with nothing asked of the
 * network. A new version starts over, and the files of the one before are let go. Nothing kept where the page has
 * no Cache API (served over plain http other than localhost, or a browser that has none)
 *
 * @beta
 */
export class KeptFiles {
	private cache?: Promise<Cache | undefined>

	constructor(
		/** What is kept is of this version: a new one, and it is fetched again */
		readonly version: string,
		private readonly load: (url: string) => Promise<Response> = (url) => fetch(url)
	) {}

	private open(): Promise<Cache | undefined> {
		this.cache ??= (async () => {
			if (typeof caches === 'undefined') return undefined
			const name = `${KEPT}${this.version}`
			// the versions before are of no use any more
			for (const key of await caches.keys()) if (key.startsWith(KEPT) && key !== name) await caches.delete(key)
			return caches.open(name)
		})().catch(() => undefined)
		return this.cache
	}

	/** A file, from what is kept when it is, from the network otherwise (and kept). What is no address of the network is fetched as it is */
	async fetch(url: string): Promise<Response> {
		if (!/^https?:|^\//i.test(url)) return this.load(url)
		const cache = await this.open()
		const kept = await cache?.match(url)
		if (kept) return kept
		const response = await this.load(url)
		if (cache && response.ok) await cache.put(url, response.clone()).catch(() => undefined)
		return response
	}

	/** Whether a file is kept now */
	async has(url: string): Promise<boolean> {
		return !!(await (await this.open())?.match(url))
	}
}

/**
 * The game's files as the client reads them: the shared sounds and the game's own manifest, fetched and kept in the browser's cache
 *
 * @beta
 */
export class Assets {
	/** Settles once it is known what there is: the shared sounds and the game's own manifest */
	readonly ready: Promise<void>
	private shared: Record<string, number> = {}
	private own: Required<AssetManifest> = {
		sounds: {},
		models: [],
		music: [],
		levels: {},
		textures: [],
		icons: [],
		images: [],
		videos: [],
		categories: {},
		tags: {},
		credits: {}
	}
	/** The shared models' lighter levels, as `models/levels.json` says: by the model's path */
	private sharedLevels: Record<string, { src: string; ratio?: number }[]> = {}
	private ownModels = new Set<string>()
	private ownMusic = new Set<string>()
	/** Where the files are, with the app's base: `/` or what it is deployed under */
	private readonly base: string
	/** The map's own files, as addresses in the page, by their path */
	private pack = new Map<string, string>()
	/** The map's own sounds, by name: how many takes */
	private packSounds: Record<string, number> = {}
	/** Files changed on disk while the page runs (`changed`), by their folder and path: the address asked for them carries the count */
	private readonly stamps = new Map<string, number>()
	private stamped = 0

	/** Where it says what went wrong: the log of the game it is part of, once that has taken it (`GameClient.log`) */
	log: Logger = clientLog
	/** The files kept between visits, when the game keeps them (`GameView.files.keepFiles`) */
	kept?: KeptFiles

	/**
	 * A file of the game, as data: from what is kept between visits when the game keeps them, from the network
	 * otherwise. What models and sounds are loaded through
	 */
	fetchFile(url: string): Promise<Response> {
		return this.kept ? this.kept.fetch(url) : fetch(url)
	}

	/**
	 * A file of the game at an address to load it from: itself, or a copy in the page of what is kept between visits.
	 * `done` lets go of the copy once it is loaded
	 */
	async fileAt(url: string): Promise<{ url: string; done(): void }> {
		if (!this.kept || url.startsWith('blob:') || url.startsWith('data:')) return { url, done: () => undefined }
		try {
			const response = await this.kept.fetch(url)
			if (!response.ok) return { url, done: () => undefined }
			const copy = URL.createObjectURL(await response.blob())
			return { url: copy, done: () => URL.revokeObjectURL(copy) }
		} catch {
			// nothing kept and nothing fetched: the loader says what is wrong, as it would have
			return { url, done: () => undefined }
		}
	}

	constructor(
		/** The game's own folder, under `public`, without slashes around it. Only the shared folders when left out */
		readonly folder?: string,
		base: string = appBase(),
		private readonly load: Fetch = (url) => fetch(url)
	) {
		this.base = base
		const read = (url: string) => this.read(url)
		this.ready = Promise.all([
			// shared sounds are for a game that uses them: without, there are none, and nothing to say about it
			read(`${base}sounds/sounds.json`).then(
				(counts) => (this.shared = counts as Record<string, number>),
				() => undefined
			),
			// the shared models' levels (`npm run lod`): none said, a level is looked for beside its model
			read(`${base}models/levels.json`).then(
				(levels) => (this.sharedLevels = levels as Record<string, { src: string; ratio?: number }[]>),
				() => undefined
			),
			folder
				? read(`${this.ownBase}assets.json`).then(
						(manifest) => this.setManifest(manifest as AssetManifest),
						(error) => this.log.error('assets', `no assets.json in ${folder}`, { folder, error: errorFields(error) })
					)
				: undefined
		]).then(() => undefined)
	}

	/** A JSON file of the game's, read */
	private async read(url: string): Promise<unknown> {
		const response = await this.load(url)
		if (!response.ok) throw new Error(`${url} is not there`)
		return response.json()
	}

	/**
	 * Reads what the shared `models/levels.json` says again: after the editor made or took away the levels of a shared
	 * model (into the project's own `public/models`). Nothing where there is no such file
	 */
	async reloadSharedLevels(): Promise<void> {
		await this.read(`${this.base}models/levels.json`).then(
			(levels) => (this.sharedLevels = levels as Record<string, { src: string; ratio?: number }[]>),
			() => undefined
		)
	}

	/**
	 * The files a map brings with it (`MapPack`), looked up before the game's and the shared ones. Those of the map
	 * before go. Nothing for none
	 */
	setPack(pack: MapPack | undefined): void {
		for (const url of this.pack.values()) URL.revokeObjectURL(url)
		this.pack = new Map()
		this.packSounds = {}
		for (const [path, data] of Object.entries(pack ?? {})) {
			if (!isPackPath(path)) continue
			this.pack.set(path, URL.createObjectURL(new Blob([data as BlobPart])))
			const sound = /^sounds\/([^/]+?)(?:_(\d+))?\.mp3$/i.exec(path)
			if (sound) this.packSounds[sound[1]] = Math.max(this.packSounds[sound[1]] ?? 0, Number(sound[2] ?? 1))
		}
	}

	/** The map's own file at a path, as an address in the page, if it has one */
	packUrl(path: string): string | undefined {
		return this.pack.get(path)
	}

	/** What the game's folder holds now: after the editor took a file in, say */
	setManifest(manifest: AssetManifest): void {
		const {
			sounds = {},
			models = [],
			music = [],
			levels = {},
			textures = [],
			icons = [],
			images = [],
			videos = [],
			categories = {},
			tags = {},
			credits = {}
		} = manifest
		this.own = { sounds, models, music, levels, textures, icons, images, videos, categories, tags, credits }
		this.ownModels = new Set(models)
		this.ownMusic = new Set(music)
	}

	/** Where the game's own files are, under the app: `/games/td/` */
	get ownBase(): string {
		return `${this.base}${this.folder}/`
	}

	/** How many takes a sound has: 0 for one there is none of. Known once `ready` */
	soundCount(name: string): number {
		return this.packSounds[name] ?? this.own.sounds[name] ?? this.shared[name] ?? 0
	}

	/** Every sound there is, the game's and the shared ones, by name. Known once `ready` */
	soundNames(): string[] {
		return [...new Set([...Object.keys(this.packSounds), ...Object.keys(this.own.sounds), ...Object.keys(this.shared)])].sort()
	}

	/** The file of a take of a sound (1 and up), or of the one there is when it has one */
	soundUrl(name: string, take?: number): string {
		const packed = this.pack.get(`sounds/${name}${take ? `_${take}` : ''}.mp3`)
		if (packed) return packed
		const folder = name in this.own.sounds ? this.ownBase : this.base
		return `${folder}sounds/${name}${take ? `_${take}` : ''}.mp3`
	}

	/** The file of a music track */
	musicUrl(track: string): string {
		const packed = this.pack.get(`sounds/music/${track}.mp3`)
		if (packed) return packed
		return `${this.ownMusic.has(track) ? this.ownBase : this.base}sounds/music/${track}.mp3`
	}

	/**
	 * The file of a model, by the path its `ModelDef.src` gives: a level of one (`<model>.lod<n>.glb`) where its model
	 * is. A map's own file is an address without an extension: `modelExtension` says what the loader reads it as
	 */
	modelUrl(src: string): string {
		if (isAddress(src)) return src
		const packed = this.pack.get(`models/${src}`)
		if (packed) return packed
		const level = LEVEL_FILE.exec(src)
		const of = level ? `${src.slice(0, level.index)}.glb` : src
		return this.fresh(`${this.ownModels.has(of) ? this.ownBase : this.base}models/${src}`, `models/${src}`)
	}

	/**
	 * Says a model's or texture's file changed on disk (the dev server's file events, `hotFiles`): the address of it is
	 * another from now on, so neither the browser's cache, the files kept between visits nor Babylon's texture cache hands
	 * back the file as it was. `path` is the file's path in its folder (`models/` or `textures/`)
	 */
	changed(folder: 'models' | 'textures', path: string): void {
		this.stamps.set(`${folder}/${path}`, ++this.stamped)
	}

	/** An address with the count of the file's changes on it, where it changed since the page opened */
	private fresh(url: string, key: string): string {
		const stamp = this.stamps.get(key)
		return stamp === undefined ? url : `${url}${url.includes('?') ? '&' : '?'}v=${stamp}`
	}

	/**
	 * A model's lighter levels (`npm run lod`), by their files and the part of the triangles each keeps where it is known:
	 * as the game's `assets.json` or the shared `models/levels.json` says. Nothing where neither says (a level may still
	 * be beside it); none for a model said to have none. Known once `ready`
	 */
	levelsOf(src: string): readonly { src: string; ratio?: number }[] | undefined {
		if (this.ownModels.has(src)) {
			const count = this.own.levels[src] ?? 0
			return Array.from({ length: count }, (_, i) => ({ src: src.replace(/\.glb$/i, `.lod${i + 1}.glb`) }))
		}
		const shared = this.sharedLevels[src]
		if (shared) return shared
		// the shared models are all said, once there is a list of them
		return Object.keys(this.sharedLevels).length && !isAddress(src) && !this.pack.has(`models/${src}`) ? [] : undefined
	}

	/** The file of a texture, by its path in `textures/`: the game's own, or a shared one */
	textureUrl(path: string): string {
		if (isAddress(path)) return path
		const packed = this.pack.get(`textures/${path}`)
		if (packed) return packed
		return this.fresh(`${this.own.textures.includes(path) ? this.ownBase : this.base}textures/${path}`, `textures/${path}`)
	}

	/**
	 * Whether a texture is known to be there, by its path in `textures/`: the game's own (its manifest), or one a pack
	 * brings. The shared ones are not listed: unknown is not there
	 */
	hasTexture(path: string): boolean {
		return this.own.textures.includes(path) || this.pack.has(`textures/${path}`)
	}

	/** The file of a picture of a button, by its path in `icons/`: the game's own, or a shared one */
	iconUrl(path: string): string {
		if (isAddress(path)) return path
		const packed = this.pack.get(`icons/${path}`)
		if (packed) return packed
		return `${this.own.icons.includes(path) ? this.ownBase : this.base}icons/${path}`
	}

	/** The file of a picture, by its path in `images/`: the game's own, or a shared one */
	imageUrl(path: string): string {
		if (isAddress(path)) return path
		const packed = this.pack.get(`images/${path}`)
		if (packed) return packed
		return `${this.own.images.includes(path) ? this.ownBase : this.base}images/${path}`
	}

	/** The file of a video, by its path in `videos/`: the map's own, the game's, or a shared one */
	videoUrl(path: string): string {
		if (isAddress(path)) return path
		const packed = this.pack.get(`videos/${path}`)
		if (packed) return packed
		return `${this.own.videos.includes(path) ? this.ownBase : this.base}videos/${path}`
	}

	/** The file of an asset by its path in a folder: the game's own folder, or the shared ones */
	fileUrl(path: string, own: boolean): string {
		return `${own ? this.ownBase : this.base}${path}`
	}

	/** Lets go of the addresses made for the map's own files: what holds them is done */
	dispose(): void {
		this.setPack(undefined)
	}

	/** The categories of files the game's folder declares (its `assets.json`'s `categories`), as a list */
	get categories(): AssetCategory[] {
		return declaredCategories(this.own.categories)
	}

	/** What the game's folder holds, as its manifest says. Empty without one */
	get manifest(): Readonly<Required<AssetManifest>> {
		return this.own
	}
}

/** The shared folders only, for what has no game of its own: the editor's previews */
let sharedAssets: Assets | undefined
export const shared = (): Assets => (sharedAssets ??= new Assets())
