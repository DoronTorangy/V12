import { clientLog } from '@v12-engine/client/common'
import type { KeptStorage } from '@v12-engine/client'
import { pageStorage } from '@v12-engine/client/common'
import { errorFields } from '@v12-engine/engine'
import { MAP_CREEPS, MAP_NEUTRAL, type MapObject, text } from '@v12-engine/engine'
import { lookSettingWords } from './lookSettings'
import { keptRecord, listOf } from './kept'
import { PRESET_PINGS } from '@v12-engine/client/common'
import { type EditorPanelDef, panelName } from './panels'
import { named as namedOf } from './map/collections'
import { targetKey } from './map/editorData'
import type { EditorClient, EditorTool } from './EditorClient'
import { doEntry, doesSomething, type EditorMenuEntry, entriesOf, keysOf, labelOf } from './menus'
import { listMaps, loadMap } from '@v12-engine/client/common'
import { BRUSH_GROUPS, REGION_SHAPES } from './toolNames'
import { PRESET_FX } from '@v12-engine/client/common'
import type { FxDef } from '@v12-engine/client'
import { fuzzyBy, type SearchKey, wordsOf } from '@v12-engine/client/kit'
import { type Reference, referenceLabel } from './references'

/*
 * Search everything, from anywhere (S49): the field in the editor's bar, and Ctrl+K or ⌘K wherever the focus is. What
 * it searches is a list of sources, each giving its entries as it is asked: the editor's own (what it does, its tools,
 * what can be put down, what is on the map, the files, the panels' settings) and what a game or code adds
 * (`EditorOptions.search`, `client.search.add`). A first character searches one kind alone, as VS Code's do.
 */

/**
 * One thing the search finds: what it says, what kind of thing it is, and what it does when it is picked
 *
 * @beta
 */
export interface SearchEntry {
	/** Its id within its source: what is kept of what was used last */
	id: string
	/** The words of the entry, which the query is matched against and which the list shows */
	label: string
	/** What kind of thing it is, shown beside it */
	kind: string
	/** A word more, shown dimmed: a key, a path, whose */
	detail?: string
	/** More words it is found by, not shown */
	words?: string
	/** Its icon before it, by name in the editor's table of icons (`EditorOptions.icons`) */
	icon?: string
	/** Does what the entry stands for when it is picked, given the editor */
	run(editor: EditorClient): void | Promise<void>
}

/** A panel's icon, for an entry that opens it: a puzzle piece for one that has none */
const iconOf = (panel: { icon?: string } | undefined) => (panel ? (panel.icon ?? 'panel') : undefined)

/** The key that opens and closes the panel an action opens, if it is one */
function panelKey(editor: EditorClient, action: string): string {
	const panel = editor.panels.panelOf(action)
	return panel ? editor.keys.key(editor.panels.actionsOf(panel.id).toggle) : ''
}

/**
 * Somewhere the search looks: its entries, made as the search opens (a promise for what is fetched)
 *
 * @beta
 */
export interface SearchSource {
	/** The source's id, unique among the search's sources: what an entry's `FoundEntry.source` names */
	id: string
	/** What it is, in the list of what a first character searches alone */
	name: string
	/** A first character that searches it alone (`>` what the editor does, `@` what is on the map, `#` files): none, for the search of everything only */
	prefix?: string
	/**
	 * Whether a typo finds its entries (`flsh` finds Flash; the kit's search, after everything found as typed): yes when
	 * left out. Off for entries that are codes or paths, where a near miss is another thing
	 */
	fuzzy?: boolean
	/** The source's entries, made as the search opens; a promise for those that are fetched */
	entries(editor: EditorClient): SearchEntry[] | Promise<SearchEntry[]>
}

/**
 * An entry found, with where it came from
 *
 * @beta
 */
export interface FoundEntry extends SearchEntry {
	/** The id of the `SearchSource` the entry was found in */
	source: string
}

/** How many entries the search shows, and how many of what was used last it keeps */
export const SEARCH_SHOWN = 60
const RECENT_KEPT = 30
/** What was found last, kept in this browser, the last first */
const RECENT = keptRecord('editor-search-recent', listOf(text, RECENT_KEPT), () => [], 'what was found last')

/** The key an entry is kept under, among what was used last */
const keyOf = (entry: FoundEntry) => `${entry.source}:${entry.id}`

