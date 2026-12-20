import { describe, expect, it } from 'vitest'
import type { TechEdge, TechNode } from '@v12-engine/engine'
import { NODE, techCrossings, techLayout, techPath } from '#editor/ui/techLayout'

const node = (id: string, tier: number): TechNode => ({ id, kind: 'unit', name: id, tier })

/** Two pairs whose names, in order, would cross the lines: a0 makes d1 and d2, b0 makes c1 and c2 */
const crossed = (): { nodes: TechNode[]; edges: TechEdge[] } => ({
	nodes: [node('a0', 0), node('b0', 0), node('c1', 1), node('c2', 1), node('d1', 1), node('d2', 1)],
	edges: [
		{ from: 'a0', to: 'd1', kind: 'trains' },
		{ from: 'a0', to: 'd2', kind: 'trains' },
		{ from: 'b0', to: 'c1', kind: 'trains' },
		{ from: 'b0', to: 'c2', kind: 'trains' }
	]
})

describe('the tech tree layout (EDF11)', () => {
	it('puts a tier in a column and centres the short columns on the tall one', () => {
		const { nodes, edges } = crossed()
		const { at, width, height } = techLayout(nodes, edges)
		expect(at.get('a0')!.x).toBe(NODE.pad)
		expect(at.get('d1')!.x).toBe(NODE.pad + NODE.width + NODE.gapX)
		expect(width).toBe(NODE.pad * 2 + NODE.width * 2 + NODE.gapX)
		expect(height).toBe(NODE.pad * 2 + NODE.height * 4 + NODE.gapY * 3)
		// two in a column of four: one step down from the top of it
		expect(at.get('a0')!.y).toBe(NODE.pad + NODE.height + NODE.gapY)
	})

	it('orders a tier by what it joins, so no lines cross where they need not', () => {
		const { nodes, edges } = crossed()
		const tier = new Map(nodes.map((each) => [each.id, each.tier]))
		const { at } = techLayout(nodes, edges)
		expect(techCrossings(edges, new Map([...at].map(([id, place]) => [id, place.y])), tier)).toBe(0)
		// the order of the names crosses them
		const byName = new Map(nodes.map((each, index) => [each.id, index < 2 ? index : index - 2]))
		expect(techCrossings(edges, byName, tier)).toBeGreaterThan(0)
	})

	it('puts nothing on another and draws a line from the right of one to the left of another', () => {
		const { nodes, edges } = crossed()
		const { at } = techLayout(nodes, edges)
		expect(new Set([...at.values()].map((place) => `${place.x},${place.y}`)).size).toBe(nodes.length)
		const path = techPath(at.get('a0')!, at.get('d1')!)
		expect(path.startsWith(`M ${NODE.pad + NODE.width} `)).toBe(true)
		expect(path.endsWith(` ${at.get('d1')!.x} ${at.get('d1')!.y + NODE.height / 2}`)).toBe(true)
	})

	it('lays out nothing as an empty frame', () => {
		const { at, width, height } = techLayout([], [])
		expect(at.size).toBe(0)
		expect(width).toBe(NODE.pad * 2)
		expect(height).toBeGreaterThan(0)
	})
})
