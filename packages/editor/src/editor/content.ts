import { object, oneOf, text } from '@v12-engine/engine'
import type { KeptStorage } from '@v12-engine/client'
import { isAnimationFile } from '@v12-engine/client/common'
import { type KeptRecord, keptRecord, listOf, orElse, within } from './kept'
import { prefabPicture } from './prefabPicture'
import type { ModelDef } from '@v12-engine/client'
import type { EditorClient, EditorTool } from './EditorClient'
import type { ProjectAsset } from './project'
import type { Asset } from './assets/index'
import { rankBy } from '@v12-engine/client/kit'

/*
 * What the Content drawer shows (S29, FB3): everything that can be put down, as the game gives it (its palette's groups,
 * the scenery, the prefabs, its kinds, its cinematics) and the project's models (put down as scenery), each with what
 * picks it, what it is drawn as (a model for its picture, or the game's icon), and the words it is found by. The rest
 * of the files are the Assets panel's. Which are favourites, what was used last and how the
 * drawer is laid out are kept for the next time, by game.
 */

/**
 * A thing of the Content drawer
 *
 * @beta
 */
export interface ContentItem {
	/** `type:footman`, `doodad:trees/oak.glb`, `prefab:Gate`, `file:textures/grass.png` */
	id: string
	/** The name the item is listed under */
	name: string
	/** The group it is shown in, and filtered by: a group of the palette, Doodads, Prefabs, Models, Textures, Sounds... */
	group: string
	/** What it is: a unit type, scenery, a prefab, a kind of thing of the game's own, a file */
	kind: 'type' | 'doodad' | 'prefab' | 'thing' | 'file' | 'cinematic'
	/** What it is drawn as: a model, for its picture; a picture of the game's (a unit type's icon) first, where there is one */
	model?: ModelDef
	/** The picture shown for the item (a path or name); the model's picture when left out */
	icon?: string
	/** What a click picks, and a drag puts down where it is dropped. Nothing for a file that is not put down */
	tool?: EditorTool
	/** A file of the project, by its path in the game's folder */
	file?: string
	/** What kind of file it is, and whether it is the game's own (in its folder) or shared by every game */
	fileKind?: ProjectAsset['kind']
	/** Whether the file is the game's own (in its folder) and not shared by every game */
	own?: boolean
	/** A file of `@v12-engine/assets`: its group, and who made it under which licence, for its tooltip */
	from?: { group: string; credit?: string }
	/** More words it is found by: its id, its kind */
	words: string
	/** What opening it does (a double-click, Enter): a cinematic opened in its panel */
	open?: (client: EditorClient) => void
	/** An icon of the editor's set (`editor.icons`), drawn where there is no picture */
	symbol?: string
}

/**
 * What the Content drawer reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type ContentHost = Pick<
	EditorClient,
	| 'assetCategoryName'
	| 'assetCategoryOf'
	| 'assets'
	| 'cinematics'
	| 'kinds'
	| 'ownerFrom'
	| 'pack'
	| 'palette'
	| 'panels'
	| 'prefabFiles'
	| 'registry'
	| 'tool'
	| 'view'
>

/**
 * What a unit type is drawn as, for its picture: its model, and the game's icon of it first, where there is one
 *
 * @beta
 */
export function typePicture(client: ContentHost, type: string): { model?: ModelDef; icon?: string } {
	const icon = client.view.hud?.icons?.units?.[type]
	return { model: client.view.units.looks[type]?.model, icon: icon ? client.assets.iconUrl(icon) : undefined }
}

/**
 * Every unit type, doodad and prefab the editor can put down, as the game gives them, in the groups it shows them in
 *
 * @beta
 */
