import { Key } from '@solid-primitives/keyed'
import { Show } from 'solid-js'
import type { Asset } from '#editor/editor/assets/index'
import { ASSET_DRAG_TYPE, nameOf, nextInGrid, PLACE_LABELS, sizeOf, srcOf } from '#editor/editor/assets/panel'
import { assetContentId, assetUrl, isPictureAsset, isSoundAsset } from '#editor/editor/assets/panelModel'
import { assetKindDragType } from '#editor/editor/assets/drop'
import { usedNow } from '#editor/editor/content'
import type { EditorTool } from '#editor/editor/EditorClient'
import { Button, cn, createWindow, useOverlays, WindowMore } from '@v12-engine/client/kit'
import type { AssetsPage } from './AssetsToolbar'
import { Icon } from './icons'
import { DRAG_TYPE } from './PlacePanel'
import { chosen, note, ownKey } from './shared'
import { SoundControls } from './Sound'
import { Thumb } from './Thumb'

/*
 * The Assets panel's files (design review D18): as cards or lines, more drawn as it scrolls; the arrows, Enter, Space,
 * F2 and Delete work on them, Shift and Ctrl pick several; a card dragged into the scene puts its model down, onto a field that takes a file sets it (`assetDrop`). What is
 * picked, and what a key does to it, is the model's
 */

/** How many cards are drawn at first, and how many more as the end comes into view */
const PAGE = 200

/** A file as a card of the grid, or a line of the list */
function AssetCard(props: { page: AssetsPage; asset: Asset }) {
	const { client, model, open, menu } = props.page
	const { view, size, prefs, setPrefs, favourites, isPicked, pick, toggleFavourite } = model
	const overlays = useOverlays()
	const asset = () => props.asset
	const picture = () => (isPictureAsset(asset()) ? assetUrl(client, asset()) : undefined)
	const shape = () => (asset().kind === 'model' ? { src: srcOf(asset().path), scale: 1 } : undefined)
	const levels = () => (asset().kind === 'model' ? (client.assets.levelsOf(srcOf(asset().path))?.length ?? 0) : 0)
	const tip = () =>
		`${asset().path}${asset().kind === 'model' ? ': drag it into the scene to put it down' : ''}${levels() ? `. ${levels()} lighter level${levels() === 1 ? '' : 's'} made` : ''}${asset().credit ? `. By ${asset().credit}` : ''}. A right click has the rest`
	return (
		<div
			class={cn('group relative cursor-pointer rounded-md border border-transparent transition-colors hover:bg-panel-raised', {
				[chosen]: isPicked(asset())
			})}
			role='option'
			aria-selected={isPicked(asset()) ? 'true' : 'false'}
			aria-label={asset().path}
			data-asset-id={asset().id}
			data-asset-path={asset().path}
			data-tip={tip()}
			draggable='true'
			onDragStart={(event) => {
				if (!event.dataTransfer) return
				event.dataTransfer.setData(ASSET_DRAG_TYPE, asset().path)
				// its kind as well, which a field it is dragged over reads before it may read the path
				event.dataTransfer.setData(assetKindDragType(asset().kind), asset().path)
				event.dataTransfer.setData('text/plain', asset().path)
				if (asset().kind === 'model') {
					const tool: EditorTool = { kind: 'doodad', model: srcOf(asset().path) }
					event.dataTransfer.setData(DRAG_TYPE, JSON.stringify(tool))
				}
				event.dataTransfer.effectAllowed = 'copy'
			}}
			onDragEnd={(event) => {
				if (event.dataTransfer?.dropEffect !== 'none') setPrefs({ recent: usedNow(prefs().recent, assetContentId(asset())) })
			}}
			onClick={(event) => pick(asset(), { shift: event.shiftKey, ctrl: event.ctrlKey || event.metaKey })}
			onDblClick={() => open(asset())}
			onContextMenu={(event) => {
				event.preventDefault()
				overlays.openMenu({ x: event.clientX, y: event.clientY }, menu(asset()))
			}}
		>
			<Show
				when={view() === 'list'}
				fallback={
					<div class='grid gap-1.5 p-1 pb-1.5'>
						<Thumb
							client={client}
							name={nameOf(asset().path)}
							icon={picture()}
							model={shape()}
							glyph={isSoundAsset(asset()) ? 'look.sounds' : undefined}
							size={size()}
							class='aspect-square w-full'
						/>
						<span class='truncate text-center text-[13px]' data-tip={asset().path}>
							{nameOf(asset().path)}
						</span>
						<span class={`${note} mt-0! truncate text-center`}>{sizeOf(asset().size)}</span>
					</div>
				}
			>
				<div class='flex items-center gap-2 px-1 py-0.5'>
					<Thumb
						client={client}
						name={nameOf(asset().path)}
						icon={picture()}
						model={shape()}
						glyph={isSoundAsset(asset()) ? 'look.sounds' : undefined}
						size={24}
						class='size-6 flex-none'
					/>
					<span class='min-w-0 flex-1 truncate'>{nameOf(asset().path)}</span>
					<Show when={isSoundAsset(asset())}>
						<SoundControls url={assetUrl(client, asset())} class='w-[min(280px,40%)] flex-none' />
					</Show>
					<span class={`${note} mt-0! truncate`}>{asset().path}</span>
					<span class={`${note} mt-0! w-14 flex-none text-right tabular-nums`}>{sizeOf(asset().size)}</span>
					<span class={`${note} mt-0! w-24 flex-none truncate`}>{PLACE_LABELS[asset().place]}</span>
				</div>
			</Show>
			<Show when={asset().tags.length && view() === 'grid'}>
				<span class='absolute bottom-6 left-1 max-w-[calc(100%-8px)] truncate rounded-panel bg-panel/90 px-1 text-[10px] text-muted-foreground'>
					{asset().tags.join(' ')}
				</span>
			</Show>
			<Show when={levels() && view() === 'grid'}>
				<span class='absolute top-0.5 left-1 text-[10px] text-muted-foreground tabular-nums' data-levels={levels()}>
					LOD {levels()}
				</span>
			</Show>
			<Button
				variant='bare'
				class={cn('absolute top-0.5 right-0.5 text-muted-foreground hover:text-accent', {
					'text-accent': favourites().has(assetContentId(asset())),
					'opacity-0 group-hover:opacity-100': !favourites().has(assetContentId(asset()))
				})}
				aria-label={favourites().has(assetContentId(asset())) ? 'A favourite: no more' : 'Make it a favourite'}
				aria-pressed={favourites().has(assetContentId(asset()))}
				data-favourite
				onClick={(event) => {
					event.stopPropagation()
					toggleFavourite(asset())
				}}
			>
				<Icon name='favourite' size={13} />
			</Button>
		</div>
	)
}

