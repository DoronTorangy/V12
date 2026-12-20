/**
 * The Statistics panel's numbers (EQ7): each player's units, buildings and supply, the mines and trees in reach of a
 * start, the shares of the ground walked and built on, the triangles against the quality's budget, and what a count
 * selects
 */
import { createMap, createRegistry, type Rules, mapTerrain } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { mapStatistics } from '#editor/editor/statistics'
import { EditorStatistics } from '#editor/editor/parts/statistics'
import { TRIANGLE_BUDGETS } from '@v12-engine/client'

const game: Rules = {
	id: 'statistics-test',
	name: 'Statistics',
	units: [
		{ id: 'footman', name: 'Footman', kind: 'unit', radius: 0.5, stats: { health: 100, moveSpeed: 4 }, sight: 8, supply: 2 },
		{ id: 'farm', name: 'Farm', kind: 'building', radius: 1, footprint: { w: 2, d: 2 }, stats: { health: 400 }, sight: 8, supplyGiven: 6 },
		{
			id: 'mine',
			name: 'Mine',
			kind: 'resource',
			radius: 1.5,
			footprint: { w: 3, d: 3 },
			stats: { health: 1 },
			sight: 0,
			resource: { id: 'gold', amount: 5000, slots: 5 }
		},
		{ id: 'tree', name: 'Tree', kind: 'resource', radius: 0.5, footprint: { w: 1, d: 1 }, stats: { health: 1 }, sight: 0 }
	],
	victory: null
}
const registry = createRegistry(game)

/** Two players, the first with a start; their footmen and a farm, a mine and trees near the start and far from it */
function mapOf() {
	const editor = new MapEditor(createMap({ width: 64, depth: 64, tileset: [], players: 2 }), registry)
	editor.map.players[0].start = { x: 10, z: 10 }
	const place = (type: string, owner: number, x: number, z: number) => editor.objects.place(type, owner, { x, z })!.id
	const ours = [place('footman', 1, 12, 12), place('footman', 1, 13, 12)]
	const farm = place('farm', 1, 6, 6)
	const theirs = place('footman', 2, 50, 50)
	const near = place('mine', 0, 18, 10)
	const far = place('mine', 0, 50, 10)
	editor.map.objects.find((object) => object.id === far)!.amount = 3000
	const trees = [place('tree', 0, 4, 14), place('tree', 0, 5, 14)]
	place('tree', 0, 60, 60)
	return { editor, ours, farm, theirs, near, far, trees }
}

describe('a map counted', () => {
	it('counts each player’s units, buildings and supply, with the things counted', () => {
		const { editor, ours, farm, theirs } = mapOf()
		const stats = mapStatistics(editor.map, registry)
		expect(stats.players.map((player) => player.name)).toEqual(['Player 1', 'Player 2'])
		const [first, second] = stats.players
		expect(first.units.count).toBe(2)
		expect(first.units.things).toEqual(ours.map((id) => ({ object: id })))
		expect(first.buildings).toEqual({ count: 1, things: [{ object: farm }] })
		expect(first.supply).toEqual({ used: 4, provided: 6 })
		expect(second.units.things).toEqual([{ object: theirs }])
		expect(second.supply).toEqual({ used: 2, provided: 0 })
	})

	it('finds the mines and trees in reach of a start, and what the mines hold; nothing for a player with no start', () => {
		const { editor, near, trees } = mapOf()
		const [first, second] = mapStatistics(editor.map, registry).players
		expect(first.start).toEqual({
			mines: { count: 1, things: [{ object: near }] },
			amount: 5000,
			trees: { count: 2, things: trees.map((id) => ({ object: id })) }
		})
		expect(second.start).toBeUndefined()
	})

	it('lists whoever else owns something after the map’s players', () => {
		const { editor } = mapOf()
		editor.objects.place('footman', 90, { x: 30, z: 30 })
		const stats = mapStatistics(editor.map, registry)
		expect(stats.players.map((player) => player.name)).toEqual(['Player 1', 'Player 2', 'Creeps'])
		expect(stats.players[2].units.count).toBe(1)
	})

	it('shares the cells in play between walked on and built on, what stands there taken out', () => {
		const { editor } = mapOf()
		const terrain = mapTerrain(editor.map)
		let inPlay = 0
		for (let z = 0; z < editor.map.depth; z++) for (let x = 0; x < editor.map.width; x++) if (terrain.inPlay(x, z)) inPlay++
		const stats = mapStatistics(editor.map, registry)
		expect(stats.cells).toBe(inPlay)
		expect(stats.pathable).toBeLessThanOrEqual(stats.cells)
		expect(stats.buildable).toBeLessThan(stats.pathable)
		// another farm takes four cells of each
		editor.objects.place('farm', 1, { x: 30, z: 30 })
		const after = mapStatistics(editor.map, registry)
		expect(stats.pathable - after.pathable).toBe(4)
		expect(stats.buildable - after.buildable).toBe(4)
	})

	it('skips what the game has no type of', () => {
		const { editor } = mapOf()
		editor.map.objects.push({ ...editor.map.objects[0], id: 999, type: 'dragon' })
		expect(mapStatistics(editor.map, registry).players[0].units.count).toBe(2)
	})
})

describe('the statistics part', () => {
	/** A host with what the part reaches: a scene that drew so many triangles, a view with budgets, a selection */
	function hostOf(drawn: number, triangles?: Partial<Record<'low' | 'medium' | 'high', number>>) {
		const { editor, ours } = mapOf()
		const calls: unknown[] = []
		const host = {
			map: editor.map,
			registry,
			scene: { getActiveIndices: () => drawn * 3 },
			view: { world: { quality: { triangles } } },
			tool: { picked: { kind: 'place' } },
			setTool: (tool: unknown) => calls.push(['tool', tool]),
			selection: { replace: (ids: unknown) => calls.push(['select', ids]), whereIs: () => ({ x: 12, z: 12 }) },
			framing: { focusOn: (at: unknown) => calls.push(['look', at]) },
			say: (words: string) => calls.push(['say', words])
		}
		return { part: new EditorStatistics(host as never), calls, ours }
	}

	it('says the triangles drawn against each preset’s budget, the game’s over the default, and the lightest it fits', () => {
		expect(hostOf(500_000).part.triangles()).toEqual({ drawn: 500_000, budgets: TRIANGLE_BUDGETS, fits: 'medium' })
		expect(hostOf(500_000, { low: 600_000 }).part.triangles().fits).toBe('low')
		expect(hostOf(9_000_000).part.triangles().fits).toBeUndefined()
	})

	it('selects what a count counts with the select tool, and looks at the first', () => {
		const { part, calls, ours } = hostOf(0)
		part.select(ours.map((id) => ({ object: id })))
		expect(calls).toEqual([
			['tool', { kind: 'select' }],
			['select', { objects: ours }],
			['look', { x: 12, z: 12 }],
			['say', '2 selected']
		])
	})
})
