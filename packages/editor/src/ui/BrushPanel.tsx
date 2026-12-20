import { createSignal, For, Show } from 'solid-js'
import type { ToolState } from '#editor/editor/toolState'
import type { PanelClient } from '#editor/editor/panels'
import type { EraseKind } from '#editor/editor/MapEditor'
import { button, chosen as chosenClass } from '#editor/ui/looks'
import { NumberRow, ChoiceRow } from './rows'
import {
	follow,
	typeName,
	brushBox,
	note,
	brushLabel,
	title,
	toolButton,
	control,
	row,
	rowName,
	createDoodadModels,
	chips,
	chip,
	keyOf,
	sliderRow
} from './shared'
import { brushClears, type BrushTool, maxBrushRadius } from '#editor/editor/MapEditor'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { Checkbox, Select, Slider } from '@v12-engine/client/kit'

/** What the scatter brush puts down: which type, kinds of it to mix, and how much their size varies */
function ScatterKinds(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const chosen = () => new Set(client().tool.brush.looks)
	const types = () => client().doc.info.scatterTypes()
	const what = () => typeName(props.client, client().tool.brush.scatter).toLowerCase()
	const toggle = (look: string, alone: boolean) => {
		const looks = chosen()
		if (alone) props.client.setScatterLooks(looks.size === 1 && looks.has(look) ? [] : [look])
		else props.client.setScatterLooks(looks.has(look) ? [...looks].filter((other) => other !== look) : [...looks, look])
	}
	return (
		<section class={brushBox}>
			<Show when={types().length} fallback={<p class={note}>This game has nothing to scatter</p>}>
				<Show when={types().length > 1}>
					<Label class={brushLabel}>
						<span>Scatters</span>
						<Select
							searchable
							size='sm'
							value={client().tool.brush.scatter}
							options={[...types().map((type) => ({ value: type, label: typeName(props.client, type) }))]}
							onValue={(value) => props.client.setScatterType(value)}
						/>
					</Label>
				</Show>
				<Label class={sliderRow}>
					<span class='truncate text-muted-foreground'>Size variance</span>
					<Slider
						show={() => `±${Math.round(client().tool.brush.variance * 100)}%`}
						min={0}
						max={0.6}
						step={0.05}
						value={client().tool.brush.variance}
						onValue={(value) => props.client.setScatterVariance(value)}
					/>
				</Label>
				<Show when={client().scatterLooks.length}>
					<h3 class={title}>Kinds of {what()}</h3>
					<p class={note}>
						{chosen().size
							? `${chosen().size} chosen: every one is one of them`
							: 'None chosen: a mix of all. Click to add a kind, Shift+click for that one alone'}
					</p>
					<Show when={chosen().size}>
						<Button variant='bare' class={toolButton} onClick={() => props.client.setScatterLooks([])}>
							Back to the mix
						</Button>
					</Show>
					<div class='grid max-h-[240px] auto-rows-[42px] grid-cols-[repeat(4,1fr)] gap-[3px] overflow-y-auto'>
						<For each={client().scatterLooks}>
							{(look) => <ScatterKind client={props.client} look={look} chosen={chosen().has(look)} onPick={(alone) => toggle(look, alone)} />}
						</For>
					</div>
				</Show>
			</Show>
		</section>
	)
}

function ScatterKind(props: { client: PanelClient; look: string; chosen: boolean; onPick: (alone: boolean) => void }) {
	const [image, setImage] = createSignal<string>()
	props.client.screen.scatterPreview(props.look).then(setImage, () => undefined)
	const label = () => `${typeName(props.client, props.client.tool.brush.scatter)} ${props.look}`
	return (
		<Button
			variant='bare'
			class={cn(`${button} grid place-content-center overflow-hidden`, {
				[`${chosenClass} outline-2 -outline-offset-2 outline-accent`]: props.chosen
			})}
			tip={label()}
			aria-pressed={props.chosen ? 'true' : 'false'}
			onClick={(e) => props.onPick(e.shiftKey)}
		>
			<Show when={image()} fallback={<span>{props.look}</span>}>
				{(src) => <img class='size-full object-cover' src={src()} alt={label()} />}
			</Show>
		</Button>
	)
}

