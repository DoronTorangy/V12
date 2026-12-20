import { isTyping } from '@v12-engine/client/common'
import { Key } from '@solid-primitives/keyed'
import { createEffect, createMemo, createSelector, createSignal, For, on, onCleanup, onMount, Show } from 'solid-js'
import {
	CONTENT_SIZES,
	type ContentItem,
	type ContentPrefs,
	contentOf,
	filesOf,
	filterContent,
	keepContentPrefs,
	nextTile,
	readContentPrefs,
	usedNow
} from '#editor/editor/content'
import type { Asset } from '#editor/editor/assets/index'
import type { EditorMenuItem, EditorTool } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import type { EditorPanelProps } from '#editor/editor/panels'
import { ModelSetup } from './ModelSetup'
import { ModelSplit } from './ModelSplit'
import { chosen as chosenClass } from '#editor/ui/looks'
import { Button, Collapsible, createWindow, SearchField, useOverlays, WindowMore } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Select, Slider } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { DRAG_TYPE, OwnerSelect, RandomTurn } from './PlacePanel'
import { note, openHint, ownKey, title, follow } from './shared'
import { Thumb } from './Thumb'

/*
 * The Content drawer (S29, FB3): everything that goes on the map, as pictures: the unit types, the scenery (the game's
 * list, the map's own models, the project's and the package's, by category, from the one index of files), the prefabs,
 * the game's kinds, its cinematics. The rest of the files are the Assets panel's (Files…). The pictures are the models
 * drawn once (`client.pictures`), as their tiles come into view, and kept in the browser; the game's icon where a type
 * has one; a tile with its first letters until either is there. Found by words as they are typed (ranked, what starts
 * with them first), by group, the favourites alone; what was used last first; the groups fold away and are remembered;
 * a grid or a list, pictures as big as one likes, a page at a time (`createWindow`). A click picks one to put down
 * where the map is clicked, a drag puts it where it is dropped; a double click on a model opens its setup. A right click
 * has what else there is to do with it: looked into, every one of it found on the map, set up as a unit... The arrows
 * walk the tiles, with the focus among them, and Enter picks one; the view does not hear them.
 */

/** How many tiles a group draws at first, and more as its end comes into view */
const PAGE = 120

/**
 * The scene took what was dragged out of the drawer (the editor's `content.carried`: the drawer goes when it is
 * dropped, its tile with it): it is first among what was used last, and a drawer still open reads that again
 */
export function droppedFromContent(editor: Pick<PanelClient, 'shared' | 'game' | 'runtime'>): void {
	const carried = editor.shared('content.carried', undefined)
	const id = carried.get()
	if (id === undefined) return
	const prefs = readContentPrefs(editor.game, editor.runtime.storage)
	keepContentPrefs(editor.game, { ...prefs, recent: usedNow(prefs.recent, id) }, editor.runtime.storage)
	carried.set(undefined)
}

/** What a tool puts down, as one string: two tools that put down the same thing have the same. None for any other tool */
function toolKey(tool: EditorTool | undefined): string | undefined {
	if (tool?.kind === 'place') return `place:${tool.type}`
	if (tool?.kind === 'doodad') return `doodad:${tool.model}`
	if (tool?.kind === 'prefab') return `prefab:${tool.name}`
	if (tool?.kind === 'region' && tool.cinematic !== undefined) return `cinematic:${tool.cinematic}`
	return undefined
}

/** Whether two lists of things are the same, thing by thing: what the drawer shows needs nothing done again */
function sameItems(a: readonly ContentItem[], b: readonly ContentItem[]): boolean {
	if (a.length !== b.length) return false
	for (let i = 0; i < a.length; i++) {
		const x = a[i]
		const y = b[i]
		if (
			x.id !== y.id ||
			x.name !== y.name ||
			x.group !== y.group ||
			x.icon !== y.icon ||
			x.model !== y.model ||
			x.file !== y.file ||
			toolKey(x.tool) !== toolKey(y.tool)
		)
			return false
	}
	return true
}

