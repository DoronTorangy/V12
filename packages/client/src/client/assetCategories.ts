/**
 * Categories of asset files: what the editor's Content, Assets and Place panels sort a game's models, pictures and
 * sounds into (`My weapons`, `Fantasy RTS`, `Trees`). None is built in: a game names its own, and every file finds
 * its category the first of these ways that says one:
 *
 * 1. the game's code, `GameView.files.assetCategory`, a function of the file;
 * 2. a category the game declares whose `files` take it: in code (`GameView.files.assetCategories`), or in its folder's
 *    `assets.json` (`categories`, which the editor writes when a file is put in one);
 * 3. the group of `@v12-engine/assets` it is of (`forest`, `rts`…);
 * 4. its folder: `models/my-weapons/axe.glb` is of `my-weapons`, so a folder made for them is a category at once.
 *
 * A file none of these says is of none, and is shown by its kind (Models, Textures…).
 */

/**
 * What a file of a game is, by the folder it is in: as the editor and the dev server say it
 *
 * @beta
 */
export type AssetKind = 'model' | 'animation' | 'sound' | 'music' | 'texture' | 'icon' | 'image' | 'video'

/**
 * A category of asset files, as a game declares it (`GameView.files.assetCategories`, or `categories` in its folder's
 * `assets.json`, where it is keyed by its id)
 *
 * @beta
 */
export interface AssetCategory {
	/** Its id: lower case, numbers, dashes and underscores (`my-weapons`). A folder of this name is of it */
	id: string
	/** What it is called where it is shown: `My weapons`. Its id made into words when left out */
	name?: string
	/** What it holds, said where it is shown */
	description?: string
	/**
	 * The files it holds, by their path in the game's folder or the shared ones (`models/characters/knight.glb`), or
	 * patterns of them: `*` is anything within a folder, `**` across folders (`models/weapons/**`, `sounds/sword_*`)
	 */
	files?: string[]
}

/**
 * A file, as a category is found for it: its path in its folder, its kind, and the `@v12-engine/assets` group it is of
 *
 * @beta
 */
export interface CategorizedFile {
	/** Its path in its folder: `models/rts/barracks.glb` */
	path: string
	/** What sort of file it is (`AssetKind`: model, sound, texture...) */
	kind: AssetKind
	/** The group of `@v12-engine/assets` it is of, by id: `rts` */
	group?: string
	/** What the group is called: `Fantasy RTS` */
	groupName?: string
}

/**
 * The game's own way to say a file's category, by its id: nothing leaves it to the usual ways (see the module)
 *
 * @beta
 */
export type AssetCategoryHook = (file: CategorizedFile) => string | undefined

/**
 * How the categories of a game are known: those it declares, and its function
 *
 * @beta
 */
export interface CategoryOptions {
	/** The categories declared, in code and in `assets.json` */
	categories?: readonly AssetCategory[]
	/** The game's own function, asked first (`GameView.files.assetCategory`) */
	categoryOf?: AssetCategoryHook
}

/**
 * A category's id: what a folder can be called
 *
 * @beta
 */
export const CATEGORY_ID = /^[a-z0-9][a-z0-9_-]*$/

/**
 * An id for a category called this: `My weapons` is `my-weapons`
 *
 * @beta
 */
export const categoryId = (name: string): string =>
	name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9_]+/g, '-')
		.replace(/^[-_]+|[-_]+$/g, '')

/**
 * A category's id made into words: `my-weapons` is `My weapons`
 *
 * @beta
 */
export const categoryWords = (id: string): string => {
	const words = id.replace(/[-_]+/g, ' ').trim()
	return words.charAt(0).toUpperCase() + words.slice(1)
}

const patterns = new Map<string, RegExp>()
/**
 * Whether a path is one of the patterns: `*` anything within a folder, `**` across folders
 *
 * @beta
 */
