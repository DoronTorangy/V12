import type { MapPack } from '@v12-engine/client'
import { appBase } from '@v12-engine/client/common'
import { type DataKind, type DataValues, type GameData, type GameMap, type MapFile, parseMap, type ScenarioFile, serializeMap } from '@v12-engine/engine'
import type { LooksEntry, LooksFile } from '@v12-engine/client/looks-file'
import type { ClientRuntime, OpenCode } from '@v12-engine/client'
import { createSignal } from 'solid-js'

/**
 * Maps as files of the project, in `src/games/<game>/maps`: read and written through the dev server (see
 * `packages/client/plugin/editorFiles.ts`). There is a project only while developing; a built editor keeps its maps in the browser
 */

/**
 * A map file of a game
 *
 * @beta
 */
export interface ProjectMap {
	/** Its file name, without `.vgmap.json` */
	name: string
	/** Milliseconds since 1970 */
	modified: number
	/** Bytes */
	size: number
}

/**
 * A map file changed on disk since it was opened: saving would write over that. `version` is the file's now
 *
 * @internal
 */
export class MapChanged extends Error {
	constructor(
		message: string,
		/** The file's version now, the hash `mapVersion` gives, or `null` when it has none */
		readonly version: string | null
	) {
		super(message)
		this.name = 'MapChanged'
	}
}

/**
 * An asset file: its path in the folder it is in (`models/units/lich.glb`), what it is, how big and how new
 *
 * @beta
 */
export interface ProjectAsset {
	/** The file's path from the game's folder, with `/` between the parts */
	path: string
	/** What the file is: model, animation, sound, music, texture, icon, image or video */
	kind: 'model' | 'animation' | 'sound' | 'music' | 'texture' | 'icon' | 'image' | 'video'
	/** The file's size in bytes */
	size: number
	/** When the file was last changed, in milliseconds since the epoch */
	modified: number
	/** A file of `@v12-engine/assets` (served by `assetsPackage`): its group, and who made it under which licence; a credit of the game's own file as its `assets.json` says */
	group?: string
	/** What its group is called: `Fantasy RTS` */
	groupName?: string
	/** Who made the file and under which licence, for a file of the assets package; a credit of a game's own file otherwise */
	credit?: string
	/** Words it is found by (the game's own files, `assets.json`'s `tags`) */
	tags?: string[]
	/** A model of `@v12-engine/assets`: its clips and named parts (`ModelFacts`) */
	animations?: string[]
	/** The model's named parts (`ModelFacts`), for a model of `@v12-engine/assets` */
	parts?: string[]
}

/**
 * A file's name made plain, its ending kept: what is not a letter, number, dash or dot becomes a dash, a letter with
 * an accent its letter (`café` is `cafe`). A name with letters of another script (`дерево.glb`, `木.png`), which come
 * out as nothing, is told apart by a short mark of what it was (`file-1x2y3z.glb`, `1-4k5l6m.glb` of `дерево 1.glb`):
 * the ending is kept, so the file is still of its kind, two such names are two files, and the same one is the same file
 */
function plainFileName(lower: string): string {
	// the ending, `.anim.glb` whole: the name's kind, which is plain already where it is a kind the game reads
	const dot = lower.endsWith('.anim.glb') ? lower.length - '.anim.glb'.length : lower.lastIndexOf('.')
	const stem = dot > 0 ? lower.slice(0, dot) : dot === 0 ? '' : lower
	const ending = dot >= 0 ? lower.slice(dot) : ''
	// accents off their letters (é is e and a mark, the mark dropped)
	const folded = stem.normalize('NFKD').replace(/[̀-ͯ]/g, '')
	const plain = folded.replace(/[^a-z0-9_.-]+/g, '-').replace(/^[-.]+/, '')
	if (plain && !/[^\u0000-\u007f]/.test(folded)) return `${plain}${ending.replace(/[^a-z0-9_.-]+/g, '-')}`
	// letters that were dropped (or nothing plain left): a mark of the name as it was (FNV-1a), so that names that differ there stay apart
	let hash = 0x811c9dc5
	for (const char of stem) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193) >>> 0
	const mark = hash.toString(36)
	const kept = plain.replace(/-+$/, '')
	return `${kept ? `${kept}-` : 'file-'}${mark}${ending}`
}

