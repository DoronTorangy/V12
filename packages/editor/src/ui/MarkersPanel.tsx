import { For, type JSX, Show } from 'solid-js'
import type { EditorTool } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import { chosen as chosenClass } from '#editor/ui/looks'
import { RegionPanel, PointPanel, PathPanel } from './MarkerPanels'
import { MeasurePanel } from './Measures'
import { emptyBox, labelButton, labelButtons, REGION_SHAPES, sectionHead, title, follow } from './shared'
import { Icon } from './icons'
import { Button, cn } from '@v12-engine/client/kit'

/** The panel of each marker tool: the regions, points or paths there are, and what the one picked is */
const PANELS: Partial<Record<EditorTool['kind'], (props: { client: PanelClient }) => JSX.Element>> = {
	region: RegionPanel,
	point: PointPanel,
	path: PathPanel,
	measure: MeasurePanel
}

/**
 * What the rules know the map by, marked out on it: regions, points and paths, the ruler, and the game's own tools,
 * by their names; under them, what there is of the kind whose tool is picked. The same tools are on the strip in
 * the scene
 */
export function MarkersPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'map', 'tool')
	const tool = () => client().tool.picked
	const use = (next: EditorTool) => props.client.setTool(next)
	return (
		<aside class='relative h-full overflow-y-auto bg-panel px-3 py-2.5 text-[13px] text-foreground' data-markers-panel>
			<section>
				<h3 class={sectionHead}>
					<span class={title}>Regions</span>
				</h3>
				<div class={labelButtons}>
					<For each={REGION_SHAPES}>
						{(shape) => (
							<ToolButton
								icon={shape.shape === 'circle' ? 'tool.circle' : shape.shape === 'polygon' ? 'tool.polygon' : 'tool.region'}
								label={shape.label}
								hint={shape.hint}
								picked={tool().kind === 'region' && (tool() as { shape: string }).shape === shape.shape}
								onClick={() => use({ kind: 'region', shape: shape.shape })}
							/>
						)}
					</For>
				</div>
			</section>
			<section>
				<h3 class={sectionHead}>
					<span class={title}>Points and paths</span>
				</h3>
				<div class={labelButtons}>
					<ToolButton icon='tool.point' label='Point' hint={POINT_HINT} picked={tool().kind === 'point'} onClick={() => use({ kind: 'point' })} />
					<ToolButton icon='tool.path' label='Path' hint={PATH_HINT} picked={tool().kind === 'path'} onClick={() => use({ kind: 'path' })} />
					<ToolButton
						icon='tool.measure'
						label='Measure'
						hint={MEASURE_HINT}
						picked={tool().kind === 'measure'}
						onClick={() => use({ kind: 'measure' })}
					/>
				</div>
			</section>
			<Show when={props.client.gameTools.length}>
				<section>
					<h3 class={sectionHead}>
						<span class={title}>{props.client.registry.module?.name ?? 'The game'}</span>
					</h3>
					<div class={labelButtons}>
						<For each={props.client.gameTools}>
							{(def) => (
								<ToolButton
									icon={def.icon ?? 'tool'}
									label={def.name}
									hint={def.hint}
									picked={tool().kind === 'custom' && (tool() as { id: string }).id === def.id}
									onClick={() => use({ kind: 'custom', id: def.id })}
								/>
							)}
						</For>
					</div>
				</section>
			</Show>
			<Show when={!PANELS[tool().kind] && !client().map.regions.length && !client().map.points.length && !client().map.paths.length}>
				<p class={`${emptyBox} mt-3`}>No markers on this map yet. Pick a tool, then click or drag in the scene</p>
			</Show>
			{/* keyed: another tool's panel is another component, made anew, not this one with a new value */}
			<Show when={PANELS[tool().kind]} keyed>
				{(Panel) => <Panel client={props.client} />}
			</Show>
		</aside>
	)
}

/** A tool by its icon and its name */
function ToolButton(props: { icon: string; label: string; hint?: string; picked: boolean; onClick: () => void }) {
	return (
		<Button variant='bare' class={cn(labelButton, { [chosenClass]: props.picked })} tip={props.hint} onClick={() => props.onClick()}>
			<Icon name={props.icon} size={16} class={props.picked ? '' : 'text-faint-foreground'} />
			<span class='truncate'>{props.label}</span>
		</Button>
	)
}

export const LIGHT_HINT =
	'Click to put down a light of the map: a lamp with no model, a glowing rune, a campfire’s glow. Drag one to move it; set it in its panel or the Inspector'
export const POINT_HINT = 'Click to put down a spot the rules know by name: where a wave comes in. Drag one to move it, [ and ] turn it'
export const PATH_HINT = 'Click to start a line the rules know by name, then click on to lay it out: a road. Esc to start another'
export const MEASURE_HINT = 'Click two places: how far they are straight, and on foot'
