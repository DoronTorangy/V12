import { Key } from '@solid-primitives/keyed'
import { createMemo, For, Show } from 'solid-js'
import { createOutlinerModel, OUTLINE_DRAG, type OutlineNode } from '#editor/editor/outlinerModel'
import type { EditorPanelProps, PanelClient } from '#editor/editor/panels'
import { Button, cn, MenuButton, SearchField, TreeView } from '@v12-engine/client/kit'
import { Icon } from './icons'
import { OutlinerGroup, OutlinerItem } from './OutlinerRows'
import { PlayedHierarchy } from './Played'
import { iconButton, note } from './shared'
import type { HierarchySort } from '#editor/editor/prefs'

/** The Hierarchy's orders (`EditorPrefs.hierarchySort`), as its menu says them */
const SORTS: { sort: HierarchySort; label: string; hint: string }[] = [
	{ sort: 'map', label: 'As the map has them', hint: 'In the order they were put down' },
	{ sort: 'name', label: 'By name', hint: 'What each row says, numbers in their order' },
	{ sort: 'type', label: 'By type', hint: 'Then by name' },
	{ sort: 'owner', label: 'By owner', hint: 'The map’s players in their order, then neutral and the creeps; then by name' }
]

/*
 * The Hierarchy (FC1): everything on the map by kind, and the groups things are put in, as one tree. Many are
 * selected at once (a click, Ctrl to add, Shift for a span, the arrows with Shift), the scene's selection being the
 * one truth: the tree shows it, and selecting in the tree sets it. Each thing, group or kind is hidden (not drawn, not
 * picked) or locked (drawn, not picked) with the eye and the lock on its row; what is hidden by id or grouped is kept
 * with the map (`editor.editorState`, `GameMap.editor`), a kind's hiding is not. Isolate (Shift+I) hides everything but
 * the selection until Escape. F2 renames the focused thing or group in place; things are dragged into a group, or onto
 * Groups for a new one; Ctrl+G groups the selection. A kind lists 200, and more a page at a time. The search takes
 * fields too (`owner:2 type:footman tag:ranged`, EQ4), and selects all it found; the selections kept with the map
 * (Ctrl+Alt and a key keeps one, Alt and the key selects it again) are a row under it.
 *
 * What it shows and does is its model (`createOutlinerModel`, design review D18): this draws it (its rows: `OutlinerRows`)
 */

/**
 * The Hierarchy, the editor's own panel (`hierarchy`): everything on the map (`Outliner`), or, while the map is played
 * here, everything in the running world by player and type
 */
export function HierarchyPanel(props: EditorPanelProps) {
	return (
		<PlayedHierarchy
			client={props.editor}
			map={() => (
				<div class='relative h-full overflow-y-auto bg-panel p-2 text-[13px] text-foreground'>
					<Outliner client={props.editor} />
				</div>
			)}
		/>
	)
}

/**
 * Everything on the map, by kind and by group, searched by name, type or owner (`uses:footman` for what names a
 * thing; `owner:2 type:footman tag:ranged kind:building name:gate` by fields). Many selected at once, as the scene has it. Each kind, group or thing hidden or locked while the rest is
 * worked on; the selection isolated; a thing or a group renamed in place with F2; things dragged into groups
 */
