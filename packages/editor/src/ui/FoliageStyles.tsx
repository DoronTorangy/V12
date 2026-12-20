import { createMemo, createSignal, For, Show } from 'solid-js'
import type { CellLayerDef } from '@v12-engine/engine'
import { Button, cn, Popover } from '@v12-engine/client/kit'
import type { PanelClient } from '#editor/editor/panels'
import type { EditorResult } from '#editor/editor/result'
import type { PatchShape } from '#editor/editor/tools/types'
import { type SelectHow, STYLE_LIMIT, type StyleRow, styleColor, type StyleTarget } from '#editor/editor/foliageStyles'
import { CellLayerLookSection, FOR, type useCellLayersFile } from './CellLayerLook'
import { FoliageGameplay } from './FoliageGameplay'
import { ChoiceRow, ColourRow, TextRow, ToggleRow } from './rows'
import { IconTile } from './IconTile'
import { LookFold } from './foliage/lookRows'
import { control, follow, note, sectionHead, tiles } from './shared'

/** The Patch tool's ways of picking cells, each a button */
const SHAPES: { shape: PatchShape; label: string; icon: string; hint: string }[] = [
	{ shape: 'rect', label: 'Rectangle', icon: 'tool.region', hint: 'Drag out a rectangle of cells' },
	{ shape: 'circle', label: 'Circle', icon: 'tool.circle', hint: 'Drag out a circle of cells, from its middle' },
	{ shape: 'polygon', label: 'Polygon', icon: 'tool.polygon', hint: 'Click its corners; a click on the first closes it' },
	{
		shape: 'wand',
		label: 'Wand',
		icon: 'tool.fill',
		hint: 'A click picks the patch under it: the cells that touch, of its style (or of any, below)'
	},
	{ shape: 'style', label: 'By style', icon: 'brush.cells', hint: 'A click picks every cell of the style under it' }
]

const rgb = (color: readonly number[]) => `rgb(${color.map((each) => Math.round(each * 255)).join(' ')})`

/** How a click changes the selection: Shift adds, Alt takes away */
const howOf = (event: MouseEvent): SelectHow => (event.altKey ? 'subtract' : event.shiftKey ? 'add' : 'replace')

/**
 * A layer of grass or bushes in the Terrain panel, by its styles: the Patch tool (cells picked by a shape, the wand, or
 * a style), what is done to what it picked (a style of its own, another style, cleared, filled), the layer's styles
 * (each with its colour, name and how many cells have it; a click picks its cells and it), and the settings of the style
 * picked: its name, colour and look, for this map or every map
 */
