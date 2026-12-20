import { Show } from 'solid-js'
import type { PanelFailure } from '#editor/editor/panels'
import { Button, Collapsible, IconButton, Panel, Text } from '@v12-engine/client/kit'
import { Icon } from './icons'

/*
 * What a panel that failed shows (editor-panels F3): what went wrong and where, the stack folded under it, and Reload,
 * which draws the panel again from the start. Over the top of what the panel drew, which stays as it was: one that
 * threw as it was drawn has nothing under it, one whose listener threw later is still there to be read. The editor
 * goes on either way.
 */

export function PanelError(props: {
	name: string
	failure: PanelFailure
	/** How many times it failed since it was drawn */
	count: number
	onReload: () => void
	onDismiss: () => void
}) {
	return (
		<Panel tone='raised' padding='sm' class='absolute inset-x-2 top-2 z-20 border-danger text-[13px] shadow-floating' role='alert' data-panel-error>
			<div class='flex items-start gap-2'>
				<Icon name='problems' size={16} class='mt-0.5 flex-none text-danger' />
				<div class='min-w-0 flex-1'>
					<Text kind='label' as='p'>
						The {props.name} panel failed in its {props.failure.where}
						<Show when={props.count > 1}> ({props.count} times)</Show>
					</Text>
					<p class='mt-0.5 break-words text-muted-foreground' data-panel-error-message>
						{props.failure.message}
					</p>
					<Show when={props.failure.stack}>
						<Collapsible.Root class='mt-1' lazyMount>
							<Collapsible.Trigger>
								<Collapsible.Indicator>▶</Collapsible.Indicator>
								The stack
							</Collapsible.Trigger>
							<Collapsible.Content>
								<pre class='mt-1 max-h-48 overflow-auto font-mono text-[11px] whitespace-pre-wrap text-muted-foreground'>{props.failure.stack}</pre>
							</Collapsible.Content>
						</Collapsible.Root>
					</Show>
					<div class='mt-2 flex gap-2'>
						<Button size='sm' variant='primary' onClick={() => props.onReload()} tip='Draw the panel again from the start'>
							Reload
						</Button>
					</div>
				</div>
				<IconButton size='icon-sm' variant='ghost' label='Put this away' onClick={() => props.onDismiss()}>
					<Icon name='close' size={14} />
				</IconButton>
			</div>
		</Panel>
	)
}
