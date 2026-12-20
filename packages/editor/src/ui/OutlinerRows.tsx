import { Key } from '@solid-primitives/keyed'
import { Show } from 'solid-js'
import { targetFromKey, targetKey } from '#editor/editor/map/editorData'
import { kindOf } from '#editor/editor/map/collections'
import { outlineKindDragType } from '#editor/editor/outlineDrop'
import { OUTLINE_DRAG, type OutlineNode, type OutlinerModel } from '#editor/editor/outlinerModel'
import { Button, cn, TextField, TreeView, useOverlays } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { iconButton, input, note } from './shared'

/*
 * The outliner's rows (design review D18): a thing's or a group's row (its name or the field renaming it, the eye and
 * the lock, dragged into a group, its menu), a group's branch with its groups and things, a thing's row of the tree.
 * What a row does is the model's
 */

/**
 * A thing's or a group's row: its name (or the field renaming it), the eye and the lock
 *
 * @internal
 */
export function OutlinerRow(props: { model: OutlinerModel; node: OutlineNode; class?: string }) {
	const { renaming, setRenaming, renameValue, rename, hiddenNode, lockedNode, hide, lock, dragged, menuOf } = props.model
	const overlays = useOverlays()
	const node = () => props.node
	let field: HTMLInputElement | undefined
	return (
		<div
			class={cn('group flex min-w-0 flex-1 items-center gap-1', props.class)}
			draggable={node().kind === 'item' ? 'true' : 'false'}
			onDragStart={(event) => {
				if (!event.dataTransfer || node().kind !== 'item') return
				const keys = dragged(node())
				event.dataTransfer.setData(OUTLINE_DRAG, JSON.stringify(keys))
				// the kinds of what is dragged, for a field to say whether it takes one while it is over it (`outlineDrop`)
				for (const key of keys) {
					const target = targetFromKey(key)
					if (target) event.dataTransfer.setData(outlineKindDragType(kindOf(target)), '')
				}
				event.dataTransfer.effectAllowed = 'move'
			}}
			onContextMenu={(event) => {
				event.preventDefault()
				event.stopPropagation()
				overlays.openMenu({ x: event.clientX, y: event.clientY }, menuOf(node()))
			}}
		>
			<Show
				when={renaming() === node().id}
				fallback={
					<span class={cn('min-w-0 flex-1 truncate', { 'text-faint-foreground line-through': hiddenNode(node()) })} data-tip={node().label}>
						{node().label}
					</span>
				}
			>
				<TextField
					variant='bare'
					ref={(element) => {
						field = element
						requestAnimationFrame(() => (element.focus(), element.select()))
					}}
					class={`${input} min-w-0 flex-1 py-0`}
					value={renameValue(node())}
					data-outliner-rename
					onClick={(event) => event.stopPropagation()}
					onKeyDown={(event) => {
						event.stopPropagation()
						if (event.key === 'Enter') rename(node(), field!.value)
						else if (event.key === 'Escape') setRenaming(undefined)
					}}
					onBlur={() => renaming() === node().id && rename(node(), field!.value)}
				/>
			</Show>
			<Button
				variant='bare'
				class={cn(iconButton, 'opacity-0 group-hover:opacity-100', { 'opacity-100 text-accent': hiddenNode(node()) })}
				tip={hiddenNode(node()) ? 'Hidden: not drawn, not picked. A click shows it' : 'Hide: not drawn, not picked'}
				aria-label={hiddenNode(node()) ? 'Hidden' : 'Hide'}
				aria-pressed={hiddenNode(node())}
				data-outliner-hide
				onClick={(event) => {
					event.stopPropagation()
					hide(node())
				}}
			>
				<Icon name={hiddenNode(node()) ? 'hidden' : 'shown'} size={14} />
			</Button>
			<Button
				variant='bare'
				class={cn(iconButton, 'opacity-0 group-hover:opacity-100', { 'opacity-100 text-accent': lockedNode(node()) })}
				tip={lockedNode(node()) ? 'Locked: drawn, but not picked (Alt-click picks through). A click unlocks it' : 'Lock: drawn, but not picked'}
				aria-label={lockedNode(node()) ? 'Locked' : 'Lock'}
				aria-pressed={lockedNode(node())}
				data-outliner-lock
				onClick={(event) => {
					event.stopPropagation()
					lock(node())
				}}
			>
				<Icon name={lockedNode(node()) ? 'locked' : 'unlocked'} size={14} />
			</Button>
		</div>
	)
}

/**
 * A branch of the tree: a group with its groups and things, drawn under one another; things dropped on it go in it
 *
 * @internal
 */
export function OutlinerGroup(props: { model: OutlinerModel; node: OutlineNode; indexPath: number[] }) {
	return (
		<TreeView.NodeProvider node={props.node} indexPath={props.indexPath}>
			<TreeView.Branch>
				<div
					class='flex items-center gap-1'
					data-outliner-group={props.node.editorGroup?.id}
					onDragOver={(event) => {
						if (!event.dataTransfer?.types.includes(OUTLINE_DRAG)) return
						event.preventDefault()
						event.dataTransfer.dropEffect = 'move'
					}}
					onDrop={(event) => {
						if (props.node.editorGroup && props.model.dropInto(props.node, event.dataTransfer?.getData(OUTLINE_DRAG))) event.preventDefault()
					}}
				>
					<TreeView.BranchControl class='min-w-0 flex-1 text-foreground hover:text-accent'>
						<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
						<Icon name='folder' size={13} class='text-muted-foreground' />
						<TreeView.BranchText class='min-w-0 flex-1'>
							<OutlinerRow model={props.model} node={props.node} />
						</TreeView.BranchText>
						<span class={`${note} mt-0! tabular-nums`}>{props.node.count}</span>
					</TreeView.BranchControl>
				</div>
				<TreeView.BranchContent class='mb-1 grid'>
					<Key each={props.node.children ?? []} by={(node) => node.id}>
						{(child, at) => (
							<Show
								when={child().kind === 'group'}
								fallback={<OutlinerItem model={props.model} node={child()} indexPath={[...props.indexPath, at()]} />}
							>
								<OutlinerGroup model={props.model} node={child()} indexPath={[...props.indexPath, at()]} />
							</Show>
						)}
					</Key>
					<Show when={!props.node.children?.length}>
						<p class={`${note} pl-4`}>Empty: drag things in</p>
					</Show>
				</TreeView.BranchContent>
			</TreeView.Branch>
		</TreeView.NodeProvider>
	)
}

/**
 * A thing's row of the tree
 *
 * @internal
 */
export function OutlinerItem(props: { model: OutlinerModel; node: OutlineNode; indexPath: number[] }) {
	return (
		<TreeView.NodeProvider node={props.node} indexPath={props.indexPath}>
			<TreeView.Item class='min-w-0 hover:text-accent' data-outliner-item={props.node.item ? targetKey(props.node.item.target) : undefined}>
				<TreeView.ItemText class='min-w-0 flex-1'>
					<OutlinerRow model={props.model} node={props.node} />
				</TreeView.ItemText>
			</TreeView.Item>
		</TreeView.NodeProvider>
	)
}
