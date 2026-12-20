import { For, type JSX, Match, Show, Switch } from 'solid-js'
import type { ToolState } from '#editor/editor/toolState'
import type { EditorClient, EditorTool } from '#editor/editor/EditorClient'
import type { PatchShape } from '#editor/editor/tools/types'
import { type EraseKind, kindPlural, type Symmetry } from '#editor/editor/MapEditor'
import { SYMMETRY_NAMES } from '#editor/editor/menus'
import { chosen as chosenClass } from '#editor/ui/looks'
import { Button, Label, Popover } from '@v12-engine/client/kit'
import { hasOwn, OwnPiece } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Checkbox, NumberField, SearchSelect, Select, Slider } from '@v12-engine/client/kit'
import { BrushPanel, CLEARS_TIP, clearing } from './BrushPanel'
import { Icon } from './icons'
import { LightPanel, RegionPanel, PointPanel, PathPanel } from './MarkerPanels'
import { MapFxPanel } from './MapEffectPanels'
import { decalLookName } from './DecalFields'
import { DataFields } from './rows'
import { MeasurePanel } from './Measures'
import { OwnerSelect, RandomTurn } from './PlacePanel'
import { SelectPanel } from './SelectPanel'
import { Swatches } from './TerrainPanel'
import { control, keyOf, REGION_SHAPES, typeName, follow } from './shared'

/** How the Patch tool picks cells, on the bar over the scene */
const PATCH_SHAPES: { shape: PatchShape; label: string; hint: string }[] = [
	{ shape: 'rect', label: 'Rectangle', hint: 'Drag out a rectangle of cells' },
	{ shape: 'circle', label: 'Circle', hint: 'Drag out a circle of cells, from its middle' },
	{ shape: 'polygon', label: 'Polygon', hint: 'Click its corners; a click on the first closes it' },
	{ shape: 'wand', label: 'Wand', hint: 'A click picks the patch under it: the cells that touch' },
	{ shape: 'style', label: 'By style', hint: 'A click picks every cell of the style under it' }
]
import { maxBrushRadius } from '#editor/editor/MapEditor'

/*
 * What the picked tool can be set to, as a slim bar over the top of the scene (S22): a brush's size and strength, the
 * handles' steps, whose what is put down is. What does not fit a bar (where the paint goes, what is scattered, the
 * list of regions) is the whole panel of the tool, a press on the three dots away, and in the Terrain and Markers
 * panels of the rails.
 */

/** The whole panel of each tool that has more to set than the bar shows */
const MORE: Partial<Record<EditorTool['kind'], (props: { client: EditorClient }) => JSX.Element>> = {
	select: SelectPanel,
	brush: BrushPanel,
	region: RegionPanel,
	point: PointPanel,
	light: LightPanel,
	effect: MapFxPanel,
	path: PathPanel,
	measure: MeasurePanel
}

const group = 'flex items-center gap-1.5 whitespace-nowrap'
const dim = 'text-faint-foreground'
const divider = 'h-[18px] w-px bg-border'

/** A slider of the bar, with what it sets said before it and its value after */
function Amount(props: {
	label: string
	tip?: string
	value: number
	min: number
	max: number
	step: number
	show?: string
	onValue: (value: number) => void
}) {
	return (
		<Label class={group} data-tip={props.tip}>
			<span class={dim}>{props.label}</span>
			<Slider show={false} class='w-[84px]' min={props.min} max={props.max} step={props.step} value={props.value} onValue={props.onValue} />
			<span class='w-7 font-mono text-[12px] text-foreground tabular-nums'>{props.show ?? props.value}</span>
		</Label>
	)
}

/**
 * The brushes kept by name (EQ5, `EditorPrefs.brushes`): one picked again (the brush and how it is set), a new name
 * typed keeps the brush as it is under it, Save keeps it over the one it is set as (a new one when none), × forgets it
 */