/**
 * The Assets panel's files, as cards or lines, and the keys over them
 *
 * @beta
 */
export function AssetsGrid(props: { page: AssetsPage }) {
	const { client, model, open, rename } = props.page
	const { view, size, shown, ids, byId, picked, anchor, pick, setSelected, remove, flags, favourites, filter } = model
	let grid: HTMLDivElement | undefined
	// a page of cards at a time, more as the end comes into view
	const window = createWindow(shown, { page: PAGE })
	const scrollTo = (asset: Asset) =>
		requestAnimationFrame(() => grid?.querySelector(`[data-asset-id="${CSS.escape(asset.id)}"]`)?.scrollIntoView({ block: 'nearest' }))
	model.attach({ upTo: (at) => window.upTo(at), scrollTo })

	const columns = () => (view() === 'list' || !grid ? 1 : getComputedStyle(grid).gridTemplateColumns.split(' ').length)
	const onKey = (event: KeyboardEvent) => {
		if ((event.target as HTMLElement).closest('input, textarea, [contenteditable]')) return
		const current = picked() ?? (anchor() ? byId(anchor()!) : undefined)
		const next = nextInGrid(ids(), current?.id, event.key, columns())
		if (next) {
			ownKey(event)
			const asset = byId(next)
			if (!asset) return
			window.upTo(ids().indexOf(next))
			pick(asset, { shift: event.shiftKey })
			scrollTo(asset)
			return
		}
		// with no files shown there is nothing to walk, and the arrows are still not the view's
		if (event.key.startsWith('Arrow')) return ownKey(event)
		if (!current) return
		if (event.key === 'Enter') (ownKey(event), open(current))
		else if (event.key === ' ') {
			ownKey(event)
			if (isSoundAsset(current)) open(current)
			else if (current.kind === 'model')
				client.inspectModel({ model: { src: srcOf(current.path), scale: 1 }, title: nameOf(current.path), as: 'file' })
		} else if (event.key === 'F2') (ownKey(event), rename(true))
		else if (event.key === 'Delete' || event.key === 'Backspace') (ownKey(event), void remove())
		else if (event.key === 'Escape') setSelected(new Set<string>())
		else if (event.key === 'a' && (event.ctrlKey || event.metaKey)) (ownKey(event), setSelected(new Set(ids())))
	}

	return (
		<div
			ref={grid}
			class={cn(
				'scroll-thin min-h-0 overflow-y-auto px-3 py-2 outline-none focus-visible:outline-accent',
				view() === 'grid' ? 'grid auto-rows-min gap-1.5' : 'grid auto-rows-min gap-px'
			)}
			style={view() === 'grid' ? { 'grid-template-columns': `repeat(auto-fill, minmax(${size()}px, 1fr))` } : undefined}
			role='listbox'
			aria-multiselectable='true'
			aria-label='The files'
			tabindex='0'
			data-asset-grid
			onKeyDown={onKey}
		>
			<Key each={window.shown()} by={(asset) => asset.id}>
				{(asset) => <AssetCard page={props.page} asset={asset()} />}
			</Key>
			<Show when={!shown().length}>
				<p class={`${note} col-span-full`}>
					{flags().favourites && !favourites().size
						? 'No favourites yet: a star on a picture makes one'
						: filter()
							? 'Nothing by that name'
							: 'Nothing here'}
				</p>
			</Show>
			<i ref={window.sentinel} class='col-span-full h-px' />
			<WindowMore window={window} class={`${note} col-span-full px-0 py-0`} data-asset-more />
		</div>
	)
}
