/** Where nobody walks is shown where nobody walks: the line `look/walls.ts` draws, against the cells of the rules */
import { type GameMap, mapTerrain } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { shutCells, shutness } from '../src/centuries/look/walls'
import { tithefield } from '../src/centuries/maps/tithefield'

const middles = (soft: Float32Array, width: number, depth: number, dots: number) =>
	Uint8Array.from({ length: width * depth }, (_, cell) => {
		const [x, z] = [cell % width, Math.floor(cell / width)]
		return soft[(z * dots + (dots - 1) / 2) * width * dots + x * dots + (dots - 1) / 2] > 0.5 ? 1 : 0
	})

describe('the walls of the Tithefield', () => {
	it('are shown on every cell that is shut, and on no other', () => {
		const map: GameMap = tithefield()
		const shut = shutCells(mapTerrain(map))
		expect(shut).toEqual(map.pathing!.map((cell) => (cell ? 1 : 0)))
		expect(middles(shutness(shut, map.width, map.depth), map.width, map.depth, 3)).toEqual(shut)
	})

	it('keep a lone rock, and a gap of one cell', () => {
		const shut = new Uint8Array(15 * 15)
		shut[7 * 15 + 3] = 1
		for (let z = 0; z < 15; z++) if (z !== 7) shut[z * 15 + 10] = 1
		expect(middles(shutness(shut, 15, 15), 15, 15, 3)).toEqual(shut)
	})
})
