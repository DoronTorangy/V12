import { createMemo, For } from 'solid-js'
import type { AssetTreeNode } from '#editor/editor/assets/panel'
import { TreeView } from '@v12-engine/client/kit'
import type { AssetsPage } from './AssetsToolbar'
import { note } from './shared'

/*
 * The Assets panel's tree (design review D18): where the files are, the map's, the game's folder by folder, the shared
 * ones, the groups of `@v12-engine/assets`, each with how many. The place picked narrows the files: the model's
 */

/**
 * The Assets panel's tree of where the files are
 *
 * @internal
 */
export function AssetsTree(props: { page: AssetsPage }) {
	const { assets, tree, node, open } = props.page.model
	const collection = createMemo(() =>
		TreeView.createTreeCollection<AssetTreeNode>({
			nodeToValue: (each) => each.id,
			nodeToString: (each) => each.label,
			rootNode: {
				id: 'root',
				label: '',
				place: 'game',
				count: assets().length,
				children: [{ id: 'all', label: 'Everything', place: 'game', count: assets().length }, ...tree()]
			}
		})
	)
	return (
		<div class='scroll-thin min-h-0 overflow-y-auto border-r border-border p-1' data-asset-tree>
			<TreeView.Root
				collection={collection()}
				selectionMode='single'
				selectedValue={[node() || 'all']}
				onSelectionChange={(details) => node.set(details.selectedValue[0] === 'all' ? '' : (details.selectedValue[0] ?? ''))}
				expandedValue={open()}
				onExpandedChange={(details) => open.set(details.expandedValue)}
			>
				<TreeView.Tree aria-label='Where the files are'>
					<For each={collection().rootNode.children ?? []}>
						{(each, i) => (
							<TreeView.Node
								node={each}
								indexPath={[i()]}
								label={(n) => (
									<span class='flex min-w-0 flex-1 items-baseline gap-1'>
										<span class='min-w-0 flex-1 truncate'>{n.label}</span>
										<span class={`${note} mt-0! tabular-nums`}>{n.count}</span>
									</span>
								)}
							/>
						)}
					</For>
				</TreeView.Tree>
			</TreeView.Root>
		</div>
	)
}
