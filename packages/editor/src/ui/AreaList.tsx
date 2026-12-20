import { type AreaRef, type AreaShape, areaShapeOf } from '@v12-engine/engine'
import { named } from '#editor/editor/map/collections'
import { For, Index, type JSX } from 'solid-js'
import type { SettingsLike } from '@v12-engine/client'
import type { PanelClient } from '#editor/editor/panels'
import { REGION_SHAPES } from '#editor/editor/toolNames'
import { AREA_KINDS, type AreaFor } from '#editor/editor/tools/index'
import { areaSettings, type LookContext } from '#editor/editor/lookSettings'
import { chosen as chosenClass } from '#editor/ui/looks'
import { Button, cn } from '@v12-engine/client/kit'
import { Select } from '@v12-engine/client/kit'
import { LookRows } from './LookRows'
import { control, row, rowName, follow, iconButton, removeButton } from './shared'
import { Icon } from './icons'

/** What an area is said to be in its row: its shape and place, or the region it lies over */
export function describeArea(shape: AreaRef): string {
	if ('region' in shape) return `Over the region ${shape.region}`
	const at = `at ${Math.round(shape.x)}, ${Math.round(shape.z)}`
	return shape.kind === 'circle'
		? `A circle ${Math.round(shape.radius * 2)} across ${at}`
		: shape.kind === 'polygon'
			? `A shape of ${shape.points.length} corners ${at}`
			: `A rectangle ${Math.round(shape.width)} by ${Math.round(shape.depth)} ${at}`
}

/**
 * The areas of a kind (`AreaFor`: mist, weather, clouds, the picture's zones) in the Look panel, one way for all of them
 * (X4): a row for each with what it is, a look at it, what the kind does of its own (`actions`), taking it away and its
 * settings; drawing one with the area tool, as regions are; or laying one over a region by its name
 */
export function AreaList(props: {
	client: PanelClient
	for: AreaFor
	/** What the tooltips call what is laid: "mist", "rain" */
	what: string
	store: SettingsLike
	/** Lays one over a region, by its name, as the kind does */
	overRegion: (name: string) => void
	/** Buttons of the kind's own in each one's row, by its id: a zone's "See it here" */
	actions?: (id: number) => JSX.Element
	/** What the settings are read against (`LookContext`): the game's picture, under a zone's */
	context?: LookContext
}) {
	const kind = AREA_KINDS[props.for]
	const areas = () => client().doc.look.items(kind)
	/** The settings of a place that apply now, by its id */
	const settings = (id: number) =>
		areaSettings(kind, id, props.context)
			.filter((setting) => setting.when?.(client().map.environment ?? {}) ?? true)
			.map((setting) => setting.def)
	const remove = (id: number) => props.client.edit((editor) => editor.look.remove(kind, [id]))
	const client = follow(props.client, 'map', 'selection', 'tool')
	const tool = () => client().tool.picked
	const ours = () => tool().kind === 'area' && (tool() as { for: AreaFor }).for === props.for
	const drawing = (shape: AreaShape['kind']) => ours() && (tool() as { shape: string }).shape === shape
	const picked = (id: number) => ours() && client().tool.area === id
	const regions = () => client().map.regions
	return (
		<>
			{/* by place in the list, not by the area: the editor keeps a copy of every change, so the areas are new objects each time,
			    and a row made anew would lose the slider under the pointer and the panel its scroll */}
			<Index each={areas()}>
				{(area, index) => (
					<div
						class={`grid gap-1 p-1.5 ${picked(area().id) ? 'bg-panel-raised' : 'rounded-panel bg-panel-deep'}`}
						{...{ [`data-${props.for}-area`]: index }}
					>
						<div class={`${row} mb-0`}>
							<span class={`${rowName} min-w-0 flex-1`}>{describeArea(area().shape)}</span>
							<Button
								variant='bare'
								aria-label='Look at it, and pick it with the area tool'
								class={iconButton}
								tip='Look at it, and pick it with the area tool'
								onClick={() => {
									const { shape } = area()
									const where = areaShapeOf(shape, regions())
									if (where) props.client.framing.focusOn(where)
									if (!('region' in shape)) {
										props.client.setTool({ kind: 'area', shape: shape.kind, for: props.for })
										props.client.selection.pick(named(kind, area().id))
									}
								}}
							>
								<Icon name='locate' size={14} />
							</Button>
							{props.actions?.(area().id)}
							<Button variant='bare' aria-label='Take it away' class={removeButton} tip='Take it away' onClick={() => remove(area().id)}>
								<Icon name='close' size={14} />
							</Button>
						</div>
						<LookRows store={props.store} defs={settings(area().id)} />
					</div>
				)}
			</Index>
			<div class='flex flex-wrap gap-1'>
				<For each={REGION_SHAPES}>
					{(shape) => (
						<Button
							variant='bare'
							class={cn(control, { [chosenClass]: drawing(shape.shape) })}
							{...{ [`data-${props.for}-draw`]: shape.shape }}
							tip={`Drag on the map to lay ${props.what} in a ${shape.label.toLowerCase()}. Click one to pick it, drag it to move it, drag its edge to resize it`}
							onClick={() => props.client.setTool({ kind: 'area', shape: shape.shape, for: props.for })}
						>
							Draw a {shape.label.toLowerCase()}
						</Button>
					)}
				</For>
				<Select
					searchable
					size='sm'
					class='min-w-0 flex-1'
					value=''
					placeholder='Over a region…'
					disabled={!regions().length}
					data-tip={`${props.what[0].toUpperCase()}${props.what.slice(1)} over a region the rules know: it lies where the region is`}
					options={regions().map((region) => ({ value: region.name, label: region.name }))}
					onValue={(name) => name && props.overRegion(name)}
				/>
			</div>
		</>
	)
}