export function FoliageStyles(props: { client: PanelClient; layer: CellLayerDef; cells: ReturnType<typeof useCellLayersFile> }) {
	const client = follow(props.client, 'map', 'tool', 'data', 'files')
	const id = () => props.layer.id
	const styles = () => client().styles
	/** The styles, with how many cells each has: worked out once a change of the map */
	const rows = createMemo((): StyleRow[] => (client(), styles().rows(id())))
	const def = () => styles().layer(id()) ?? props.layer
	/** The style whose settings are shown: none at first */
	const [picked, setPicked] = createSignal<number>()
	const pickedRow = () => rows().find((row) => row.value === picked())
	/** Where new styles and the picked one's changes are kept */
	const [target, setTarget] = createSignal<StyleTarget>('map')
	/** Where the cells of a style deleted or merged go: none (no grass) when left out */
	const [into, setInto] = createSignal(0)
	const full = () => (client(), styles().nextValue(id()) === undefined)
	const tool = () => client().tool.picked
	const patching = (shape?: PatchShape) => {
		const now = tool()
		return now.kind === 'patch' && now.layer === id() && (shape === undefined || now.shape === shape)
	}
	const any = () => {
		const now = tool()
		return now.kind === 'patch' && !!now.any
	}
	const usePatch = (shape: PatchShape, wandAny = any()) => props.client.setTool({ kind: 'patch', layer: id(), shape, any: wandAny })
	/** How many cells of this layer are picked */
	const selected = () => (client(), styles().selection.layer === id() ? styles().selection.size : 0)
	const most = () => (client(), selected() ? styles().mostStyle() : undefined)
	const nameOf = (value: number | undefined) =>
		value === undefined ? 'no grass' : (rows().find((row) => row.value === value)?.name ?? `style ${value}`)
	/** A result said in the status line where it was refused, and given back */
	const say = <T,>(result: EditorResult<T>) => props.client.said(result)

	/** A style of the list clicked: its cells picked (Shift adds, Alt takes away), it shown, and painted by the brush */
	const pickStyle = (row: StyleRow, event: MouseEvent) => {
		// a plain click on the style whose settings are open folds them away again: its cells stay picked
		if (picked() === row.value && !event.shiftKey && !event.altKey) return setPicked(undefined)
		setPicked(row.value)
		styles().selectStyle(id(), row.value, howOf(event))
		const { picked: now, brush } = props.client.tool
		if (now.kind === 'brush' && now.brush === 'cells' && brush.cellLayer === id()) {
			brush.cellValue = row.value
			props.client.changes.mark('tool')
		} else if (!patching()) usePatch('rect')
	}
	const ownSettings = () => {
		const made = say(styles().ownStyle(target()))
		if (made.ok) {
			setPicked(made.value)
			props.client.say(`${nameOf(made.value)}: the selection's own style`)
		}
	}
	const useStyle = (value: number) => styles().paintSelection(value, { grass: true, name: `Paint the selection with ${nameOf(value)}` })
	const fill = () => {
		const { brush } = props.client.tool
		const value = picked() || (brush.cellLayer === id() ? brush.cellValue : undefined) || rows()[0]?.value || 1
		styles().paintSelection(value, { empty: true, name: `Fill the selection with ${nameOf(value)}` })
	}
	const [using, setUsing] = createSignal(false)

	return (
		<div class='grid gap-1' data-foliage-styles={id()}>
			{/* the Patch tool: how it picks cells */}
			<h3 class={sectionHead}>
				<span class='text-[12px] text-muted-foreground'>Patch</span>
				<Show when={selected()}>
					<span class='ml-auto text-[12px] text-accent' data-patch-count>
						{selected()} {selected() === 1 ? 'cell' : 'cells'} picked
					</span>
				</Show>
			</h3>
			<div class={tiles}>
				<For each={SHAPES}>
					{(each) => (
						<IconTile
							icon={each.icon}
							label={each.label}
							hint={`${each.hint}. Shift adds to what is picked, Alt takes away, Escape lets go`}
							picked={patching(each.shape)}
							data-patch-shape={each.shape}
							onClick={() => usePatch(each.shape)}
						/>
					)}
				</For>
			</div>
			<Show when={patching('wand')}>
				<ToggleRow
					label='Wand: any style'
					hint='The wand picks the grass that touches whatever its style, not only of the style clicked'
					value={any()}
					onChange={(on) => usePatch('wand', on)}
				/>
			</Show>
			{/* what is done to the cells picked */}
			<Show when={selected()}>
				<div class='flex flex-wrap gap-1' data-patch-actions>
					<Button
						size='sm'
						variant='primary'
						disabled={full()}
						tip={`A new style of the picked cells' own, made of ${nameOf(most())} (what most of them have), painted on them: its settings open below`}
						data-patch-own
						onClick={ownSettings}
					>
						Its own settings
					</Button>
					<Popover
						open={using()}
						onOpen={setUsing}
						placement='bottom-start'
						class='grid w-[220px] gap-px p-1'
						trigger={
							<Button size='sm' tip='Paints the grass of the picked cells with a style there is (all of them where none has grass)' data-patch-use>
								Use style…
							</Button>
						}
					>
						<For each={rows()}>
							{(row) => (
								<Button
									variant='bare'
									class='flex items-center gap-2 px-1 py-0.5 text-left text-[13px] hover:bg-panel-raised'
									data-patch-use-style={row.value}
									onClick={() => {
										setUsing(false)
										useStyle(row.value)
									}}
								>
									<span class='size-3 flex-none rounded-full' style={{ background: rgb(styleColor(def(), row)) }} />
									<span class='truncate'>{row.name}</span>
								</Button>
							)}
						</For>
					</Popover>
					<Button
						size='sm'
						tip='Takes the grass away from the picked cells'
						data-patch-clear
						onClick={() => styles().paintSelection(0, { name: 'Clear the selection' })}
					>
						Clear
					</Button>
					<Button
						size='sm'
						tip='Puts grass on the picked cells that have none: of the style picked below, or the brush’s'
						data-patch-fill
						onClick={fill}
					>
						Fill
					</Button>
					<Button size='sm' variant='ghost' tip='Lets go of the picked cells (Escape)' data-patch-letgo onClick={() => styles().clearSelection()}>
						Let go
					</Button>
				</div>
			</Show>

			{/* the layer's styles: the game's, then the map's own, and the one picked: a fold of their own */}
			<LookFold title='Styles' open summary={() => `${rows().length} ${rows().length === 1 ? 'style' : 'styles'}`}>
				<div class='flex items-center'>
					<Button
						size='sm'
						variant='ghost'
						class='ml-auto'
						disabled={full()}
						tip='A new style of the layer’s look, painted nowhere yet'
						data-style-new
						onClick={() => {
							const made = say(styles().addStyle(id(), target()))
							if (made.ok) setPicked(made.value)
						}}
					>
						+ New style
					</Button>
				</div>
				<div class='grid gap-px' data-style-list={id()}>
					<For each={rows()}>
						{(row) => (
							<Button
								variant='bare'
								class={cn('flex items-center gap-2 rounded px-1.5 py-1 text-left text-[13px] hover:bg-panel-raised', {
									'bg-accent-soft text-accent': picked() === row.value
								})}
								tip={`${row.name}: a click picks its cells (Shift adds them, Alt takes them away) and shows its settings; another click folds them away`}
								aria-expanded={picked() === row.value}
								data-style-row={`${id()}:${row.value}`}
								onClick={(event) => pickStyle(row, event)}
							>
								<span
									class='size-3.5 flex-none rounded-full border border-border-strong'
									style={{ background: rgb(styleColor(def(), row)) }}
									data-style-chip
								/>
								<span class='min-w-0 flex-1 truncate' data-style-name>
									{row.name}
								</span>
								<Show when={row.map && !row.game}>
									<span class='flex-none text-[11px] text-muted-foreground'>the map's</span>
								</Show>
								<span class='flex-none text-[11px] text-muted-foreground tabular-nums' data-style-count>
									{row.cells.toLocaleString('en')}
								</span>
							</Button>
						)}
					</For>
				</div>
				<Show when={full()}>
					<p class={note} data-style-full>
						{STYLE_LIMIT} styles: the most a layer has. Merge two to make room for another
					</p>
				</Show>

				{/* the style picked: its name, colour and look, for this map or every map */}
				<Show when={pickedRow()}>
					{(row) => (
						<div class='mt-1 grid gap-1 rounded-panel border border-border p-2' data-style-settings={`${id()}:${row().value}`}>
							<div class='flex items-center gap-2 text-[13px] font-medium'>
								<span class='size-3.5 flex-none rounded-full' style={{ background: rgb(styleColor(def(), row())) }} />
								<span class='truncate'>{row().name}</span>
								<span class='ml-auto text-[11px] text-muted-foreground'>value {row().value}</span>
								<Button
									size='icon-sm'
									variant='ghost'
									aria-label={`Fold ${row().name}'s settings away`}
									tip='Folds this style’s settings away: a click on the style in the list does the same, and opens them again'
									data-style-fold
									onClick={() => setPicked(undefined)}
								>
									×
								</Button>
							</div>
							<ChoiceRow
								label='Set for'
								hint='This map: its definitions and look, saved with it, over the game’s. Every map: the game’s data.json and cellLayers.json'
								value={target()}
								options={FOR}
								onChange={(value) => setTarget(value === 'game' ? 'game' : 'map')}
							/>
							<TextRow label='Name' value={row().name} onChange={(name) => name && say(styles().rename(id(), row().value, name, target()))} />
							<ColourRow
								typed
								label='Colour'
								hint='Its chip, and the Grass styles overlay'
								value={styleColor(def(), row())}
								onChange={(color) => say(styles().recolor(id(), row().value, color, target()))}
							/>
							<div class='flex flex-wrap items-center gap-1'>
								<Button
									size='sm'
									disabled={full()}
									tip='A copy of it, its look and all, painted nowhere yet'
									data-style-duplicate
									onClick={() => {
										const made = say(styles().duplicate(id(), row().value, target()))
										if (made.ok) setPicked(made.value)
									}}
								>
									Duplicate
								</Button>
							</div>
							<p class='mt-1 text-[12px] text-muted-foreground'>Its cells go to</p>
							<div class='flex flex-wrap gap-1' data-style-into-list>
								<For each={[{ value: 0, name: 'No grass' }, ...rows().filter((each) => each.value !== row().value)]}>
									{(other) => (
										<Button
											size='sm'
											variant='bare'
											class={cn(control, 'text-[11px]', { 'border-accent-line text-accent': into() === other.value })}
											data-style-into={other.value}
											onClick={() => setInto(other.value)}
										>
											{other.name}
										</Button>
									)}
								</For>
							</div>
							<div class='flex flex-wrap gap-1'>
								<Button
									size='sm'
									disabled={!into() || into() === row().value}
									tip={`Paints its cells with ${nameOf(into() || undefined)} and takes it away: two styles made one`}
									data-style-merge
									onClick={() => {
										const done = say(styles().merge(id(), row().value, into(), target()))
										if (done.ok) setPicked(into())
									}}
								>
									Merge into {nameOf(into() || undefined)}
								</Button>
								<Button
									size='sm'
									variant='ghost'
									tip={`Takes it away, its cells painted with ${nameOf(into() || undefined)}. Undo brings it back`}
									data-style-delete
									onClick={() => {
										const done = say(styles().remove(id(), row().value, into() === row().value ? 0 : into(), target()))
										if (done.ok) setPicked(undefined)
									}}
								>
									Delete
								</Button>
							</div>
							{/* how it looks: the layer's look section, of this style */}
							<CellLayerLookSection
								client={props.client}
								layer={id()}
								name={row().name}
								cells={props.cells}
								style={row().value}
								target={target()}
								onTarget={setTarget}
							/>
							{/* what it is to the rules (whether it hides, burns, slows) */}
							<FoliageGameplay client={props.client} layer={id()} value={row().value} name={row().name} target={target()} />
						</div>
					)}
				</Show>
			</LookFold>
		</div>
	)
}