export function contentOf(client: ContentHost): ContentItem[] {
	const { view } = client
	const items: ContentItem[] = []
	for (const group of client.palette()) {
		for (const def of group.types) {
			items.push({
				id: `type:${def.id}`,
				name: def.name,
				group: group.name,
				kind: 'type',
				...typePicture(client, def.id),
				tool: { kind: 'place', type: def.id, owner: client.ownerFrom(group, def, client.tool.placing.owner) },
				words: `${def.id} ${def.kind}`
			})
		}
	}
	const doodads = new Set([
		...(view.ground?.doodads ?? []),
		...Object.keys(client.pack)
			.filter((path) => path.startsWith('models/') && !isAnimationFile(path))
			.map((path) => path.slice('models/'.length))
	])
	for (const model of [...doodads].sort()) {
		// in its category, where the game or its folder says one: `trees/oak.glb` in Trees
		const category = client.assetCategoryOf({ path: `models/${model}`, kind: 'model' })
		items.push({
			id: `doodad:${model}`,
			name: fileName(model),
			group: category ? client.assetCategoryName(category) : 'Doodads',
			kind: 'doodad',
			model: { src: model, scale: 1 },
			tool: { kind: 'doodad', model },
			words: `${model} scenery doodad${category ? ` ${category}` : ''}`
		})
	}
	for (const name of [...client.prefabFiles.keys()].sort()) {
		const file = client.prefabFiles.get(name)!
		items.push({
			id: `prefab:${name}`,
			name,
			group: 'Prefabs',
			kind: 'prefab',
			icon: prefabPicture(file, client.registry) || undefined,
			tool: { kind: 'prefab', name },
			words: `prefab ${file.tags?.join(' ') ?? ''}`.trim()
		})
	}
	// the kinds of thing of the game's own: each put down as its tool does
	for (const kind of client.kinds.list())
		items.push({
			id: `thing:${kind.id}`,
			name: kind.name,
			group: "The game's own",
			kind: 'thing',
			tool: { kind: 'thing', thing: kind.id },
			words: `${kind.id} ${kind.hint ?? ''}`
		})
	// the game's cinematics (`cinematics/<id>.json`): put down as a region that plays it as a unit of a player first walks
	// in (ED4), and opened in the Cinematic panel
	for (const id of client.cinematics.ids()) {
		const def = client.cinematics.defs().get(id)
		items.push({
			id: `cinematic:${id}`,
			name: def?.name ?? id,
			group: 'Cinematics',
			kind: 'cinematic',
			file: `cinematics/${id}.json`,
			symbol: 'cinematic',
			words: `cinematic cutscene ${id}`,
			tool: { kind: 'region', shape: 'circle', cinematic: id },
			open: (editor) => void editor.panels.reveal('cinematic', `c:${id}`)
		})
	}
	return items
}

/**
 * The name of a file without its folders or its kind: `trees/oak.glb` is `oak`
 *
 * @beta
 */
export const fileName = (path: string): string => path.slice(path.lastIndexOf('/') + 1).replace(/\.[^.]+$/, '')

const FILE_GROUPS: Record<ProjectAsset['kind'], string> = {
	model: 'Models',
	animation: 'Animations',
	texture: 'Textures',
	icon: 'Icons',
	image: 'Pictures',
	sound: 'Sounds',
	music: 'Music',
	video: 'Videos'
}

/** The groups of `@v12-engine/assets` shown first, in this order: what a map is dressed with before what stands on it */
const SHARED_FIRST = ['nature', 'buildings', 'characters', 'ground']

/**
 * What a group of `@v12-engine/assets` is called where it is shown: `Nature`
 *
 * @beta
 */
export const sharedGroupName = (id: string): string => id.charAt(0).toUpperCase() + id.slice(1).replace(/-/g, ' ')

/**
 * The order a group of `@v12-engine/assets` is shown in: those of `SHARED_FIRST` first, the rest after by name
 *
 * @beta
 */
export const sharedGroupOrder = (id: string): number => {
	const at = SHARED_FIRST.indexOf(id)
	return at >= 0 ? at : SHARED_FIRST.length
}

/**
 * The category of a file of the project, by id, as the game says it (`EditorClient.assetCategoryOf`)
 *
 * @beta
 */
