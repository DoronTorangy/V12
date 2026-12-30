/** The name in iron: the files `art/ironname/build.py` leaves are what the film reads, and what is in the air is the same whenever it is asked for */
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { bloodInAir, drips, MOST_BLOOD, MOST_STREAKS, rain, embers, sparks } from '../src/cinematics/duel/ironname/air'
import { hangDef } from '../src/cinematics/duel/ironname/hung'
import { shapesOf } from '../src/cinematics/duel/ironname/load'
import { hang } from '../src/cinematics/kit/chains'

const written = (draw: (pen: { put(...floats: number[]): void }) => void) => {
	const copies: number[][] = []
	draw({ put: (...floats) => void copies.push(floats) })
	return copies
}
const HERE: [number, number, number] = [0, 0, 0]

describe('the name in iron', () => {
	it('is read from its file: a word as wide as its chains reach, and a link as long as its pitch and its wire', () => {
		const file = readFileSync(new URL('../public/models/ironname/iron.glb', import.meta.url))
		const { word, link } = shapesOf(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer)
		const wide = (positions: Float32Array) => {
			const x = positions.filter((_, i) => i % 3 === 0)
			return x.reduce((a, b) => Math.max(a, b)) - x.reduce((a, b) => Math.min(a, b))
		}
		expect(wide(word.positions)).toBeGreaterThan(11)
		expect(wide(link.positions)).toBeCloseTo(0.6, 1)
		expect(wide(link.positions)).toBeGreaterThan(hangDef.link.pitch)
		for (const { positions, normals, uvs, indices } of [word, link]) {
			expect(normals.length).toBe(positions.length)
			expect(uvs.length).toBe((positions.length / 3) * 2)
			expect(indices.reduce((a, b) => Math.max(a, b))).toBe(positions.length / 3 - 1)
		}
	})

	it('bleeds and sparks the same at a second, whatever was shown before, in no more copies than there are', () => {
		const hung = hang(hangDef)
		const all = (second: number) => ({
			blood: written((pen) => (bloodInAir(pen, second, HERE), drips(pen, second, 1.2, hung, HERE))),
			light: written((pen) => (rain(pen, second, HERE, 1), embers(pen, second, HERE, 1), sparks(pen, second, hung.snaps, HERE)))
		})
		const first = all(0.8)
		for (const second of [0.02, 0.1, 0.4, 0.8, 0.85, 3, 9]) {
			const { blood, light } = all(second)
			expect(blood.length).toBeLessThanOrEqual(MOST_BLOOD)
			expect(light.length).toBeLessThanOrEqual(MOST_STREAKS)
			expect([...blood, ...light].flat().every(Number.isFinite)).toBe(true)
		}
		expect(all(0.8)).toEqual(first)
	})
})