export function Outliner(props: { client: PanelClient }) {
	const model = createOutlinerModel(props.client)
	const { search, setSearch, setOpen, expanded, focused, setFocused, root, selectedKeys, applySelection, selectAll, limitOf, more } = model
	const { selectFound, sets, keepSet, selectSet, forgetSet, sort, setSort } = model
	const { kindHidden, kindLocked, hideKind, lockKind, isolating, isolate, isolated, stopIsolating, dropInto, key } = model
	const tree = createMemo(() =>
		TreeView.createTreeCollection<OutlineNode>({ nodeToValue: (node) => node.id, nodeToString: (node) => node.label, rootNode: root() })
	)

	/** A kind of thing's branch: its things a page at a time, select all, hide and lock the kind */
	const KindBranch = (own: { kind: OutlineNode; index: number }) => {
		const group = () => own.kind.group!
		return (
			<TreeView.NodeProvider node={own.kind} indexPath={[own.index]}>
				<TreeView.Branch>
					<div class='flex items-center gap-1'>
						<TreeView.BranchControl class='min-w-0 flex-1 text-muted-foreground hover:text-foreground'>
							<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
							<TreeView.BranchText>
								{own.kind.label} <span class={note}>{own.kind.count}</span>
							</TreeView.BranchText>
						</TreeView.BranchControl>
						<Button
							variant='bare'
							class={iconButton}
							tip='Select all of them'
							aria-label='Select all'
							onClick={() => selectAll(group())}
							disabled={!own.kind.count}
						>
							<Icon name='select-all' size={15} />
						</Button>
						<Button
							variant='bare'
							class={cn(iconButton, { 'text-accent': kindHidden(group()) })}
							tip={kindHidden(group()) ? 'Hidden: not drawn, not picked. A click shows them' : 'Hide: not drawn, not picked'}
							aria-label={kindHidden(group()) ? 'Hidden' : 'Hide'}
							aria-pressed={kindHidden(group())}
							onClick={() => hideKind(group())}
						>
							<Icon name={kindHidden(group()) ? 'hidden' : 'shown'} size={15} />
						</Button>
						<Button
							variant='bare'
							class={cn(iconButton, { 'text-accent': kindLocked(group()) })}
							tip={kindLocked(group()) ? 'Locked: drawn, but not picked. A click unlocks them' : 'Lock: drawn, but not picked'}
							aria-label={kindLocked(group()) ? 'Locked' : 'Lock'}
							aria-pressed={kindLocked(group())}
							onClick={() => lockKind(group())}
						>
							<Icon name={kindLocked(group()) ? 'locked' : 'unlocked'} size={15} />
						</Button>
					</div>
					<TreeView.BranchContent class='mb-1 grid max-h-[240px] overflow-y-auto'>
						<Key each={own.kind.children ?? []} by={(node) => node.id}>
							{(thing, at) => <OutlinerItem model={model} node={thing()} indexPath={[own.index, at()]} />}
						</Key>
						<Show when={(own.kind.count ?? 0) > limitOf(group())}>
							<Button variant='bare' class={`${note} pl-4 text-left hover:text-accent`} data-outliner-more onClick={() => more(group())}>
								And {own.kind.count! - limitOf(group())} more…
							</Button>
						</Show>
					</TreeView.BranchContent>
				</TreeView.Branch>
			</TreeView.NodeProvider>
		)
	}

	/** The groups' branch: things dropped on it make a new group */
	const GroupsBranch = (own: { node: OutlineNode; index: number }) => (
		<TreeView.NodeProvider node={own.node} indexPath={[own.index]}>
			<TreeView.Branch>
				<div
					class='flex items-center gap-1'
					data-outliner-groups
					onDragOver={(event) => {
						if (!event.dataTransfer?.types.includes(OUTLINE_DRAG)) return
						event.preventDefault()
						event.dataTransfer.dropEffect = 'copy'
					}}
					onDrop={(event) => {
						if (dropInto(undefined, event.dataTransfer?.getData(OUTLINE_DRAG))) event.preventDefault()
					}}
				>
					<TreeView.BranchControl class='min-w-0 flex-1 text-muted-foreground hover:text-foreground'>
						<TreeView.BranchIndicator>▸</TreeView.BranchIndicator>
						<TreeView.BranchText>
							{own.node.label} <span class={note}>{own.node.count}</span>
						</TreeView.BranchText>
					</TreeView.BranchControl>
				</div>
				<TreeView.BranchContent class='mb-1 grid'>
					<Key each={own.node.children ?? []} by={(node) => node.id}>
						{(group, at) => <OutlinerGroup model={model} node={group()} indexPath={[own.index, at()]} />}
					</Key>
				</TreeView.BranchContent>
			</TreeView.Branch>
		</TreeView.NodeProvider>
	)

	return (
		<>
			<div class='mb-1 flex items-center gap-1'>
				<SearchField
					class='min-w-0 flex-1'
					placeholder='Search the map'
					data-tip='Words, or owner:2 type:footman tag:ranged kind:building name:gate uses:footman · Ctrl+F or / to type here · Esc empties it'
					value={search()}
					onValue={setSearch}
					data-outliner-search
				/>
				<MenuButton
					variant='bare'
					class={cn(iconButton, { 'text-accent': sort() !== 'map' })}
					tip={`The order of each kind: ${SORTS.find((each) => each.sort === sort())!.label.toLowerCase()}`}
					aria-label='Sort'
					data-outliner-sort={sort()}
					items={() => SORTS.map((each) => ({ label: each.label, hint: each.hint, checked: sort() === each.sort, run: () => setSort(each.sort) }))}
				>
					<Icon name='sort' size={15} />
				</MenuButton>
				<Show when={search().trim()}>
					<Button
						variant='bare'
						class={iconButton}
						tip='Select everything found'
						aria-label='Select everything found'
						data-outliner-select-found
						onClick={selectFound}
					>
						<Icon name='select-all' size={15} />
					</Button>
				</Show>
				<Button
					variant='bare'
					class={iconButton}
					tip='Keep what is selected with the map, to select again: on a key too (Alt and the key selects it)'
					data-tip-key={props.client.keys.key('selection.keep.1')}
					aria-label='Keep the selection'
					data-outliner-keep-set
					onClick={() => keepSet()}
				>
					<Icon name='pin' size={15} />
				</Button>
				<Button
					variant='bare'
					class={iconButton}
					tip='Group what is selected: a folder here, selected, hidden or locked as one'
					data-tip-key={props.client.keys.key('group')}
					aria-label='Group the selection'
					data-outliner-group-button
					onClick={model.group}
				>
					<Icon name='folder' size={15} />
				</Button>
				<Button
					variant='bare'
					class={cn(iconButton, { 'text-accent': isolating() })}
					tip={
						isolating()
							? 'Isolating: everything but a few is hidden. A click shows everything again'
							: 'Isolate: hide everything but what is selected, until Escape'
					}
					data-tip-key={props.client.keys.key('isolate')}
					aria-label='Isolate'
					aria-pressed={isolating()}
					data-outliner-isolate
					onClick={isolate}
				>
					<Icon name='isolate' size={15} />
				</Button>
			</div>
			<Show when={sets().length}>
				<div class='mb-1 flex flex-wrap items-center gap-1' data-outliner-sets>
					<For each={sets()}>
						{(set) => (
							<span class='flex items-center rounded border border-border' data-outliner-set={set.name}>
								<Button
									variant='bare'
									class='px-1.5 py-0.5 text-[12px] hover:text-accent'
									tip={`Select it again: ${set.ids.length === 1 ? 'one thing' : `${set.ids.length} things`}`}
									data-tip-key={set.key !== undefined ? props.client.keys.key(`selection.select.${set.key}`) : undefined}
									onClick={() => selectSet(set.name)}
								>
									{set.name}
								</Button>
								<Button
									variant='bare'
									class={cn(iconButton, 'size-5!')}
									tip='Forget it'
									aria-label={`Forget ${set.name}`}
									data-outliner-forget-set
									onClick={() => forgetSet(set.name)}
								>
									<Icon name='close' size={12} />
								</Button>
							</span>
						)}
					</For>
				</div>
			</Show>
			<Show when={isolating()}>
				<p class={`${note} mb-1 flex items-center gap-2`} data-outliner-isolating>
					<span class='flex-1'>Isolating {isolated()}: the rest is hidden</span>
					<Button variant='bare' class='text-accent hover:underline' onClick={stopIsolating}>
						Show all (Esc)
					</Button>
				</p>
			</Show>
			{/* Ark's tree: the arrows walk it (with Shift, they extend the selection), a letter typed goes to what begins with it */}
			<TreeView.Root
				collection={tree()}
				expandedValue={expanded()}
				onExpandedChange={(details) => setOpen(details.expandedValue)}
				selectionMode='multiple'
				selectedValue={selectedKeys()}
				onSelectionChange={(details) => applySelection(details.selectedValue)}
				focusedValue={focused()}
				onFocusChange={(details) => setFocused(details.focusedValue)}
				onKeyDown={(event) => {
					if ((event.target as HTMLElement).closest('input')) return
					if (key(event.key)) event.preventDefault()
				}}
			>
				<TreeView.Tree aria-label='Everything on the map'>
					<Key each={tree().rootNode.children ?? []} by={(node) => node.id}>
						{(kind, index) => (
							<Show when={kind().kind === 'kind'} fallback={<GroupsBranch node={kind()} index={index()} />}>
								<KindBranch kind={kind()} index={index()} />
							</Show>
						)}
					</Key>
				</TreeView.Tree>
			</TreeView.Root>
		</>
	)
}
