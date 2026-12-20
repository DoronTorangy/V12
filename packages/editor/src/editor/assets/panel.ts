import type { AssetKind } from '@v12-engine/client'
import { rankBy } from '@v12-engine/client/kit'
import type { Asset, AssetPlace } from './index'

/*
 * What the Assets panel works out of the index, with no screen (master plan FB2): the tree of places and folders, the
 * filters and their ranking, the selection as Shift and Ctrl make it, the keys that walk the grid, and the words of a
 * file. The panel draws these; the tests read them.
 */

/**
 * Over these, a model is said to be heavy for a game seen from above with many on the screen
 *
 * @beta
 */
export const BUDGET = { triangles: 15000, bones: 80, bytes: 3 * 1024 * 1024 }

/**
 * What is known of a model once its file was read: what the Large filter and the details go by
 *
 * @beta
 */
export interface ModelFacts {
	/** The number of triangles of the model */
	triangles: number
	/** The number of bones in the model's skeleton */
	bones: number
}

/**
 * Said of a file taken in within this many days
 *
 * @beta
 */
export const RECENT_DAYS = 7

/**
 * The label shown for each place of an asset in the panel
 *
 * @internal
 */
export const PLACE_LABELS: Record<AssetPlace, string> = { map: "The map's", game: "The game's", project: 'Shared', package: '@v12-engine/assets' }

/**
 * The kinds the panel can filter by, with the label of each, `all` first
 *
 * @beta
 */
export const KINDS: { kind: AssetKind | 'all'; label: string }[] = [
	{ kind: 'all', label: 'All' },
	{ kind: 'model', label: 'Models' },
	{ kind: 'animation', label: 'Animations' },
	{ kind: 'texture', label: 'Textures' },
	{ kind: 'icon', label: 'Icons' },
	{ kind: 'image', label: 'Pictures' },
	{ kind: 'sound', label: 'Sounds' },
	{ kind: 'music', label: 'Music' },
	{ kind: 'video', label: 'Videos' }
]

/**
 * The choice of the category filter for the files of none
 *
 * @internal
 */
export const NO_CATEGORY = '-'

/**
 * What the panel shows of everything: each left out widens it
 *
 * @beta
 */
export interface AssetFilters {
	/** Words the asset's path, tags or group must contain, as typed in the search box */
	words?: string
	/** Only assets of this kind; `all` or nothing means every kind */
	kind?: AssetKind | 'all'
	/** Only assets of this place; `all` or nothing means every place */
	place?: AssetPlace | 'all'
	/** A folder of the place, as the tree has it: `models/trees`, or a group of the package's */
	folder?: string
	/** A category by id, `NO_CATEGORY` for the files of none */
	category?: string
	/** Only the game's own files nothing uses */
	unused?: boolean
	/** Only models over the budgets, or files over the size budget */
	large?: boolean
	/** Only the files with tags */
	tagged?: boolean
	/** Only the files taken in within `RECENT_DAYS` */
	recent?: boolean
	/** Only these, by id */
	favourites?: ReadonlySet<string>
}

/**
 * What the filters ask of the editor
 *
 * @internal
 */
export interface AssetFilterContext {
	/** The category an asset falls in (a folder or group), or `undefined` for none */
	categoryOf: (asset: Asset) => string | undefined
	/** The label shown for the category an asset falls in */
	categoryLabel: (asset: Asset) => string
	/** Whether nothing uses it (the game's own and the map's files alone) */
	unused: (asset: Asset) => boolean
	/** What is known of a model asset (triangles, bones), or `undefined` when it has not been read */
	facts?: (asset: Asset) => ModelFacts | undefined
	/** The time to count recent files from, in milliseconds since the epoch; the current time when left out */
	now?: number
}

/**
 * The size in bytes as text: `B`, `kB` or `MB`
 *
 * @beta
 */
export const sizeOf = (bytes: number): string =>
	bytes < 1024 ? `${bytes} B` : bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} kB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
/**
 * The file name of a path: what follows its last `/`
 *
 * @beta
 */
export const nameOf = (path: string): string => path.slice(path.lastIndexOf('/') + 1)
/**
 * What a model's `ModelDef.src` is: its path in `models/`
 *
 * @internal
 */
export const srcOf = (path: string): string => path.slice('models/'.length)
/**
 * The folder a file is in, in its place: `models/trees` of `models/trees/oak.glb`; nothing at the top
 *
 * @beta
 */
