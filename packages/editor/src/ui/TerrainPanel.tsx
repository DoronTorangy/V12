import { createSignal, For, onMount } from 'solid-js'
import { type ProjectAsset } from '#editor/editor/project'
import type { EditorClient, EditorTool } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import type { BrushTool } from '#editor/editor/MapEditor'
import { button } from '#editor/ui/looks'
import { BrushPanel } from './BrushPanel'
import { follow, BRUSH_GROUPS, title, css, openHint, control, sectionHead, swatch as swatchLook, swatches, swatchPicked, tiles } from './shared'
import { IconTile } from './IconTile'
import { Icon } from './icons'
import { Button, cn, filterBy } from '@v12-engine/client/kit'
import { Key } from '@solid-primitives/keyed'
import { Show } from 'solid-js'
import { pickFiles, Popover, TextField, useOverlays } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import { editGround, groundCss } from './GroundEditor'
import { BLOCKS_BUILD, BLOCKS_WALK } from '@v12-engine/engine'
import { styleColor } from '#editor/editor/foliageStyles'
import { FoliageStyles } from './FoliageStyles'
import { CellLayerLookSection, useCellLayersFile } from './CellLayerLook'
import { Fold } from './rows'
import { TerrainRulesFold } from './TerrainRulesFold'

/** Asks for a picture file, and hands it on: what "a picture…" opens (the kit's `pickFiles`, RV65) */
function pickPicture(then: (file: File) => void): void {
	void pickFiles({ accept: '.png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp' }).then(([file]) => file && then(file))
}

/**
 * The tiles to paint the ground with, as swatches: the game's, then the map's own grounds (their picture, and a right
 * click to rename, change or remove one). A click picks one, and the paint brush with it (the fill, when that is what
 * is picked). Past `limit` of them, a button with how many more opens them all, with their names, to find one by
 */