export function ContentPanel(props: EditorPanelProps) {
	const client = follow(props.editor, 'tool', 'assets', 'files', 'map')
	const game = props.editor.game
	const [prefs, setPrefsNow] = createSignal<ContentPrefs>(readContentPrefs(game, props.editor.runtime.storage))
	const setPrefs = (change: Partial<ContentPrefs>) => {
		const next = { ...prefs(), ...change }
		setPrefsNow(next)
		keepContentPrefs(game, next, props.editor.runtime.storage)
	}
	// what was carried out of the drawer put down: what was used last read again
	const carried = props.editor.shared('content.carried', undefined)
	createEffect(
		on(carried, (now, before) => before !== undefined && now === undefined && setPrefsNow(readContentPrefs(game, props.editor.runtime.storage)), {
			defer: true
		})
	)
	const [words, setWords] = createSignal('')
	const [group, setGroup] = createSignal('')
	const [favouritesOnly, setFavouritesOnly] = createSignal(false)
	/** The groups folded away, by name: remembered by game */
	const closed = props.panel.state<string[]>('closed', [])
	const fold = (name: string, folded: boolean) => closed.set((was) => (folded ? [...new Set([...was, name])] : was.filter((each) => each !== name)))
	// the project's files, from the editor's one index of them
	const index = props.editor.assetIndex
	const [assets, setAssets] = createSignal<readonly Asset[]>(index.all)
	const [settingUp, setSettingUp] = createSignal<string>()
	const [splitting, setSplitting] = createSignal<string>()
	onMount(() => {
		onCleanup(index.watch(() => setAssets([...index.all])))
		void props.panel.run('listing the project’s files', index.refresh())
	})

	// made again as the editor changes (a prefab kept, a file taken in), and the same list while nothing of it did: the
	// drawer is not drawn again for a stroke of a brush
	const items = createMemo(
		() => {
			client()
			// a file that is a doodad already (a model of the game's list) is shown once, as the doodad
			const own = contentOf(props.editor)
			const known = new Set(own.map((item) => item.id))
			return [...own, ...filesOf(props.editor, assets()).filter((item) => !(item.tool?.kind === 'doodad' && known.has(`doodad:${item.tool.model}`)))]
		},
		[],
		{ equals: sameItems }
	)
	/** The thing whose tool is picked: only its tile and the one before it hear of a change */
	const pickedTool = createSelector(() => toolKey(client().tool.picked))
	const groups = createMemo(() => [...new Set(items().map((item) => item.group))])
	const favourites = createMemo(() => new Set(prefs().favourites))
	const shown = createMemo(() =>
		filterContent(items(), { words: words(), group: group() || undefined, favourites: favouritesOnly() ? favourites() : undefined })
	)
	/** The favourites, first, while nothing narrows what is shown */
	const favoured = createMemo(() => {
		if (words() || group() || favouritesOnly()) return []
		return items().filter((item) => favourites().has(item.id))
	})
	/** What was used last, while nothing narrows what is shown */
	const recent = createMemo(() => {
		if (words() || group() || favouritesOnly()) return []
		const byId = new Map(items().map((item) => [item.id, item]))
		return prefs()
			.recent.map((id) => byId.get(id))
			.filter((item): item is ContentItem => !!item)
	})

	const pick = (item: ContentItem) => {
		// what is opened and not put down: opened in its panel (a cinematic is put down, as a region that plays it)
		if (item.open && !item.tool) {
			item.open(props.editor)
			setPrefs({ recent: usedNow(prefs().recent, item.id) })
			return
		}
		if (item.tool) {
			props.editor.setTool(item.tool)
			setPrefs({ recent: usedNow(prefs().recent, item.id) })
		}
		// what it is drawn as, in the Inspector: part by part, with what it costs
		if (item.model)
			props.editor.inspectModel({
				model: item.model,
				title: item.name,
				as: item.kind === 'doodad' || item.tool?.kind === 'doodad' ? 'scenery' : item.kind === 'type' ? 'unit' : 'file'
			})
	}
	const toggleFavourite = (item: ContentItem) => {
		const now = new Set(prefs().favourites)
		if (now.has(item.id)) now.delete(item.id)
		else now.add(item.id)
		setPrefs({ favourites: [...now] })
	}

	const overlays = useOverlays()
	const typeOf = (item: ContentItem) => item.id.slice('type:'.length)
	/** How many of it stand on the map: placed ones of a type, doodads of a model */
	const placedOf = (item: ContentItem): number => {
		const map = props.editor.map
		if (item.kind === 'type') return map.objects.filter((object) => object.type === typeOf(item)).length
		if (item.model) return map.doodads.filter((doodad) => doodad.model === item.model!.src).length
		return 0
	}
	const selectDoodadsOf = (model: string) => {
		props.editor.setTool({ kind: 'select' })
		props.editor.selection.replace({ doodads: props.editor.map.doodads.filter((doodad) => doodad.model === model).map((doodad) => doodad.id) })
	}
	/** What else there is to do with a thing of the drawer: on a right click */
	const menuOf = (item: ContentItem): EditorMenuItem[] => {
		const lines: EditorMenuItem[] = []
		if (item.tool) lines.push({ label: item.kind === 'file' ? 'Put it down, as scenery' : 'Put it down', run: () => pick(item) })
		if (item.model)
			lines.push({
				label: 'Look into it',
				run: () => {
					props.editor.inspectModel({
						model: item.model!,
						title: item.name,
						as: item.kind === 'type' ? 'unit' : item.kind === 'file' ? 'file' : 'scenery'
					})
					props.editor.dock?.open('inspector')
				}
			})
		// every one of it on the map, selected
		if (item.kind === 'type' && placedOf(item) > 0)
			lines.push({ label: `Find on the map: select the ${placedOf(item)}`, run: () => props.editor.selection.selectAllOf(typeOf(item)) })
		if (item.model && (item.kind === 'doodad' || item.kind === 'file') && placedOf(item) > 0)
			lines.push({ label: `Find on the map: select the ${placedOf(item)}`, run: () => selectDoodadsOf(item.model!.src) })
		// every one of it on the map made another (FB4)
		if (item.kind === 'type' && placedOf(item) > 0)
			lines.push({ label: 'Replace every one with…', run: () => props.editor.askReplace({ type: typeOf(item) }) })
		if (item.model && (item.kind === 'doodad' || item.kind === 'file') && placedOf(item) > 0)
			lines.push({ label: 'Replace every one with…', run: () => props.editor.askReplace({ model: item.model!.src }) })
		if (item.kind === 'file' && item.file?.startsWith('models/')) {
			lines.push({ label: 'Split into models…', run: () => setSplitting(item.file!.slice('models/'.length)) })
			lines.push({ label: 'Set up as a unit…', disabled: !props.editor.project.has(), run: () => setSettingUp(item.file!.slice('models/'.length)) })
		}
		if (item.kind === 'type') {
			const type = typeOf(item)
			if (props.editor.data.fields('units', type).length) lines.push({ label: 'Its data', run: () => props.editor.data.show('units', type) })
			if (props.editor.project.has()) {
				lines.push({ label: 'Where it is defined, in the code editor', run: () => props.editor.openDefinition(type) })
				lines.push({ label: 'Where it is defined, in the Code panel', run: () => void props.editor.code.showDefinition(type) })
			}
		}
		if (item.kind === 'prefab') {
			const name = item.name
			lines.push({ label: 'Edit the prefab on its own stage', run: () => void props.editor.said(props.editor.clipboard.editPrefab(name)) })
			lines.push({ label: 'Rename, or tag…', run: () => props.editor.askPrefabName('rename', name) })
			lines.push({ label: 'Copy under another name…', run: () => props.editor.askPrefabName('duplicate', name) })
			lines.push({ label: 'Make a variant of it…', run: () => props.editor.askPrefabName('variant', name) })
			if (props.editor.doc.prefabs.prefabInstancesOf(name).length) {
				lines.push({ label: 'Select every instance on the map', run: () => props.editor.clipboard.selectPrefabInstances(name) })
				lines.push({ label: 'Replace every instance with…', run: () => props.editor.askReplace({ prefab: name }) })
			}
			lines.push({
				label: 'Delete the prefab',
				danger: true,
				run: async () => void props.editor.said(await props.editor.clipboard.deletePrefab(name))
			})
		}
		if (item.open) lines.push({ label: 'Open it', run: () => item.open!(props.editor) })
		if (item.file && item.kind !== 'cinematic') {
			lines.push({ label: 'In the Assets panel…', separator: true, run: () => props.editor.openAssets(item.file) })
			lines.push({ label: 'Copy its path', run: () => void navigator.clipboard?.writeText(item.file!) })
		}
		lines.push({
			label: favourites().has(item.id) ? 'A favourite: no more' : 'Make it a favourite',
			separator: lines.length > 0,
			run: () => toggleFavourite(item)
		})
		return lines
	}

	const tile = (item: ContentItem) => (
		<Tile
			client={props.editor}
			item={item}
			size={prefs().size}
			list={prefs().view === 'list'}
			picked={!!item.tool && pickedTool(toolKey(item.tool))}
			favourite={favourites().has(item.id)}
			onPick={() => pick(item)}
			onFavourite={() => toggleFavourite(item)}
			onOpen={() => {
				if (item.open) item.open(props.editor)
				else if (item.kind === 'file' && item.file?.startsWith('models/') && props.editor.project.has())
					setSettingUp(item.file.slice('models/'.length))
				else if (item.kind === 'file') props.editor.openAssets(item.file)
				// a unit type: its numbers, in the Data panel, where the game lets them be changed
				else if (item.kind === 'type' && props.editor.data.fields('units', item.id.slice('type:'.length)).length)
					props.editor.data.show('units', item.id.slice('type:'.length))
			}}
			onCarry={() => carried.set(item.id)}
			onMenu={(at) => overlays.openMenu(at, menuOf(item))}
		/>
	)
	/** The things of a group, each kept by its id as the list changes: a tile is made once, not again for every change */
	const List = (own: { each: readonly ContentItem[] }) => {
		// a page of tiles at a time: a tile's picture is not asked for until it is drawn
		const window = createWindow(() => own.each, { page: PAGE })
		return (
			<div
				class={prefs().view === 'grid' ? 'grid gap-1.5' : 'grid gap-px'}
				style={prefs().view === 'grid' ? { 'grid-template-columns': `repeat(auto-fill, minmax(${prefs().size}px, 1fr))` } : undefined}
			>
				<Key each={window.shown()} by={(item) => item.id}>
					{(item) => tile(item())}
				</Key>
				<i ref={window.sentinel} class='col-span-full h-px' />
				<WindowMore window={window} class={`${note} col-span-full px-0 py-0`} data-content-more />
			</div>
		)
	}

	/** The arrows, with the focus among the tiles (or on what is between them: a group's heading) */
	const walk = (event: KeyboardEvent) => {
		if (!event.key.startsWith('Arrow') || isTyping(event.target)) return
		ownKey(event)
		const scroller = event.currentTarget as HTMLElement
		const from = event.target as Element
		// what is drawn: a folded group's tiles stand nowhere
		const tiles = [...scroller.querySelectorAll<HTMLElement>('[data-content-item]')].filter((each) => each.getClientRects().length)
		const on = from.closest<HTMLElement>('[data-content-item]')
		let to: HTMLElement | undefined
		if (on)
			to =
				tiles[
					nextTile(
						tiles.map((each) => each.getBoundingClientRect()),
						tiles.indexOf(on),
						event.key
					)
				]
		else {
			// the first tile after a heading, going on; the last before it, going back
			const after = tiles.findIndex((each) => from.compareDocumentPosition(each) & Node.DOCUMENT_POSITION_FOLLOWING)
			const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown'
			to = forward ? tiles[after] : tiles[(after < 0 ? tiles.length : after) - 1]
		}
		if (!to) return
		to.focus({ preventScroll: true })
		to.scrollIntoView({ block: 'nearest' })
	}

	return (
		<div class='flex h-full flex-col bg-panel text-[13px] text-foreground' data-content-panel>
			<div class='flex flex-none flex-wrap items-center gap-2 border-b border-border px-3 py-2'>
				<div class='w-52'>
					<SearchField size='sm' placeholder='Find: a name, a group, a file' value={words()} onValue={setWords} data-content-search />
				</div>
				<Select
					size='sm'
					class='w-40'
					wide={false}
					value={group()}
					none='Everything'
					aria-label='A group'
					data-tip='One group of what goes on the map alone, or everything'
					options={groups()}
					onValue={setGroup}
				/>
				<Button
					size='icon-sm'
					variant={favouritesOnly() ? 'chosen' : 'default'}
					aria-pressed={favouritesOnly() ? 'true' : 'false'}
					tip='The favourites alone: a star on a picture makes one'
					aria-label='Favourites'
					onClick={() => setFavouritesOnly(!favouritesOnly())}
					data-content-favourites
				>
					<Icon name='favourite' size={14} />
				</Button>
				<span class='mx-1 h-5 w-px bg-border' />
				<span class={`${note} mt-0!`}>For</span>
				<div class='w-32'>
					<OwnerSelect client={props.editor} class='w-full' />
				</div>
				<RandomTurn client={props.editor} class='flex items-center gap-1.5' />
				<span class='flex-1' />
				<div class='flex w-28 items-center' data-tip='How big the pictures are'>
					<Slider
						value={prefs().size}
						min={CONTENT_SIZES.min}
						max={CONTENT_SIZES.max}
						step={4}
						show={false}
						onValue={(size) => setPrefs({ size })}
						class='w-full'
					/>
				</div>
				<Button
					size='icon-sm'
					variant={prefs().view === 'grid' ? 'chosen' : 'default'}
					tip='Pictures'
					aria-label='Pictures'
					onClick={() => setPrefs({ view: 'grid' })}
				>
					<Icon name='grid' size={14} />
				</Button>
				<Button
					size='icon-sm'
					variant={prefs().view === 'list' ? 'chosen' : 'default'}
					tip='A list'
					aria-label='A list'
					onClick={() => setPrefs({ view: 'list' })}
				>
					<Icon name='list' size={14} />
				</Button>
				<Button
					size='sm'
					tip="Every file: the map's own, the game's models, textures and sounds, and the shared ones, in the Assets panel. Drop files on it to take them in"
					onClick={() => props.editor.openAssets()}
					data-content-files
				>
					Files…
				</Button>
			</div>
			<div class='scroll-thin min-h-0 flex-1 overflow-y-auto px-3 py-2' data-content-tiles onKeyDown={walk}>
				<Show when={favoured().length}>
					<p class={`${title} mt-1 mb-2`}>Favourites</p>
					<div class='mb-2' data-content-favoured>
						<List each={favoured()} />
					</div>
				</Show>
				<Show when={recent().length}>
					<p class={`${title} mt-1 mb-2`}>Used last</p>
					<div class='mb-2' data-content-recent>
						<List each={recent()} />
					</div>
				</Show>
				<For each={group() || words() || favouritesOnly() ? [group() || 'Found'] : groups()}>
					{(name) => {
						const inGroup = () => (group() || words() || favouritesOnly() ? shown() : shown().filter((item) => item.group === name))
						// folded away and remembered, by game: not while searching, where what is found is shown
						const folded = () => !words() && !group() && !favouritesOnly() && closed().includes(name)
						return (
							<Show when={inGroup().length}>
								<Collapsible.Root open={!folded()} onOpenChange={(details) => fold(name, !details.open)} lazyMount data-content-group={name}>
									<Collapsible.Trigger class={`${title} mt-3 mb-2`}>
										<Collapsible.Indicator>▸</Collapsible.Indicator>
										{name} <span class='ml-1 font-mono font-normal tracking-normal tabular-nums'>{inGroup().length}</span>
									</Collapsible.Trigger>
									<Collapsible.Content>
										<List each={inGroup()} />
									</Collapsible.Content>
								</Collapsible.Root>
							</Show>
						)
					}}
				</For>
				<Show when={!shown().length}>
					<p class={note}>{favouritesOnly() && !favourites().size ? 'No favourites yet: a star on a picture makes one' : 'Nothing by that name'}</p>
				</Show>
			</div>
			<Show when={settingUp()} keyed>
				{(src) => <ModelSetup client={props.editor} src={src} onClose={() => setSettingUp(undefined)} />}
			</Show>
			<Show when={splitting()}>{(src) => <ModelSplit client={props.editor} src={src()} onClose={() => setSplitting(undefined)} />}</Show>
		</div>
	)
}