function BrushPresets(props: { client: EditorClient }) {
	const client = follow(props.client, 'tool', 'prefs')
	const presets = () => client().brushPresets()
	/** The brush kept that the brush picked is set as now, if one is */
	const current = () => {
		const { picked, brush } = client().tool
		if (picked.kind !== 'brush') return undefined
		return presets().find(
			(each) =>
				each.kind === picked.brush &&
				each.size === brush.radius &&
				each.strength === brush.strength &&
				each.softness === (brush.softness ?? 1) &&
				each.shape === (brush.shape ?? 'round')
		)
	}
	return (
		<span class={group} data-brush-presets>
			<SearchSelect
				size='sm'
				class='w-[130px]'
				aria-label='Brushes kept'
				data-tip='A brush kept by name: picked again as it was set. A new name typed keeps this one under it'
				placeholder='Kept brushes'
				value={current()?.name}
				options={presets().map((each) => ({ value: each.name, label: each.name, detail: `${each.kind} ${each.size}` }))}
				free='keep this brush'
				onValue={(name) => {
					if (!props.client.useBrushPreset(name)) props.client.saveBrushPreset(name)
				}}
			/>
			<Button
				variant='bare'
				class={cn(control, 'py-0.5!')}
				tip='Keep the brush as it is set, by a name: over the one it is set as, a new one otherwise'
				data-brush-preset-save
				onClick={() => props.client.saveBrushPreset(current()?.name)}
			>
				Save
			</Button>
			<Show when={current()}>
				{(preset) => (
					<Button
						variant='bare'
						class={cn(control, 'grid place-content-center px-1! py-0.5!')}
						tip={`Forget ${preset().name}`}
						aria-label={`Forget ${preset().name}`}
						data-brush-preset-forget
						onClick={() => props.client.forgetBrushPreset(preset().name)}
					>
						<Icon name='close' size={12} />
					</Button>
				)}
			</Show>
		</span>
	)
}