export const folderOf = (path: string): string => (path.includes('/') ? path.slice(0, path.lastIndexOf('/')) : '')

/**
 * Whether a file is heavy: over the size budget, or a model over the triangles or bones budget once its facts are known
 *
 * @internal
 */
export function isLarge(asset: Asset, facts?: ModelFacts): boolean {
	if (asset.size > BUDGET.bytes) return true
	return !!facts && (facts.triangles > BUDGET.triangles || facts.bones > BUDGET.bones)
}

/**
 * Whether a file came in within `RECENT_DAYS`
 *
 * @internal
 */
export const isRecent = (asset: Asset, now = Date.now()): boolean => asset.modified > 0 && now - asset.modified < RECENT_DAYS * 24 * 3600 * 1000

/**
 * Where a file is in the tree: its place and its folder, a package file's group
 *
 * @beta
 */
export const treeFolderOf = (asset: Asset): string => (asset.place === 'package' ? (asset.group ?? '') : folderOf(asset.path))

/**
 * The words a file is found by: its path, its kind, its tags, its category, whose it is
 *
 * @beta
 */
export const wordsOfAsset = (asset: Asset, categoryLabel: string): string =>
	`${asset.path} ${asset.kind} ${asset.tags.join(' ')} ${categoryLabel} ${asset.groupName ?? asset.group ?? ''} ${PLACE_LABELS[asset.place]}`

/**
 * The files the filters keep, ranked by the words typed (what starts with them first), else in the index's order
 *
 * @internal
 */
export function filterAssets(assets: readonly Asset[], filters: AssetFilters, context: AssetFilterContext): Asset[] {
	const now = context.now ?? Date.now()
	const kept = assets.filter((asset) => {
		if (filters.kind && filters.kind !== 'all' && asset.kind !== filters.kind) return false
		if (filters.place && filters.place !== 'all' && asset.place !== filters.place) return false
		if (filters.folder !== undefined && filters.folder !== '') {
			const folder = treeFolderOf(asset)
			if (folder !== filters.folder && !folder.startsWith(`${filters.folder}/`)) return false
		}
		if (filters.category && (context.categoryOf(asset) ?? NO_CATEGORY) !== filters.category) return false
		if (filters.unused && !context.unused(asset)) return false
		if (filters.large && !isLarge(asset, context.facts?.(asset))) return false
		if (filters.tagged && !asset.tags.length) return false
		if (filters.recent && !isRecent(asset, now)) return false
		if (filters.favourites && !filters.favourites.has(asset.id)) return false
		return true
	})
	if (!filters.words?.trim()) return kept
	// the best first (the kit's search): the name, then its words (path, tags, category), a typo's nearest last
	return rankBy(kept, filters.words, (asset) => ({ label: nameOf(asset.path), all: wordsOfAsset(asset, context.categoryLabel(asset)) }))
}

/**
 * A node of the tree at the left: a place, or a folder of it, with how many files are under it
 *
 * @beta
 */
export interface AssetTreeNode {
	/** `<place>` or `<place>/<folder>` */
	id: string
	/** The text shown for the tree node */
	label: string
	/** The place of the assets the node holds */
	place: AssetPlace
	/** The folder, for a folder's node (`models/trees`; a package file's group); nothing for the place's */
	folder?: string
	/** How many assets are under the node, in its subfolders too */
	count: number
	/** The nodes of the subfolders, when it has any */
	children?: AssetTreeNode[]
}

/**
 * The tree of where the files are: each place that has files, with its folders under it, folder under folder, the
 * package's groups under its own node, each with how many files it holds
 *
 * @internal
 */
