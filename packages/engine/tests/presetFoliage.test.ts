/**
 * The ready-made kinds of grass to the rules (`presetFoliageStyles`) and grass grown from the ground's paint as the
 * rules see it: the client grows it on its own (`FoliageLook.on`), so the rules see no cell of it (nothing hidden,
 * nothing burns) until a game paints it into the layer (`growOnTiles`), after which it hides and burns as its style says
 */
import { describe, expect, it } from 'vitest'
import {
	defineCellLayer,
	foliageAt,
	foliagePack,
	foliageStyleProblem,
	growOnTiles,
	ignite,
	presetFoliageStyles,
	type Rules
} from '@v12-engine/engine'
import { fixtureGame, flatTerrain, testWorld } from '@v12-engine/engine/testing'

/** The fixture game with grass, dirt and a layer of grass whose values are the ready-made kinds, the pack on it */
function game(): Rules {
	const fixture = fixtureGame()
	const grass = defineCellLayer({
		id: 'grass',
		name: 'Grass',
		values: [
			{ value: 1, name: 'Meadow', foliage: presetFoliageStyles.meadow },
			{ value: 2, name: 'Tall grass', foliage: presetFoliageStyles.tallGrass }
		]
	})
	return {
		...fixture,
		tiles: [
			{ id: 'grass', name: 'Grass' },
			{ id: 'dirt', name: 'Dirt' }
		],
		cellLayers: [grass],
		packs: [...fixture.packs!, foliagePack({ layer: 'grass' })]
	}
}

describe('the ready-made kinds of grass', () => {
	it('are the eight of the client’s looks, each a style the rules take', () => {
		expect(Object.keys(presetFoliageStyles).sort()).toEqual(['dryGrass', 'hedge', 'meadow', 'reeds', 'snowGrass', 'tallGrass', 'thicket', 'wheat'])
		for (const [name, style] of Object.entries(presetFoliageStyles)) expect(foliageStyleProblem(style, name)).toBeUndefined()
		expect(presetFoliageStyles.tallGrass.conceals).toBe(true)
		expect(presetFoliageStyles.hedge.walkable).toBe(false)
		expect(presetFoliageStyles.meadow.conceals).toBeUndefined()
	})
})

describe('grass grown from the ground’s paint, to the rules', () => {
	/** A world of 16 cells a side, its left half grass and its right half dirt, one cell of tall grass painted on the dirt */
	async function field() {
		const terrain = flatTerrain(16)
		const world = await testWorld(game(), { terrain })
		const grassTile = world.registry.tile('grass')
		const dirtTile = world.registry.tile('dirt')
		for (let c = 0; c < 256; c++) world.terrain.tiles[c] = c % 16 < 8 ? grassTile : dirtTile
		world.setCells('grass', [3 * 16 + 3], 2)
		return world
	}

	it('is nothing until a game paints it: no cell, nothing to set alight', async () => {
		const world = await field()
		expect(foliageAt(world, 'grass', 1.5, 1.5)).toBeUndefined()
		expect(ignite(world, 'grass', [0, 1, 2])).toEqual([])
		world.dispose()
	})

	it('painted by growOnTiles: every cell of those tiles nothing is painted on, as the value given, the cells painted kept', async () => {
		const world = await field()
		const set = growOnTiles(world, 'grass', ['grass'], 1)
		expect(set.length).toBe(16 * 8 - 1)
		expect(foliageAt(world, 'grass', 1.5, 1.5)).toMatchObject({ value: 1, state: 'whole' })
		expect(foliageAt(world, 'grass', 3.5, 3.5)).toMatchObject({ value: 2 })
		expect(foliageAt(world, 'grass', 12.5, 1.5)).toBeUndefined()
		// and it burns now, as the meadow does
		expect(ignite(world, 'grass', [0])).toEqual([0])
		// again: nothing more to grow
		expect(growOnTiles(world, 'grass', ['grass'], 1)).toEqual([])
		expect(() => growOnTiles(world, 'grass', ['grass'], 0)).toThrow(/no value/)
		world.dispose()
	})
})
