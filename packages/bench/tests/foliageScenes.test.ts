/**
 * The scenes grass is measured on (`src/foliageScenes.ts`, GRASS-PLAN GR2) are the same every time: a baseline taken on
 * one is worth something only while its cells, its looks and its map do not move
 */
import { createMap } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { burningCells } from '@v12-engine/engine'
import { cellsByValue, editorFoliageMap, FOLIAGE_SCENES, FOLIAGE_STARTS, foliageCells, foliageFireWorld, foliageSceneMap, lightFoliageFront } from '../src/foliageScenes'

/** A small, fast fingerprint of cells: the same cells, the same number */
const fingerprint = (cells: Uint8Array) => cells.reduce((sum, value, c) => (sum + value * ((c % 9973) + 1)) % 1_000_000_007, 0)

describe('the foliage scenes', () => {
	it('cover exactly their part of the map, the same cells every time', () => {
		const meadow = FOLIAGE_SCENES.meadow.layers[0]!
		const cells = foliageCells(256, meadow)
		const covered = cells.reduce((n, value) => n + (value ? 1 : 0), 0)
		expect(covered).toBe(Math.ceil(256 * 256 * 0.6))
		expect(fingerprint(foliageCells(256, meadow))).toBe(fingerprint(cells))
		// another seed, other patches
		expect(fingerprint(foliageCells(256, { ...meadow, seed: meadow.seed + 1 }))).not.toBe(fingerprint(cells))
	})

	it('paints the mixed meadow in six styles, the same cells as the meadow', () => {
		const [grass, bushes] = FOLIAGE_SCENES.mixed.layers
		const cells = foliageCells(256, grass!)
		expect([...cellsByValue(cells).keys()].sort()).toEqual([1, 2, 3, 4, 5, 6])
		const meadow = foliageCells(256, FOLIAGE_SCENES.meadow.layers[0]!)
		expect(cells.every((value, c) => !value === !meadow[c])).toBe(true)
		expect(bushes!.layer).toBe('blight')
		expect(bushes!.look.models).toHaveLength(2)
	})

	it('makes a map with the starts in two corners and every layer in its cells, of the size of the scene alone', () => {
		const editor = { newMap: (size: number) => createMap({ width: size, depth: size, game: 'melee' }) }
		const map = editorFoliageMap(editor, 'mixed')
		expect(map.players.map((player) => player.start)).toEqual(FOLIAGE_STARTS)
		expect(Object.keys(map.cells ?? {}).sort()).toEqual(['blight', 'bush'])
		expect(() => foliageSceneMap(FOLIAGE_SCENES.meadow, createMap({ width: 128, depth: 128 }))).toThrow(/256/)
		expect(() => editorFoliageMap(editor, 'nowhere' as 'meadow')).toThrow(/no foliage scene/)
	})

	it('has walkers in the walkers scene alone, and a fire lit before the camera in the fire scene', () => {
		expect(FOLIAGE_SCENES.walkers.walkers?.count).toBe(200)
		expect(FOLIAGE_SCENES.meadow.walkers).toBeUndefined()
		expect(FOLIAGE_SCENES.fire.notYet).toBeUndefined()
		expect(FOLIAGE_SCENES.fire.fire).toEqual({ wind: { around: 90, strength: 0.5 }, x: 20, burns: 6, front: { x: [104, 112, 120, 128, 136, 144, 152], z: [96, 160] } })
	})

	it('sets the fire scene’s front alight before the camera, further on each round, by the rules’ own ignite', async () => {
		const world = await foliageFireWorld({ lit: false, teams: 1 })
		const lit = lightFoliageFront(world)
		expect(lit).toBeGreaterThan(300)
		expect(burningCells(world, 'bush').length).toBeGreaterThan(0)
		expect(lightFoliageFront(world, 1)).toBeGreaterThan(300)
		world.dispose()
	})
})
