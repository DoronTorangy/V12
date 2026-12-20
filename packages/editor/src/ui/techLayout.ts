import type { TechEdge, TechNode } from '@v12-engine/engine'
import type { ItemNode, ItemTree } from '#editor/editor/itemTree'

/** The size of a thing of the tree, and the room between them, in the drawing's units */
export const NODE = { width: 132, height: 30, gapX: 56, gapY: 12, pad: 16 }

export interface TechPlace {
	x: number
	y: number
	node: TechNode
}

/** How many times the order of a tier is settled by its neighbours', down the tiers and back up */
const SWEEPS = 6

/** The crossings of the edges between neighbouring tiers, for an order (`row` of each id): a measure for the tests */
export function techCrossings(edges: readonly TechEdge[], row: ReadonlyMap<string, number>, tier: ReadonlyMap<string, number>): number {
	const between = edges.filter((edge) => tier.get(edge.to) === tier.get(edge.from)! + 1)
	let crossings = 0
	for (let i = 0; i < between.length; i++)
		for (let j = i + 1; j < between.length; j++) {
			const a = between[i]!
			const b = between[j]!
			if (tier.get(a.from) !== tier.get(b.from)) continue
			const before = Math.sign(row.get(a.from)! - row.get(b.from)!)
			const after = Math.sign(row.get(a.to)! - row.get(b.to)!)
			if (before * after < 0) crossings++
		}
	return crossings
}

/**
 * Where each thing of a tech tree is: its tier across, its place in the tier down. A tier starts in kind and name
 * order; then each is ordered by the mean place of what it is joined to, down the tiers and back, so that the lines
 * between neighbours cross less and a thing sits beside what it makes and what makes it. Each column is centred on
 * the tallest
 */
export function techLayout(nodes: readonly TechNode[], edges: readonly TechEdge[]): { at: Map<string, TechPlace>; width: number; height: number } {
	const byTier = new Map<number, TechNode[]>()
	for (const node of nodes) byTier.set(node.tier, [...(byTier.get(node.tier) ?? []), node])
	const tiers = [...byTier.keys()].sort((a, b) => a - b)
	for (const tier of tiers) byTier.get(tier)!.sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
	const joined = new Map<string, string[]>()
	for (const edge of edges) {
		joined.set(edge.from, [...(joined.get(edge.from) ?? []), edge.to])
		joined.set(edge.to, [...(joined.get(edge.to) ?? []), edge.from])
	}
	const row = new Map<string, number>()
	const number = () => {
		for (const tier of tiers) byTier.get(tier)!.forEach((node, index) => row.set(node.id, index))
	}
	number()
	const settle = (tier: number, side: (other: number) => boolean) => {
		const own = byTier.get(tier)!
		const mean = (node: TechNode) => {
			const near = (joined.get(node.id) ?? []).filter((id) => {
				const other = nodes.find((each) => each.id === id)
				return other !== undefined && side(other.tier)
			})
			return near.length ? near.reduce((sum, id) => sum + row.get(id)!, 0) / near.length : row.get(node.id)!
		}
		const key = new Map(own.map((node) => [node.id, mean(node)]))
		own.sort((a, b) => key.get(a.id)! - key.get(b.id)! || row.get(a.id)! - row.get(b.id)!)
		own.forEach((node, index) => row.set(node.id, index))
	}
	for (let sweep = 0; sweep < SWEEPS; sweep++) {
		for (const tier of tiers.slice(1)) settle(tier, (other) => other < tier)
		for (const tier of [...tiers].reverse().slice(1)) settle(tier, (other) => other > tier)
	}
	const tallest = Math.max(...tiers.map((tier) => byTier.get(tier)!.length), 0)
	const at = new Map<string, TechPlace>()
	for (const tier of tiers) {
		const own = byTier.get(tier)!
		const lift = ((tallest - own.length) * (NODE.height + NODE.gapY)) / 2
		own.forEach((node, index) =>
			at.set(node.id, {
				x: NODE.pad + tiers.indexOf(tier) * (NODE.width + NODE.gapX),
				y: NODE.pad + lift + index * (NODE.height + NODE.gapY),
				node
			})
		)
	}
	const width = tiers.length ? NODE.pad * 2 + tiers.length * NODE.width + (tiers.length - 1) * NODE.gapX : NODE.pad * 2
	const height = NODE.pad * 2 + Math.max(tallest, 1) * NODE.height + Math.max(tallest - 1, 0) * NODE.gapY
	return { at, width, height }
}

/** The path of a line from one thing to another: out of the right side, in at the left (or round, where it goes back) */
export function techPath(from: TechPlace, to: TechPlace): string {
	const x1 = from.x + NODE.width
	const y1 = from.y + NODE.height / 2
	const y2 = to.y + NODE.height / 2
	if (to.x > x1) {
		const reach = Math.min(NODE.gapX, (to.x - x1) / 2) + (to.x - x1 > NODE.gapX ? (to.x - x1 - NODE.gapX) / 4 : 0)
		return `M ${x1} ${y1} C ${x1 + reach} ${y1}, ${to.x - reach} ${y2}, ${to.x} ${y2}`
	}
	return `M ${x1} ${y1} C ${x1 + NODE.gapX} ${y1}, ${to.x - NODE.gapX} ${y2}, ${to.x} ${y2}`
}

/**
 * Where each item of a tree is drawn: its tier's column across, its place in it down, ordered to cross the lines least
 * (`techLayout`), with where each column starts for its heading
 *
 * @beta
 */
export function itemTreeLayout(tree: ItemTree): { at: Map<string, TechPlace & { item: ItemNode }>; width: number; height: number; columns: { tier: string; x: number }[] } {
	const column = new Map(tree.tiers.map((tier, index) => [tier, index]))
	const nodes = tree.nodes.map((node): TechNode => ({ id: node.id, kind: 'unit', name: node.name, tier: column.get(node.tier) ?? 0 }))
	const laid = techLayout(
		nodes,
		tree.edges.map((edge) => ({ from: edge.from, to: edge.to, kind: 'builds' as const }))
	)
	const byId = new Map(tree.nodes.map((node) => [node.id, node]))
	const at = new Map([...laid.at].map(([id, place]) => [id, { ...place, item: byId.get(id)! }]))
	const xs = new Map([...at.values()].map((place) => [place.node.tier, place.x]))
	return { at, width: laid.width, height: laid.height, columns: tree.tiers.map((tier, index) => ({ tier, x: xs.get(index) ?? 0 })) }
}