/**
 * Where a file dropped on the browser goes in a game's folder, by what it is: a GLB in `models/`, an MP3 in `sounds/`,
 * an MP4 or a WebM in `videos/`
 *
 * @internal
 */
export function assetPathFor(name: string, kind?: 'texture' | 'icon' | 'image' | 'music'): string | undefined {
	const lower = name.toLowerCase()
	const plain = plainFileName(lower)
	// an animation file (clips, no mesh) goes where the editor saves its own: `animations/`, which any model can play
	if (lower.endsWith('.anim.glb')) return `models/animations/${plain}`
	if (lower.endsWith('.glb') || lower.endsWith('.gltf')) return `models/${plain}`
	if (lower.endsWith('.mp3')) return kind === 'music' ? `sounds/music/${plain}` : `sounds/${plain}`
	if (/\.(png|jpe?g|webp)$/.test(lower)) return `${kind === 'icon' ? 'icons' : kind === 'image' ? 'images' : 'textures'}/${plain}`
	if (lower.endsWith('.svg')) return `icons/${plain}`
	if (/\.(mp4|webm)$/.test(lower)) return `videos/${plain}`
	return undefined
}

/**
 * A place in a file of the project, from its root: to open in the code editor (`Project.openInEditor`)
 *
 * @beta
 */
export interface CodePlace {
	/** The file of the project, from its root */
	file: string
	/** The line in the file, counted from 1; the start of the file when left out */
	line?: number
}

/**
 * What the Project panel says of a project, as its files say it (`Project.facts`)
 *
 * @beta
 */
export interface ProjectFacts {
	/** Its `package.json`, where it has one */
	file?: string
	/** The project's name, as its `package.json` says */
	name?: string
	/** The project's version, as its `package.json` says */
	version?: string
	/** The scripts of the project's `package.json`, each with its name, command and place */
	scripts: (CodePlace & { name: string; command: string })[]
	/** The packages of the library it depends on: what it asks for, and what is installed */
	library: (CodePlace & { name: string; wanted: string; installed?: string })[]
	/** The workspaces of its `package.json`, or of the repository it is in */
	workspaces?: CodePlace & { patterns: string[] }
	/** The Node the dev server runs on, and the one asked for (`.nvmrc`, or `engines`) */
	node: { running: string; wanted?: string; file?: string }
	/** The folder of its desktop app's shell (Electron's main process, `electron/`), where it has one */
	desktop?: string
	/** Its scripts named for a server, and the files of its code that start one */
	servers: (Partial<CodePlace> & { script?: string; command?: string })[]
	/** The layers of `npm create @v12-engine` that can be told from what they leave: `editor`, `server`, `rooms`, `tests`, `assets`, `desktop`, `source` */
	layers: string[]
	/** The library's entries its code imports, each with how many files do and the first */
	entries: (CodePlace & { entry: string; files: number })[]
	/** Where it starts its app (`startApp`) */
	app?: CodePlace
}

/**
 * What a map file is, read from it (`Project.mapFacts`)
 *
 * @beta
 */
export interface ProjectMapFacts extends ProjectMap {
	/** The name it says, not its file's */
	title?: string
	/** The map's width in cells */
	width?: number
	/** The map's depth in cells */
	depth?: number
	/** How many seats it has */
	players?: number
	/** A hash of the file (`mapVersion`) */
	version?: string
	/** The picture kept with it */
	preview?: string
	/** What was wrong as it was read, in the place of the rest */
	error?: string
}

/**
 * A thing a game's file defines, as the dev server found it: by `id: 'footman'` (`id`) or by a `define*(…)` call (`define`)
 *
 * @beta
 */
export interface CodeDefinition {
	/** The name of the thing, as it is written in the file */
	name: string
	/** How the file defines it: `id` for `id: 'footman'`, `define` for a `define*(…)` call */
	kind: 'id' | 'define'
	/** Counted from 1 */
	line: number
}

/**
 * What a stub of new code is of (`Project.scaffoldStub`, `editor.code.newWithCode`)
 *
 * @beta
 */
export type ScaffoldKind = 'unit' | 'ability' | 'order' | 'system' | 'mission' | 'panel'

/**
 * A file of a game's folder that is code or data, with the definitions found in it (`Project.codeFiles`)
 *
 * @beta
 */
export interface CodeFile {
	/** From the game's folder, with `/` between the parts */
	path: string
	/** The file's size in bytes */
	size: number
	/** The things the file defines */
	definitions: CodeDefinition[]
}

