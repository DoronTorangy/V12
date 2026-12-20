import type { GameMap, Registry } from '@v12-engine/engine'
import type { AssetKind } from '@v12-engine/client'
import { isAnimationFile } from '@v12-engine/client/common'
import type { GameView } from '@v12-engine/client'
import type { LooksEntry } from '@v12-engine/client/looks-file'
import type { CinematicDef } from '@v12-engine/client'
import type { Named, PrefabFile } from '#editor/editor/MapEditor'
import type { Project, ProjectAsset } from '#editor/editor/project'

/*
 * One index of every asset the editor knows (master plan FB1): the map's own files, the game's folder, the project's
 * shared folders and `@v12-engine/assets`, each as one `Asset` with its place, kind, size, tags, category and credit;
 * where each is used (`usesOf`: the map, the game's looks, its effects, its cinematics, its prefabs, and what the game
 * says of its own files), which are used by nothing (`orphans`), and the tags written to the game's `assets.json`.
 * The Assets panel and the Content drawer read it, and nothing else lists files.
 */

/** Where an asset comes from *
 * @beta
 */
export type AssetPlace = 'map' | 'game' | 'project' | 'package'

/**
 * A file the editor knows, wherever it is from
 *
 * @beta
 */
export interface Asset {
	/** `<place>:<path>`: stable while the file is where it is */
	id: string
	/** Where the asset lives: the map, the game, the shared project or the engine's assets package */
	place: AssetPlace
	/** Its path in its place: `models/trees/oak.glb` */
	path: string
	/** What the file is: model, texture, sound and so on, by its extension */
	kind: AssetKind
	/** The file's size in bytes */
	size: number
	/** When the file was last changed, in milliseconds since the epoch */
	modified: number
	/** Words it is found by, kept in the game's `assets.json` (the game's own files alone) */
	tags: string[]
	/** A file of `@v12-engine/assets`: its group, what that is called, and who made it under which licence; a credit of the game's own file otherwise, as `assets.json` says */
	group?: string
	/** The name of the group of an assets-package file, as shown to the person */
	groupName?: string
	/** Who made the file and under which licence, for a file of the assets package; a credit of a game's own file otherwise */
	credit?: string
}

/**
 * Where an asset is used: what uses it and where, with what selects it on the map when it is a thing of the map's
 *
 * @beta
 */
export interface AssetUse {
	/** What uses it: `doodad`, `unit type`, `sound emitter`, `music`, `tile`, `prefab`, `cinematic`, `icon`, or the game's own word */
	what: string
	/** Where: the map's name, `looks.json`, a prefab's name, a cinematic's id, a file of the code */
	where: string
	/** The thing of the map, when it is one: a click selects it */
	select?: Named
	/** The type, when it is a unit type's look */
	type?: string
}

/** What the index reads of the editor, so that it can be made with no screen (a test, a script) *
 * @beta
 */
export interface AssetIndexSource {
	/** The game's folder (`GameView.files.assets`): `games/td`; nothing for a game with none */
	folder: string | undefined
	/** The game's map, read afresh on each call */
	map: () => GameMap
	/** The files the map brings (`MapPack`), by path */
	pack: () => Iterable<string>
	/** The game's looks as they are, by unit type: models, sounds, clips */
	looks: () => Readonly<Record<string, LooksEntry | undefined>>
	/** The game's HUD icons by name, when the view has any */
	icons?: () => NonNullable<GameView['hud']>['icons']
	/** The ground's tiles by name, when the view has any */
	tiles?: () => NonNullable<GameView['ground']>['tiles'] | undefined
	/** The game's cinematics by name */
	cinematics?: () => ReadonlyMap<string, CinematicDef>
	/** The game's prefab files by name */
	prefabs?: () => ReadonlyMap<string, PrefabFile>
	/** The game's own: what else uses a file (a wave's icon, a mission's picture) */
	uses?: (asset: Asset) => AssetUse[]
	/** The registry of the engine's assets package, to list its files; none lists no package files */
	registry?: Registry
	/** What lists the files, where the index is not given them: the dev server while developing */
	list?: () => Promise<{ own: ProjectAsset[]; shared: ProjectAsset[] }>
	/** What writes the tags: the dev server while developing */
	writeTags?: (tags: Record<string, string[]>) => Promise<void>
	/** The project the files are listed, tagged and found used in, where there is one: the editor's (`editor.project`) */
	project?: Pick<Project, 'has' | 'listAssets' | 'saveAssetTags' | 'assetUses'>
}

