import { createSignal, For, Index, Show } from 'solid-js'
import { MAP_CREEPS, MAP_NEUTRAL } from '@v12-engine/engine'
import type { EditorTool } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { campTypes } from '#editor/editor/palette'
import {
	follow,
	typeName,
	toolButton,
	row,
	rowName,
	h3,
	grid,
	openHint,
	note,
	chips,
	chip,
	createDoodadGroups,
	foldTitle,
	listRow,
	listRowPicked,
	chosen as chosenClass,
	css
} from './shared'
import { Thumb } from './Thumb'
import { DECAL_HINT, decalLookName } from './DecalFields'
import { assetDrop } from './assetDrop'
import { typePicture } from '#editor/editor/content'
import { prefabPicture } from '#editor/editor/prefabPicture'
import { Button, createReorder, Label, reorderLine, useOverlays } from '@v12-engine/client/kit'

/** Lines of a list, from one edge of the panel to the other */
const rows = '-mx-3 grid'
import { Icon } from './icons'
import { createFold } from './rows'
import { cn } from '@v12-engine/client/kit'
import { Collapsible } from '@v12-engine/client/kit'
import { Checkbox, NumberField, Select } from '@v12-engine/client/kit'
import { SearchField } from '@v12-engine/client/kit'
import { filterBy } from '@v12-engine/client/kit'

/**
 * What is dragged from a palette into the scene: the tool that puts it down, for the scene to use where it is dropped
 *
 * @beta
 */
export const DRAG_TYPE = 'application/x-editor-tool'
const carry = (event: DragEvent, tool: EditorTool) => {
	event.dataTransfer?.setData(DRAG_TYPE, JSON.stringify(tool))
	if (event.dataTransfer) event.dataTransfer.effectAllowed = 'copy'
}

/**
 * Whose what is put down is: a player, nobody, or the creeps. A group of the palette may say otherwise
 *
 * @beta
 */
export function OwnerSelect(props: { client: PanelClient; class?: string }) {
	const client = follow(props.client, 'map', 'tool')
	return (
		<Select
			searchable
			size='sm'
			class={props.class ?? 'min-w-0 flex-1'}
			value={String(client().tool.placing.owner)}
			aria-label='Whose'
			data-tip='Whose what is put down is: a player, nobody (neutral) or the creeps. Type to find one'
			options={[
				{ value: String(MAP_NEUTRAL), label: 'Neutral' },
				...client().map.players.map((player) => ({ value: String(player.id), label: player.name })),
				{ value: String(MAP_CREEPS), label: 'Creeps' }
			]}
			onValue={(value) => {
				props.client.tool.placing.owner = Number(value)
				props.client.changes.mark('tool')
			}}
		/>
	)
}

/**
 * Each one put down gets a turn and a size of its own
 *
 * @beta
 */
export function RandomTurn(props: { client: PanelClient; class?: string }) {
	const client = follow(props.client, 'tool')
	return (
		<Label
			class={props.class ?? row}
			data-tip='Each one put down gets a turn of its own, and a size of its own up to as much bigger or smaller as is set'
		>
			<Checkbox
				checked={client().tool.placing.randomTurn}
				onValue={(checked) => {
					props.client.tool.placing.randomTurn = checked
					props.client.changes.mark('tool')
				}}
			/>
			<span class='text-muted-foreground'>Turned any way</span>
			<span class={`${note} mt-0!`}>size ±</span>
			<NumberField
				size='sm'
				class='w-16'
				min={0}
				max={0.9}
				step={0.05}
				value={client().tool.placing.randomSize}
				onValue={(value) => {
					props.client.tool.placing.randomSize = value
					props.client.changes.mark('tool')
				}}
			/>
		</Label>
	)
}

/**
 * What can be put down on the map: the game's units by the groups of its palette, scenery, decals, prefabs and creep camps.
 * A click picks one to put down where the map is clicked, a drag puts it where it is dropped
 */