/**
 * A script of the project that its list lets the editor run (`editorFiles({ run })`), as the dev server has it
 *
 * @beta
 */
export interface RunScript {
	/** The name of the script in `package.json` */
	script: string
	/** What `package.json` says it runs. None where it has no such script */
	command?: string
	/** Whether the script is running now, or stopped, or on the way to stop */
	state: 'stopped' | 'running' | 'stopping'
	/** How it last ended, where it ended by itself */
	code?: number | null
	/** Its last lines of output */
	lines: string[]
}

const address = (what: string, game: string, name?: string) =>
	`${appBase()}__editor/${what}?game=${encodeURIComponent(game)}${name === undefined ? '' : `&name=${encodeURIComponent(name)}`}`

const assetAddress = (what: string, folder: string, params: Record<string, string> = {}) =>
	`${appBase()}__editor/${what}?${new URLSearchParams({ folder, ...params })}`

/** Asks the dev server. Rejects with what it says is wrong, or that it is not there */
async function ask<T>(url: string, init?: RequestInit, seen?: (response: Response) => void): Promise<T> {
	let response: Response
	try {
		response = await fetch(url, init)
	} catch {
		throw new Error('The dev server does not answer: the project cannot be reached')
	}
	seen?.(response)
	const body = (await response.json().catch(() => undefined)) as { error?: string; version?: string | null } | undefined
	if (response.status === 409) throw new MapChanged(body?.error ?? 'The file changed on disk', body?.version ?? null)
	if (!response.ok || !body) throw new Error(body?.error ?? `The dev server answered ${response.status}`)
	return body as T
}

const toBase64 = (data: Uint8Array) => {
	let text = ''
	for (let i = 0; i < data.length; i += 0x8000) text += String.fromCharCode(...data.subarray(i, i + 0x8000))
	return btoa(text)
}
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (char) => char.charCodeAt(0))

const versionKey = (game: string, name: string) => `${game}/${name}`

/** What a game's folder holds, as `assets.json` says it, after the editor changed it (see `AssetManifest`) */
type Manifest = Record<string, unknown>

/**
 * The project the editor keeps its maps and the game's files in (D12): a dev server with the editor's plugin
 * (`editorFiles`), which reads and writes the files of the games. Without one, maps are kept in the browser. Whether
 * there is one is asked once (`find`, which the editor does before it opens) or said (`set`); where each game is in it,
 * and the version of each map file as this editor last read or wrote it, are its own. `editor.project`, handed to the
 * map's files, the game's files, the asset index and the checks
 *
 * @beta
 */
export class Project {
	/**
	 * Whether there is a project, as far as is known: no until it is found or said. A signal: what reads it through
	 * Solid (a panel's Save, the Content's folders) follows as it is found
	 */
	private readonly known = createSignal<boolean | undefined>(undefined)
	private finding: Promise<boolean> | undefined
	/** Where each game is in the project, as the plugin said (`findFolder`) */
	private readonly folders = new Map<string, string>()
	/** The version of each map file as it was last read or written here, by game and name: what a save is checked against */
	private readonly versions = new Map<string, string>()
	/** The runtimes offered the way to the code (`offerCode`), told as a project is found or said */
	private readonly offered = new Set<Pick<ClientRuntime, 'openCode'>>()
	private readonly openCode: OpenCode = (file, line) => void this.openInEditor(file, line)

	/**
	 * The pack of content the Data panel keeps its changes in (campaign plan RC6, `packs/<id>/pack.json`, its `data`), in
	 * place of the game's `data.json`: none when left out. Set by the project's code (`editor.project.dataPack = 'gnomes'`)
	 */
	dataPack: string | undefined

	/** Where the Data panel's changes go, as the dev server's address says it: `&pack=<id>`, or nothing for data.json */
	private get packParam(): string {
		return this.dataPack ? `&pack=${encodeURIComponent(this.dataPack)}` : ''
	}

	/** Whether there is a project to keep maps in: known once `find` has asked, or once it is said (`set`). A signal */
	has(): boolean {
		return this.known[0]() ?? false
	}

	/** Says whether there is a project, in the place of asking: a page that keeps maps its own way says no */
	set(has: boolean): void {
		this.found(has)
		this.finding = Promise.resolve(has)
	}