/** The id of an asset of a place at a path *
 * @internal
 */
export const assetId = (place: AssetPlace, path: string): string => `${place}:${path}`

/**
 * The index of every asset the editor knows. `refresh` reads the listing; `usesOf` finds where one is used
 *
 * @beta
 */
export class AssetIndex {
	private assets: Asset[] = []
	private readonly byIdMap = new Map<string, Asset>()
	private readonly listeners = new Set<() => void>()
	/** The tags of the game's own files, by path, as `assets.json` has them */
	private tags: Record<string, string[]> = {}

	constructor(private readonly source: AssetIndexSource) {}

	/** Every asset, the map's first, then the game's, the project's, the package's */
	get all(): readonly Asset[] {
		return this.assets
	}

	/** The asset with that id, or `undefined` when none has it */
	byId(id: string): Asset | undefined {
		return this.byIdMap.get(id)
	}

	/** An asset by its place and path; by path alone, the first place that has it (the map's files first, as the client serves them) */
	find(path: string, place?: AssetPlace): Asset | undefined {
		if (place) return this.byIdMap.get(assetId(place, path))
		for (const each of ['map', 'game', 'project', 'package'] as const) {
			const found = this.byIdMap.get(assetId(each, path))
			if (found) return found
		}
		return undefined
	}

	/** Told when the listing changed */
	watch(listener: () => void): () => void {
		this.listeners.add(listener)
		return () => this.listeners.delete(listener)
	}

	/**
	 * Reads the files again: the map's, and the dev server's listing while developing. Rejects when that could not be
	 * read, after showing the map's files: whoever asked says so (`EditorPanel.run`)
	 */
	async refresh(): Promise<void> {
		const next: Asset[] = []
		let failed: unknown
		for (const path of this.source.pack()) {
			const kind = kindOfPath(path)
			if (kind) next.push({ id: assetId('map', path), place: 'map', path, kind, size: 0, modified: 0, tags: [] })
		}
		const { project } = this.source
		const list = this.source.list ?? (project?.has() ? () => project.listAssets(this.source.folder) : undefined)
		if (list) {
			let failure: unknown
			const { own, shared } = await list().catch((error: unknown) => {
				failure = error
				return { own: [] as ProjectAsset[], shared: [] as ProjectAsset[] }
			})
			if (failure !== undefined) failed = failure
			this.tags = Object.fromEntries(own.flatMap((asset) => (asset.tags?.length ? [[asset.path, asset.tags] as const] : [])))
			for (const asset of own) next.push(this.toAsset('game', asset))
			for (const asset of shared) next.push(this.toAsset(asset.group ? 'package' : 'project', asset))
		}
		this.assets = next
		this.byIdMap.clear()
		for (const asset of next) this.byIdMap.set(asset.id, asset)
		for (const listener of this.listeners) listener()
		// what could be read is shown; that the project's files could not be listed is told to whoever asked
		if (failed !== undefined) throw failed instanceof Error ? failed : new Error(`The project's files could not be listed: ${String(failed)}`)
	}

	private toAsset(place: AssetPlace, asset: ProjectAsset): Asset {
		return {
			id: assetId(place, asset.path),
			place,
			path: asset.path,
			kind: asset.kind,
			size: asset.size,
			modified: asset.modified,
			tags: place === 'game' ? [...(this.tags[asset.path] ?? [])] : [],
			...(asset.group !== undefined && { group: asset.group }),
			...(asset.groupName !== undefined && { groupName: asset.groupName }),
			...(asset.credit !== undefined && { credit: asset.credit })
		}
	}

