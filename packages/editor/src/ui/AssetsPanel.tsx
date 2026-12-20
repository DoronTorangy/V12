import { createSignal, Show } from 'solid-js'
import type { Asset } from '#editor/editor/assets/index'
import { nameOf, srcOf } from '#editor/editor/assets/panel'
import {
	assetContentId,
	assetUrl,
	createAssetsModel,
	isCompressible,
	isOwnAsset,
	isPictureAsset,
	isSoundAsset
} from '#editor/editor/assets/panelModel'
import type { EditorMenuItem } from '#editor/editor/EditorClient'
import type { EditorPanelProps } from '#editor/editor/panels'
import { cn } from '@v12-engine/client/kit'
import { AssetDetails } from './AssetDetails'
import { AssetsGrid } from './AssetsGrid'
import { AssetsImportBar } from './AssetsImportBar'
import { type AssetsPage, AssetsToolbar } from './AssetsToolbar'
import { AssetsTree } from './AssetsTree'
import { ModelSetup } from './ModelSetup'
import { ModelSplit } from './ModelSplit'
import { sound } from './Sound'

/*
 * The Assets panel (master plan FB2): every file the editor knows, from the one index (`editor.assetIndex`), in a dock
 * panel. A tree of where they are at the left (`AssetsTree`), a toolbar (`AssetsToolbar`), the files as cards or lines
 * (`AssetsGrid`), and details of what is picked at the right (`AssetDetails`), the files taken in at the bottom
 * (`AssetsImportBar`). Files dropped on it are taken in, into the map or the game's folder. The favourites and what was
 * used last are the Content drawer's (`ContentPrefs`), the pictures the editor's one cache (`editor.pictures`).
 *
 * What it shows and does is its model (`createAssetsModel`, design review D18): this puts the pieces together, with what
 * is the page's (a sound played, a picture opened, the menu, the dialogs)
 */

export function AssetsPanel(props: EditorPanelProps) {
	const client = props.editor
	const model = createAssetsModel(client, props.panel)
	const {
		settingUp,
		setSettingUp,
		splitting,
		setSplitting,
		changed,
		take,
		isPicked,
		pick,
		putDown,
		paintWith,
		levelsFor,
		favourites,
		toggleFavourite
	} = model
	const [dragging, setDragging] = createSignal(false)
	let renameField: HTMLInputElement | undefined

	/** Looks into a model in the Inspector, plays a sound: what Enter does */
	const open = (asset: Asset) => {
		if (asset.kind === 'model') {
			client.inspectModel({ model: { src: srcOf(asset.path), scale: 1 }, title: nameOf(asset.path), as: 'file' })
			client.dock?.open('inspector')
		} else if (asset.kind === 'animation') {
			void client.panels.when('animation', { open: true }).then((panel) => panel.api?.open({ apply: srcOf(asset.path) }))
		} else if (isSoundAsset(asset)) {
			const url = assetUrl(client, asset)
			if (sound.playing(url)) sound.pause()
			else sound.play(url)
		} else if (isPictureAsset(asset)) globalThis.open(assetUrl(client, asset), '_blank', 'noopener')
	}

	/** What else there is to do with a file: on a right click */
	const menu = (asset: Asset): EditorMenuItem[] => {
		const lines: EditorMenuItem[] = []
		if (!isPicked(asset)) pick(asset)
		if (asset.kind === 'model') {
			lines.push({ label: 'Look into it', run: () => open(asset) })
			lines.push({ label: 'Put it down, as scenery', run: () => putDown(asset) })
			lines.push({ label: 'Split into models…', run: () => setSplitting(srcOf(asset.path)) })
			lines.push({ label: 'Set up as a unit…', disabled: !client.project.has(), run: () => setSettingUp(srcOf(asset.path)) })
			if (client.project.has() && asset.place !== 'map') lines.push({ label: 'Make lighter levels', run: () => void levelsFor([asset]) })
		}
		if (asset.kind === 'animation') lines.push({ label: 'Apply to a model…', run: () => open(asset) })
		if (isSoundAsset(asset)) {
			const url = assetUrl(client, asset)
			lines.push({ label: sound.playing(url) ? 'Pause it' : 'Play it', run: () => open(asset) })
			if (sound.is(url)) lines.push({ label: 'Stop it', run: () => sound.stop() })
		}
		if (asset.kind === 'texture' && asset.path.startsWith('textures/')) lines.push({ label: 'Paint the ground with it', run: () => paintWith(asset) })
		// what is picked, as the details' Compress: the file clicked, or all of those picked with it
		const compressing = model.pickedMany().filter((each) => isCompressible(each, client.project))
		if (compressing.length)
			lines.push({ label: compressing.length > 1 ? `Compress ${compressing.length} files` : 'Compress', run: () => void model.compress(compressing) })
		lines.push({ label: 'Copy its path', separator: true, run: () => void navigator.clipboard?.writeText(asset.path) })
		lines.push({ label: favourites().has(assetContentId(asset)) ? 'A favourite: no more' : 'Make it a favourite', run: () => toggleFavourite(asset) })
		if (isOwnAsset(asset, client.project)) {
			lines.push({ label: 'Rename…', separator: true, run: () => renameField?.focus() })
			lines.push({ label: asset.place === 'map' ? 'Take it out of the map' : 'Delete…', danger: true, run: () => void model.remove() })
		}
		return lines
	}

	const page: AssetsPage = {
		client,
		model,
		open,
		menu,
		rename: (select) => {
			renameField?.focus()
			if (select) renameField?.select()
		},
		renameField: (field) => (renameField = field)
	}

	return (
		<div
			class={cn('flex h-full flex-col bg-panel text-[13px] text-foreground', { 'outline-2 outline-accent -outline-offset-2': dragging() })}
			data-assets-panel
			onDragOver={(event) => {
				// files from outside the page, to take in; not a model of it on its way to the scene
				if (!event.dataTransfer?.types.includes('Files')) return
				event.preventDefault()
				setDragging(true)
			}}
			onDragLeave={() => setDragging(false)}
			onDrop={(event) => {
				if (!event.dataTransfer?.types.includes('Files')) return
				event.preventDefault()
				setDragging(false)
				if (event.dataTransfer.files.length) void take(event.dataTransfer.files)
			}}
		>
			<AssetsToolbar page={page} />
			<div class='grid min-h-0 flex-1 grid-cols-[180px_1fr_280px]'>
				<AssetsTree page={page} />
				<AssetsGrid page={page} />
				<AssetDetails page={page} />
			</div>
			<AssetsImportBar page={page} />
			<Show when={settingUp()} keyed>
				{(src) => <ModelSetup client={client} src={src} onClose={() => setSettingUp(undefined)} />}
			</Show>
			<Show when={splitting()}>
				{(src) => <ModelSplit client={client} src={src()} onClose={() => setSplitting(undefined)} onDone={() => void changed()} />}
			</Show>
		</div>
	)
}