/**
 * What was typed, split from a first character that searches one source alone (`>` what the editor does, `w` the
 * waves): the source's id, and the words after it. A sign counts at once; a letter alone or with a space after it, so
 * that "wall" is not the waves' "all"
 *
 * @beta
 */
export function splitPrefix(query: string, prefixes: Record<string, string> = {}): { only?: string; text: string } {
	const text = query.trimStart()
	const first = text[0]
	const counts = !!first && (!/[a-z0-9]/i.test(first) || text.length === 1 || text[1] === ' ')
	if (first && counts && prefixes[first]) return { only: prefixes[first], text: text.slice(1) }
	return { text }
}

/** What an entry is found by: its label as its name, and the rest as words (the kit's search) */
const ENTRY_KEYS: SearchKey<FoundEntry>[] = [
	{ name: 'label', get: (entry) => entry.label },
	{ name: 'about', words: true, get: (entry) => `${entry.kind} ${entry.detail ?? ''} ${entry.words ?? ''}` }
]

/**
 * What a search finds, best first: `query` split in words, each found in the entry's label, kind, detail or words, as
 * typed or nearly (a typo, after everything found as typed: the kit's `fuzzyBy`, unless `fuzzy` says not for an
 * entry); a first character that is a source's prefix searches that one alone. With nothing typed, what was used
 * last; with words, what was used last before the rest, and labels that start with the words before those that only
 * have them. What `first` says comes before the rest found (the actions of the panel the keyboard is in,
 * Ctrl+Shift+P)
 *
 * @beta
 */
export function searchEntries(
	found: readonly FoundEntry[],
	query: string,
	options: {
		prefixes?: Record<string, string>
		recent?: readonly string[]
		first?: (entry: FoundEntry) => boolean
		/** Whether a typo finds an entry: for every one, or by entry (its source's say); yes when left out */
		fuzzy?: boolean | ((entry: FoundEntry) => boolean)
	} = {}
): FoundEntry[] {
	const { recent = [], first: before, fuzzy = true } = options
	const { only, text } = splitPrefix(query, options.prefixes)
	const words = wordsOf(text)
	const rank = new Map(recent.map((key, index) => [key, index]))
	const scored: { entry: FoundEntry; score: number }[] = []
	if (!words.length) {
		for (const entry of found) {
			if (only !== undefined && entry.source !== only) continue
			const used = rank.get(keyOf(entry))
			const ahead = !!before?.(entry)
			// nothing typed: what was used last, then (after a prefix) the rest of that kind; what is first before either
			if (used !== undefined) scored.push({ entry, score: -1000 + used - (ahead ? 1000 : 0) })
			else if (only !== undefined) scored.push({ entry, score: ahead ? -2000 : 0 })
		}
	} else {
		// (every entry, whatever the prefix: the list as it was gathered keeps its index between keystrokes)
		for (const hit of fuzzyBy(found, text, ENTRY_KEYS, { fuzzy: fuzzy !== false })) {
			const entry = hit.item
			if (only !== undefined && entry.source !== only) continue
			if (hit.rank >= 4 && typeof fuzzy === 'function' && !fuzzy(entry)) continue
			let score = hit.rank
			const used = rank.get(keyOf(entry))
			if (used !== undefined) score -= 10 - Math.min(used, 9) / 10
			if (before?.(entry)) score -= 20
			scored.push({ entry, score })
		}
	}
	// (a sort that keeps the sources' order among equals)
	return scored
		.sort((a, b) => a.score - b.score)
		.slice(0, SEARCH_SHOWN)
		.map((each) => each.entry)
}

/**
 * The editor's search: its sources, and what was used last (kept for the next time). The editor's own sources are
 * there from the start; a game adds its own declared (`EditorOptions.search`) or in code (`add`)
 *
 * @beta
 */
export class EditorSearch {
	private readonly list: SearchSource[]
	private recentRead: string[] | undefined

	constructor(
		sources: SearchSource[],
		private readonly changed: () => void = () => {},
		/** Where what was found last is kept: the editor's app's storage, asked as it is first read */
		private readonly storage: () => KeptStorage = () => pageStorage
	) {
		this.list = [...sources]
	}

	/** What was found last, as it was kept: read the first time it is asked for */
	private get recentKeys(): string[] {
		return (this.recentRead ??= RECENT.read(this.storage()))
	}

	private set recentKeys(keys: string[]) {
		this.recentRead = keys
	}