	/** The tags of a game's own file written, and kept here */
	async setTags(asset: Asset, tags: string[]): Promise<void> {
		if (asset.place !== 'game') throw new Error("Tags are kept with the game's own files: a shared file has none")
		const clean = [...new Set(tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean))]
		if (clean.length) this.tags[asset.path] = clean
		else delete this.tags[asset.path]
		asset.tags = clean
		const write =
			this.source.writeTags ??
			(this.source.project?.has() && this.source.folder
				? (all: Record<string, string[]>) => this.source.project!.saveAssetTags(this.source.folder!, all).then(() => undefined)
				: undefined)
		await write?.(this.tags)
		for (const listener of this.listeners) listener()
	}

	/** Where an asset is used, over the map and the game's files; the code's uses are the dev server's to say (`codeUses`) */
	usesOf(asset: Asset): AssetUse[] {
		const uses: AssetUse[] = []
		const map = this.source.map()
		const { path, kind } = asset
		const inModels = path.startsWith('models/') ? path.slice('models/'.length) : undefined
		const soundName = kind === 'sound' && path.startsWith('sounds/') ? soundNameOf(path.slice('sounds/'.length)) : undefined
		const track = kind === 'music' && path.startsWith('sounds/music/') ? path.slice('sounds/music/'.length).replace(/\.[^.]+$/, '') : undefined
		const texture = kind === 'texture' && path.startsWith('textures/') ? path.slice('textures/'.length) : undefined
		const icon = kind === 'icon' && path.startsWith('icons/') ? path.slice('icons/'.length) : undefined
		const nameOf = (type: string) => (this.source.registry?.units.has(type) ? this.source.registry.unit(type).name : type)
		// the map: scenery, the emitters, the music, its own tiles, its decals
		if (inModels)
			for (const doodad of map.doodads) if (doodad.model === inModels) uses.push({ what: 'doodad', where: map.name, select: { doodad: doodad.id } })
		if (soundName)
			for (const emitter of map.environment?.sounds ?? []) if (emitter.sound === soundName) uses.push({ what: 'sound emitter', where: map.name })
		if (track) for (const each of map.environment?.music ?? []) if (each === track) uses.push({ what: 'music', where: map.name })
		if (texture)
			for (const tile of map.environment?.tiles ?? []) if (tile.texture === texture) uses.push({ what: `tile ${tile.name}`, where: map.name })
		// the decals drawn with it as a picture of their own (`MapDecal.look`), each selected by a click
		if (texture)
			for (const decal of map.environment?.decals ?? [])
				if (decal.look === texture) uses.push({ what: 'decal', where: map.name, select: { decal: decal.id } })
		// the game's looks: a type's model, its levels' models, its sounds, its icon
		const looks = this.source.looks()
		const typesUsing = new Set<string>()
		for (const [type, entry] of Object.entries(looks)) {
			if (!entry) continue
			if (inModels && modelsOf(entry).includes(inModels)) typesUsing.add(type)
			if (soundName && soundsOf(entry).includes(soundName)) typesUsing.add(type)
		}
		for (const type of typesUsing) {
			uses.push({ what: 'unit type', where: `${nameOf(type)} (looks)`, type })
			// each placed one of the type is a use on the map
			for (const object of map.objects)
				if (object.type === type) uses.push({ what: nameOf(type), where: map.name, select: { object: object.id }, type })
		}
		if (icon) {
			const icons = this.source.icons?.()
			for (const [type, each] of Object.entries(icons?.units ?? {}))
				if (each === icon) uses.push({ what: 'icon', where: `${nameOf(type)} (view)`, type })
			for (const [id, each] of Object.entries(icons?.abilities ?? {})) if (each === icon) uses.push({ what: 'icon', where: `${id} (view)` })
			for (const [id, each] of Object.entries(icons?.items ?? {})) if (each === icon) uses.push({ what: 'icon', where: `${id} (view)` })
		}
		if (texture)
			for (const [id, look] of Object.entries(this.source.tiles?.() ?? {}))
				if ((look as { texture?: string } | undefined)?.texture === texture) uses.push({ what: `tile ${id}`, where: 'the game (view)' })
		// the prefabs: their scenery
		if (inModels)
			for (const [name, file] of this.source.prefabs?.() ?? [])
				for (const doodad of file.contents.doodads) if (doodad.model === inModels) uses.push({ what: 'doodad', where: `the prefab ${name}` })
		// the cinematics: anything of theirs that names the path, the sound or the track
		const said = [path, inModels, soundName, track, texture, icon].filter((each): each is string => !!each)
		for (const [id, def] of this.source.cinematics?.() ?? []) {
			const text = JSON.stringify(def)
			if (said.some((word) => text.includes(`"${word}"`))) uses.push({ what: 'cinematic', where: id })
		}
		uses.push(...(this.source.uses?.(asset) ?? []))
		return uses
	}

	/** The files of the code and the maps that name an asset: the dev server's to say, while developing */
	codeUses(asset: Asset): Promise<string[]> {
		const { project } = this.source
		if (!project?.has() || asset.place === 'map') return Promise.resolve([])
		return project.assetUses(asset.place === 'game' ? (this.source.folder ?? '') : '', asset.path).catch(() => [])
	}

	/** The game's own files that nothing of the map or the game's files uses (the code may still: `codeUses`) */
	orphans(): Asset[] {
		return this.assets.filter((asset) => (asset.place === 'game' || asset.place === 'map') && !this.usesOf(asset).length && !isLevelFile(asset.path))
	}
}