/** A thing of the drawer: its picture and its name, or a line of the list */
function Tile(props: {
	client: PanelClient
	item: ContentItem
	size: number
	list: boolean
	picked: boolean
	favourite: boolean
	onPick: () => void
	onFavourite: () => void
	onOpen: () => void
	onCarry: () => void
	/** A right click: what else there is to do with it, at that point of the screen */
	onMenu: (at: { x: number; y: number }) => void
}) {
	const dataHint = () => (props.client.data.fields('units', props.item.id.slice('type:'.length)).length ? '. A double click opens its data' : '')
	// a file of @v12-engine/assets says whose it is
	const from = () =>
		props.item.from ? `. From @v12-engine/assets (${props.item.from.group})${props.item.from.credit ? `, by ${props.item.from.credit}` : ''}` : ''
	// how many lighter levels of it there are (`npm run lod`), drawn from far
	const levels = () => {
		const model = props.item.kind === 'doodad' || props.item.kind === 'file' ? props.item.model?.src : undefined
		return model ? (props.client.assets.levelsOf(model)?.length ?? 0) : 0
	}
	const levelsHint = () => (levels() ? `. ${levels()} lighter level${levels() === 1 ? '' : 's'} of detail made, drawn from far` : '')
	const tip = () =>
		props.item.open
			? `${props.item.file ?? props.item.name}: a click opens it`
			: props.item.tool
				? `${props.item.name}: click, then click the map to put it down, or drag it into the scene${props.item.kind === 'type' ? `${dataHint()}${openHint(props.client.project)}` : ''}${levelsHint()}${from()}`
				: `${props.item.file}${props.item.file?.startsWith('models/') ? ': a double click sets it up as a unit' : ''}${levelsHint()}. A right click has the rest${from()}`
	return (
		<div
			class={cn('group relative cursor-pointer rounded-md border border-transparent transition-colors hover:bg-panel-raised', {
				[chosenClass]: props.picked
			})}
			role='button'
			aria-label={props.item.name}
			tabindex='0'
			data-content-item={props.item.id}
			data-tip={tip()}
			draggable={props.item.tool ? 'true' : 'false'}
			onDragStart={(event) => {
				if (!props.item.tool) return
				event.dataTransfer?.setData(DRAG_TYPE, JSON.stringify(props.item.tool))
				if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
				// used once the scene takes it (not now: the drawer is not to change under the drag)
				props.onCarry()
			}}
			onClick={(event) => {
				if (event.altKey && props.item.kind === 'type') props.client.openDefinition(props.item.id.slice('type:'.length))
				else props.onPick()
			}}
			onDblClick={() => props.onOpen()}
			onContextMenu={(event) => {
				event.preventDefault()
				props.onMenu({ x: event.clientX, y: event.clientY })
			}}
			onKeyDown={(event) => {
				if (event.key === 'Enter') props.onPick()
			}}
		>
			<Show
				when={props.list}
				fallback={
					<div class='grid gap-1.5 p-1 pb-1.5'>
						<Thumb
							client={props.client}
							name={props.item.name}
							icon={props.item.icon}
							model={props.item.model}
							glyph={props.item.symbol}
							size={props.size}
							class='aspect-square w-full'
						/>
						<span class='truncate text-center text-[13px]' data-tip={props.item.name}>
							{props.item.name}
						</span>
					</div>
				}
			>
				<div class='flex items-center gap-2 px-1 py-0.5'>
					<Thumb
						client={props.client}
						name={props.item.name}
						icon={props.item.icon}
						model={props.item.model}
						glyph={props.item.symbol}
						size={24}
						class='size-6 flex-none'
					/>
					<span class='min-w-0 flex-1 truncate'>{props.item.name}</span>
					<span class={`${note} mt-0! truncate`}>{props.item.file ?? props.item.group}</span>
				</div>
			</Show>
			<Show when={levels() && !props.list}>
				<span class='absolute top-0.5 left-1 text-[10px] text-muted-foreground tabular-nums' data-levels={levels()}>
					LOD {levels()}
				</span>
			</Show>
			<Button
				variant='bare'
				class={cn('absolute top-0.5 right-0.5 text-muted-foreground hover:text-accent', {
					'text-accent': props.favourite,
					'opacity-0 group-hover:opacity-100': !props.favourite
				})}
				aria-label={props.favourite ? 'A favourite: no more' : 'Make it a favourite'}
				aria-pressed={props.favourite}
				data-favourite
				onClick={(event) => {
					event.stopPropagation()
					props.onFavourite()
				}}
			>
				<Icon name='favourite' size={13} />
			</Button>
		</div>
	)
}
