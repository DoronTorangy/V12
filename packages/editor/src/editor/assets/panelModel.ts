import { createEffect, createMemo, createSignal, on, onCleanup, onMount } from 'solid-js'
import type { AssetKind } from '@v12-engine/client'
import { categoryId } from '@v12-engine/client/common'
import { isPackPath } from '@v12-engine/client/common'
import type { ModelInfo } from '@v12-engine/client/lite-views'
import { modelFiles, stoodSaid } from '#editor/gltfFiles'
import { categoryLabel, categoryOfAsset, type ContentPrefs, keepContentPrefs, readContentPrefs, usedNow } from '../content'
import type { EditorClient } from '../EditorClient'
import type { EditorPanelApis, EditorPanelProps } from '../panels'
import { assetPathFor, type Project } from '../project'
import { type Asset, type AssetUse, kindOfPath } from './index'
import { type AssetFilters, assetTree, filterAssets, inCategory, nameOf, selectWith, sizeOf, srcOf } from './panel'

/*
 * What the Assets panel shows and does (design review D18), with no screen: the files of the index and what narrows
 * them (the tree's place and folder, the kinds, the flags, a category, the favourites), what is picked (Shift and Ctrl
 * pick several) and its details, and what there is to do with them: tags, categories, a rename, a delete asked twice,
 * lighter levels, models and pictures made smaller (Compress), files taken in. Signals and methods, made in the panel's owner; the panel draws it, with what is the
 * page's (a sound played, a picture opened, the cards drawn a page at a time)
 */

/**
 * Whether a file is a picture: a texture, an icon, an image
 *
 * @internal
 */
export const isPictureAsset = (asset: Asset): boolean => asset.kind === 'texture' || asset.kind === 'icon' || asset.kind === 'image'
/**
 * Whether a file is heard: a sound, music
 *
 * @internal
 */
export const isSoundAsset = (asset: Asset): boolean => asset.kind === 'sound' || asset.kind === 'music'
/**
 * A file whose name and place are the editor's to change: the map's own, or the game's folder's while developing
 *
 * @internal
 */
export const isOwnAsset = (asset: Asset, project: Pick<Project, 'has'>): boolean => asset.place === 'map' || (asset.place === 'game' && project.has())
/**
 * Whether a file can be made smaller where it is (Compress): a model or a picture of the game's folder, while
 * developing; not a sound, not an SVG, not a file the map brings or a shared one
 *
 * @internal
 */
export const isCompressible = (asset: Asset, project: Pick<Project, 'has'>): boolean =>
	asset.place === 'game' && project.has() && (asset.kind === 'model' || (isPictureAsset(asset) && !asset.path.toLowerCase().endsWith('.svg')))
/**
 * The files the Assets panel takes in, as a file dialog's `accept` says them: models (GLB, glTF with what it names),
 * pictures, sounds and videos
 *
 * @internal
 */
export const ASSET_FILE_TYPES = '.glb,.gltf,.bin,.mp3,.png,.jpg,.jpeg,.webp,.svg,.mp4,.webm'
/**
 * The Content drawer's id of a file, for the favourites and what was used last
 *
 * @internal
 */
export const assetContentId = (asset: Asset): string => `file:${asset.path}`
/**
 * What the Assets panel’s model reaches of the editor: these, and nothing else of it
 *
 * @beta
 */
export type AssetsModelHost = Pick<
	EditorClient,
	| 'project'
	| 'toast'
	| 'runtime'
	| 'assetCategories'
	| 'assetCategoryName'
	| 'assetCategoryOf'
	| 'assetIndex'
	| 'assets'
	| 'changes'
	| 'game'
	| 'groundFromTexture'
	| 'inspectModel'
	| 'mapFiles'
	| 'pack'
	| 'putInCategory'
	| 'screen'
	| 'setTool'
	| 'shellState'
>

/**
 * The address a file is served at: the map's own, the game's, or a shared one
 *
 * @internal
 */
export const assetUrl = (client: Pick<EditorClient, 'assets'>, asset: Asset): string =>
	asset.place === 'map' ? (client.assets.packUrl(asset.path) ?? '') : client.assets.fileUrl(asset.path, asset.place === 'game')