export const categoryOfAsset = (client: Pick<EditorClient, 'assetCategoryOf'>, asset: ProjectAsset): string | undefined =>
	client.assetCategoryOf({ path: asset.path, kind: asset.kind, group: asset.group, groupName: asset.groupName })

/**
 * What the category of a file of the project is called, or its kind's words (Models, Sounds…) for a file of none
 *
 * @beta
 */
export function categoryLabel(client: Pick<EditorClient, 'assetCategoryName' | 'assetCategoryOf'>, asset: ProjectAsset): string {
	const category = categoryOfAsset(client, asset)
	return category ? client.assetCategoryName(category, category === asset.group ? asset.groupName : undefined) : FILE_GROUPS[asset.kind]
}

/**
 * The project's models, from the editor's index of every file (`editor.assetIndex`): each put down as a doodad, in its
 * category (`categoryLabel`: the game's, a folder's, a group of `@v12-engine/assets`), or Models for none. The game's
 * own first, then the project's shared ones, then the groups of `@v12-engine/assets` (Nature first). The map's own
 * models are doodads already (`contentOf`), and the files that are not put down (textures, sounds, pictures) are the
 * Assets panel's
 *
 * @beta
 */
export function filesOf(client: ContentHost, assets: readonly Asset[]): ContentItem[] {
	// a clip saved as a thing of its own: not put down, opened in the Animation panel to be applied to a model
	const animations = assets
		.filter((asset) => asset.kind === 'animation')
		.map((asset): ContentItem => {
			const file = asset.path.slice('models/'.length)
			return {
				id: `file:${asset.path}`,
				name: fileName(asset.path).replace(/\.anim\.glb$/i, ''),
				group: FILE_GROUPS.animation,
				kind: 'file',
				file: asset.path,
				fileKind: asset.kind,
				own: asset.place === 'game' || asset.place === 'map',
				symbol: 'animation',
				open: (editor) => void editor.panels.when('animation', { open: true }).then((panel) => panel.api?.open({ apply: file })),
				words: `${asset.path} animation clip file ${asset.tags.join(' ')}`
			}
		})
	const models = assets.filter((asset) => asset.kind === 'model' && asset.path.startsWith('models/') && asset.place !== 'map')
	const own = models.filter((asset) => asset.place === 'game')
	const project = models.filter((asset) => asset.place === 'project')
	const packaged = models
		.filter((asset) => asset.place === 'package')
		.sort((a, b) => sharedGroupOrder(a.group ?? '') - sharedGroupOrder(b.group ?? '') || (a.group ?? '').localeCompare(b.group ?? ''))
	const files = [...own, ...project, ...packaged].map((asset): ContentItem => {
		const model = asset.path.slice('models/'.length)
		return {
			id: `file:${asset.path}`,
			name: fileName(asset.path),
			group: categoryLabel(client, asset),
			kind: 'file',
			file: asset.path,
			fileKind: asset.kind,
			own: asset.place === 'game',
			model: { src: model, scale: 1 },
			tool: { kind: 'doodad', model } as EditorTool,
			...(asset.group && { from: { group: asset.group, ...(asset.credit && { credit: asset.credit }) } }),
			words: `${asset.path} model file${asset.group ? ` ${asset.group} v12 assets` : ''} ${categoryOfAsset(client, asset) ?? ''} ${asset.tags.join(' ')}`
		}
	})
	return [...files, ...animations]
}

/**
 * What the drawer shows of all of it: the words typed (ranked, see `rankWords`), a group, the favourites alone
 *
 * @beta
 */
export interface ContentFilter {
	/** Words that the item's name, group, id or words must match, ranked; nothing filters none */
	words?: string
	/** Only items of this group */
	group?: string
	/** When set, only items whose id is in the set (the favourites) */
	favourites?: ReadonlySet<string>
}

/**
 * The items that pass the filter, best match first when words are typed; items keep their order otherwise
 *
 * @beta
 */
