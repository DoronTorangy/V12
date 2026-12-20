import { createMemo, createSignal, For, onCleanup, Show } from 'solid-js'
import type { EditorTool } from '#editor/editor/EditorClient'
import type { PanelClient } from '#editor/editor/panels'
import type { BrushTool } from '#editor/editor/MapEditor'
import type { GizmoMode } from '#editor/editor/tools/index'
import { chosen as chosenClass } from '#editor/ui/looks'
import { Button, useOverlays } from '@v12-engine/client/kit'
import { cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { LIGHT_HINT, MEASURE_HINT, PATH_HINT, POINT_HINT } from './MarkersPanel'
import { EFFECT_HINT } from './MapEffectPanels'
import { BRUSH_GROUPS, REGION_SHAPES, follow } from './shared'

/*
 * The tools, in the scene (S22): a strip of icons down its left edge, as Unity's scene tools and Blender's are.
 * Select, move, turn and resize, each one icon; then the brushes and the markers, each family one icon that opens to
 * its members; then the game's own tools. What the picked tool can be set to is the bar beside it (`ToolOptions`).
 */

/** A tool of the strip: what picks it, and whether it is the one picked */
export interface StripTool {
	id: string
	label: string
	hint?: string
	icon: string
	active: (client: PanelClient) => boolean
	pick: (client: PanelClient) => void
}

/** A family of tools under one icon of the strip: the brushes that shape the height, the regions */
export interface StripFamily {
	id: string
	label: string
	icon: string
	members: StripTool[]
}

export type StripItem = StripTool | StripFamily | 'gap'

const isFamily = (item: StripItem): item is StripFamily => item !== 'gap' && 'members' in item

const HANDLES: { mode: GizmoMode; id: string; label: string; hint: string }[] = [
	{ mode: 'none', id: 'select', label: 'Select', hint: 'Pick, drag over the ground and box-select, with no handles' },
	{ mode: 'move', id: 'move', label: 'Move', hint: 'Arrows on what is selected, to move it along one axis' },
	{ mode: 'turn', id: 'turn', label: 'Turn', hint: 'A ring on what is selected, to turn it around its middle' },
	{ mode: 'size', id: 'resize', label: 'Resize', hint: 'A cube on what is selected, to make it bigger or smaller' }
]

const brushTool = (brush: BrushTool, label: string, hint: string, icon: string): StripTool => ({
	id: `brush.${brush}`,
	label,
	hint,
	icon,
	active: (client) => client.tool.picked.kind === 'brush' && client.tool.picked.brush === brush,
	pick: (client) => client.setTool({ kind: 'brush', brush })
})

const plain = (id: string, label: string, hint: string, icon: string, tool: EditorTool): StripTool => ({
	id,
	label,
	hint,
	icon,
	active: (client) =>
		client.tool.picked.kind === tool.kind && (tool.kind !== 'region' || (client.tool.picked as { shape: string }).shape === tool.shape),
	pick: (client) => client.setTool(tool)
})

/** The icon of each family of brushes (`BRUSH_GROUPS`), by its name */
const FAMILY_ICONS: Record<string, string> = { Height: 'tool.height', Cliffs: 'tool.cliffs', Water: 'tool.water', Things: 'tool.things' }

/** What is on the strip, from the top: the editor's tools, then the game's */
export function stripOf(client: PanelClient): StripItem[] {
	return [
		...HANDLES.map((handle): StripTool => ({
			id: handle.id,
			label: handle.label,
			hint: handle.hint,
			icon: `tool.${handle.id}`,
			active: (editor) => editor.tool.picked.kind === 'select' && editor.tool.gizmo.mode === handle.mode,
			pick: (editor) => {
				editor.tool.gizmo.mode = handle.mode
				editor.setTool({ kind: 'select' })
				editor.changes.mark('tool')
			}
		})),
		'gap',
		...BRUSH_GROUPS.map((group): StripFamily => ({
			id: `family.${group.name.toLowerCase()}`,
			label: group.name,
			icon: FAMILY_ICONS[group.name] ?? 'tool',
			members: group.brushes.map((brush) =>
				brushTool(brush.brush, brush.label, brush.hint, brush.brush === 'erase' ? 'tool.erase' : (FAMILY_ICONS[group.name] ?? 'tool'))
			)
		})),
		{
			id: 'family.paint',
			label: 'Paint',
			icon: 'tool.paint',
			members: [
				brushTool('paint', 'Paint brush', 'Paints the ground under the brush with the tile picked', 'tool.paint'),
				brushTool(
					'fill',
					'Fill',
					'A click fills the patch it is on: the cells with the same paint, on the same level, as far as they go',
					'tool.fill'
				)
			]
		},
		'gap',
		{
			id: 'family.regions',
			label: 'Regions',
			icon: 'tool.region',
			members: REGION_SHAPES.map((shape) =>
				plain(
					`region.${shape.shape}`,
					`${shape.label} region`,
					shape.hint,
					shape.shape === 'circle' ? 'tool.circle' : shape.shape === 'polygon' ? 'tool.polygon' : 'tool.region',
					{
						kind: 'region',
						shape: shape.shape
					}
				)
			)
		},
		plain('point', 'Point', POINT_HINT, 'tool.point', { kind: 'point' }),
		plain('path', 'Path', PATH_HINT, 'tool.path', { kind: 'path' }),
		plain('light', 'Light', LIGHT_HINT, 'tool.light', { kind: 'light' }),
		plain('effect', 'Effect', EFFECT_HINT, 'tool.effect', { kind: 'effect' }),
		plain('measure', 'Measure', MEASURE_HINT, 'tool.measure', { kind: 'measure' }),
		// the kinds of thing of the game's own: a tool each, which puts one down where the map is clicked
		...(client.kinds.list().length ? (['gap'] as const) : []),
		...client.kinds.list().map((kind): StripTool => ({
			id: `thing.${kind.id}`,
			label: kind.name,
			hint: kind.hint ?? `Click to put down a ${kind.name.toLowerCase()}; the select tool moves it, turns it and takes it away`,
			icon: kind.icon ?? 'tool.point',
			active: (editor) => editor.tool.picked.kind === 'thing' && editor.tool.picked.thing === kind.id,
			pick: (editor) => editor.setTool({ kind: 'thing', thing: kind.id })
		})),
		...(client.gameTools.length ? (['gap'] as const) : []),
		...client.gameTools.map((def): StripTool => ({
			id: `custom.${def.id}`,
			label: def.name,
			hint: def.hint,
			icon: def.icon ?? 'tool',
			active: (editor) => editor.tool.picked.kind === 'custom' && editor.tool.picked.id === def.id,
			pick: (editor) => editor.setTool({ kind: 'custom', id: def.id })
		}))
	]
}

const face =
	'relative grid size-8 flex-none place-content-center rounded-md border border-transparent text-muted-foreground transition-colors hover:bg-panel-raised hover:text-foreground'

/** The strip of tools down the left edge of the scene */
export function ToolStrip(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool', 'prefs', 'registries')
	const overlays = useOverlays()
	/**
	 * What is on the strip: made again only when the kinds and tools of the game's own change (added or taken away in code), so
	 * that the icons stay as they are through everything else that changes
	 */
	const kinds = createMemo(() =>
		[...client().kinds.list(), ...client().tools.list()]
			.map((kind) => `${kind.id}\n${kind.name}\n${kind.icon ?? ''}\n${kind.hint ?? ''}`)
			.join('\n\n')
	)
	const strip = createMemo(() => (kinds(), stripOf(props.client)))
	/** The member of each family that was picked last: what a click on its icon picks again */
	const [last, setLast] = createSignal<Record<string, string>>({})
	const lastOf = (family: StripFamily) => family.members.find((member) => member.id === last()[family.id]) ?? family.members[0]
	const activeOf = (family: StripFamily) => family.members.find((member) => member.active(client()))
	// what a tool's key does (the action `tool.<its id here>`): a family's picks the one used last, and the next of it when it is the one picked
	props.client.shellState.strip = (id) => {
		const item = strip().find((each) => each !== 'gap' && each.id === id)
		if (!item || item === 'gap') return false
		if (!isFamily(item)) item.pick(props.client)
		else {
			const now = activeOf(item)
			const next = now ? item.members[(item.members.indexOf(now) + 1) % item.members.length] : lastOf(item)
			setLast({ ...last(), [item.id]: next.id })
			next.pick(props.client)
		}
		return true
	}
	onCleanup(() => (props.client.shellState.strip = undefined))
	/** The key a tool or a family of the strip is on now (`editor.keys`), for its tooltip */
	const keyOf = (id: string) => (client(), props.client.keys.key(`tool.${id}`) || undefined)
	const open = (family: StripFamily, by: HTMLElement) =>
		overlays.openMenu(
			by,
			family.members.map((member) => ({
				label: member.label,
				checked: member.active(props.client),
				run: () => {
					setLast({ ...last(), [family.id]: member.id })
					member.pick(props.client)
				}
			})),
			'right-start'
		)
	return (
		<div
			class={cn(
				'pointer-events-auto absolute top-2.5 left-2.5 flex flex-col gap-0.5 overflow-y-auto rounded-lg border border-border bg-panel p-1 shadow-raised [scrollbar-width:none]',
				// above the minimap, when it is in the corner under it
				client().prefs.minimap && client().prefs.minimapCorner === 'left' ? 'max-h-[calc(100%-252px)]' : 'max-h-[calc(100%-20px)]'
			)}
			data-tool-strip
		>
			<For each={strip()}>
				{(item) => {
					if (item === 'gap') return <span class='mx-1 my-0.5 h-px flex-none bg-border' />
					if (!isFamily(item)) {
						return (
							<Button
								variant='bare'
								class={cn(face, { [chosenClass]: item.active(client()) })}
								data-tool={item.id}
								tip={`${item.label}${item.hint ? `: ${item.hint}` : ''}`}
								data-tip-key={keyOf(item.id)}
								aria-label={item.label}
								aria-pressed={item.active(client())}
								onClick={() => item.pick(props.client)}
							>
								<Icon name={item.icon} size={18} />
							</Button>
						)
					}
					const shown = () => activeOf(item) ?? lastOf(item)
					return (
						<Button
							variant='bare'
							class={cn(face, { [chosenClass]: !!activeOf(item) })}
							data-tool={item.id}
							tip={`${item.label}: ${shown().label}. Click again, or right-click, for ${item.members.length > 2 ? 'the others' : 'the other'}`}
							data-tip-key={keyOf(item.id)}
							aria-label={item.label}
							aria-haspopup='menu'
							aria-pressed={!!activeOf(item)}
							// the one picked last; once the family is the one picked, its members
							onClick={(event) => (activeOf(item) ? open(item, event.currentTarget) : lastOf(item).pick(props.client))}
							onContextMenu={(event) => {
								event.preventDefault()
								open(item, event.currentTarget)
							}}
						>
							<Icon name={shown().icon} size={18} />
							{/* more under it */}
							<span class='absolute right-[2px] bottom-[2px] size-0 border-[3px] border-transparent border-r-current border-b-current opacity-60' />
						</Button>
					)
				}}
			</For>
			<Show when={client().tool.picked.kind === 'start' || client().tool.picked.kind === 'camp'}>
				{/* a tool picked elsewhere (a player's start, a camp): shown as the one picked, so the strip never says another is */}
				<span
					class={cn(face, chosenClass)}
					data-tip={client().tool.picked.kind === 'start' ? "Putting down a player's start" : 'Putting down a creep camp'}
				>
					<Icon name={client().tool.picked.kind === 'start' ? 'tool.start' : 'tool.camp'} size={18} />
				</span>
			</Show>
		</div>
	)
}