/** What the Clear scenery and grass box says of itself, on the Brush panel and on the bar over the scene */
export const CLEARS_TIP =
	'As it draws, the brush clears what stands in its way: the trees and doodads under it are taken away and the grass and bushes cut, in the same step to undo. Off: it draws around them'

/** Whether the tool picked is a brush that clears what stands in its way where the box is ticked (`brushClears`) */
export const clearing = (picked: { kind: string; brush?: string }): boolean => picked.kind === 'brush' && brushClears(picked.brush as BrushTool)

/** The size and strength of a brush, and for the scatter brush what it puts down */

export function BrushPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool', 'map', 'prefs')
	const brushIs = (...brushes: string[]) => {
		const tool = client().tool.picked
		return tool.kind === 'brush' && brushes.includes(tool.brush)
	}
	const planting = () => brushIs('scatter')
	const set = (change: Partial<ToolState['brush']>) => {
		Object.assign(props.client.tool.brush, change)
		props.client.changes.mark('tool')
	}
	const where = () => client().tool.brush.where ?? {}
	const setWhere = (key: keyof NonNullable<ToolState['brush']['where']>, value: number | undefined) => {
		const next = { ...where(), [key]: value }
		if (value === undefined) delete next[key]
		set({ where: Object.keys(next).length ? next : undefined })
	}
	const [replaceWith, setReplaceWith] = createSignal(1)
	return (
		<>
			<section class={brushBox}>
				<div class='grid grid-cols-[1fr_1fr] gap-[3px]'>
					<For each={['round', 'square'] as const}>
						{(shape) => (
							<Button
								variant='bare'
								class={cn(control, { [chosenClass]: (client().tool.brush.shape ?? 'round') === shape })}
								onClick={() => set({ shape })}
							>
								{shape === 'round' ? 'Round' : 'Square'}
							</Button>
						)}
					</For>
				</div>
				<Label class={sliderRow} data-tip='0: as hard at the edge as in the middle. 1: fading out all the way from the middle'>
					<span class='truncate text-muted-foreground'>Softness</span>
					<Slider
						show={() => `${Math.round((client().tool.brush.softness ?? 1) * 100)}%`}
						min={0}
						max={1}
						step={0.05}
						value={client().tool.brush.softness ?? 1}
						onValue={(value) => set({ softness: value })}
					/>
				</Label>
				<Label class={sliderRow}>
					<span class='truncate text-muted-foreground'>Size</span>
					<Slider
						show={() => `${client().tool.brush.radius}`}
						min={0.5}
						max={maxBrushRadius(client().map.width, client().map.depth)}
						step={0.5}
						value={client().tool.brush.radius}
						onValue={(value) => {
							props.client.tool.brush.radius = value
							props.client.changes.mark('tool')
						}}
					/>
				</Label>
				<Label class={sliderRow}>
					<span class='truncate text-muted-foreground'>Strength</span>
					<Slider
						show={() => `${client().tool.brush.strength}`}
						min={0.5}
						max={12}
						step={0.5}
						value={client().tool.brush.strength}
						onValue={(value) => {
							props.client.tool.brush.strength = value
							props.client.changes.mark('tool')
						}}
					/>
				</Label>
				<Show when={clearing(client().tool.picked)}>
					<Label class={row} data-tip={CLEARS_TIP} data-brush-clears>
						<Checkbox checked={client().prefs.clearUnderBrush} onValue={(checked) => props.client.setPrefs({ clearUnderBrush: checked })} />
						<span>Clear scenery and grass</span>
					</Label>
				</Show>
				<Show when={brushIs('setHeight', 'flood')}>
					<NumberRow
						label='Height'
						hint={`${brushIs('flood') ? 'What a click floods up to' : 'What the land is brought to'}: ${keyOf(client(), 'brush.pick-height')} takes the height under the pointer`}
						value={client().tool.brush.height ?? 1}
						step={0.5}
						onChange={(height) => height !== undefined && set({ height })}
					/>
				</Show>
				<Show when={brushIs('terrace')}>
					<NumberRow
						label='Step'
						hint='How high apart the shelves are'
						value={client().tool.brush.step ?? 1}
						step={0.25}
						min={0.25}
						onChange={(step) => step !== undefined && set({ step })}
					/>
				</Show>
				<Show when={brushIs('erode')}>
					<NumberRow
						label='Talus'
						hint='The steepest the land stands: what is steeper slides down, in height a cell'
						value={client().tool.brush.talus ?? 0.5}
						step={0.1}
						min={0}
						onChange={(talus) => talus !== undefined && set({ talus })}
					/>
				</Show>
				<Show when={brushIs('erase')}>
					<ChoiceRow
						label='Takes'
						value={client().tool.brush.erase ?? 'everything'}
						options={[
							{ value: 'everything', label: 'Everything' },
							{ value: 'things', label: 'Things, no doodad' },
							// the game's kinds, or units, buildings, resources and trees
							...props.client.doc.brushes.eraseKinds.map((kind) => ({ value: kind.id, label: kind.name })),
							{ value: 'camps', label: 'Camps' },
							{ value: 'doodads', label: 'Doodads' }
						]}
						onChange={(erase) => set({ erase: erase as EraseKind })}
					/>
				</Show>
				<Show when={brushIs('paint')}>
					<p class={note}>Only where the ground is, empty for anywhere:</p>
					<NumberRow label='Steeper than °' value={where().minSlope} placeholder='any' onChange={(value) => setWhere('minSlope', value)} />
					<NumberRow label='Less steep than °' value={where().maxSlope} placeholder='any' onChange={(value) => setWhere('maxSlope', value)} />
					<NumberRow label='Higher than' value={where().minHeight} placeholder='any' step={0.5} onChange={(value) => setWhere('minHeight', value)} />
					<NumberRow label='Lower than' value={where().maxHeight} placeholder='any' step={0.5} onChange={(value) => setWhere('maxHeight', value)} />
				</Show>
				<Show when={brushIs('paint', 'fill')}>
					<div class={row} data-tip='Paints every cell of the paint picked above with another, all over the map'>
						<span class={rowName}>Replace with</span>
						<Select
							searchable
							size='sm'
							class='min-w-0 flex-1'
							value={String(replaceWith())}
							options={[{ value: String(0), label: 'Natural' }, ...client().tiles.map((tile) => ({ value: String(tile.index), label: tile.name }))]}
							onValue={(value) => setReplaceWith(Number(value))}
						/>
						<Button variant='bare' class={control} onClick={() => props.client.replaceTile(client().tool.brush.tile, replaceWith())}>
							Go
						</Button>
					</div>
				</Show>
			</section>
			<Show when={planting()}>
				<Show when={!client().tool.brush.doodads?.length}>
					<ScatterKinds client={props.client} />
				</Show>
				<ScatterDoodads client={props.client} />
			</Show>
		</>
	)
}

