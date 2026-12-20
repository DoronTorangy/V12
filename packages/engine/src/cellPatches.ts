import type { Terrain } from './terrain'

/*
 * Patches of a layer of cells: the cells of it that touch, sides or corners. One flood fill for all who need one: the
 * hiding places (`concealment.ts`, which labels every patch of a layer), the editor's wand and a game's own code
 * (`patchCells`, the patch of one cell).
 */

/** The eight steps to the cells about one */
const AROUND_X = [-1, 0, 1, -1, 1, -1, 0, 1] as const
const AROUND_Z = [-1, -1, -1, 0, 0, 1, 1, 1] as const

/**
 * Marks the patch a cell is in with `mark` (`of[cell] = mark`): the cells reached from it, one to the next through
 * sides and corners, that are `value` (or, with a `value` of -1, any but 0) and not marked yet in `of`. Each cell
 * reached is pushed to `out` where one is given. `stack` is scratch, left empty
 *
 * @internal
 */
export function floodCells(
	width: number,
	depth: number,
	cells: ArrayLike<number>,
	value: number,
	start: number,
	of: Int32Array,
	mark: number,
	stack: number[],
	out?: number[]
): void {
	of[start] = mark
	out?.push(start)
	stack.push(start)
	while (stack.length) {
		const c = stack.pop()!
		const x = c % width
		const z = (c - x) / width
		for (let i = 0; i < 8; i++) {
			const nx = x + AROUND_X[i]
			const nz = z + AROUND_Z[i]
			if (nx < 0 || nz < 0 || nx >= width || nz >= depth) continue
			const n = nz * width + nx
			if (of[n] !== 0) continue
			const held = cells[n]
			if (value < 0 ? held === 0 : held !== value) continue
			of[n] = mark
			out?.push(n)
			stack.push(n)
		}
	}
}

/**
 * How `patchCells` finds a patch
 *
 * @beta
 */
export interface PatchCellsOptions {
	/**
	 * Only the cells of the same value as the first (the same style of grass): the patch of that style. Any cell that is
	 * not 0 when left out: all the grass that touches, whatever its style
	 */
	sameValue?: boolean
}

/**
 * The patch of a layer of cells one cell is in: the cells of the layer that touch it and each other, through sides and
 * corners, as indices (`z * width + x`) in order. The patches of a hiding layer are these (`concealmentPack`); the
 * editor's wand picks one. None where the cell is off the ground or 0
 *
 *     const field = patchCells(world.terrain, 'grass', cell, { sameValue: true })
 *     world.setCells('grass', field, 3)
 *
 * @beta
 */
export function patchCells(terrain: Pick<Terrain, 'width' | 'depth' | 'cells'>, layer: string, cell: number, options: PatchCellsOptions = {}): number[] {
	const { width, depth } = terrain
	const cells = terrain.cells[layer]
	if (!cells || !Number.isInteger(cell) || cell < 0 || cell >= width * depth || cells[cell] === 0) return []
	const out: number[] = []
	floodCells(width, depth, cells, options.sameValue ? cells[cell] : -1, cell, new Int32Array(width * depth), 1, [], out)
	return out.sort((a, b) => a - b)
}
