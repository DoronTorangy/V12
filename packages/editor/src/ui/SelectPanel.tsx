import { For } from 'solid-js'
import type { ToolState } from '#editor/editor/toolState'
import type { PanelClient } from '#editor/editor/panels'
import type { GizmoMode } from '#editor/editor/tools/index'
import { chosen as chosenClass } from '#editor/ui/looks'
import { follow, brushBox, title, control, keyOf, note } from './shared'
import { Button, cn, Label } from '@v12-engine/client/kit'
import { Checkbox } from '@v12-engine/client/kit'

const GIZMO_MODES: { mode: GizmoMode; label: string; key: string; hint: string }[] = [
	{ mode: 'none', label: 'None', key: 'Q', hint: 'No handles: drag what is selected over the ground' },
	{ mode: 'move', label: 'Move', key: 'W', hint: 'Arrows to move the selection along one axis. Drag the selection itself to move it freely' },
	{ mode: 'turn', label: 'Turn', key: 'E', hint: 'A ring to turn the selection around its middle' },
	{ mode: 'size', label: 'Resize', key: 'R', hint: 'A cube to make the selection bigger or smaller' }
]

/** The handles on the selection: which ones, and how they go */
export function SelectPanel(props: { client: PanelClient }) {
	const client = follow(props.client, 'tool')
	const set = (change: Partial<ToolState['gizmo']>) => {
		Object.assign(props.client.tool.gizmo, change)
		props.client.changes.mark('tool')
	}
	return (
		<section class={brushBox}>
			<h3 class={title}>Handles</h3>
			<div class='grid grid-cols-[repeat(4,1fr)] gap-[3px]'>
				<For each={GIZMO_MODES}>
					{(item) => (
						<Button
							variant='bare'
							class={cn(`${control} text-center`, { [chosenClass]: client().tool.gizmo.mode === item.mode })}
							tip={`${item.hint} (${item.key})`}
							onClick={() => set({ mode: item.mode })}
						>
							{item.label}
						</Button>
					)}
				</For>
			</div>
			<Label class='flex items-center gap-1.5' data-tip='The handles go in steps: half a cell, 15 degrees, a tenth of the size'>
				<Checkbox checked={client().tool.gizmo.snap} onValue={(checked) => set({ snap: checked })} />
				Snap to steps
			</Label>
			<Label class='flex items-center gap-1.5' data-tip='The arrows point the way a single selected object faces, not along the map'>
				<Checkbox checked={client().tool.gizmo.local} onValue={(checked) => set({ local: checked })} />
				Along the object
			</Label>
			<h3 class={`${title} mt-1`}>The box takes</h3>
			<div class='flex gap-3'>
				<For
					each={
						[
							{ key: 'trees', label: 'Trees' },
							{ key: 'doodads', label: 'Doodads' }
						] as const
					}
				>
					{(item) => (
						<Label class='flex items-center gap-1.5'>
							<Checkbox
								checked={client().boxTakes[item.key]}
								onValue={(checked) => {
									props.client.boxTakes[item.key] = checked
									props.client.changes.mark('tool')
								}}
							/>
							{item.label}
						</Label>
					)}
				</For>
			</div>
			<p class={note}>
				{keyOf(client(), 'select-all')} selects everything; {keyOf(client(), 'copy')}, {keyOf(client(), 'cut')} and {keyOf(client(), 'paste')} copy,
				cut and paste where the pointer is, between maps too
			</p>
		</section>
	)
}
