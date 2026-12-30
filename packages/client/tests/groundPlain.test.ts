/** The plain cells of the ground (`markPlain`): where the shader need look for no border between tiles */
import { describe, expect, it } from 'vitest'
import { markPlain } from '#client/lite/ground/tiles'

const WIDTH = 23
const DEPTH = 17

/** The same by its definition: every cell within reach, the nearest of the map's beyond its rim, of one kind and no wall */
function plainly(bytes: Uint8Array, reach: number): boolean[] {
	const near = (value: number, size: number) => Math.min(Math.max(value, 0), size - 1)
	return Array.from({ length: WIDTH * DEPTH }, (_, cell) => {
		for (let dz = -reach; dz <= reach; dz++)
			for (let dx = -reach; dx <= reach; dx++) {
				const other = near(Math.floor(cell / WIDTH) + dz, DEPTH) * WIDTH + near((cell % WIDTH) + dx, WIDTH)
				if (bytes[other * 4] !== bytes[cell * 4] || !bytes[other * 4 + 1] !== !bytes[cell * 4 + 1] || bytes[other * 4 + 2] & 15) return false
			}
		return true
	})
}

/** A ground of one tile with a few cells of another, water and a wall on it, as `seed` lays them */
function painted(seed: number): Uint8Array {
	const bytes = new Uint8Array(WIDTH * DEPTH * 4)
	for (let i = 0; i < 5; i++) {
		seed = (seed * 48271) % 2147483647
		bytes[(seed % (WIDTH * DEPTH)) * 4 + (i % 3)] = 1 + (seed % 3)
	}
	return bytes
}

const marked = (bytes: Uint8Array, least = 255) => Array.from({ length: WIDTH * DEPTH }, (_, cell) => bytes[cell * 4 + 3] >= least)

describe('markPlain', () => {
	it('marks the cells with one kind all around them, up to the rim', () => {
		for (let seed = 1; seed <= 40; seed++)
			for (const reach of [1, 2, 3]) {
				const bytes = painted(seed)
				markPlain(bytes, WIDTH, DEPTH, reach)
				expect(marked(bytes)).toEqual(plainly(bytes, reach))
				expect(marked(bytes, 128)).toEqual(plainly(bytes, 1))
			}
	})

	it('marks rows alone as it marks the whole, and leaves the others', () => {
		for (let seed = 1; seed <= 20; seed++) {
			const bytes = painted(seed)
			markPlain(bytes, WIDTH, DEPTH, 2, 5, 9)
			const whole = plainly(bytes, 2)
			expect(marked(bytes)).toEqual(whole.map((plain, cell) => plain && cell >= 5 * WIDTH && cell < 9 * WIDTH))
		}
	})
})
