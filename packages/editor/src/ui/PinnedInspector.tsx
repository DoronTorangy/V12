import { Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import { Button, cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { SelectionPanel } from './SelectionPanel'
import { follow, iconButton, note } from './shared'

/*
 * The Inspector with its pin (EDF7, as Unity's lock): the pin, on the row of the Inspector's search, and while the
 * Inspector is pinned the panel is drawn for the pinned things (`editor.pin`), whatever else is picked
 */

/**
 * The Inspector's pin: pinned, it stays on the things it was pinned to while others are picked, and what is changed in it
 * is changed on them; a click on the pin lets it follow the selection again
 *
 * @beta
 */
export function InspectorPin(props: { client: EditorClient }) {
	const client = follow(props.client, 'selection')
	const pinned = () => client().pin.on
	return (
		<Button
			variant='bare'
			class={cn(iconButton, { 'text-accent': pinned() })}
			aria-label={pinned() ? 'Unpin the Inspector' : 'Pin the Inspector to what is selected'}
			aria-pressed={pinned()}
			tip={
				pinned()
					? 'Let the Inspector follow what is selected again'
					: 'Keep the Inspector on what is selected while you pick other things: to edit it, or to drop a row of the Hierarchy on one of its fields'
			}
			data-tip-key={props.client.keys.key('pin-inspector') || undefined}
			data-pin-inspector
			onClick={() => props.client.pin.toggle()}
		>
			<Icon name={pinned() ? 'unpin' : 'pin'} size={14} />
		</Button>
	)
}

/**
 * The Inspector's selection panel, with what it is pinned to said over it while it is
 *
 * @beta
 */
export function PinnedInspector(props: { client: EditorClient }) {
	const client = follow(props.client, 'selection')
	const pinned = () => client().pin.on
	const count = () => client().pin.selection?.count() ?? 0
	// a thing of the selection that is not what it is pinned to: the panel does not show it
	const elsewhere = () => pinned() && client().selection.count() > 0
	return (
		<div class='flex min-h-0 flex-1 flex-col' data-pinned-inspector={pinned() ? '' : undefined}>
			<Show when={pinned()}>
				<div class='flex flex-none items-center gap-1 px-3 pt-1'>
					<span class={cn(note, 'flex-1 truncate')} data-pin-state>
						Pinned to {count() === 1 ? 'one thing' : `${count()} things`}
						{elsewhere() ? ': what you pick is not shown here' : ''}
					</span>
				</div>
			</Show>
			<div class='min-h-0 flex-1 overflow-y-auto'>
				<Show when={client().pin.view()} keyed fallback={<SelectionPanel client={props.client} />}>
					{(view) => <SelectionPanel client={view} />}
				</Show>
			</div>
		</div>
	)
}