	/** Where it looks, in order */
	sources(): readonly SearchSource[] {
		return this.list
	}

	/** Adds a source: before another by id, or last. One with the id of another takes its place. Gives back what takes it out */
	add(source: SearchSource, options: { before?: string } = {}): () => void {
		this.remove(source.id)
		const at = options.before === undefined ? -1 : this.list.findIndex((each) => each.id === options.before)
		if (at < 0) this.list.push(source)
		else this.list.splice(at, 0, source)
		this.changed()
		return () => {
			if (this.list.includes(source)) this.remove(source.id)
		}
	}

	/** Takes out the source with that id; nothing happens when there is none */
	remove(id: string): void {
		const at = this.list.findIndex((each) => each.id === id)
		if (at < 0) return
		this.list.splice(at, 1)
		this.changed()
	}

	/** The sources searched alone by a first character, by it */
	prefixes(): Record<string, string> {
		const prefixes: Record<string, string> = {}
		for (const source of this.list) if (source.prefix && !(source.prefix in prefixes)) prefixes[source.prefix] = source.id
		return prefixes
	}

	/** What was used last, latest first, as `source:id` */
	recent(): readonly string[] {
		return this.recentKeys
	}

	/** Every entry of every source, now: those of a source that fails are left out */
	async gather(editor: EditorClient, each?: (found: FoundEntry[]) => void): Promise<FoundEntry[]> {
		const lists = this.list.map((source) => {
			const tag = (entries: SearchEntry[]) => entries.map((entry): FoundEntry => ({ ...entry, source: source.id }))
			try {
				const entries = source.entries(editor)
				return Array.isArray(entries) ? tag(entries) : entries.then(tag, (error) => (listingFailed(source.id, error), []))
			} catch (error) {
				// a source of the game's that fails gives nothing: the rest are still searched
				listingFailed(source.id, error)
				return []
			}
		})
		// what is at hand at once, and the rest as it comes
		const now = () => lists.flatMap((list) => (Array.isArray(list) ? list : []))
		each?.(now())
		const all = await Promise.all(lists)
		each?.(all.flat())
		return all.flat()
	}

	/** Searches what `gather` found (see `searchEntries`): what `first` says before the rest; a typo finds, where an entry's source allows (`SearchSource.fuzzy`) */
	find(found: readonly FoundEntry[], query: string, first?: (entry: FoundEntry) => boolean): FoundEntry[] {
		const exact = new Set(this.list.filter((source) => source.fuzzy === false).map((source) => source.id))
		return searchEntries(found, query, {
			prefixes: this.prefixes(),
			recent: this.recentKeys,
			first,
			fuzzy: exact.size ? (entry) => !exact.has(entry.source) : true
		})
	}

	/** Does what an entry does, and keeps it first among what was used last */
	async run(entry: FoundEntry, editor: EditorClient): Promise<void> {
		const key = keyOf(entry)
		this.recentKeys = [key, ...this.recentKeys.filter((each) => each !== key)].slice(0, RECENT_KEPT)
		RECENT.write(this.recentKeys, this.storage())
		await entry.run(editor)
	}
}

/**
 * Where each setting of the panels is, to be found by its words and opened at: the panel, the fold it is in, and what
 * else it is called. Map settings and Look
 *
 * @beta
 */