export function Swatches(props: {
	client: PanelClient
	class?: string
	/** How many tiles are shown before the button for the rest: all of them when left out. The one picked is always shown */
	limit?: number
	/** The tiles painted with last alone (`editor.recentTiles`), the latest first: a quick pick, with no Natural nor the rest */
	recent?: boolean
}) {
	const client = follow(props.client, 'tool', 'map')
	const overlays = useOverlays()
	const rename = async (id: string, name: string) => {
		// the kit's field (RV65), read as the dialog is answered; Enter answers it as Rename does
		let field: HTMLInputElement | undefined
		const answer = await overlays.openDialog({
			title: 'The name of the ground',
			body: () =>
				(
					<TextField
						size='sm'
						value={name}
						aria-label='Its name'
						ref={(element) => {
							field = element
							queueMicrotask(() => element.select())
						}}
						onKeyDown={(event) => {
							if (event.key === 'Enter')
								event.currentTarget.closest('[role=dialog]')?.querySelector<HTMLButtonElement>('[data-dialog-button=ok]')?.click()
						}}
					/>
				) as Node,
			buttons: [
				{ label: 'Cancel', value: 'cancel' },
				{ label: 'Rename', value: 'ok', variant: 'primary' }
			]
		})
		const named = field?.value.trim()
		if (answer === 'ok' && named) props.client.setGround(id, { name: named })
	}
	/** What a right click on a ground of the map's own has. A dialog opens once the menu has gone, or goes with it */
	const later = (open: () => void) => () => void setTimeout(open)
	const ownMenu = (tile: { id: string; name: string }) => [
		{ label: 'Adjust…', run: later(() => editGround({ kind: 'ground', id: tile.id })) },
		{ label: 'Rename…', run: later(() => void rename(tile.id, tile.name)) },
		{
			label: 'Another picture…',
			run: () => pickPicture((file) => void props.client.groundPicture(tile.id, file).then((done) => props.client.said(done)))
		},
		{
			label: 'Remove',
			danger: true,
			separator: true,
			run: later(async () => {
				const sure = await overlays.confirm({
					title: `Remove ${tile.name}?`,
					message: 'Where it is painted becomes unpainted. Undo brings it back',
					yes: 'Remove',
					danger: true
				})
				if (sure) props.client.removeGround(tile.id)
			})
		}
	]
	const isBrush = (brush: BrushTool) => {
		const current = client().tool.picked
		return current.kind === 'brush' && current.brush === brush
	}
	const painting = () => isBrush('paint') || isBrush('fill')
	const paint = (tile: number) => {
		props.client.tool.brush.tile = tile
		// a swatch keeps the fill when that is what is picked
		props.client.setTool({ kind: 'brush', brush: isBrush('fill') ? 'fill' : 'paint' })
	}
	type Tile = ReturnType<EditorClient['tiles']['at']> & {}
	const [more, setMore] = createSignal(false)
	const [words, setWords] = createSignal('')
	/** Those of the row: as many as `limit`, the one picked among them (in the place of the last, where it is past them) */
	const shown = (): Tile[] => {
		const all = client().tiles
		if (props.recent) {
			const byIndex = new Map(all.map((tile) => [tile.index, tile]))
			return props.client.recentTiles.list().flatMap((index) => byIndex.get(index) ?? [])
		}
		if (props.limit === undefined || all.length <= props.limit) return all
		const first = all.slice(0, props.limit)
		const picked = all.find((tile) => tile.index === client().tool.brush.tile)
		if (picked && !first.includes(picked)) first[first.length - 1] = picked
		return first
	}
	const hidden = () => (props.recent ? 0 : client().tiles.length - shown().length)
	/** The tiles the words typed find, in their order (the kit's `filterBy`: a typo's nearest when none has them) */
	const found = () => filterBy(client().tiles, words(), (tile) => `${tile.name} ${tile.id}`)
	/** A tile picked from the list of every one: painted with, and the list goes */
	const pick = (index: number) => {
		paint(index)
		setMore(false)
	}
	/** A swatch of a tile, which it reads as it changes (its look, adjusted, its name) */
	const swatch = (tile: () => Tile, inList = false) => (
		<Button
			variant='bare'
			class={cn(swatchLook, { [swatchPicked]: painting() && client().tool.brush.tile === tile().index, 'size-full': inList })}
			style={
				tile().picture
					? {
							'background-image': `url("${tile().picture}")`,
							'background-size': 'cover',
							'background-position': 'center',
							'background-color': css(tile().color),
							// as the ground draws it: tinted, brighter, greyer
							...groundCss(tile().adjust)
						}
					: { background: css(tile().color) }
			}
			tip={`${tile().own ? `${tile().name}: the map's own. A right click adjusts, renames, changes or removes it` : `${tile().name}${openHint(props.client.project)}`}${tile().speed !== undefined ? ` · walked at ×${tile().speed}` : ''}`}
			aria-label={tile().name}
			data-own-ground={tile().own && !inList ? tile().id : undefined}
			onClick={(e) => (e.altKey && !tile().own ? props.client.openDefinition(tile().id) : inList ? pick(tile().index) : paint(tile().index))}
			onContextMenu={(event) => {
				if (!tile().own) return
				event.preventDefault()
				overlays.openMenu({ x: event.clientX, y: event.clientY }, ownMenu(tile()))
			}}
		/>
	)
	return (
		<div class={props.class ?? swatches} data-swatches={props.recent ? undefined : ''} data-recent-tiles={props.recent ? '' : undefined}>
			{/* no paint: what the slope and the height make of the ground */}
			<Show when={!props.recent}>
				<Button
					variant='bare'
					class={cn(swatchLook, { [swatchPicked]: painting() && client().tool.brush.tile === 0 })}
					style={{ background: 'linear-gradient(135deg, #5c8f3d 50%, #8c887f 50%)' }}
					tip='Natural: grass, dirt on slopes, rock on cliffs'
					aria-label='Natural'
					onClick={() => paint(0)}
				/>
			</Show>
			{/* the game's tiles, then the map's own grounds: as many as there is room for, and the one picked */}
			<Key each={shown()} by={(tile) => tile.index}>
				{(tile) => swatch(tile)}
			</Key>
			<Show when={hidden() > 0}>
				<Popover
					open={more()}
					onOpen={setMore}
					placement='bottom-end'
					class='grid w-[300px] gap-2 p-2'
					trigger={
						<Button
							variant='bare'
							class={`${button} aspect-square min-w-[22px] text-[12px] text-muted-foreground`}
							tip={`Every ground: ${hidden()} more`}
							aria-label={`Every ground: ${hidden()} more`}
							data-more-grounds
						>
							+{hidden()}
						</Button>
					}
				>
					<SearchField
						size='sm'
						placeholder='Find a ground'
						aria-label='Find a ground'
						value={words()}
						onValue={setWords}
						autofocus
						data-grounds-search
					/>
					<div class='scroll-thin grid max-h-[320px] gap-px overflow-y-auto' data-grounds-list>
						<For each={found()} fallback={<p class='px-1 text-[12px] text-muted-foreground'>None by that name</p>}>
							{(tile) => (
								<div class='flex items-center gap-2 px-1 py-0.5 hover:bg-panel-raised'>
									<div class='size-[26px] flex-none'>{swatch(() => tile, true)}</div>
									<Button
										variant='bare'
										class={cn('min-w-0 flex-1 truncate text-left text-[13px]', {
											'text-accent': painting() && client().tool.brush.tile === tile.index
										})}
										onClick={() => pick(tile.index)}
									>
										{tile.name}
									</Button>
									<Show when={tile.own}>
										<span class='flex-none text-[11px] text-muted-foreground'>the map's</span>
									</Show>
								</div>
							)}
						</For>
					</div>
				</Popover>
			</Show>
		</div>
	)
}

/**
 * The pictures there are to paint the ground with that are no ground yet: the project's textures and those of
 * `@v12-engine/assets` (its ground group: grass, dirt, mud…), each a swatch of its picture. A click makes it a ground of
 * the map (`groundFromTexture`, the map keeping it by its path) and picks it to paint with. Those the game's tiles or
 * the map's grounds are already are not shown again. Only while developing: the dev server lists them
 */
export function PictureSwatches(props: { client: PanelClient }) {
	const client = follow(props.client, 'files', 'map', 'assets')
	const [pictures, setPictures] = createSignal<ProjectAsset[]>([])
	onMount(() => {
		if (!props.client.project.has()) return
		void props.client.project.listAssets(props.client.assets.folder).then(
			({ own, shared }) => setPictures([...own, ...shared].filter((asset) => asset.kind === 'texture')),
			() => undefined
		)
	})
	/** By their path in `textures/`, those that are no ground of the game's or the map's yet */
	const shown = () => {
		const c = client()
		const taken = new Set([
			...Object.values(c.view.ground?.tiles ?? {}).flatMap((look) => (look.texture ? [look.texture] : [])),
			...c.doc.look.ownTiles.flatMap((tile) => (tile.texture ? [tile.texture] : []))
		])
		return pictures()
			.map((asset) => ({ ...asset, texture: asset.path.slice('textures/'.length) }))
			.filter((asset) => !taken.has(asset.texture))
	}
	const nameOf = (texture: string) => {
		const stem = texture
			.replace(/^.*\//, '')
			.replace(/\.[^.]+$/, '')
			.replace(/[_-]+/g, ' ')
		return stem.charAt(0).toUpperCase() + stem.slice(1)
	}
	const take = async (texture: string) => {
		const made = props.client.said(await props.client.groundFromTexture(texture, nameOf(texture)))
		if (made.ok) props.client.setTool({ kind: 'brush', brush: 'paint' })
	}
	return (
		<Show when={shown().length}>
			<p class='mt-1.5 mb-1 text-[12px] text-muted-foreground'>Pictures to paint with</p>
			<div class={swatches} data-picture-swatches>
				<For each={shown()}>
					{(asset) => (
						<Button
							variant='bare'
							class={swatchLook}
							style={{ 'background-image': `url("${props.client.assets.textureUrl(asset.texture)}")`, 'background-size': 'cover' }}
							tip={`${nameOf(asset.texture)}${asset.group ? `, from @v12-engine/assets (${asset.group})` : ''}: a click makes it a ground of the map and paints with it`}
							aria-label={nameOf(asset.texture)}
							onClick={() => void take(asset.texture)}
						/>
					)}
				</For>
			</div>
		</Show>
	)
}

/**
 * The game's layers of cells (`CellLayerDef`): a button for each value of each to paint it with (the game's and the
 * map's own styles), and one to take the layer away under the brush. The layer painted shows over the ground in its
 * colour while its brush is picked. A layer of grass or bushes has its Patch tool and its styles too (`FoliageStyles`)
 */
function CellLayers(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'tool', 'data', 'files')
	const painting = (layer: string, value: number) => {
		const { picked: tool, brush } = client().tool
		return tool.kind === 'brush' && tool.brush === 'cells' && brush.cellLayer === layer && (brush.cellValue ?? 1) === value
	}
	const rgb = (color: readonly number[] | undefined) => (color ? `rgb(${color.map((each) => Math.round(each * 255)).join(' ')})` : 'transparent')
	// the game's cellLayers.json, one for every layer's Look
	const cells = useCellLayersFile(props.client)
	return (
		<section data-cell-layers>
			<For each={client().cellLayers}>
				{(layer) => (
					<>
						<h3 class={sectionHead}>
							<span class={title}>{layer.name}</span>
						</h3>
						<div class={tiles} data-tip={layer.description}>
							<For each={(client(), props.client.styles.rows(layer.id))}>
								{(value) => (
									<IconTile
										icon='brush.cells'
										label={value.name}
										hint={layer.description ?? `Paints ${value.name.toLowerCase()} under the brush`}
										dot={rgb(styleColor(props.client.styles.layer(layer.id) ?? layer, value))}
										picked={painting(layer.id, value.value)}
										data-paint-cells={`${layer.id}:${value.value}`}
										onClick={() => props.client.paintCells(layer.id, value.value)}
									/>
								)}
							</For>
							<IconTile
								icon='brush.clear'
								label={`No ${layer.name.toLowerCase()}`}
								hint={`Takes ${layer.name.toLowerCase()} away under the brush`}
								dot={rgb(layer.color)}
								picked={painting(layer.id, 0)}
								data-paint-cells={`${layer.id}:0`}
								onClick={() => props.client.paintCells(layer.id, 0)}
							/>
						</div>
						<Show when={(client(), props.client.styles.isFoliage(layer.id))}>
							<FoliageStyles client={props.client} layer={layer} cells={cells} />
						</Show>
						{/* one fold a layer: of its name too where the game has more than one */}
						<Fold title={client().cellLayers.length > 1 ? `Grass and bushes: ${layer.name}` : 'Grass and bushes'} icon='brush.cells'>
							<CellLayerLookSection client={props.client} layer={layer.id} name={layer.name} cells={cells} />
						</Fold>
					</>
				)}
			</For>
		</section>
	)
}

/** What the pathing brush keeps off the ground, and how each is shown while it is picked */
const PATHING = [
	{
		value: BLOCKS_BUILD,
		name: 'No building',
		icon: 'pathing.no-building',
		color: 'rgb(240 200 40)',
		tip: 'Nothing is built here: units still walk it'
	},
	{ value: BLOCKS_WALK, name: 'Wall', icon: 'pathing.wall', color: 'rgb(200 30 200)', tip: 'An invisible wall: nothing walks or builds here' },
	{ value: 0, name: 'Clear', icon: 'brush.clear', color: undefined, tip: 'Takes away what was kept off by hand here (what scenery keeps off stays)' }
]

/**
 * What is kept off the ground by hand (`GameMap.pathing`): no-build zones and invisible walls, painted with a brush.
 * What is painted shows over the ground while the brush is picked
 */
function Pathing(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const painting = (value: number) => {
		const { picked: tool, brush } = client().tool
		return tool.kind === 'brush' && tool.brush === 'pathing' && (brush.pathing ?? BLOCKS_WALK) === value
	}
	return (
		<section data-pathing>
			<h3 class={sectionHead}>
				<span class={title}>Pathing</span>
			</h3>
			<div class={tiles}>
				<For each={PATHING}>
					{(kind) => (
						<IconTile
							icon={kind.icon}
							label={kind.name}
							hint={kind.tip}
							dot={kind.color}
							picked={painting(kind.value)}
							data-paint-pathing={kind.value}
							onClick={() => props.client.paintPathing(kind.value)}
						/>
					)}
				</For>
			</div>
		</section>
	)
}

/**
 * The ground, shaped and painted: every brush by its name (height, cliffs, water, things, paint), and what the one
 * picked can be set to. The same brushes are on the strip of tools in the scene, by their icons
 */
export function TerrainPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool', 'map')
	const tool = () => client().tool.picked
	const isBrush = (brush: BrushTool) => {
		const current = tool()
		return current.kind === 'brush' && current.brush === brush
	}
	const use = (next: EditorTool) => props.client.setTool(next)
	return (
		<aside class='relative h-full overflow-y-auto bg-panel px-3 py-2.5 text-[13px] text-foreground' data-terrain-panel>
			<section>
				<h3 class={sectionHead}>
					<span class={title}>Paint</span>
				</h3>
				{/* two rows of them, Natural first and the button for the rest last */}
				<Swatches client={props.client} limit={14} />
				{/* the tiles painted with last, to pick one again: shown once there is one */}
				<Show when={(client(), props.client.recentTiles.list().length > 0)}>
					<div class='mt-1.5 flex items-center gap-2'>
						<span class='flex-none text-[11px] text-muted-foreground'>Recent</span>
						<Swatches client={props.client} recent class='flex flex-wrap gap-[3px] [&>button]:size-[22px]' />
					</div>
				</Show>
				<PictureSwatches client={props.client} />
				<p class='mt-2 mb-1 text-[12px] text-muted-foreground'>New ground, of the map's own</p>
				<div class='grid grid-cols-3 gap-1'>
					<Button
						variant='bare'
						class={cn(control, 'flex items-center justify-center gap-1 truncate text-[11px]')}
						tip="New ground from a picture: a ground of the map's own, to paint with, of a PNG, JPEG or WebP picture repeated over the ground. The map brings it with it"
						aria-label='New ground from a picture…'
						data-new-ground
						onClick={() =>
							// made: picked to paint with, and open to be adjusted
							pickPicture(
								(file) =>
									void props.client
										.groundFromPicture(file)
										.then((made) => (made.ok ? editGround({ kind: 'ground', id: made.value.id }) : props.client.say(made.why)))
							)
						}
					>
						<Icon name='ground.picture' size={14} class='flex-none' />
						From a picture
					</Button>
					<Button
						variant='bare'
						class={cn(control, 'flex items-center justify-center gap-1 truncate text-[11px]')}
						tip="New ground from a pattern: a ground of the map's own made in code, a pattern (grass, dirt, gravel...) in colours of your own, with no file"
						aria-label='New ground from a pattern…'
						data-new-pattern
						onClick={() => {
							const made = props.client.said(props.client.groundFromPattern())
							if (made.ok) editGround({ kind: 'ground', id: made.value.id })
						}}
					>
						<Icon name='ground.pattern' size={14} class='flex-none' />
						From a pattern
					</Button>
					<Button
						variant='bare'
						class={cn(control, 'flex items-center justify-center gap-1 truncate text-[11px]')}
						tip="New ground mixed of two: a ground of the map's own mixed of two others, in patches (rocky grass, mud with puddles). The one painted with now, and another"
						aria-label='New ground mixed of two…'
						data-new-mix
						onClick={() => {
							const tiles = props.client.tiles
							const first = tiles.find((tile) => tile.index === props.client.tool.brush.tile) ?? tiles[0]
							const second = tiles.find((tile) => tile !== first)
							if (!first || !second) return
							const made = props.client.said(props.client.groundFromMix(first.id, second.id))
							if (made.ok) editGround({ kind: 'ground', id: made.value.id })
						}}
					>
						<Icon name='ground.mix' size={14} class='flex-none' />
						Mix of two
					</Button>
				</div>
				<div class={`${tiles} mt-2`}>
					<IconTile
						icon='brush.paint'
						label='Brush'
						hint='Paints under the brush'
						picked={isBrush('paint')}
						onClick={() => use({ kind: 'brush', brush: 'paint' })}
					/>
					<IconTile
						icon='brush.fill'
						label='Fill'
						hint='A click fills the patch it is on: the cells with the same paint, on the same level, as far as they go'
						picked={isBrush('fill')}
						onClick={() => use({ kind: 'brush', brush: 'fill' })}
					/>
				</div>
			</section>
			<For each={BRUSH_GROUPS}>
				{(group) => (
					<section>
						<h3 class={sectionHead}>
							<span class={title}>{group.name}</span>
							<span class='ml-auto text-[12px] text-accent'>{group.brushes.find((brush) => isBrush(brush.brush))?.label}</span>
						</h3>
						<div class={tiles}>
							<For each={group.brushes}>
								{(brush) => (
									<IconTile
										icon={`brush.${brush.brush}`}
										label={brush.label}
										hint={brush.hint}
										picked={isBrush(brush.brush)}
										onClick={() => use({ kind: 'brush', brush: brush.brush })}
									/>
								)}
							</For>
						</div>
					</section>
				)}
			</For>
			<Show when={client().cellLayers.length}>
				<CellLayers client={props.client} />
			</Show>
			<Pathing client={props.client} />
			<TerrainRulesFold client={props.client} />
			<Show when={tool().kind === 'brush'}>
				<BrushPanel client={props.client} />
			</Show>
		</aside>
	)
}