export function PlacePanel(props: { client: PanelClient }) {
	// (the prefs too: the groups' order is kept with them, `movePaletteGroup`)
	const client = follow(props.client, 'tool', 'map', 'files', 'registries', 'prefs')
	const overlays = useOverlays()
	const tool = () => client().tool.picked
	const use = (next: EditorTool) => props.client.setTool(next)
	const palette = () => client().palette()
	// a group dragged by its title to another place among them, kept with the prefs
	const reorder = createReorder({ onReorder: (from, to) => props.client.movePaletteGroup(from, to) })
	// what camps are made of: the groups that say so, not one of a name
	const creeps = () => campTypes(palette())
	// two of the game's first creep to start with, to add to and take from
	const [camp, setCamp] = createSignal<string[]>(creeps().length ? [creeps()[0].id, creeps()[0].id] : [])
	const name = (type: string) => typeName(props.client, type)

	return (
		<aside class='h-full overflow-auto bg-panel px-3 py-2.5 text-[13px] text-foreground' data-place-panel>
			<Label class={row}>
				<span class={rowName}>For</span>
				<OwnerSelect client={props.client} />
			</Label>
			<RandomTurn client={props.client} />
			<div>
				<For each={palette()}>
					{(group, index) => {
						// open or folded as it was left
						const fold = createFold(`Place: ${group.name}`, true)
						return (
							<Collapsible.Root
								class={cn('mt-1', reorderLine(reorder.lineAt(index())))}
								open={fold.open()}
								onOpenChange={fold.onOpenChange}
								data-palette-group={group.name}
								{...reorder.target(index())}
							>
								<Collapsible.Trigger class={foldTitle} data-tip='Drag to another place among the groups' {...reorder.handle(index())}>
									<Collapsible.Indicator>
										<Icon name='submenu' size={14} />
									</Collapsible.Indicator>
									{group.name}
								</Collapsible.Trigger>
								<Collapsible.Content>
									<div class={rows}>
										<For each={client().placeable(group)}>
											{(def) => {
												const chosen = () => {
													const current = tool()
													return current.kind === 'place' && current.type === def.id
												}
												// what belongs to nobody stays that way, creeps belong to the creeps: as the group says
												const placing = (): EditorTool => ({
													kind: 'place',
													type: def.id,
													owner: props.client.ownerFrom(group, def, props.client.tool.placing.owner)
												})
												return (
													<Button
														variant='bare'
														class={cn(listRow, 'h-[34px] gap-2.5', { [listRowPicked]: chosen() })}
														tip={`Put down a ${def.name}, or drag it into the scene. [ and ] turn it, right-click to stop${openHint(props.client.project)}`}
														draggable='true'
														onDragStart={(e) => carry(e, placing())}
														onClick={(e) => (e.altKey ? props.client.openDefinition(def.id) : use(placing()))}
													>
														<Thumb client={props.client} name={def.name} glyph='unit' {...typePicture(props.client, def.id)} size={24} class='size-6 flex-none' />
														<span class='truncate'>{def.name}</span>
													</Button>
												)
											}}
										</For>
									</div>
								</Collapsible.Content>
							</Collapsible.Root>
						)
					}}
				</For>

				<DoodadPalette client={props.client} />

				<DecalPalette client={props.client} />

				<Show when={client().prefabs.size}>
					<section>
						<h3 class={h3}>Prefabs</h3>
						<div class={rows}>
							<For each={[...client().prefabFiles.keys()].sort()}>
								{(prefab) => (
									<Button
										variant='bare'
										class={cn(listRow, 'items-center gap-2', {
											[listRowPicked]: tool().kind === 'prefab' && (tool() as { name: string }).name === prefab
										})}
										tip={`Put ${prefab} down where you click, as an instance that follows the prefab, or drag it into the scene. Right click: edit, rename, copy, delete`}
										draggable='true'
										onDragStart={(e) => carry(e, { kind: 'prefab', name: prefab })}
										onClick={() => use({ kind: 'prefab', name: prefab })}
										onContextMenu={(e) => {
											e.preventDefault()
											overlays.openMenu({ x: e.clientX, y: e.clientY }, [
												{ label: 'Edit the prefab on its own stage', run: () => void props.client.said(props.client.clipboard.editPrefab(prefab)) },
												{ label: 'Rename, or tag…', run: () => props.client.askPrefabName('rename', prefab) },
												{ label: 'Copy under another name…', run: () => props.client.askPrefabName('duplicate', prefab) },
												{ label: 'Make a variant of it…', run: () => props.client.askPrefabName('variant', prefab) },
												{ label: 'Select every instance on the map', run: () => props.client.clipboard.selectPrefabInstances(prefab) },
												{
													label: 'Delete the prefab',
													danger: true,
													run: async () => void props.client.said(await props.client.clipboard.deletePrefab(prefab))
												}
											])
										}}
									>
										<img
											src={prefabPicture(client().prefabFiles.get(prefab)!, client().registry)}
											alt=''
											class='size-7 flex-none rounded'
											draggable={false}
										/>
										<span class='truncate'>{prefab}</span>
										<span class={cn(note, 'ml-auto')}>v{client().prefabFiles.get(prefab)!.version}</span>
									</Button>
								)}
							</For>
						</div>
					</section>
				</Show>

				<Show when={client().doc.info.hasCamps}>
					<section>
						<h3 class={h3}>Creep camp</h3>
						<div class={chips}>
							<Index each={camp()}>
								{(type, index) => (
									<Button variant='bare' class={chip} tip='Take out' onClick={() => setCamp(camp().filter((_, i) => i !== index))}>
										{name(type())} ×
									</Button>
								)}
							</Index>
						</div>
						<div class={grid}>
							<For each={creeps()}>
								{(def) => (
									<Button
										variant='bare'
										class={cn(toolButton, 'truncate')}
										onClick={() => setCamp([...camp(), def.id])}
										tip={`A ${def.name} more in the camp`}
									>
										+ {def.name}
									</Button>
								)}
							</For>
							<For each={client().map.randomGroups ?? []}>
								{(group) => (
									<Button
										variant='bare'
										class={cn(toolButton, 'truncate')}
										tip='One of this random group, drawn when the game starts'
										onClick={() => setCamp([...camp(), `@${group.name}`])}
									>
										+ any {group.name}
									</Button>
								)}
							</For>
						</div>
						<Button
							variant='bare'
							class={cn(toolButton, 'mt-[3px]', { [chosenClass]: tool().kind === 'camp' })}
							disabled={!camp().length}
							tip='The camp made above, put down where the map is clicked'
							onClick={() => use({ kind: 'camp', units: camp() })}
						>
							Place camp
						</Button>
					</section>
				</Show>
			</div>
		</aside>
	)
}