/** Doodads for the scatter brush to put down, in the place of a unit type: rocks, bushes */
function ScatterDoodads(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const models = createDoodadModels(client)
	const chosen = () => client().tool.brush.doodads ?? []
	const set = (doodads: string[]) => {
		props.client.tool.brush.doodads = doodads.length ? doodads : undefined
		props.client.changes.mark('tool')
	}
	return (
		<section class={brushBox}>
			<h3 class={title}>Or doodads</h3>
			<p class={note}>Scattered as scenery instead, one picked for each, turned any way and as much bigger or smaller as the brush says</p>
			<div class={chips}>
				<For each={chosen()}>
					{(model) => (
						<Button variant='bare' class={chip} tip='Take out' onClick={() => set(chosen().filter((m) => m !== model))}>
							{model.slice(model.lastIndexOf('/') + 1).replace(/\.glb$/i, '')} ×
						</Button>
					)}
				</For>
			</div>
			<Select
				searchable
				size='sm'
				class='min-w-0 flex-1'
				value={undefined}
				placeholder='Add a model…'
				options={[...models().map((model) => ({ value: model, label: model }))]}
				onValue={(value) => {
					const model = value
					if (model && !chosen().includes(model)) set([...chosen(), model])
				}}
			/>
		</section>
	)
}
