/**
 * The tree of a model's parts, as the Model view and the Split dialog list it: from what its file is made of
 * (`modelAnatomy`), the nodes that draw something or hold what does, the bones folded under a branch of their own
 */
import type { AnatomyNode, ModelAnatomy, PrimitiveFacts } from '@v12-engine/client/common'
import { matchWords } from '@v12-engine/client/kit'

/**
 * A node of the tree of parts: a node of the file, or a primitive of the mesh it draws
 *
 * @beta
 */
export interface PartNode {
	/** The part in the tree: `n:<node>`, or `p:<mesh>` for a primitive of a mesh of several */
	id: string
	/** What its row says: the node's name, or the mesh the primitive is drawn as */
	label: string
	/** The node of the file it is */
	node?: AnatomyNode
	/** The primitive it is, or the one its node draws */
	primitive?: PrimitiveFacts
	/** What hangs from it */
	children?: PartNode[]
}

/**
 * Every primitive under a node of the file, drawn: what is outlined when the node is picked
 *
 * @internal
 */
export const primitivesUnder = (node: AnatomyNode): PrimitiveFacts[] => [...(node.mesh?.primitives ?? []), ...node.children.flatMap(primitivesUnder)]

/**
 * Every primitive of a part of the tree: a node's and what hangs from it, or the one primitive
 *
 * @beta
 */
export const primitivesOf = (part: PartNode): PrimitiveFacts[] => (part.node ? primitivesUnder(part.node) : part.primitive ? [part.primitive] : [])

/**
 * The meshes of the stage a part is drawn as: to light them, or to show them alone
 *
 * @beta
 */
export const drawnAs = (part: PartNode | undefined): string[] => (part ? primitivesOf(part).map((p) => p.drawnAs) : [])

/**
 * How many triangles a part draws, with everything under it
 *
 * @beta
 */
export const trianglesOf = (part: PartNode): number => primitivesOf(part).reduce((sum, p) => sum + p.triangles, 0)

/**
 * The tree of parts: nodes that draw something or hold what does; the bones under a branch of their own, folded
 *
 * @internal
 */
export function partsOf(anatomy: ModelAnatomy): PartNode[] {
	const nodeOf = (node: AnatomyNode): PartNode | undefined => {
		const children = node.children.map(nodeOf).filter((child): child is PartNode => !!child)
		const primitives = node.mesh?.primitives ?? []
		// a mesh of one primitive is that primitive; of several, each is a child of it
		const parts: PartNode[] =
			primitives.length > 1 ? primitives.map((primitive) => ({ id: `p:${primitive.drawnAs}`, label: primitive.drawnAs, primitive })) : []
		const all = [...parts, ...children]
		if (!primitives.length && !all.length && node.kind === 'bone') return undefined
		return {
			id: `n:${node.index}`,
			label: node.name,
			node,
			primitive: primitives.length === 1 ? primitives[0] : undefined,
			children: all.length ? all : undefined
		}
	}
	return anatomy.tree.map(nodeOf).filter((node): node is PartNode => !!node)
}

/**
 * Every part by its id, the tree walked
 *
 * @internal
 */
export function partsById(parts: PartNode[]): Map<string, PartNode> {
	const all = new Map<string, PartNode>()
	const walk = (node: PartNode) => {
		all.set(node.id, node)
		node.children?.forEach(walk)
	}
	parts.forEach(walk)
	return all
}

/**
 * The ids of the parts from the top down to the one drawn as a mesh of the stage: to open the tree down to it. None for no such mesh
 *
 * @internal
 */
export function pathTo(parts: PartNode[], mesh: string): string[] {
	const path: string[] = []
	const find = (node: PartNode, above: string[]): boolean => {
		if (node.primitive?.drawnAs === mesh) {
			path.push(...above, node.id)
			return true
		}
		return !!node.children?.some((child) => find(child, [...above, node.id]))
	}
	parts.some((node) => find(node, []))
	return path
}

/**
 * The ids of the parts whose children draw something: opened at first, so that what draws is in sight at once
 *
 * @internal
 */
export function openAtFirst(parts: PartNode[]): string[] {
	const open: string[] = []
	const walk = (node: PartNode) => {
		if (node.children?.some((child) => child.primitive || child.children?.some((under) => under.primitive))) open.push(node.id)
		node.children?.forEach(walk)
	}
	parts.forEach(walk)
	return open
}

/**
 * The parts whose label has every word typed, with what they hang from kept so that they can be reached: a part is
 * kept when its own label has the words or something under it does (a part whose label has them keeps all it holds).
 * `open` are the kept parts that hold others, to show the tree open down to what was found. With nothing typed, all
 *
 * @internal
 */
export function findParts(parts: PartNode[], query: string): { parts: PartNode[]; open: string[] } {
	if (!query.trim()) return { parts, open: [] }
	const open: string[] = []
	const keep = (node: PartNode): PartNode | undefined => {
		if (matchWords(query, node.label)) return node
		const children = (node.children ?? []).flatMap((child) => keep(child) ?? [])
		if (!children.length) return undefined
		open.push(node.id)
		return { ...node, children }
	}
	return { parts: parts.flatMap((node) => keep(node) ?? []), open }
}