export function assetTree(assets: readonly Asset[], options: { groupName?: (asset: Asset) => string } = {}): AssetTreeNode[] {
	const places: AssetPlace[] = ['map', 'game', 'project', 'package']
	const out: AssetTreeNode[] = []
	for (const place of places) {
		const mine = assets.filter((asset) => asset.place === place)
		if (!mine.length) continue
		const root: AssetTreeNode = { id: place, label: PLACE_LABELS[place], place, count: mine.length, children: [] }
		const byFolder = new Map<string, AssetTreeNode>()
		const nodeOf = (folder: string, label: string): AssetTreeNode => {
			let node = byFolder.get(folder)
			if (node) return node
			node = { id: `${place}/${folder}`, label, place, folder, count: 0 }
			byFolder.set(folder, node)
			const over = place === 'package' ? '' : folderOf(folder)
			const parent = over ? nodeOf(over, nameOf(over)) : root
			;(parent.children ??= []).push(node)
			return node
		}
		for (const asset of mine) {
			const folder = treeFolderOf(asset)
			if (!folder) continue
			const label = place === 'package' ? (options.groupName?.(asset) ?? asset.groupName ?? folder) : nameOf(folder)
			// counted into every folder over it
			for (let each = folder; each; each = place === 'package' ? '' : folderOf(each)) nodeOf(each, each === folder ? label : nameOf(each)).count++
		}
		const sort = (nodes: AssetTreeNode[] | undefined) => {
			if (!nodes) return
			nodes.sort((a, b) => a.label.localeCompare(b.label))
			for (const node of nodes) sort(node.children)
		}
		sort(root.children)
		if (!root.children!.length) delete root.children
		out.push(root)
	}
	return out
}

/**
 * What the keys held with a click say
 *
 * @internal
 */
export interface SelectMods {
	/** Whether Shift is held; the selection extends over a range */
	shift?: boolean
	/** Whether Ctrl (or Cmd) is held; the selection adds or removes one asset */
	ctrl?: boolean
}

/**
 * The selection after a click on one, as lists select: a plain click picks it alone, Ctrl (or ⌘) adds it or takes it
 * out, Shift picks everything between the anchor (the last plain click) and it. The anchor moves with a plain or a Ctrl
 * click
 *
 * @internal
 */
export function selectWith(
	ordered: readonly string[],
	selected: ReadonlySet<string>,
	anchor: string | undefined,
	id: string,
	mods: SelectMods = {}
): { selected: Set<string>; anchor: string } {
	if (mods.shift && anchor !== undefined && ordered.includes(anchor)) {
		const from = ordered.indexOf(anchor)
		const to = ordered.indexOf(id)
		if (to < 0) return { selected: new Set(selected), anchor }
		const [a, b] = from < to ? [from, to] : [to, from]
		const next = mods.ctrl ? new Set(selected) : new Set<string>()
		for (let i = a; i <= b; i++) next.add(ordered[i])
		return { selected: next, anchor }
	}
	if (mods.ctrl) {
		const next = new Set(selected)
		if (next.has(id)) next.delete(id)
		else next.add(id)
		return { selected: next, anchor: id }
	}
	return { selected: new Set([id]), anchor: id }
}

/**
 * Where a key takes the pick in a grid of `columns` across (1 for a list): the arrows a step, Home and End to the
 * ends, PageUp and PageDown a screen of `rows`. Nothing for a key that is none of these; the same place at an edge
 *
 * @internal
 */
export function nextInGrid(ordered: readonly string[], current: string | undefined, key: string, columns: number, rows = 5): string | undefined {
	if (!ordered.length) return undefined
	const at = current === undefined ? -1 : ordered.indexOf(current)
	const last = ordered.length - 1
	const step = (by: number): string => {
		if (at < 0) return by > 0 ? ordered[0] : ordered[last]
		return ordered[Math.min(Math.max(at + by, 0), last)]
	}
	switch (key) {
		case 'ArrowRight':
			return step(1)
		case 'ArrowLeft':
			return step(-1)
		case 'ArrowDown':
			return step(Math.max(columns, 1))
		case 'ArrowUp':
			return step(-Math.max(columns, 1))
		case 'PageDown':
			return step(Math.max(columns, 1) * rows)
		case 'PageUp':
			return step(-Math.max(columns, 1) * rows)
		case 'Home':
			return ordered[0]
		case 'End':
			return ordered[last]
		default:
			return undefined
	}
}

/**
 * The tags typed: words apart by commas (or spaces), cleaned, each once
 *
 * @internal
 */
export const tagsFrom = (text: string): string[] => [
	...new Set(
		text
			.split(/[,\s]+/)
			.map((tag) => tag.trim().toLowerCase())
			.filter(Boolean)
	)
]

/**
 * Where a file taken in goes in a category: a model or a picture into the category's folder, which makes it of it
 *
 * @internal
 */
export const inCategory = (path: string, category: string): string => {
	const kind = /^(models|textures|icons|images)\//.exec(path)
	return kind ? `${kind[1]}/${category}/${path.slice(kind[0].length)}` : path
}

/**
 * What dragged files say of themselves to a field that takes one: the asset's path, as plain text under this type
 *
 * @beta
 */
export const ASSET_DRAG_TYPE = 'application/x-editor-asset'
