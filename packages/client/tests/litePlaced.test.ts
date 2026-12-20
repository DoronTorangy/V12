/**
 * The lite twin of `placed.test.ts`, in part: what the drawers of placed models share, as lite has it. The levels
 * (`lite/scenery/levels.ts`, read by `SceneryView` and `UnitsView` alike, the client's `LevelTracker` over
 * `WorldDetail`): which file a level is drawn with (the full model's, `<model>.lod<n>.glb`, a file the assets name,
 * its picture, or nothing), its shadow (the same, another level, or none), the level a thing wants by its distance.
 * The map cut into chunks: the scenery's parts of a chunk keyed alike (`partOf`, 8 cells), two places in the same part
 * one key. What lite does not share as the client did: a drawer's chunk size said again (`ChunkGrid.rechunk`: the
 * scenery's chunk is 32 cells), a mesh set up for a shadow role (`castAs`: lite's batches are made for a role, `view`
 * or `cast`, `SceneryView`), a thing's lights kept as a set (`ThingLights`: the scenery's lights are the world's lamps,
 * `liteSceneryLights.test.ts`).
 */
import { describe, expect, it } from 'vitest'
import { isNone, levelFiles, PICTURE, pickLevel, shadowLevel } from '#client/lite/scenery/levels'
import { PART_CELLS, partOf } from '#client/lite/scenery/place'

describe('the map in parts (placed.test.ts: ChunkGrid)', () => {
	it('keys a point by the part it stands in: two in one part alike, the next part another', () => {
		expect(PART_CELLS).toBe(8)
		expect(partOf(0.5, 0.5)).toBe(partOf(7.99, 7.99))
		expect(partOf(8.5, 1)).not.toBe(partOf(7.5, 1))
		expect(partOf(1, 8.5)).not.toBe(partOf(1, 7.5))
	})
})

describe('the levels as every drawer reads them (placed.test.ts: LevelTracker)', () => {
	const levels = [{}, { ratio: 0.4, from: 40 }, { ratio: 0.15, from: 120 }, { draw: 'impostor' as const, from: 200 }, { draw: 'none' as const, from: 300 }]

	it('names the file a level is drawn with: the full one, a lighter one, its picture, nothing', () => {
		expect(levelFiles('tree.glb', levels, undefined)).toEqual(['', 'tree.lod1.glb', 'tree.lod2.glb', PICTURE, null])
		// the files the assets name, by the part of the triangles they keep
		expect(levelFiles('tree.glb', levels, [{ src: 'a.glb', ratio: 0.5 }, { src: 'b.glb', ratio: 0.1 }])).toEqual(['', 'a.glb', 'b.glb', PICTURE, null])
		// none made: the full model's own
		expect(levelFiles('tree.glb', levels, [])).toEqual(['', '', '', PICTURE, null])
		// a level naming a model
		expect(levelFiles('tree.glb', [{}, { model: 'stump.glb', from: 10 }, { model: 'tree.glb', from: 20 }], undefined)).toEqual(['', 'stump.glb', ''])
		expect(isNone(levels[4])).toBe(true)
		expect(isNone(levels[3])).toBe(false)
	})

	it('says its shadow: the same level, another, or none', () => {
		expect(shadowLevel(levels, 1, 0)).toBe(1)
		expect(shadowLevel(levels, 1, 1)).toBe(2)
		expect(shadowLevel([{}, { from: 40, shadow: 0 }], 1, 0)).toBe(0)
		expect(shadowLevel(levels, 4, 0)).toBe(-1)
	})

	it('picks the level a thing wants by its distance, held a little nearer once at it', () => {
		expect(pickLevel(levels, 0, 39)).toBe(0)
		expect(pickLevel(levels, 0, 60)).toBe(1)
		expect(pickLevel(levels, 0, 150)).toBe(2)
		expect(pickLevel(levels, 0, 250)).toBe(3)
		expect(pickLevel(levels, 0, 400)).toBe(4)
		// held
		expect(pickLevel(levels, 1, 38)).toBe(1)
	})
})
