import { upgradesOf } from './defs'
import type { Registry } from './registry'

/*
 * The tech tree of a game (master plan OH13): what makes what (a building trains a unit, a worker builds a building, a
 * building researches an upgrade, a type upgrades to another) and what needs what (`requires`), each thing on a tier:
 * how far from the start it is. For the editor's drawing of it, and for a game's own (a help screen)
 */

/**
 * A thing of a tech tree: a unit or building type, or an upgrade, on its tier (0: made from the start)
 *
 * @beta
 */
export interface TechNode {
	/** The unit type or upgrade id this node stands for */
	id: string
	/** Whether the node is a unit, a building or an upgrade */
	kind: 'unit' | 'building' | 'upgrade'
	/** The name shown for the node */
	name: string
	/** How far the node is from the start of the tree, 0 for what is made from the start */
	tier: number
	/** The race it is of, where it says */
	race?: string
}

/**
 * How one thing of a tech tree leads to another: `from` makes `to` (trains, builds, hires, researches, upgrades to),
 * or `to` requires `from`
 *
 * @beta
 */
export interface TechEdge {
	/** The id of the node that makes `to`, or that `to` requires */
	from: string
	/** The id of the node that is made, or that requires `from` */
	to: string
	/** How `from` leads to `to`: it trains, builds, hires, researches or upgrades to it, or `to` requires it */
	kind: 'trains' | 'builds' | 'hires' | 'researches' | 'upgradesTo' | 'requires'
}

/**
 * The tech tree of a game's rules: its things that are made or make something (scenery and the map's creeps left
 * out), the edges between them, and each one's tier. Tiers go by what makes what from what nothing makes and from the
 * buildings that make the builders, require nothing and are no other's upgrade (a hall; else, where everything is
 * made of something, the buildings that require nothing, are no upgrade and make something),
 * each thing after what it requires; a loop of requirements stops at the number of things
 *
 * @beta
 */
export function techTree(registry: Pick<Registry, 'units' | 'upgrades'>): { nodes: TechNode[]; edges: TechEdge[] } {
	const units = registry.units.all()
	const upgrades = registry.upgrades.all()
	const edges: TechEdge[] = []
	const known = new Set([...units.map((unit) => unit.id), ...upgrades.map((upgrade) => upgrade.id)])
	const add = (from: string, to: string, kind: TechEdge['kind']) => {
		if (known.has(from) && known.has(to) && from !== to) edges.push({ from, to, kind })
	}
	for (const unit of units) {
		for (const id of unit.trains ?? []) add(unit.id, id, 'trains')
		for (const id of unit.builds ?? []) add(unit.id, id, 'builds')
		for (const id of unit.hires ?? []) add(unit.id, id, 'hires')
		for (const id of unit.researches ?? []) add(unit.id, id, 'researches')
		for (const id of upgradesOf(unit)) add(unit.id, id, 'upgradesTo')
		for (const id of unit.requires ?? []) add(id, unit.id, 'requires')
	}
	for (const upgrade of upgrades) for (const id of upgrade.requires?.[0] ?? []) add(id, upgrade.id, 'requires')

	// what is in the tree: what makes, is made, or requires or is required
	const inTree = new Set(edges.flatMap((edge) => [edge.from, edge.to]))
	const makes = edges.filter((edge) => edge.kind !== 'requires')
	const made = new Set(makes.map((edge) => edge.to))
	const needs = new Map<string, string[]>()
	for (const edge of edges) if (edge.kind === 'requires') needs.set(edge.to, [...(needs.get(edge.to) ?? []), edge.from])
	// the start: what nothing makes; where all is made of something (a hall and its workers), the buildings that require
	// nothing and are no other's upgrade (a game starts with a hall), else what requires nothing
	const buildings = new Set(units.filter((unit) => unit.kind !== 'unit').map((unit) => unit.id))
	const upgraded = new Set(edges.filter((edge) => edge.kind === 'upgradesTo').map((edge) => edge.to))
	let start = [...inTree].filter((id) => !made.has(id))
	// (of those, the ones that make the builders: a town hall, not a barracks)
	const builders = new Set(units.filter((unit) => unit.builds?.length).map((unit) => unit.id))
	const first = [...inTree].filter((id) => buildings.has(id) && !needs.has(id) && !upgraded.has(id))
	// and those halls beside what nothing makes, which may be no player's to make at all (a neutral shipyard that hires)
	const halls = first.filter((id) => makes.some((edge) => edge.from === id && builders.has(edge.to)))
	start = [...new Set([...start, ...halls])]
	if (!start.length) start = first.filter((id) => makes.some((edge) => edge.from === id))
	if (!start.length) start = [...inTree].filter((id) => !needs.has(id))
	const tier = new Map<string, number>(start.map((id) => [id, 0]))
	// out along what makes what, nearest first
	for (let queue = [...start]; queue.length;) {
		const next: string[] = []
		for (const id of queue)
			for (const edge of makes)
				if (edge.from === id && !tier.has(edge.to)) {
					tier.set(edge.to, tier.get(id)! + 1)
					next.push(edge.to)
				}
		queue = next
	}
	// then after what each requires, as long as that moves anything, and no more often than there are things
	for (let pass = 0; pass < inTree.size; pass++) {
		let moved = false
		for (const [id, required] of needs) {
			const after = Math.max(...required.map((other) => (tier.get(other) ?? 0) + 1))
			if (after > (tier.get(id) ?? 0)) {
				tier.set(id, after)
				moved = true
			}
		}
		if (!moved) break
	}
	const nodes: TechNode[] = []
	for (const unit of units)
		if (inTree.has(unit.id))
			nodes.push({
				id: unit.id,
				kind: unit.kind === 'unit' ? 'unit' : 'building',
				name: unit.name,
				tier: tier.get(unit.id) ?? 0,
				...(unit.race && { race: unit.race })
			})
	for (const upgrade of upgrades)
		if (inTree.has(upgrade.id))
			nodes.push({
				id: upgrade.id,
				kind: 'upgrade',
				name: upgrade.name,
				tier: tier.get(upgrade.id) ?? 0,
				...(upgrade.race && { race: upgrade.race })
			})
	return { nodes, edges }
}