	/**
	 * Asks the dev server, once, whether it has the editor's plugin: only a server that answers as the plugin does is a
	 * project. Any other (a game developer's own dev server without the plugin, a built page) is none, and maps go to
	 * the browser, where they once could not be saved at all
	 */
	find(): Promise<boolean> {
		return (this.finding ??= fetch(`${appBase()}__editor/ping`)
			.then((response) => (response.ok ? response.json() : undefined))
			.then(
				(answer: unknown) => {
					const isFound = (answer as { editor?: unknown } | undefined)?.editor === true
					this.found(isFound)
					return isFound
				},
				() => {
					this.found(false)
					return false
				}
			))
	}

	/**
	 * The console's places in a stack opened in the code editor (an app's `runtime.openCode`), while there is a project
	 * to open them in, as it is found or said: what the editor does with its runtime. Gives back the way to stop, which
	 * takes the way away
	 */
	offerCode(runtime: Pick<ClientRuntime, 'openCode'>): () => void {
		this.offered.add(runtime)
		runtime.openCode = this.has() ? this.openCode : undefined
		return () => {
			this.offered.delete(runtime)
			if (runtime.openCode === this.openCode) runtime.openCode = undefined
		}
	}

	/** Whether there is a project, now known: the signal, and the runtimes offered the way to the code */
	private found(has: boolean): void {
		this.known[1](has)
		for (const runtime of this.offered) runtime.openCode = has ? this.openCode : undefined
	}

	/**
	 * Where a game is in the project, from its root: as the dev server's plugin lays the project out (`editorFiles`'s
	 * options), or `src/games/<game>` until it has said (`findFolder`)
	 */
	folder(game: string): string {
		return this.folders.get(game) ?? `src/games/${game}`
	}

	/** Asks the dev server where a game is in the project, once: the editor does, before it opens. Nothing where there is no project */
	async findFolder(game: string): Promise<string> {
		if (this.has() && !this.folders.has(game)) {
			const answer = await fetch(address('folder', game)).then(
				(response) => (response.ok ? (response.json() as Promise<{ folder?: unknown }>) : undefined),
				() => undefined
			)
			if (typeof answer?.folder === 'string') this.folders.set(game, answer.folder)
		}
		return this.folder(game)
	}

	// ---- maps

	/** The maps of a game in the project, the last changed first */
	listMaps(game: string): Promise<ProjectMap[]> {
		return ask<{ maps: ProjectMap[] }>(address('maps', game)).then((answer) => answer.maps)
	}

	/** What the maps of a game are, read from their files (what the Project panel shows), the last changed first */
	mapFacts(game: string): Promise<ProjectMapFacts[]> {
		return ask<{ maps: ProjectMapFacts[] }>(address('map-facts', game)).then((answer) => answer.maps)
	}

	/** What the project is, as its files say (`ProjectFacts`) */
	facts(): Promise<ProjectFacts> {
		return ask<ProjectFacts>(`${appBase()}__editor/project`)
	}

	/** The version of a map file as this editor last read or wrote it (a hash of the file), where it did */
	mapVersion(game: string, name: string): string | undefined {
		return this.versions.get(versionKey(game, name))
	}

	/** Reads a map of the project, and notes its file's version, for saving it back without writing over a change made since */
	async loadMap(game: string, name: string): Promise<GameMap> {
		let version: string | null = null
		const file = await ask<MapFile>(address('map', game, name), undefined, (response) => (version = response.headers.get('x-map-version')))
		if (version) this.versions.set(versionKey(game, name), version)
		return parseMap(file)
	}

	/** The files a map of the project brings with it (a ground made of a picture), kept beside its file: none for a map without */
	async loadMapFiles(game: string, name: string): Promise<MapPack> {
		const { files } = await ask<{ files: Record<string, string> }>(address('map-files', game, name))
		return Object.fromEntries(Object.entries(files).map(([path, data]) => [path, fromBase64(data)]))
	}