/**
 * The models that can be put down as scenery, by where they are from (`createDoodadGroups`): the game's list, the
 * map's own, the game's files, the groups of `@v12-engine/assets` (Nature first) and the shared folder
 */
function DoodadPalette(props: { client: PanelClient; class?: string; open?: boolean }) {
	const client = follow(props.client, 'tool')
	const all = createDoodadGroups(client)
	const [search, setSearch] = createSignal('')
	const groups = () => {
		return all()
			.map((group) => ({ name: group.name, models: filterBy(group.models, search(), (model) => `${group.name} ${model}`) }))
			.filter((group) => group.models.length)
	}
	const tool = () => client().tool.picked
	const fold = createFold('Place: Doodads', props.open ?? true)
	return (
		<Show when={all().length}>
			<section class={props.class}>
				<Collapsible.Root class='mt-1' lazyMount open={fold.open()} onOpenChange={fold.onOpenChange}>
					<Collapsible.Trigger class={foldTitle}>
						<Collapsible.Indicator>
							<Icon name='submenu' size={14} />
						</Collapsible.Indicator>
						Doodads
					</Collapsible.Trigger>
					<Collapsible.Content>
						<p class={note}>Scenery: no unit of the rules, turned and stretched any way. Click to put one down, [ and ] turn it</p>
						<SearchField class='my-1' placeholder='Search: a name, or a group (nature)' value={search()} onValue={setSearch} data-doodad-search />
						<div class='scroll-thin -mx-3 max-h-[320px] overflow-y-auto' data-doodad-palette>
							<For each={groups()}>
								{(group) => (
									<>
										<p class={`${note} mt-1.5! mb-0.5 px-3`} data-doodad-group={group.name}>
											{group.name} <span class='tabular-nums'>{group.models.length}</span>
										</p>
										<div class='grid'>
											<For each={group.models}>
												{(model) => (
													<Button
														variant='bare'
														class={cn(listRow, {
															[listRowPicked]: tool().kind === 'doodad' && (tool() as { model: string }).model === model
														})}
														tip={`${model}: click, or drag it into the scene`}
														draggable='true'
														onDragStart={(e) => carry(e, { kind: 'doodad', model })}
														onClick={() => props.client.setTool({ kind: 'doodad', model })}
													>
														<span class='truncate'>{model.slice(model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')}</span>
													</Button>
												)}
											</For>
										</div>
									</>
								)}
							</For>
							<Show when={!groups().length}>
								<p class={`${note} px-3`}>Nothing by that name</p>
							</Show>
						</div>
					</Collapsible.Content>
				</Collapsible.Root>
			</section>
		</Show>
	)
}

/**
 * The decal looks of the game (`GameView.ground.decals`) to lay on the map: a click picks the decal tool with one, a
 * drag lays one where it is dropped, and a picture of the Assets panel dropped on the list is a look of its own
 */
function DecalPalette(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const looks = () => Object.entries(client().options.view.ground?.decals ?? {})
	const picked = () => {
		const tool = client().tool.picked
		return tool.kind === 'decal' ? tool.look : undefined
	}
	const pick = (look: string) => props.client.setTool({ kind: 'decal', look })
	const fold = createFold('Place: Decals', true)
	return (
		<section {...assetDrop(['texture'], pick)} data-decal-palette>
			<Collapsible.Root class='mt-1' lazyMount open={fold.open()} onOpenChange={fold.onOpenChange}>
				<Collapsible.Trigger class={foldTitle}>
					<Collapsible.Indicator>
						<Icon name='submenu' size={14} />
					</Collapsible.Indicator>
					Decals
				</Collapsible.Trigger>
				<Collapsible.Content>
					<p class={note}>Marks on the ground: scorches, blood, a road’s ruts, runes. Drop a picture from the Assets panel here for one of its own</p>
					<div class='-mx-3 grid'>
						<For each={looks()}>
							{([id, look]) => (
								<Button
									variant='bare'
									class={cn(listRow, { [listRowPicked]: picked() === id })}
									tip={`${look.name ?? id}: ${DECAL_HINT}`}
									draggable='true'
									onDragStart={(event) => carry(event, { kind: 'decal', look: id })}
									onClick={() => pick(id)}
									data-decal-look={id}
								>
									<span class='size-3.5 flex-none rounded-full border border-border' style={{ background: css(look.tint ?? [1, 1, 1]) }} />
									<span class='truncate'>{look.name ?? id}</span>
								</Button>
							)}
						</For>
						<Show when={picked() && !looks().some(([id]) => id === picked())}>
							<Button variant='bare' class={cn(listRow, listRowPicked)} tip={DECAL_HINT} onClick={() => pick(picked()!)} data-decal-look={picked()}>
								<Icon name='assets' size={14} />
								<span class='truncate'>{decalLookName(props.client, picked()!)}</span>
							</Button>
						</Show>
					</div>
					<Show when={!looks().length}>
						<p class={note}>The game has no decal looks of its own (its view’s ground decals): drop a picture here</p>
					</Show>
				</Collapsible.Content>
			</Collapsible.Root>
		</section>
	)
}