/**
 * How the Assets panel's view shows a file the model asks it to (a reveal, a file taken in): drawn as far as its place
 * among those shown, and scrolled to
 *
 * @beta
 */
export interface AssetsView {
	/** Scrolls the list so the row at that index is shown, and makes it the one the keys move from */
	upTo(index: number): void
	/** Scrolls the list to that asset */
	scrollTo(asset: Asset): void
}

/**
 * The Assets panel's model: made in the panel's owner, with the editor and the panel's handle
 *
 * @beta
 */
export function createAssetsModel(client: AssetsModelHost, panel: EditorPanelProps['panel']) {
	const index = client.assetIndex
	const game = client.game
	/** The game's folder, where files can be written into it: only while developing */
	const folder = client.project.has() ? client.assets.folder : undefined
	const followed = () => client.changes.of('assets', 'map')

	const [assets, setAssets] = createSignal<readonly Asset[]>(index.all)
	/** The files read again; that they could not be is the panel's failure, over it with Reload */
	const refresh = () => panel.run('listing the project’s files', index.refresh())
	onMount(() => {
		onCleanup(index.watch(() => setAssets([...index.all])))
		void refresh()
	})
	// the map's files change with the map: read again as they do
	const packKeys = createMemo(() => (followed(), Object.keys(client.pack).join('\n')))
	createEffect(on(packKeys, () => void refresh(), { defer: true }))

	const filter = panel.filter({ placeholder: 'Find: a name, a tag, a folder' })
	const kind = panel.state<AssetKind | 'all'>('kind', 'all')
	const node = panel.state<string>('node', '')
	const open = panel.state<string[]>('open', ['game'])
	const view = panel.state<'grid' | 'list'>('view', 'grid')
	const size = panel.state<number>('size', 84)
	const [flags, setFlags] = createSignal<Pick<AssetFilters, 'unused' | 'large' | 'tagged' | 'recent'> & { favourites?: boolean }>({})
	const [category, setCategory] = createSignal('')
	const [prefs, setPrefsNow] = createSignal<ContentPrefs>(readContentPrefs(game, client.runtime.storage))
	const setPrefs = (change: Partial<ContentPrefs>) => {
		const next = { ...prefs(), ...change }
		setPrefsNow(next)
		keepContentPrefs(game, next, client.runtime.storage)
	}
	const favourites = createMemo(() => new Set(prefs().favourites))
	/** What was read of each model's file, by the asset's id: its facts, or why it did not load */
	const [facts, setFacts] = createSignal(new Map<string, ModelInfo | string>())
	const [selected, setSelected] = createSignal<ReadonlySet<string>>(new Set())
	const [anchor, setAnchor] = createSignal<string>()
	const [uses, setUses] = createSignal<{ uses: AssetUse[]; code?: string[] }>()
	/** Delete was pressed once: what uses the file is shown, the next press deletes */
	const [confirming, setConfirming] = createSignal(false)
	const [message, setMessage] = createSignal('')
	const [renaming, setRenaming] = createSignal('')
	const [tagsText, setTagsText] = createSignal('')
	const [newCategory, setNewCategory] = createSignal('')
	const [settingUp, setSettingUp] = createSignal<string>()
	const [splitting, setSplitting] = createSignal<string>()
	const [into, setInto] = createSignal<'map' | 'game'>(folder ? 'game' : 'map')
	const [intoCategory, setIntoCategory] = createSignal('')
	const [pictures, setPictures] = createSignal<'texture' | 'icon' | 'image'>('texture')
	const [asMusic, setAsMusic] = createSignal(false)
	/** How the view shows a file it was asked to: drawn as far as it (its place among those shown), and scrolled to */
	let shows: AssetsView = { upTo: () => {}, scrollTo: () => {} }

	// ---- the tree

	const tree = createMemo(() => assetTree(assets(), { groupName: (asset) => client.assetCategoryName(asset.group!, asset.groupName) }))
	/** What the tree's pick narrows the files to: a place, and a folder of it */
	const where = createMemo((): Pick<AssetFilters, 'place' | 'folder'> => {
		const id = node()
		if (!id || id === 'all') return { place: 'all' }
		const slash = id.indexOf('/')
		const place = (slash < 0 ? id : id.slice(0, slash)) as AssetFilters['place']
		return { place, folder: slash < 0 ? undefined : id.slice(slash + 1) }
	})

	// ---- what is shown

	/** The categories there are, by id, with what each is called: the game's declared ones, and those its files are in */
	const categories = createMemo(() => {
		followed()
		const named = new Map<string, string>()
		for (const declared of client.assetCategories()) named.set(declared.id, client.assetCategoryName(declared.id))
		for (const asset of assets()) {
			const id = categoryOfAsset(client, asset)
			if (id && !named.has(id)) named.set(id, categoryLabel(client, asset))
		}
		return [...named].map(([value, label]) => ({ value, label })).sort((a, b) => a.label.localeCompare(b.label))
	})
	/** The game's own files nothing of the map or the game's files uses, by id: as the map and the files are now */
	const orphans = createMemo(() => (followed(), assets(), new Set(index.orphans().map((asset) => asset.id))))
	const shown = createMemo(() =>
		filterAssets(
			assets(),
			{
				words: filter(),
				kind: kind(),
				...where(),
				category: category() || undefined,
				unused: flags().unused,
				large: flags().large,
				tagged: flags().tagged,
				recent: flags().recent
			},
			{
				categoryOf: (asset) => categoryOfAsset(client, asset),
				categoryLabel: (asset) => categoryLabel(client, asset),
				unused: (asset) => orphans().has(asset.id),
				facts: (asset) => {
					const known = facts().get(asset.id)
					return typeof known === 'object' ? known : undefined
				}
			}
			// the favourites by the Content drawer's id of a file (`file:<path>`), whatever its place
		).filter((asset) => !flags().favourites || favourites().has(assetContentId(asset)))
	)
	const ids = createMemo(() => shown().map((asset) => asset.id))
	// what was picked and is gone (deleted, filtered away) is picked no more
	createEffect(
		on(assets, (now) => {
			const there = new Set(now.map((asset) => asset.id))
			if ([...selected()].some((id) => !there.has(id))) setSelected(new Set([...selected()].filter((id) => there.has(id))))
		})
	)

	const byId = (id: string) => index.byId(id)
	/** The one file picked, for the details; nothing while none or several are */
	const picked = createMemo(() => {
		const all = selected()
		return all.size === 1 ? byId([...all][0]) : undefined
	})
	const pickedMany = createMemo(() => [...selected()].map(byId).filter((asset): asset is Asset => !!asset))
	const isPicked = (asset: Asset) => selected().has(asset.id)

	const readFacts = (asset: Asset) => {
		if (asset.kind !== 'model' || facts().has(asset.id)) return
		client.screen.modelInfo(srcOf(asset.path)).then(
			(info) => setFacts((map) => new Map(map).set(asset.id, info)),
			(error: Error) => setFacts((map) => new Map(map).set(asset.id, `It did not load: ${error.message}`))
		)
	}
	/** Shows one file's details: its uses now, the code's as the dev server answers */
	const detail = (asset: Asset) => {
		setRenaming(asset.path)
		setTagsText(asset.tags.join(', '))
		setConfirming(false)
		setUses({ uses: index.usesOf(asset) })
		void index.codeUses(asset).then((code) => picked()?.id === asset.id && setUses((was) => ({ uses: was?.uses ?? [], code })))
		readFacts(asset)
		// in the Inspector, part by part, with what it costs
		if (asset.kind === 'model') client.inspectModel({ model: { src: srcOf(asset.path), scale: 1 }, title: nameOf(asset.path), as: 'file' })
	}
	const pick = (asset: Asset, mods: { shift?: boolean; ctrl?: boolean } = {}) => {
		const next = selectWith(ids(), selected(), anchor(), asset.id, mods)
		setSelected(next.selected)
		setAnchor(next.anchor)
		if (next.selected.size === 1) detail(byId([...next.selected][0])!)
		else setConfirming(false)
		setPrefs({ recent: usedNow(prefs().recent, assetContentId(asset)) })
	}
	const toggleFavourite = (asset: Asset) => {
		const now = new Set(prefs().favourites)
		const id = assetContentId(asset)
		if (now.has(id)) now.delete(id)
		else now.add(id)
		setPrefs({ favourites: [...now] })
	}
	const scrollTo = (asset: Asset) => shows.scrollTo(asset)

	/** Opened at a file: it is picked and in view, whatever the filters were */
	const reveal = (path: string) => {
		const asset = index.find(path)
		if (!asset) return
		filter.clear()
		kind.set('all')
		node.set('')
		setCategory('')
		setFlags({})
		shows.upTo(ids().indexOf(asset.id))
		pick(asset)
		scrollTo(asset)
	}
	onMount(() => {
		onCleanup(panel.onReveal(reveal))
		const focus = client.shellState.assetsFocus
		client.shellState.assetsFocus = undefined
		if (focus) void refresh().then(() => reveal(focus))
	})

	// ---- what there is to do

	const changed = async (manifest?: Record<string, unknown>) => {
		if (manifest) client.assets.setManifest(manifest)
		await refresh()
		client.changes.mark('assets')
	}
	const failed = (error: unknown) => setMessage(error instanceof Error ? error.message : String(error))

	const putDown = (asset: Asset) => client.setTool({ kind: 'doodad', model: srcOf(asset.path) })
	const paintWith = (asset: Asset) =>
		void client.groundFromTexture(asset.path.slice('textures/'.length)).then((made) => {
			if (!made.ok) return setMessage(made.why)
			setMessage(`${made.value.name}: a ground of the map's, picked to paint with`)
		})

	const saveTags = async (asset: Asset, tags: string[]) => {
		try {
			await index.setTags(asset, tags)
			setTagsText(asset.tags.join(', '))
			setMessage(tags.length ? `${nameOf(asset.path)} is found by ${tags.join(', ')}` : `${nameOf(asset.path)} has no tags`)
		} catch (error) {
			failed(error)
		}
	}
	/** Adds words to the tags of every game's file picked */
	const tagAll = async (words: string[]) => {
		const own = pickedMany().filter((asset) => asset.place === 'game')
		for (const asset of own) await index.setTags(asset, [...asset.tags, ...words]).catch(failed)
		setMessage(`${own.length} file${own.length === 1 ? '' : 's'} tagged ${words.join(', ')}`)
		setTagsText('')
	}

	/** Puts a file in a category (by id; made, called `name`, where there is none) or out of one */
	const categorize = async (asset: Asset | undefined, to: string | undefined, name?: string) => {
		try {
			await client.putInCategory(asset?.path, to, name)
			await changed()
			setMessage(
				asset
					? to
						? `${asset.path} is of ${client.assetCategoryName(to)} now`
						: `${asset.path} is of no category the game names: of its folder's, or its group's`
					: `${name ?? to}: a category of the game's`
			)
		} catch (error) {
			failed(error)
		}
	}
	const categorizeAll = async (to: string | undefined) => {
		for (const asset of pickedMany().filter((each) => each.place === 'game')) await client.putInCategory(asset.path, to).catch(failed)
		await changed()
	}
	/** Makes the category typed, with the file picked in it */
	const makeCategory = () => {
		const name = newCategory().trim()
		const id = categoryId(name)
		if (!id) return setMessage('A category is called something: My weapons, trees, props')
		setNewCategory('')
		const asset = picked()
		void categorize(asset && asset.place === 'game' ? asset : undefined, id, name)
	}

	const rename = async (asset: Asset) => {
		const to = renaming().trim()
		if (!to || to === asset.path) return
		if (asset.place === 'map') {
			if (!isPackPath(to)) return setMessage('A file the map brings stays where its kind goes: models/, sounds/, textures/…')
			const data = client.pack[asset.path]
			client.mapFiles.removeFromPack(asset.path)
			client.mapFiles.addToPack(to, data)
			await changed()
			const now = index.find(to, 'map')
			if (now) pick(now)
			return setMessage('Renamed. What the map says of its old name is as it was')
		}
		if (asset.place !== 'game' || !folder) return
		try {
			const done = await client.project.renameAsset(folder, asset.path, to)
			await changed(done.manifest)
			const now = index.find(done.path, 'game')
			if (now) pick(now)
			setMessage(done.uses.length ? `Renamed. These still say the old name: ${done.uses.join(', ')}` : 'Renamed. Nothing said its old name')
		} catch (error) {
			failed(error)
		}
	}

	/** Deletes what is picked: the first press says what uses it, the second deletes */
	const remove = async () => {
		const own = pickedMany().filter((asset) => isOwnAsset(asset, client.project))
		if (!own.length) return
		if (!confirming()) {
			const used = own.filter((asset) => index.usesOf(asset).length)
			if (used.length && own.length > 1) setMessage(`${used.length} of the ${own.length} are used on the map or by the game. Delete them anyway?`)
			setConfirming(true)
			return
		}
		setConfirming(false)
		const said: string[] = []
		for (const asset of own) {
			if (asset.place === 'map') {
				client.mapFiles.removeFromPack(asset.path)
				said.push(`The map no longer brings ${asset.path}`)
				continue
			}
			try {
				const done = await client.project.deleteAsset(folder!, asset.path)
				client.assets.setManifest(done.manifest)
				said.push(`Deleted ${asset.path}`)
			} catch (error) {
				said.push(`${asset.path}: ${error instanceof Error ? error.message : error}`)
			}
		}
		setSelected(new Set<string>())
		await changed()
		setMessage(said.join('\n'))
	}

	/** Makes lighter levels of the models picked: the game's own beside them, the shared ones into the project's models */
	const levelsFor = async (models: Asset[]) => {
		if (!client.project.has()) return
		const said: string[] = []
		for (const asset of models) {
			try {
				const done = await client.project.makeLevels(asset.place === 'game' ? folder! : '', asset.path)
				if (done.manifest) client.assets.setManifest(done.manifest)
				said.push(`${nameOf(asset.path)}: ${done.levels.map((level) => `${level.triangles} triangles`).join(', ')} from ${done.full}`)
			} catch (error) {
				said.push(`${asset.path}: ${error instanceof Error ? error.message : error}`)
			}
		}
		await changed()
		setMessage(said.join('\n'))
	}

	/**
	 * Makes the files picked smaller where they are (those that can be: `isCompressible`), one after another through the
	 * dev server: a model as it is made on the way in, a picture written again. Says each one's size before and after,
	 * and all of them's where there were several
	 */
	const compress = async (files: readonly Asset[]) => {
		const can = files.filter((asset) => isCompressible(asset, client.project))
		if (!can.length) {
			setMessage('Nothing picked can be made smaller here: a model or a picture of the game’s folder can')
			return
		}
		const said: string[] = []
		let before = 0
		let after = 0
		for (const asset of can) {
			setMessage(`Making ${nameOf(asset.path)} smaller…`)
			try {
				const done = await client.project.compressAsset(folder!, asset.path)
				if (done.manifest) client.assets.setManifest(done.manifest)
				before += done.before
				after += done.size
				said.push(
					done.size < done.before
						? `${done.path}: ${sizeOf(done.before)} → ${sizeOf(done.size)}`
						: `${done.path}: ${sizeOf(done.size)}, as small as it was`
				)
			} catch (error) {
				said.push(`${asset.path}: ${error instanceof Error ? error.message : error}`)
			}
		}
		if (can.length > 1 && before) said.push(`All of them: ${sizeOf(before)} → ${sizeOf(after)}`)
		await changed()
		setMessage(said.join('\n'))
	}

	const take = async (dropped: FileList | readonly File[]) => {
		const said: string[] = []
		// a glTF with the files it names made one GLB; what it took is not taken again on its own
		const { models, rest, problems } = await modelFiles([...dropped])
		said.push(...problems)
		// a model moved to its origin, or made smaller, as it came in: said, as what was done to it
		said.push(...stoodSaid(models))
		const files = [...models.map((model) => new File([model.data as BlobPart], model.name, { type: 'model/gltf-binary' })), ...rest]
		const imported: { path: string; place: 'map' | 'game' }[] = []
		for (const file of files) {
			const plain = assetPathFor(
				file.name,
				file.name.toLowerCase().endsWith('.mp3') ? (asMusic() ? 'music' : undefined) : /\.(mp4|webm)$/i.test(file.name) ? undefined : pictures()
			)
			// into the category's folder, for the game's folder: the map's files stay where their kind goes
			const path = plain && intoCategory() && into() === 'game' && folder ? inCategory(plain, intoCategory()) : plain
			if (!path) {
				said.push(
					`${file.name}: not a kind the game reads. Models are GLB or glTF (with the files it names), sounds MP3, pictures PNG, JPEG or WebP, videos MP4 or WebM`
				)
				continue
			}
			if (into() === 'map' || !folder) {
				try {
					client.mapFiles.addToPack(path, new Uint8Array(await file.arrayBuffer()))
					imported.push({ path, place: 'map' })
					said.push(
						`${path}: ${sizeOf(file.size)}, brought by the map${path.startsWith('textures/') ? '. Pick it, then Paint the ground with it' : ''}`
					)
				} catch (error) {
					said.push(`${file.name}: ${error instanceof Error ? error.message : error}`)
				}
				continue
			}
			try {
				const done = await client.project.importAsset(folder, path, file)
				imported.push({ path: done.path, place: 'game' })
				said.push(
					done.size < done.before ? `${done.path}: ${sizeOf(done.before)} came out ${sizeOf(done.size)}` : `${done.path}: ${sizeOf(done.size)}`
				)
				client.assets.setManifest(done.manifest)
				// a sound is of its category by being listed in it: a folder does not say one
				if (intoCategory() && done.path.startsWith('sounds/')) await client.putInCategory(done.path, intoCategory())
			} catch (error) {
				said.push(`${file.name}: ${error instanceof Error ? error.message : error}`)
			}
		}
		setMessage(said.join('\n'))
		await changed()
		// one file brought in: picked, for what there is to do with it (looked into, split, set up as a unit); a model
		// looked into in the Inspector, opened for it, whether or not the panel's list has it yet
		const one = imported.length === 1 ? index.find(imported[0].path, imported[0].place) : undefined
		if (one) {
			pick(one)
			scrollTo(one)
		}
		if (imported.length === 1 && !one && kindOfPath(imported[0].path) === 'model')
			client.inspectModel({ model: { src: srcOf(imported[0].path), scale: 1 }, title: nameOf(imported[0].path), as: 'file' })
		// and said for a moment over the editor, wherever the panel is
		const failed = files.length > imported.length || problems.length > 0
		const what = imported.length === 1 ? nameOf(imported[0].path) : `${imported.length} files`
		const where = imported.every((each) => each.place === 'map') ? 'into the map' : "into the game's files"
		if (imported.length)
			client.toast(failed ? `Imported ${what} ${where}; some were not: see Assets` : `Imported ${what} ${where}`, {
				tone: failed ? 'default' : 'success'
			})
		else if (said.length) client.toast(said[0], { tone: 'danger', seconds: 8 })
	}
	// what the panel offers the others: files taken in, from wherever they came (`editor.importFiles`)
	panel.provide({ take } satisfies EditorPanelApis['assets'])
	return {
		client,
		index,
		folder,
		refresh,
		filter,
		kind,
		node,
		open,
		view,
		size,
		flags,
		setFlags,
		category,
		setCategory,
		prefs,
		setPrefs,
		favourites,
		facts,
		selected,
		setSelected,
		anchor,
		uses,
		confirming,
		message,
		setMessage,
		renaming,
		setRenaming,
		tagsText,
		setTagsText,
		newCategory,
		setNewCategory,
		settingUp,
		setSettingUp,
		splitting,
		setSplitting,
		into,
		setInto,
		intoCategory,
		setIntoCategory,
		pictures,
		setPictures,
		asMusic,
		setAsMusic,
		assets,
		tree,
		where,
		categories,
		orphans,
		shown,
		ids,
		byId,
		picked,
		pickedMany,
		isPicked,
		detail,
		pick,
		toggleFavourite,
		reveal,
		changed,
		putDown,
		paintWith,
		saveTags,
		tagAll,
		categorize,
		categorizeAll,
		makeCategory,
		rename,
		remove,
		levelsFor,
		compress,
		take,
		/** How the view shows a file it is asked to */
		attach(view: AssetsView) {
			shows = view
		}
	}
}

/**
 * The Assets panel's model (`createAssetsModel`)
 *
 * @beta
 */
export type AssetsModel = ReturnType<typeof createAssetsModel>
