/**
 * The patch of a layer of cells one cell is in (`patchCells`): the flood fill a game's code, the editor's wand and the
 * hiding places share
 */
import { describe, expect, it } from 'vitest'
import { concealmentPack, patchAt, patchCells, type Rules } from '@v12-engine/engine'
import { fixtureGame, testWorld } from '@v12-engine/engine/testing'

/** A ground of `rows`, a character a cell: `.` is 0, a digit its value */
function ground(rows: string[]) {
	const width = rows[0].length
	const depth = rows.length
	const cells = new Uint8Array(width * depth)
	rows.forEach((row, z) => [...row].forEach((char, x) => (cells[z * width + x] = char === '.' ? 0 : Number(char))))
	return { width, depth, cells: { grass: cells } }
}

describe('patchCells', () => {
	const field = ground([
		'11..22', //
		'1...22',
		'.3....',
		'..3..1',
		'.....1'
	])

	it('finds the cells that touch, through sides and corners, of any value', () => {
		// 1s at the top left touch the 3 across a corner, which touches the next 3 across one
		expect(patchCells(field, 'grass', 0)).toEqual([0, 1, 6, 13, 20])
		// the 2s are a patch of their own
		expect(patchCells(field, 'grass', 4)).toEqual([4, 5, 10, 11])
		expect(patchCells(field, 'grass', 23)).toEqual([23, 29])
	})

	it('keeps to one value with sameValue', () => {
		expect(patchCells(field, 'grass', 0, { sameValue: true })).toEqual([0, 1, 6])
		expect(patchCells(field, 'grass', 13, { sameValue: true })).toEqual([13, 20])
	})

	it('finds nothing on an empty cell, off the ground, or in a layer there is not', () => {
		expect(patchCells(field, 'grass', 2)).toEqual([])
		expect(patchCells(field, 'grass', -1)).toEqual([])
		expect(patchCells(field, 'grass', 30)).toEqual([])
		expect(patchCells(field, 'grass', 1.5)).toEqual([])
		expect(patchCells(field, 'lava', 0)).toEqual([])
	})

	it('goes across a whole map in one patch', () => {
		const size = 256
		const cells = new Uint8Array(size * size).fill(1)
		const all = patchCells({ width: size, depth: size, cells: { grass: cells } }, 'grass', 1000)
		expect(all.length).toBe(size * size)
		expect(all[0]).toBe(0)
		expect(all.at(-1)).toBe(size * size - 1)
	})

	it('is the patch a hiding place is: every cell of one has the patch number of the others', async () => {
		const base = fixtureGame()
		const rules: Rules = {
			...base,
			cellLayers: [{ id: 'grass', name: 'Grass' }],
			packs: [...(base.packs ?? []), concealmentPack({ layer: 'grass' })]
		}
		const world = await testWorld(rules, { size: 16 })
		// the field above, in the corner of a ground 16 across
		const at = (cell: number) => Math.floor(cell / 6) * 16 + (cell % 6)
		for (let cell = 0; cell < 30; cell++) if (field.cells.grass[cell]) world.setCells('grass', [at(cell)], field.cells.grass[cell])
		for (let cell = 0; cell < 30; cell++) {
			const patch = patchCells(world.terrain, 'grass', at(cell))
			const number = patchAt(world, 'grass', (cell % 6) + 0.5, Math.floor(cell / 6) + 0.5)
			if (!patch.length) {
				expect(number).toBe(0)
				continue
			}
			for (let other = 0; other < 30; other++) {
				const theirs = patchAt(world, 'grass', (other % 6) + 0.5, Math.floor(other / 6) + 0.5)
				expect(theirs === number).toBe(patch.includes(at(other)))
			}
		}
		world.dispose()
	})
})