export function matchesFiles(files: readonly string[], path: string): boolean {
	return files.some((pattern) => {
		let test = patterns.get(pattern)
		if (!test) {
			const source = pattern
				.split('**')
				.map((part) =>
					part
						.split('*')
						.map((text) => text.replace(/[.+?^${}()|[\]\\]/g, '\\$&'))
						.join('[^/]*')
				)
				.join('.*')
			patterns.set(pattern, (test = new RegExp(`^${source}$`)))
		}
		return test.test(path)
	})
}

/** The folders each kind of file is in, the longest first: a track is in `sounds/music/`, not `sounds/` */
const KIND_FOLDERS = ['sounds/music/', 'models/', 'textures/', 'icons/', 'images/', 'sounds/']

/**
 * The category a file's folder says: `models/my-weapons/axe.glb` is of `my-weapons`. A sound is by its name alone
 *
 * @internal
 */
export function folderCategory(path: string): string | undefined {
	const folder = KIND_FOLDERS.find((each) => path.startsWith(each))
	if (!folder || folder === 'sounds/' || folder === 'sounds/music/') return undefined
	const rest = path.slice(folder.length)
	const at = rest.indexOf('/')
	return at > 0 ? rest.slice(0, at) : undefined
}

/**
 * The category of a file, by its id, the first way of the module's that says one; nothing for none
 *
 * @beta
 */
export function assetCategoryOf(file: CategorizedFile, options: CategoryOptions = {}): string | undefined {
	const own = options.categoryOf?.(file)
	if (own) return own
	const declared = options.categories?.find((category) => category.files && matchesFiles(category.files, file.path))
	if (declared) return declared.id
	return file.group ?? folderCategory(file.path)
}

/**
 * What a category is called: as declared, as its group of `@v12-engine/assets` is called, or its id in words
 *
 * @beta
 */
export function categoryName(id: string, categories: readonly AssetCategory[] = [], groupName?: string): string {
	return categories.find((category) => category.id === id)?.name ?? groupName ?? categoryWords(id)
}

/**
 * The categories a folder's `assets.json` declares (`categories`, by id), as a list
 *
 * @internal
 */
export function declaredCategories(record: Record<string, Omit<AssetCategory, 'id'>> | undefined): AssetCategory[] {
	return Object.entries(record ?? {})
		.filter(([id]) => CATEGORY_ID.test(id))
		.map(([id, category]) => ({ ...category, id }))
}

/**
 * Several lists of categories as one: the first to declare an id says what it is, and a later one adds files to it
 *
 * @beta
 */
export function mergeCategories(...lists: (readonly AssetCategory[] | undefined)[]): AssetCategory[] {
	const merged = new Map<string, AssetCategory>()
	for (const category of lists.flatMap((list) => list ?? [])) {
		const had = merged.get(category.id)
		if (!had) merged.set(category.id, { ...category, files: category.files && [...category.files] })
		else if (category.files?.length) had.files = [...new Set([...(had.files ?? []), ...category.files])]
	}
	return [...merged.values()]
}

/**
 * The categories of an `assets.json` with a file put into one (`to`), or out of the one it was listed in (nothing):
 * it is listed by its path in the category it goes to, and taken off the lists of the others. A category not there
 * is made, called `name`
 *
 * @beta
 */
export function withFileIn(
	record: Record<string, Omit<AssetCategory, 'id'>> | undefined,
	path: string,
	to: string | undefined,
	name?: string
): Record<string, Omit<AssetCategory, 'id'>> {
	const next: Record<string, Omit<AssetCategory, 'id'>> = {}
	for (const [id, category] of Object.entries(record ?? {})) {
		const files = (category.files ?? []).filter((file) => file !== path)
		next[id] = { ...category, ...(files.length ? { files } : {}) }
		if (!files.length) delete next[id].files
	}
	if (to) {
		const category = (next[to] ??= name ? { name } : {})
		category.files = [...(category.files ?? []), path]
	}
	return next
}