export function filterContent(items: readonly ContentItem[], filter: ContentFilter): ContentItem[] {
	const kept = items.filter((item) => {
		if (filter.group && item.group !== filter.group) return false
		if (filter.favourites && !filter.favourites.has(item.id)) return false
		return true
	})
	// ranked: a name that is the words, then one that starts with them, then one with them at a word's start, then the
	// words somewhere in what the thing says of itself (its group, its id, its tags); those that rank the same as they came
	return rankBy(kept, filter.words ?? '', (item) => ({ label: item.name, all: `${item.name} ${item.group} ${item.words} ${item.id}` }))
}

/**
 * How the drawer is, kept for the next time by game: its favourites, what was used last, its pictures' size, a grid or a list
 *
 * @beta
 */
export interface ContentPrefs {
	/** The ids of the items marked as favourites */
	favourites: string[]
	/** The ids of the items used last, newest first */
	recent: string[]
	/** How big a picture is shown, in pixels */
	size: number
	/** Whether the items are shown as a grid of pictures or as a list */
	view: 'grid' | 'list'
}

/**
 * The bounds of the picture size the drawer can be set to, and its default, in pixels
 *
 * @beta
 */
export const CONTENT_SIZES = { min: 48, max: 160, default: 84 }
const RECENT = 12

/** What the Content panel keeps, by game */
const contentKept = (game: string): KeptRecord<ContentPrefs> =>
	keptRecord(
		`editor-content:${game}`,
		object({
			favourites: orElse(listOf(text), []),
			recent: orElse(listOf(text, RECENT), []),
			size: orElse(within(CONTENT_SIZES.min, CONTENT_SIZES.max), CONTENT_SIZES.default),
			view: orElse(oneOf('grid', 'list'), 'grid')
		}),
		() => ({ favourites: [], recent: [], size: CONTENT_SIZES.default, view: 'grid' }),
		'what the Content panel keeps'
	)

/**
 * Reads what the Content panel kept for a game from the storage; the defaults where nothing was kept
 *
 * @beta
 */
export const readContentPrefs = (game: string, storage: KeptStorage): ContentPrefs => contentKept(game).read(storage)

/**
 * Keeps the Content panel's state for a game in the storage
 *
 * @beta
 */
export const keepContentPrefs = (game: string, prefs: ContentPrefs, storage: KeptStorage): void => contentKept(game).write(prefs, storage)

/**
 * What was used last, with this one first
 *
 * @beta
 */
export const usedNow = (recent: readonly string[], id: string): string[] => [id, ...recent.filter((each) => each !== id)].slice(0, RECENT)

/**
 * Which tile an arrow goes to from the one at `at`, among the tiles as they stand on the screen, in their order (the
 * drawer's groups one after another, each with as many columns as fit): the one before or after along the order, or
 * the nearest in the row above or below. `at` when there is none that way
 *
 * @beta
 */
export function nextTile(tiles: readonly { x: number; y: number; width: number; height: number }[], at: number, key: string): number {
	const from = tiles[at]
	if (!from) return at
	if (key === 'ArrowLeft') return Math.max(at - 1, 0)
	if (key === 'ArrowRight') return Math.min(at + 1, tiles.length - 1)
	if (key !== 'ArrowUp' && key !== 'ArrowDown') return at
	const way = key === 'ArrowDown' ? 1 : -1
	const middle = from.x + from.width / 2
	// the nearest row that way: tiles of one row stand at one height, whatever the row's group
	let row = Infinity
	for (const tile of tiles) {
		const off = (tile.y - from.y) * way
		if (off > from.height / 2 && off < row) row = off
	}
	if (row === Infinity) return at
	let best = at
	let nearest = Infinity
	tiles.forEach((tile, index) => {
		if (Math.abs((tile.y - from.y) * way - row) > from.height / 2) return
		const off = Math.abs(tile.x + tile.width / 2 - middle)
		if (off < nearest) {
			nearest = off
			best = index
		}
	})
	return best
}
