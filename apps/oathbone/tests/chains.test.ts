/** What hangs from chains in a film: thrown, caught, and at rest; the same every time */
import { describe, expect, it } from 'vitest'
import { hangDef } from '../src/cinematics/duel/ironname/hung'
import { hang } from '../src/cinematics/kit/chains'

const hung = hang(hangDef)
const { pitch } = hangDef.link

/** The two ends of every link at a second: where it bears on the ones beside it */
function ends(second: number): [number[], number[]][] {
	const links = new Float32Array(hung.count * 16)
	hung.links(second, links)
	return Array.from({ length: hung.count }, (_, i) => {
		const at = (side: number) => [0, 1, 2].map((k) => links[i * 16 + 12 + k] + (links[i * 16 + k] * side * pitch) / 2)
		return [at(-1), at(1)]
	})
}
const apart = (a: readonly number[], b: readonly number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2])

describe('the iron name on its chains', () => {
	it('is stopped by its chains, one after another', () => {
		const hard = hung.snaps.filter((snap) => snap.hard > 2)
		expect(new Set(hard.map((snap) => snap.chain)).size).toBeGreaterThanOrEqual(6)
		expect(hung.speed(0.6)[2]).toBeLessThan(-25)
		expect(Math.abs(hung.speed(1)[2])).toBeLessThan(6)
	})

	it('comes to rest, upright and in its place', () => {
		const m = new Float32Array(16)
		hung.body(10.5, m)
		// (a little before its place: where the weight of its letters lets the chains hang)
		expect(Math.hypot(m[12], m[13], m[14])).toBeLessThan(0.6)
		expect(m[0]).toBeGreaterThan(0.99)
		expect(m[5]).toBeGreaterThan(0.99)
		expect(hung.unrest(10.5)).toBeLessThan(0.5)
	})

	it('stretches no link, and leaves none loose from the next', () => {
		expect(hung.stretched).toBeLessThan(0.03)
		for (const second of [0.3, 0.75, 0.8, 1.2, 3, 10]) {
			const links = ends(second)
			let first = 0
			for (const { links: count, pin } of hangDef.chains) {
				for (let i = first + 1; i < first + count; i++) expect(apart(links[i - 1][1], links[i][0])).toBeLessThan(pitch * 0.05)
				if (second > 1) expect(apart(links[first + count - 1][1], pin)).toBeLessThan(pitch * 0.05)
				first += count
			}
		}
	})

	it('turns each link a quarter from the one before, more or less', () => {
		const links = new Float32Array(hung.count * 16)
		hung.links(10, links)
		const flat = (i: number) => [links[i * 16 + 8], links[i * 16 + 9], links[i * 16 + 10]]
		let first = 0
		for (const { links: count } of hangDef.chains) {
			for (let i = first + 1; i < first + count; i++) {
				const [a, b] = [flat(i - 1), flat(i)]
				expect(Math.abs(a[0] * b[0] + a[1] * b[1] + a[2] * b[2])).toBeLessThan(0.55)
			}
			first += count
		}
	})

	it('is the same twice, and quick to work out', () => {
		const start = performance.now()
		const again = hang(hangDef)
		expect(performance.now() - start).toBeLessThan(2000)
		const [a, b] = [new Float32Array(16), new Float32Array(16)]
		for (const second of [0.5, 0.77, 2.13, 9.9]) {
			hung.body(second, a)
			again.body(second, b)
			expect([...b]).toEqual([...a])
		}
		expect(again.snaps).toEqual(hung.snaps)
	})
})