/** What kind of file a path is, by where it is: as the dev server files them *
 * @internal
 */
export function kindOfPath(path: string): AssetKind | undefined {
	if (/^models\/.*\.anim\.glb$/i.test(path)) return 'animation'
	if (/^models\/.*\.(glb|gltf)$/i.test(path)) return 'model'
	if (/^sounds\/music\/.*\.mp3$/i.test(path)) return 'music'
	if (/^sounds\/.*\.mp3$/i.test(path)) return 'sound'
	if (/^textures\/.*\.(png|jpe?g|webp)$/i.test(path)) return 'texture'
	if (/^icons\/.*\.(png|jpe?g|webp|svg)$/i.test(path)) return 'icon'
	if (/^images\/.*\.(png|jpe?g|webp)$/i.test(path)) return 'image'
	if (/^videos\/.*\.(mp4|webm)$/i.test(path)) return 'video'
	return undefined
}

/** A model's lighter level or its file of clips, made beside it: not a file of its own */
const isLevelFile = (path: string): boolean => /\.(lod\d+|clips)\.glb$/i.test(path)

/** A sound's name from its file in `sounds/`: `hit_2.mp3` is a take of `hit` */
export const soundNameOf = (file: string): string => file.replace(/\.[^.]+$/, '').replace(/_\d+$/, '')

/** The models a type's look names: its own and its levels' */
function modelsOf(entry: LooksEntry): string[] {
	const out: string[] = []
	const model = entry.model
	if (model?.src) out.push(model.src)
	// the animation files laid on it
	for (const name of [...Object.keys(model?.animationFiles ?? {}), ...Object.values(model?.animations ?? {}), ...Object.values(model?.casts ?? {})])
		if (isAnimationFile(name)) out.push(name)
	for (const level of (entry as { levels?: { src?: string }[] }).levels ?? []) if (level.src) out.push(level.src)
	return out
}

/** The sounds a type's look names, wherever a field called `sound` is in it */
function soundsOf(entry: LooksEntry): string[] {
	const out: string[] = []
	const walk = (value: unknown) => {
		if (!value || typeof value !== 'object') return
		if (Array.isArray(value)) return value.forEach(walk)
		for (const [key, each] of Object.entries(value)) {
			if (key === 'sound' && typeof each === 'string') out.push(each)
			else walk(each)
		}
	}
	walk(entry)
	return out
}