export const SETTING_PLACES: readonly { panel: string; fold: string; words: string }[] = [
	{ panel: 'map', fold: 'Players', words: 'player players colour color team teams forces vision control resources start computer' },
	{ panel: 'map', fold: 'Map', words: 'author made by for description about loading picture preview explored scenario' },
	{ panel: 'map', fold: 'Random groups and drops', words: 'random chances drops loot items' },
	{ panel: 'map', fold: 'Measures', words: 'measures rulers distances' },
	{ panel: 'map', fold: 'Cameras', words: 'cameras views start view' },
	{ panel: 'map', fold: 'Size', words: 'size resize grow shrink sides width height' },
	{ panel: 'map', fold: 'Bounds of play', words: 'bounds playable area edge' },
	{ panel: 'map', fold: 'Heightmap', words: 'heightmap height map import picture' },
	{ panel: 'map', fold: 'New land', words: 'new land seed hills plateaus generate random terrain' },
	{ panel: 'look', fold: 'Borders of tiles', words: 'borders tiles transitions blend' },
	{ panel: 'look', fold: 'Cliffs', words: 'cliffs cliff rock faces stone walls texture' },
	{ panel: 'look', fold: 'Water', words: 'water shallows deep opacity flow shore sea waves foam river surf waterfalls falls cascade mist spray' },
	{ panel: 'look', fold: 'Light', words: 'light lighting sun sunlight ambient shadows' },
	{ panel: 'look', fold: 'Sky and mist', words: `sky clouds mist fog haze cover drift ground areas places ${lookSettingWords('Sky and mist')}` },
	{ panel: 'look', fold: 'Cloud layer', words: `cloud layer clouds shadows patches overcast ${lookSettingWords('Cloud layer')}` },
	{ panel: 'look', fold: 'Wind', words: `wind breeze gale gusts blow ${lookSettingWords('Wind')}` },
	{ panel: 'look', fold: 'Lights', words: 'lights lamps torches night brightness dusk' },
	{
		panel: 'look',
		fold: 'See through',
		words: `see through x-ray xray occlusion hide hidden behind trees fade transparent cutout ${lookSettingWords('See through')}`
	},
	{ panel: 'look', fold: 'Glow', words: `glow bloom emissive shine halo ${lookSettingWords('Glow')}` },
	{
		panel: 'look',
		fold: 'Quality',
		words: 'quality graphics performance pixels resolution render scale msaa fxaa taa antialias smooth edges presets low medium high quality.json'
	},
	{
		panel: 'look',
		fold: 'Pings',
		words: `pings ping wheel map alert signal mark team ${Object.values(PRESET_PINGS)
			.map((def) => `${def.id} ${def.label}`)
			.join(' ')} cooldown audience pings.json`
	},
	{
		panel: 'look',
		fold: 'Detail',
		words: `detail lod levels of detail distance far lighter triangles cull performance fps forest ${lookSettingWords('Detail')}`
	},
	{
		panel: 'look',
		fold: 'Picture',
		words: `picture post processing tone mapping exposure contrast grade lut colour bloom vignette sharpen ambient occlusion ssao ${lookSettingWords('Picture')}`
	},
	{ panel: 'look', fold: 'Sounds', words: 'sounds ambient audio emitters' },
	{ panel: 'look', fold: 'Music', words: 'music songs tracks playlist' },
	{ panel: 'look', fold: 'Weather', words: `weather rain snow storm ${lookSettingWords('Weather')}` },
	{ panel: 'look', fold: 'Time of day', words: 'time of day hour night dawn dusk' }
]

/**
 * The folds of one of the editor's own panels, as its content for the search (`EditorPanelDef.search`): Map settings'
 * and Look's, from `SETTING_PLACES`, each opening the panel at its fold
 */
export const settingEntriesOf =
	(panel: string): NonNullable<EditorPanelDef['search']> =>
	() =>
		SETTING_PLACES.filter((place) => place.panel === panel).map((place) => ({
			id: `field:${place.panel}:${place.fold}`,
			label: place.fold,
			words: place.words,
			run: (client: EditorClient) => client.showSetting(place.panel, place.fold)
		}))

/**
 * A panel's content as a source of the search (`EditorPanelDef.search`): its entries with the panel's name for their
 * kind and its icon, each opening the panel and telling it the entry's id (`editor.panels.reveal`), then doing what
 * it says itself. Searched alone by the panel's `prefix`
 */
export function panelSearchSource(def: EditorPanelDef): SearchSource {
	const name = panelName(def)
	return {
		id: `panel:${def.id}`,
		name,
		prefix: def.prefix,
		fuzzy: def.searchFuzzy,
		entries: async (editor) =>
			(await def.search!(editor)).map((entry): SearchEntry => ({
				kind: name,
				icon: iconOf(def),
				...entry,
				run: async (client) => {
					await client.panels.reveal(def.id, entry.id)
					await entry.run?.(client)
				}
			}))
	}
}

/**
 * Whether an entry found is a panel's own: its content (`EditorPanelDef.search`), its open and close, and its actions,
 * those that count in it (`when`, as the Cinematic panel's `cinematic`) or named after it (`cinematic.split`). What
 * the command palette puts first, opened from the panel (Ctrl+Shift+P)
 *
 * @beta
 */
export function panelOwns(editor: EditorClient, panel: string): (entry: FoundEntry) => boolean {
	const { open, toggle } = editor.panels.actionsOf(panel)
	return (entry) =>
		entry.source === `panel:${panel}` ||
		(entry.source === 'actions' &&
			(entry.id === open || entry.id === toggle || entry.id.startsWith(`${panel}.`) || editor.keys.def(entry.id)?.when === panel))
}

