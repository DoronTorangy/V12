import { For, Show } from 'solid-js'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { SelectionModel } from '#editor/editor/selectionModel'
import { Button, cn } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { ARRANGE_MORE, ARRANGEMENTS, OwnSection } from './Inspector'
import { control, keyOf, labelButton } from './shared'

/*
 * The Inspector's arranging and buttons (design review D18): the selection lined up, spread, stacked…; duplicated,
 * copied, deleted; the buttons a game added for what is selected. What is done is the editor's
 */

/**
 * The selection's arranging and its buttons, as the Inspector shows them
 *
 * @internal
 */
export function SelectionActions(props: { client: EditorClient; model: SelectionModel }) {
	const { objects, selected, arrangeable } = props.model
	return (
		<>
			<OwnSection id='arrange' client={props.client} selected={selected()}>
				<Show when={arrangeable() > 1}>
					<div class='mt-2 grid grid-cols-4 gap-[3px]'>
						<For each={ARRANGEMENTS}>
							{(item) => (
								<Button variant='bare' class={control} tip={item.hint} onClick={() => props.client.arrange(item.how)}>
									{item.label}
								</Button>
							)}
						</For>
					</div>
				</Show>
				<div class='mt-1 grid grid-cols-2 gap-[3px]' data-arrange-more>
					<For each={ARRANGE_MORE}>
						{(item) => (
							<Button variant='bare' class={control} tip={item.hint} data-arrange={item.id} onClick={() => item.run(props.client)}>
								{item.label}
							</Button>
						)}
					</For>
				</div>
			</OwnSection>
			<OwnSection id='buttons' client={props.client} selected={selected()}>
				<div class='mt-3 grid grid-cols-3 gap-1.5 border-t border-border pt-3'>
					<Button
						variant='bare'
						class={cn(labelButton, 'justify-center')}
						tip='A copy a little to the side'
						data-tip-key={keyOf(props.client, 'duplicate')}
						onClick={() => props.client.said(props.client.clipboard.duplicateSelection())}
						disabled={!objects().length}
					>
						<Icon name='duplicate' size={15} />
						Duplicate
					</Button>
					<Button
						variant='bare'
						class={cn(labelButton, 'justify-center')}
						tip={`To put down again where the pointer is, here or on another map (${keyOf(props.client, 'paste')})`}
						data-tip-key={keyOf(props.client, 'copy')}
						onClick={() => props.client.clipboard.copySelection()}
					>
						<Icon name='copy' size={15} />
						Copy
					</Button>
					<Button
						variant='bare'
						class={cn(labelButton, 'justify-center text-danger hover:border-danger')}
						tip='Takes what is selected off the map: one step to undo'
						data-tip-key={keyOf(props.client, 'delete')}
						onClick={() => props.client.selection.deleteSelection()}
					>
						<Icon name='delete' size={15} />
						Delete
					</Button>
				</div>
				{/* the buttons a game added for what is selected (`editor.inspector.addActions`) */}
				<Show when={props.client.inspector.actionsFor(selected()).length}>
					<div class='mt-1.5 grid grid-cols-2 gap-1.5' data-inspector-actions>
						<For each={props.client.inspector.actionsFor(selected())}>
							{(action) =>
								typeof action === 'string' ? (
									<Button
										variant='bare'
										class={cn(labelButton, 'justify-center')}
										tip={props.client.keys.def(action)?.hint}
										data-tip-key={keyOf(props.client, action)}
										data-inspector-action={action}
										onClick={() => void props.client.keys.press(action)}
									>
										{props.client.keys.def(action)?.label ?? action}
									</Button>
								) : (
									<Button
										variant='bare'
										class={cn(labelButton, 'justify-center')}
										tip={action.tip}
										data-inspector-action={action.label}
										onClick={() => action.run(selected())}
									>
										{action.label}
									</Button>
								)
							}
						</For>
					</div>
				</Show>
			</OwnSection>
		</>
	)
}