	/** Keeps the files a map of the project brings with it beside its file: what was there and is not in `pack` goes */
	async saveMapFiles(game: string, name: string, pack: MapPack): Promise<void> {
		await ask(address('map-files', game, name), {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ files: Object.fromEntries(Object.entries(pack).map(([path, data]) => [path, toBase64(data)])) })
		})
	}

	/** The version of a map file on disk now, or null for none: to notice a change made there (a pull, another editor) */
	currentMapVersion(game: string, name: string): Promise<string | null> {
		return ask<{ version: string | null }>(address('map-version', game, name)).then((answer) => answer.version)
	}

	/**
	 * Writes a map to its file, and the names in it next to it. Returns where, from the root of the project, and the
	 * file's new version. Checked against the version this editor read or wrote last (none for a file it never had): one
	 * changed since rejects with `MapChanged`, unless `force` writes it all the same
	 */
	async saveMap(
		game: string,
		name: string,
		map: GameMap,
		options: { force?: boolean } = {}
	): Promise<{ file: string; names: string; version: string }> {
		const had = this.versions.get(versionKey(game, name))
		const query = `${had === undefined ? '' : `&version=${had}`}${options.force ? '&force=1' : ''}`
		const saved = await ask<{ file: string; names: string; version: string }>(`${address('map', game, name)}${query}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(serializeMap(map))
		})
		this.versions.set(versionKey(game, name), saved.version)
		return saved
	}

	// ---- assets

	/** The assets of a game's folder (`GameView.files.assets`, `games/td`), and of the shared folders */
	listAssets(folder = ''): Promise<{ own: ProjectAsset[]; shared: ProjectAsset[] }> {
		return ask(assetAddress('assets', folder))
	}

	/**
	 * Takes a file into a game's folder, at a path where its kind goes (`models/`, `sounds/`, `textures/`…). A model is
	 * made smaller on the way in, a sound by a name there is becomes one more take of it. Says where it went, how big it
	 * came out, and what the folder holds now
	 */
	importAsset(folder: string, path: string, file: Blob): Promise<{ path: string; size: number; before: number; manifest: Manifest }> {
		return ask(assetAddress('asset', folder, { path }), { method: 'PUT', body: file })
	}

	/**
	 * A model's FBX made a GLB through the dev server, with the project's machine's `fbx2gltf`. Refused where that is
	 * not on its path, with what to do
	 */
	convertFbx(file: Blob): Promise<Uint8Array> {
		return ask<{ glb: string }>(`${appBase()}__editor/fbx`, { method: 'POST', body: file }).then(({ glb }) =>
			Uint8Array.from(atob(glb), (each) => each.charCodeAt(0))
		)
	}

	/**
	 * Makes a file of a game's folder smaller where it is: a model as it is made on the way in, a picture written again
	 * as the file it is, no larger than its kind is drawn (a texture 2048 pixels, an icon 256). Says how big it was and is
	 * (the same where it was as small already), and what the folder holds where it was written
	 */
	compressAsset(folder: string, path: string): Promise<{ path: string; before: number; size: number; manifest?: Manifest }> {
		return ask(assetAddress('compress', folder, { path }), { method: 'POST' })
	}

	/** Writes the tags of a game's own files (`tags` of its `assets.json`, by path), all of them */
	saveAssetTags(folder: string, tags: Record<string, string[]>): Promise<{ manifest: Manifest }> {
		return ask(assetAddress('tags', folder), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(tags) })
	}

	/** Writes the categories of a game's folder (`categories` of its `assets.json`, by id), all of them: says what it holds then */
	saveAssetCategories(folder: string, categories: Record<string, unknown>): Promise<{ manifest: Manifest }> {
		return ask(assetAddress('categories', folder), {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(categories)
		})
	}

	/**
	 * Makes the lighter levels of a model of a game's folder beside it (`npm run lod`: `<model>.lod1.glb`...), each a part
	 * of its triangles (`ratios`, 40% and 15% when left out): says how many triangles each has, and what the folder holds
	 * then. With no folder, of a shared model (the project's own under `public`, or `@v12-engine/assets`'s): its levels are
	 * made into the project's own `public/models`, beside where it is served, and `models/levels.json` says them then
	 */
	makeLevels(
		folder: string,
		path: string,
		ratios?: number[]
	): Promise<{ full: number; levels: { path: string; triangles: number }[]; manifest?: Manifest }> {
		return ask(assetAddress('levels', folder, { path, ...(ratios && { ratios: ratios.join(',') }) }), { method: 'POST' })
	}

	/** Takes away the levels made of a model of a game's folder (says what the folder holds then), or of a shared one with no folder */
	removeLevels(folder: string, path: string): Promise<{ manifest?: Manifest }> {
		return ask(assetAddress('levels', folder, { path }), { method: 'DELETE' })
	}

	/** The files of the code and the maps that say an asset's name */
	assetUses(folder: string, path: string): Promise<string[]> {
		return ask<{ uses: string[] }>(assetAddress('uses', folder, { path })).then((answer) => answer.uses)
	}

	/** Gives an asset another name, and the files that say it the new one */
	renameAsset(folder: string, path: string, to: string): Promise<{ path: string; uses: string[]; manifest: Manifest }> {
		return ask(assetAddress('rename', folder, { path, to }), { method: 'POST' })
	}

	/** Takes an asset of a game's folder away */
	deleteAsset(folder: string, path: string): Promise<{ manifest: Manifest }> {
		return ask(assetAddress('asset', folder, { path }), { method: 'DELETE' })
	}

	// ---- what unit types look like

	/** A game's `looks.json`: what its unit types look like as data, by their id (see `layLooks`) */
	loadLooks(game: string): Promise<LooksFile> {
		return ask<LooksFile>(address('looks', game))
	}

	/** Writes what a unit type looks like into the game's `looks.json`, or takes it out with nothing */
	saveLook(game: string, type: string, entry: LooksEntry | undefined): Promise<{ file: string; looks: LooksFile }> {
		return ask(`${address('looks', game)}&type=${encodeURIComponent(type)}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: entry ? JSON.stringify(entry) : ''
		})
	}

	// ---- the code

	/** Opens a file of the project in the code editor the developer runs, at a line: through Vite's own `/__open-in-editor` */
	async openInEditor(file: string, line?: number): Promise<void> {
		await fetch(`${appBase()}__open-in-editor?file=${encodeURIComponent(line ? `${file}:${line}` : file)}`)
	}

	/**
	 * Opens where something of a game is defined, in the code editor: a unit type, a field, a tile, by its id; or with
	 * `key`, a property of the game's (`check` for its checks). Rejects with why not
	 */
	async openDefinition(game: string, id: string, key = 'id'): Promise<void> {
		const { file, line } = await ask<{ file: string; line: number }>(
			`${address('source', game)}&id=${encodeURIComponent(id)}&key=${encodeURIComponent(key)}`
		)
		await this.openInEditor(file, line)
	}

	/** The files of a game's folder that are code or data, each with the definitions found in it (what the Code panel lists). Read only */
	codeFiles(game: string): Promise<CodeFile[]> {
		return ask<{ files: CodeFile[] }>(address('code', game)).then((answer) => answer.files)
	}

	/** One file of a game's folder read, by its path from it, with the definitions found in it. Rejects with why not (a path out of the folder is refused) */
	readCode(game: string, path: string): Promise<{ path: string; text: string; definitions: CodeDefinition[] }> {
		return ask(`${address('code', game)}&path=${encodeURIComponent(path)}`)
	}

	/** What new code the dev server can write for a game (`scaffoldStub`): the folders the project lists for it, none by default */
	scaffolds(game: string): Promise<{ kinds: ScaffoldKind[]; folders: string[] }> {
		return ask(address('scaffold', game))
	}

	/**
	 * Writes a stub of code from the editor's templates into a folder the project lists (the first, or `folder`): where
	 * it is, from the project's root, and the line to open it at. Rejects with why not (a file of that name is there: it
	 * is never written over)
	 */
	scaffoldStub(game: string, stub: { kind: ScaffoldKind; id: string; name?: string; folder?: string }): Promise<{ file: string; line: number }> {
		return ask(address('scaffold', game), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(stub) })
	}

	/** The scripts the project lets the editor run, each as it stands */
	runScripts(): Promise<RunScript[]> {
		return ask<{ scripts: RunScript[] }>(`${appBase()}__editor/run`).then((answer) => answer.scripts)
	}

	/** Starts a script of that list by its name. Rejects with why not (one not on the list, one running already) */
	startScript(script: string): Promise<RunScript[]> {
		return ask<{ scripts: RunScript[] }>(`${appBase()}__editor/run`, {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ script })
		}).then((answer) => answer.scripts)
	}

	/** Stops a script of that list, and all it started. Over when nothing of it is left */
	stopScript(script: string): Promise<RunScript[]> {
		return ask<{ scripts: RunScript[] }>(`${appBase()}__editor/run?script=${encodeURIComponent(script)}`, { method: 'DELETE' }).then(
			(answer) => answer.scripts
		)
	}

	/** Keeps values from the tuning panel in the game's `tuning.json`, which the game reads as its defaults (`layTuning`) */
	saveTuning(game: string, values: Record<string, number>): Promise<{ file: string; tuning: Record<string, number> }> {
		return ask(address('tuning', game), { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values) })
	}

	/**
	 * What the game's `data.json` says (or its pack's data, `dataPack`): `{}` where there is none, never a missing file
	 */
	loadData(game: string): Promise<GameData> {
		return ask(`${address('data', game)}${this.packParam}`)
	}

	/**
	 * Keeps values of a definition changed in the editor's Data panel in the game's `data.json` (S61), merged into what
	 * it has of it there (a `null` takes a field out), which the game reads over its code (`layData`)
	 */
	saveData(game: string, kind: DataKind, id: string, values: Record<string, unknown>): Promise<{ file: string; values: DataValues }> {
		return ask(`${address('data', game)}&kind=${kind}&id=${encodeURIComponent(id)}${this.packParam}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(values)
		})
	}

	/**
	 * Keeps how the game's computers play a race in its `data.json` (`ai.races[race]`, campaign plan AR4): the whole
	 * profile, in the place of what the file had; an empty one takes it out. The game reads it over its code (`layData`)
	 */
	saveRaceAi(game: string, race: string, profile: Record<string, unknown>): Promise<{ file: string }> {
		return ask(`${address('data', game)}&section=ai&race=${encodeURIComponent(race)}${this.packParam}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(profile)
		})
	}

	/**
	 * Keeps a part of the rules as data in the game's `data.json` (`rules`, campaign plan RC7:
	 * `supply`, `heroes`, `resources`, `upkeep`), whole, in place of what the file had there
	 */
	saveRules(game: string, path: string, value: unknown): Promise<{ file: string }> {
		return ask(`${address('data', game)}&section=rules&path=${encodeURIComponent(path)}${this.packParam}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(value)
		})
	}

	/**
	 * Keeps one entry of a part of the game's `data.json` kept by id, whole (items-and-spells plan, phase 9): a tag named
	 * (`tags`), a calling (`callings`), what is taken of a default set (`defaults`), what is said of a layer of cells'
	 * values by the layer's id (`cellLayers`: its styles of grass, `DataCellLayer`); `null` takes it out
	 */
	saveSection(game: string, section: 'tags' | 'callings' | 'defaults' | 'cellLayers', id: string, value: unknown): Promise<{ file: string }> {
		return ask(`${address('data', game)}&section=${section}&id=${encodeURIComponent(id)}${this.packParam}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(value ?? null)
		})
	}

	/**
	 * Takes a definition out of the game in its `data.json` (`removed`), what the file said of it gone, or puts it back
	 * (campaign plan RC3)
	 */
	removeData(game: string, kind: DataKind, id: string, removed = true): Promise<{ file: string }> {
		return ask(`${address('data', game)}&kind=${kind}&id=${encodeURIComponent(id)}&removed=${removed ? 1 : 0}${this.packParam}`, { method: 'PUT' })
	}

	/**
	 * Writes a scenario into the tests, the tests' scenarios (`<scenarios>/<game>/<name>.scenario.json`: `tests/scenarios`
	 * unless the project says otherwise) (see `ScenarioFile`)
	 */
	saveScenario(game: string, name: string, scenario: ScenarioFile): Promise<{ file: string }> {
		return ask(`${address('scenario', game)}&name=${encodeURIComponent(name)}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(scenario)
		})
	}

	/** The prefabs of a game in the project, by name: copies of what was selected, to put down again */
	listPrefabs(game: string): Promise<{ name: string; clip: unknown }[]> {
		// one whose file does not read comes with what is wrong with it (`error`): left out of the list
		return ask<{ prefabs: ({ name: string; clip: unknown } | { name: string; error: string })[] }>(address('prefabs', game)).then((answer) =>
			answer.prefabs.filter((prefab): prefab is { name: string; clip: unknown } => 'clip' in prefab)
		)
	}

	/** Takes a prefab's file of the project away */
	deletePrefab(game: string, name: string): Promise<{ file: string }> {
		return ask(`${address('prefab', game)}&name=${encodeURIComponent(name)}`, { method: 'DELETE' })
	}

	/** Keeps a prefab as a file of the project */
	savePrefab(game: string, name: string, clip: unknown): Promise<{ file: string }> {
		return ask(`${address('prefab', game)}&name=${encodeURIComponent(name)}`, {
			method: 'PUT',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify(clip)
		})
	}
}
