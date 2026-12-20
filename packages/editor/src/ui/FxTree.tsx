import { createMemo, For } from 'solid-js'
import type { FxPart } from '@v12-engine/client'
import { type FxTreeNode, fxPartTree } from '#editor/editor/fxModel'
import { TreeView } from '@v12-engine/client/kit'

/*
 * The tree of an effect's parts (effects plan FX3): each part, with the emitters started from its particles (`sub`) and
 * the parts of an effect written in place under it; picking one picks its part on the timeline
 */

/**
 * The tree of an effect's parts, all open; a node picked picks the part it is in
 *
 * @internal
 */
export function FxTree(props: { parts: readonly FxPart[]; picked: number | undefined; onPick: (index: number | undefined) => void }) {
	const nodes = createMemo(() => fxPartTree(props.parts))
	const collection = createMemo(() =>
		TreeView.createTreeCollection<FxTreeNode>({
			nodeToValue: (node) => node.id,
			nodeToString: (node) => node.label,
			rootNode: { id: 'fx', label: '', index: -1, children: nodes() }
		})
	)
	const allIds = createMemo(() => {
		const ids: string[] = []
		const visit = (list: FxTreeNode[]) => {
			for (const node of list) {
				ids.push(node.id)
				if (node.children) visit(node.children)
			}
		}
		visit(nodes())
		return ids
	})
	const byId = createMemo(() => {
		const map = new Map<string, FxTreeNode>()
		const visit = (list: FxTreeNode[]) => {
			for (const node of list) {
				map.set(node.id, node)
				if (node.children) visit(node.children)
			}
		}
		visit(nodes())
		return map
	})
	return (
		<TreeView.Root
			collection={collection()}
			expandedValue={allIds()}
			selectedValue={props.picked === undefined ? [] : [String(props.picked)]}
			onSelectionChange={(details) => {
				const node = byId().get(details.selectedValue[0] ?? '')
				if (node) props.onPick(node.index)
			}}
		>
			<TreeView.Tree aria-label='Its parts and emitters' data-fx-tree>
				<For each={nodes()}>{(node, index) => <TreeView.Node node={node} indexPath={[index()]} label={(each) => <span class='truncate'>{each.label}</span>} />}</For>
			</TreeView.Tree>
		</TreeView.Root>
	)
}