/**
 * Whether an action counts in one panel alone (`when` is a panel's id, as the Cinematic panel's keys): the keys ask it
 * before the editor's, so its place in the list is first, but what one uses everywhere is listed before it
 */
export function panelScoped(editor: { panels: { list(): readonly { id: string }[] } }): (def: { when?: string }) => boolean {
	return (def) => !!def.when && editor.panels.list().some((panel) => panel.id === def.when)
}

/** Whose what is put down from a group of the palette is: the creeps', nobody's for a resource, or the first player's */
function ownerFor(editor: EditorClient, group: string, kind: string | undefined): number {
	if (kind === 'resource') return MAP_NEUTRAL
	if (group === 'Creeps') return MAP_CREEPS
	return editor.map.players[0]?.id ?? MAP_NEUTRAL
}

/** The editor's own sources, in the order they are searched */
/** An effect, for the search: opens the FX panel at it */
const fxEntry = (id: string, label: string, kind: string, effect: FxDef): SearchEntry => ({
	id,
	label,
	kind,
	detail: effect.about,
	words: ['fx', ...(effect.tags ?? [])].join(' '),
	icon: 'fx',
	run: (editor) => editor.revealEffect(id)
})

export function editorSearchSources(): SearchSource[] {
	const use = (tool: EditorTool) => (editor: EditorClient) => editor.setTool(tool)
	return [
		{
			id: 'actions',
			name: 'What the editor does',
			prefix: '>',
			entries: (editor) => {
				// every action there is to do with a key or a press: the editor's, the game's, a tool's (not what is held: the view's drags)
				// (a panel's open or close is found as its open: "Open Waves", once)
				const toggles = new Set(editor.panels.list().map((panel) => editor.panels.actionsOf(panel.id).toggle))
				// (the cheats of Play here only while it plays)
				const playing = editor.playing()
				const actions = editor.keys
					.list()
					.filter((action) => !action.held && !action.pointer && !toggles.has(action.id) && (playing || action.when !== 'play'))
				// (what counts in one panel alone after what is the editor's everywhere: asked first, listed last; the panel's own first from it)
				const scoped = panelScoped(editor)
				actions.sort((a, b) => Number(scoped(a)) - Number(scoped(b)))
				const own = actions.map((action): SearchEntry => ({
					id: action.id,
					label: action.label,
					kind: 'Action',
					icon: iconOf(editor.panels.panelOf(action.id)),
					// (a panel's open says the key that opens and closes it)
					detail: editor.keys.key(action.id) || panelKey(editor, action.id) || undefined,
					words: [action.words, action.hint].filter(Boolean).join(' ') || undefined,
					run: (client) => void client.keys.press(action.id)
				}))
				// the lines of the menus that are not the editor's actions: the game's, and the editor's own of its menus alone
				// (a panel's toggle too: its line in Window is that panel's "Open …")
				const known = new Set([...actions.map((action) => action.id), ...toggles])
				const lines: SearchEntry[] = []
				const walk = (entries: readonly EditorMenuEntry[], under: string) => {
					for (const entry of entries) {
						if (entry.hidden?.(editor) || entry.disabled?.(editor)) continue
						const label = labelOf(entry, editor)
						if (entry.items) walk(entriesOf(entry, editor), `${under}, ${label}`)
						// a line that does an action there is has been found already, as that action
						else if (doesSomething(entry) && !known.has(entry.id) && !(entry.action && known.has(entry.action)))
							lines.push({
								id: `menu:${under}:${entry.id}`,
								label,
								kind: under,
								detail: keysOf(entry, editor),
								run: (client) => doEntry(entry, client)
							})
					}
				}
				for (const menu of editor.menus.list()) walk(editor.menus.items(menu.id, editor), menu.label)
				return [...own, ...lines]
			}
		},
		{
			id: 'tools',
			name: 'Tools',
			prefix: '>',
			entries: (editor) => [
				{ id: 'select', label: 'Select and move', kind: 'Tool', run: use({ kind: 'select' }) },
				...BRUSH_GROUPS.flatMap((group) =>
					group.brushes.map((brush): SearchEntry => ({
						id: `brush:${brush.brush}`,
						label: brush.label,
						kind: `Tool, ${group.name.toLowerCase()}`,
						detail: brush.hint,
						run: use({ kind: 'brush', brush: brush.brush })
					}))
				),
				...REGION_SHAPES.map((shape): SearchEntry => ({
					id: `region:${shape.shape}`,
					label: `${shape.label} region`,
					kind: 'Tool',
					run: use({ kind: 'region', shape: shape.shape })
				})),
				{ id: 'point', label: 'Point', kind: 'Tool', run: use({ kind: 'point' }) },
				{ id: 'light', label: 'Light', kind: 'Tool', run: use({ kind: 'light' }) },
				{ id: 'effect', label: 'Effect', kind: 'Tool', words: 'fx campfire smoke', run: use({ kind: 'effect' }) },
				{ id: 'path', label: 'Path', kind: 'Tool', run: use({ kind: 'path' }) },
				...editor.gameTools.map((def): SearchEntry => ({
					id: `custom:${def.id}`,
					label: def.name,
					kind: `Tool of ${editor.registry.module?.name ?? 'the game'}`,
					detail: def.hint,
					run: use({ kind: 'custom', id: def.id })
				}))
			]
		},
		{
			id: 'put-down',
			name: 'What can be put down',
			entries: (editor) => [
				...editor.palette().flatMap((group) =>
					group.types.map((def): SearchEntry => ({
						id: `type:${def.id}`,
						label: def.name,
						kind: `Put down, ${group.name.toLowerCase()}`,
						words: def.id,
						run: (client) => client.setTool({ kind: 'place', type: def.id, owner: ownerFor(client, group.name, def.kind) })
					}))
				),
				...[...editor.prefabs.keys()].map((name): SearchEntry => ({
					id: `prefab:${name}`,
					label: name,
					kind: 'Prefab',
					run: use({ kind: 'prefab', name })
				})),
				// the scenery the game and the map's own files have (the project's models are among the files)
				...[
					...new Set([
						...(editor.view.ground?.doodads ?? []),
						...Object.keys(editor.pack)
							.filter((path) => path.startsWith('models/'))
							.map((path) => path.slice('models/'.length))
					])
				].map((model): SearchEntry => ({
					id: `doodad:${model}`,
					label: model.slice(model.lastIndexOf('/') + 1).replace(/\.glb$/i, ''),
					kind: 'Doodad',
					detail: model,
					run: use({ kind: 'doodad', model })
				}))
			]
		},
		{
			id: 'map',
			name: 'What is on the map',
			prefix: '@',
			entries: (editor) => {
				const map = editor.map
				const owner = (id: number) => map.players.find((player) => player.id === id)?.name
				const named = new Set<string>()
				const entries: SearchEntry[] = []
				for (const [name, target] of editor.doc.names.all()) {
					named.add(targetKey(target))
					entries.push({ id: `named:${name}`, label: name, kind: 'On the map', run: (client) => client.selection.showTarget(target) })
				}
				// the rest, of every kind that says what one is called without a name: each by what it is
				for (const collection of editor.doc.collections.all()) {
					if (!collection.title) continue
					// objects and camps are what is on the map; the rest are said by their kind
					const kind = collection.id === 'objects' || collection.id === 'camps' ? 'On the map' : `On the map, ${collection.words.one.toLowerCase()}`
					for (const item of collection.list(map)) {
						const target = namedOf(collection.id, item.id)
						const id = targetKey(target)
						if (named.has(id)) continue
						const object = collection.id === 'objects' ? (item as MapObject) : undefined
						entries.push({
							id,
							label: collection.title(item),
							kind,
							// whose an object is
							...(object && { detail: owner(object.owner) ?? (object.owner === MAP_CREEPS ? 'creeps' : 'nobody’s') }),
							...(collection.searchWords && { words: collection.searchWords(item) }),
							run: (client) => client.selection.showTarget(target)
						})
					}
				}
				return entries
			}
		},
		{
			id: 'files',
			name: 'Files',
			prefix: '#',
			entries: async (editor) => {
				const stored = listMaps(editor.runtime.storage).map((map): SearchEntry => ({
					id: `stored:${map.id}`,
					label: map.name,
					kind: 'Map',
					detail: 'in this browser',
					run: async (client) => {
						const loaded = await loadMap(map.id, editor.runtime.storage)
						if (loaded && (await client.mayDiscard())) client.open(loaded, map.id)
					}
				}))
				if (!editor.project.has()) return stored
				const [maps, assets] = await Promise.all([
					editor.project.listMaps(editor.game).catch(() => []),
					editor.project.listAssets(editor.assets.folder).catch(() => ({ own: [], shared: [] }))
				])
				return [
					...maps.map((file): SearchEntry => ({
						id: `map:${file.name}`,
						label: file.name,
						kind: 'Map',
						detail: `${editor.project.folder(editor.game)}/maps`,
						run: (client) =>
							void client.project
								.loadMap(client.game, file.name)
								.then(async (map) => (await client.mayDiscard()) && client.open(map, undefined, file.name))
					})),
					...stored,
					...[...assets.own, ...assets.shared].map((asset): SearchEntry => ({
						id: `asset:${asset.path}`,
						label: asset.path.slice(asset.path.lastIndexOf('/') + 1),
						kind: asset.kind === 'model' ? 'Model' : `File, ${asset.kind}`,
						detail: asset.path,
						// a model is put down as a doodad; the rest is shown among the assets
						run: (client) =>
							asset.kind === 'model' && asset.path.startsWith('models/')
								? client.setTool({ kind: 'doodad', model: asset.path.slice('models/'.length) })
								: client.openAssets(asset.path)
					}))
				]
			}
		},
		{
			// where a thing is named (FB4): every use of it on the map selected, and the rest said
			id: 'uses',
			name: 'Uses of a thing',
			prefix: '?',
			entries: (editor) => {
				const { map, registry } = editor
				const entry = (ref: Reference, kind: string, words = ''): SearchEntry => ({
					id: `uses:${JSON.stringify(ref)}`,
					label: `Uses of ${referenceLabel(ref, registry)}`,
					kind,
					words,
					icon: 'hierarchy',
					run: (client) => void client.showReferences(ref)
				})
				return [
					...registry.units.all().map((def) => entry({ type: def.id }, 'Unit type', def.id)),
					...[...new Set(map.doodads.map((doodad) => doodad.model))].sort().map((model) => entry({ model }, 'Doodad model', model)),
					...[...editor.prefabFiles.keys()].map((name) => entry({ prefab: name }, 'Prefab')),
					...map.regions.map((region) => entry({ region: region.name }, 'Region')),
					...map.points.map((point) => entry({ point: point.name }, 'Point')),
					...map.paths.map((path) => entry({ path: path.name }, 'Path')),
					...[...editor.doc.names.all().keys()].map((name) => entry({ name }, 'Named on the map'))
				]
			}
		},
		{
			// the effects: the game's and the ready-made ones, each opening the FX panel at it
			id: 'fx',
			name: 'Effects',
			entries: (editor) => [
				...Object.entries(editor.view.fx?.defs ?? {}).map(([name, effect]) => fxEntry(name, name, 'Effect', effect)),
				...Object.entries(PRESET_FX).map(([name, effect]) => fxEntry(`preset:${name}`, name, 'Ready-made effect', effect))
			]
		},
		{
			id: 'settings',
			name: 'Settings',
			entries: (editor) => [
				{
					id: 'pref:inspector',
					label: 'Open the Inspector when something is selected',
					kind: "The editor's settings",
					words: 'settings preferences',
					run: (client) => (client.shell.openDialog('settings'), client.changes.mark('dialog'))
				},
				{
					id: 'pref:drafts',
					label: 'Keep a draft of the map every…',
					kind: "The editor's settings",
					words: 'settings preferences autosave auto save recover crash drafts interval',
					run: (client) => (client.shell.openDialog('settings'), client.changes.mark('dialog'))
				},
				{
					id: 'pref:history',
					label: 'How many steps History keeps',
					kind: "The editor's settings",
					words: 'settings preferences undo',
					run: (client) => (client.shell.openDialog('settings'), client.changes.mark('dialog'))
				},
				...(editor.dock?.layouts.list() ?? []).map((layout): SearchEntry => ({
					id: `layout:${layout.id}`,
					label: `${layout.name} layout`,
					kind: 'Layout',
					words: 'window panels',
					run: (client) => client.dock?.layouts.use(layout.id)
				}))
			]
		}
	]
}

/** A source of the search that failed to list, said where the log is read: the search goes on without it */
function listingFailed(source: string, error: unknown): void {
	clientLog.debug('editor', `the search's source ${source} could not list what it has`, { error: errorFields(error) })
}