export function ToolOptions(props: { client: EditorClient }) {
	const client = follow(props.client, 'tool', 'map', 'registries', 'prefs')
	const tool = () => client().tool.picked
	const brush = () => {
		const current = tool()
		return current.kind === 'brush' ? current.brush : undefined
	}
	const setBrush = (change: Partial<ToolState['brush']>) => {
		Object.assign(props.client.tool.brush, change)
		props.client.changes.mark('tool')
	}
	const setGizmo = (change: Partial<ToolState['gizmo']>) => {
		Object.assign(props.client.tool.gizmo, change)
		props.client.changes.mark('tool')
	}
	const placed = () => {
		const current = tool()
		if (current.kind === 'place') return typeName(props.client, current.type)
		if (current.kind === 'doodad') return current.model.slice(current.model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')
		if (current.kind === 'decal') return decalLookName(props.client, current.look)
		if (current.kind === 'prefab') return current.name
		if (current.kind === 'camp') return 'a creep camp'
		return undefined
	}
	/** The key an action of the editor is on now, as the words on the bar say it */
	const keys = (id: string) => (client(), props.client.keys.key(id) || 'no key')
	/** The kind of thing of the game's own the picked tool puts down */
	const thingKind = () => {
		const current = tool()
		return current.kind === 'thing' ? client().kinds.get(current.thing) : undefined
	}
	const custom = () => {
		const current = tool()
		return current.kind === 'custom' ? props.client.gameTools.find((def) => def.id === current.id) : undefined
	}
	return (
		<div
			class='pointer-events-auto absolute top-2.5 right-3 left-[60px] flex min-h-10 w-fit max-w-[calc(100%-186px)] flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-border bg-panel px-3 py-1 text-[13px] text-muted-foreground shadow-raised *:max-w-full'
			data-tool-options
		>
			<Switch>
				<Match when={tool().kind === 'select'}>
					<Label class={group} data-tip='The handles go in steps: half a cell, 15 degrees, a tenth of the size'>
						<Checkbox checked={client().tool.gizmo.snap} onValue={(checked) => setGizmo({ snap: checked })} />
						Snap
					</Label>
					<Label
						class={group}
						data-tip='Local axes: the arrows point the way a single selected object faces and across it, and a turn starts from its facing; along the map otherwise'
						data-gizmo-local
					>
						<Checkbox checked={client().tool.gizmo.local} onValue={(checked) => setGizmo({ local: checked })} />
						Along the object
					</Label>
					<Show when={client().symmetry !== 'none'}>
						<Label class={group} data-tip='A drag moves what stands where the map’s symmetry puts the selection again too, mirrored'>
							<Checkbox
								checked={client().tool.moveMirrors}
								onValue={(checked) => {
									props.client.tool.moveMirrors = checked
									props.client.changes.mark('tool')
								}}
							/>
							Move the mirrors too
						</Label>
					</Show>
					<span class={divider} />
					<span class={`${group} ${dim}`}>The box takes</span>
					<For each={['trees', 'doodads'] as const}>
						{(kind) => (
							<Label class={group} data-tip={`A box dragged with the select tool takes ${kind === 'trees' ? 'trees' : 'scenery'} too`}>
								<Checkbox
									checked={client().boxTakes[kind]}
									onValue={(checked) => {
										props.client.boxTakes[kind] = checked
										props.client.changes.mark('tool')
									}}
								/>
								{kind === 'trees' ? 'Trees' : 'Doodads'}
							</Label>
						)}
					</For>
				</Match>
				<Match when={brush()}>
					<div class='flex'>
						<For each={['round', 'square'] as const}>
							{(shape) => (
								<Button
									variant='bare'
									class={cn(control, 'py-0.5!', { [chosenClass]: (client().tool.brush.shape ?? 'round') === shape })}
									tip={shape === 'round' ? 'A round brush: a circle of the size' : 'A square brush: the size from the middle to a side'}
									onClick={() => setBrush({ shape })}
								>
									{shape === 'round' ? 'Round' : 'Square'}
								</Button>
							)}
						</For>
					</div>
					<Amount
						label='Size'
						tip={`How far the brush reaches from its middle, in cells: ${keys('brush.smaller')} and ${keys('brush.bigger')} too`}
						min={0.5}
						max={maxBrushRadius(client().map.width, client().map.depth)}
						step={0.5}
						value={client().tool.brush.radius}
						onValue={(radius) => setBrush({ radius })}
					/>
					<Show when={brush() !== 'fill'}>
						<Amount
							label='Strength'
							tip={`How much a stroke does each moment it is held: ${keys('brush.weaker')} and ${keys('brush.stronger')} too, or Alt+Shift and the wheel`}
							min={0.5}
							max={12}
							step={0.5}
							value={client().tool.brush.strength}
							onValue={(strength) => setBrush({ strength })}
						/>
						<Amount
							label='Softness'
							tip='0: as hard at the edge as in the middle. 100: fading out all the way from the middle'
							min={0}
							max={1}
							step={0.05}
							value={client().tool.brush.softness ?? 1}
							show={`${Math.round((client().tool.brush.softness ?? 1) * 100)}`}
							onValue={(softness) => setBrush({ softness })}
						/>
					</Show>
					<Show when={brush() === 'setHeight' || brush() === 'flood'}>
						<Label
							class={group}
							data-tip={`${brush() === 'flood' ? 'What a click floods up to' : 'The height the ground is set to where the brush goes'}: ${keyOf(client(), 'brush.pick-height')} takes the height under the pointer`}
						>
							<span class={dim}>Height</span>
							<NumberField size='sm' class='w-16' step={0.5} value={client().tool.brush.height ?? 1} onValue={(height) => setBrush({ height })} />
						</Label>
					</Show>
					<Show when={brush() === 'terrace'}>
						<Label class={group} data-tip='How high apart the shelves are'>
							<span class={dim}>Step</span>
							<NumberField
								size='sm'
								class='w-16'
								step={0.25}
								min={0.25}
								value={client().tool.brush.step ?? 1}
								onValue={(step) => setBrush({ step })}
							/>
						</Label>
					</Show>
					<Show when={brush() === 'erode'}>
						<Label class={group} data-tip='The steepest the land stands: what is steeper slides down, in height a cell'>
							<span class={dim}>Talus</span>
							<NumberField
								size='sm'
								class='w-16'
								step={0.1}
								min={0}
								value={client().tool.brush.talus ?? 0.5}
								onValue={(talus) => setBrush({ talus })}
							/>
						</Label>
					</Show>
					<Show when={brush() === 'erase'}>
						<Label class={group} data-tip='What the brush takes away where it goes'>
							<span class={dim}>Takes</span>
							<Select
								size='sm'
								class='w-[130px]'
								value={client().tool.brush.erase ?? 'everything'}
								options={[
									{ value: 'everything', label: 'Everything' },
									{ value: 'things', label: 'Things, no doodad' },
									...props.client.doc.brushes.eraseKinds.map((kind) => ({ value: kind.id, label: kind.name })),
									{ value: 'camps', label: 'Camps' },
									{ value: 'doodads', label: 'Doodads' }
								]}
								onValue={(erase) => setBrush({ erase: erase as EraseKind })}
							/>
						</Label>
					</Show>
					<Show when={clearing(tool())}>
						<Label class={group} data-tip={CLEARS_TIP} data-brush-clears>
							<Checkbox checked={client().prefs.clearUnderBrush} onValue={(checked) => props.client.setPrefs({ clearUnderBrush: checked })} />
							Clear scenery and grass
						</Label>
					</Show>
					<Show when={brush() === 'paint' || brush() === 'fill'}>
						<Swatches client={props.client} limit={10} class='flex gap-[3px] [&>button]:size-[22px] [&>span>button]:size-[22px]' />
					</Show>
					<span class={divider} />
					<BrushPresets client={props.client} />
				</Match>
				<Match when={placed()}>
					{(name) => (
						<>
							<span class={group}>
								<span class={dim}>Putting down</span> {name()}
							</span>
							<Show when={tool().kind === 'place'}>
								<Label class={group} data-tip='Whose what is put down is: a player, nobody (neutral) or the creeps'>
									<span class={dim}>for</span>
									<OwnerSelect client={props.client} class='w-[120px]' />
								</Label>
							</Show>
							<Show when={tool().kind !== 'camp'}>
								<RandomTurn client={props.client} class={group} />
							</Show>
							<span class={dim}>
								{keys('put.turn-left')} and {keys('put.turn-right')} turn it, right-click to stop
							</span>
						</>
					)}
				</Match>
				<Match when={tool().kind === 'region'}>
					<div class='flex'>
						<For each={REGION_SHAPES}>
							{(shape) => (
								<Button
									variant='bare'
									class={cn(control, 'py-0.5!', { [chosenClass]: (tool() as { shape: string }).shape === shape.shape })}
									tip={shape.hint}
									onClick={() => props.client.setTool({ kind: 'region', shape: shape.shape })}
								>
									{shape.label}
								</Button>
							)}
						</For>
					</div>
					<span class={dim}>Drag on the map to mark a region out</span>
				</Match>
				<Match when={tool().kind === 'patch'}>
					{/* the Patch tool of a layer of grass or bushes: how it picks cells */}
					<div class='flex'>
						<For each={PATCH_SHAPES}>
							{(shape) => (
								<Button
									variant='bare'
									class={cn(control, 'py-0.5!', { [chosenClass]: (tool() as { shape: string }).shape === shape.shape })}
									tip={shape.hint}
									data-patch-option={shape.shape}
									onClick={() => {
										const now = tool() as Extract<EditorTool, { kind: 'patch' }>
										props.client.setTool({ ...now, shape: shape.shape })
									}}
								>
									{shape.label}
								</Button>
							)}
						</For>
					</div>
					<span class={dim}>Shift adds to the cells picked, Alt takes away, Escape lets go. What is done to them is in the Terrain panel</span>
				</Match>
				<Match when={tool().kind === 'point'}>
					<span class={dim}>
						Click to put down a point; drag one to move it, {keys('point.turn-left')} and {keys('point.turn-right')} turn it
					</span>
				</Match>
				<Match when={tool().kind === 'light'}>
					<span class={dim}>Click to put down a light; drag one to move it. Its colour, reach and when it is on: in the panel or the Inspector</span>
				</Match>
				<Match when={tool().kind === 'effect'}>
					<Label class={group} data-tip='What the next effects put down play: one of the game’s effects. Its knobs and the rest in the panel'>
						<span class={dim}>Plays</span>
						<Select
							size='sm'
							class='w-[150px]'
							aria-label='What new effects play'
							value={client().tool.newEffect.fx ?? ''}
							options={Object.keys(client().view.fx?.defs ?? {})
								.sort()
								.map((name) => ({ value: name, label: name }))}
							onValue={(fx) => (props.client.tool.newEffect = { ...props.client.tool.newEffect, fx, params: undefined })}
						/>
					</Label>
					<span class={dim}>Click to put one down; drag one to move it, [ and ] turn it. A picked one's in the Inspector</span>
				</Match>
				<Match when={tool().kind === 'path'}>
					<span class={dim}>Click to start a path, click on to lay it out, {keys('back')} to start another</span>
				</Match>
				<Match when={tool().kind === 'measure'}>
					<span class={dim}>Click two places: how far they are straight, and on foot</span>
				</Match>
				<Match when={tool().kind === 'start'}>
					<span class={dim}>
						Click where {client().map.players.find((player) => player.id === (tool() as { player: number }).player)?.name ?? 'the player'} starts
					</span>
				</Match>
				<Match when={thingKind()}>
					{(kind) => (
						<span class={group}>
							<span class={dim}>Putting down</span>
							<span>{kindPlural(kind()).toLowerCase()}</span>
							<span class={dim}>a click each, {keys('back')} to stop. The select tool moves them</span>
						</span>
					)}
				</Match>
				<Match when={custom()}>
					{(def) => (
						<>
							<span class={group}>
								{def().name}
								<Show when={def().hint}>
									<span class={dim}>{def().hint}</span>
								</Show>
							</span>
							{/* what the game's tool can be set to: its fields, as the game declared them, then a piece of its own */}
							<Show when={def().options?.length}>
								<span class={divider} />
								<div
									class='flex flex-wrap items-center gap-x-3 gap-y-1 [&>label]:mb-0 [&>label>span:first-child]:min-w-0 [&>label>span:first-child]:flex-none'
									data-tool-fields={def().id}
								>
									<DataFields
										client={props.client}
										fields={(def().options ?? []).map((option) => ({ ...option, for: 'map' as const }))}
										data={client().tool.optionsOf(def().id)}
										onChange={(id, value) => props.client.tool.setOption(def().id, id, value)}
									/>
								</div>
							</Show>
							<Show when={hasOwn(def().panel) && def().panel}>
								{(own) => <OwnPiece own={own()} given={{ client: props.client }} class={group} data-tool-panel={def().id} />}
							</Show>
						</>
					)}
				</Match>
			</Switch>
			{/* the rest of what the tool can be set to: its whole panel */}
			<Show when={MORE[tool().kind]} keyed>
				{(Panel) => (
					<Popover
						placement='bottom-start'
						class='max-h-[70vh] w-[300px] overflow-y-auto p-2! text-[13px]'
						trigger={
							<Button
								variant='bare'
								class={cn(control, 'grid place-content-center px-1! py-0.5!')}
								tip='Everything this tool can be set to'
								aria-label='More'
							>
								<Icon name='more' />
							</Button>
						}
					>
						<div class='[&>section]:mt-0!'>
							<Panel client={props.client} />
						</div>
					</Popover>
				)}
			</Show>
			<Show when={tool().kind !== 'select' && tool().kind !== 'measure'}>
				<span class={divider} />
				<Label class={group} data-tip='What brushes do and what is put down is done again mirrored or turned, for a map fair to every side'>
					<Icon name='symmetry' class={client().symmetry === 'none' ? dim : 'text-accent'} />
					<Select
						size='sm'
						class='w-[150px]'
						aria-label='Symmetry'
						value={client().symmetry}
						options={SYMMETRY_NAMES.map((item) => ({
							value: item.symmetry,
							label:
								item.symmetry === 'none'
									? 'No symmetry'
									: // a quarter turn takes a map that is not square off itself: half a turn is what it does there
										item.symmetry === 'quarter' && client().map.width !== client().map.depth
										? `${item.label} (a half turn: the map is not square)`
										: item.label
						}))}
						onValue={(value) => (props.client.symmetry = value as Symmetry)}
					/>
				</Label>
			</Show>
		</div>
	)
}
