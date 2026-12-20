/**
 * The engine's own maths (determinism D3): fdlibm's sin, cos, atan and atan2, and hypot, against Math's: within a
 * unit or two in the last place everywhere a game looks, and the edges (zeros, infinities, NaN) as Math has them
 */
import { describe, expect, it } from 'vitest'
import { exactMath } from '@v12-engine/engine'

const { sin, cos, atan, atan2, hypot } = exactMath

/** How many units in the last place apart two numbers are */
function ulps(a: number, b: number): number {
	if (Object.is(a, b)) return 0
	const view = new DataView(new ArrayBuffer(16))
	view.setFloat64(0, a)
	view.setFloat64(8, b)
	const ia = view.getBigInt64(0)
	const ib = view.getBigInt64(8)
	const ordered = (i: bigint) => (i < 0n ? -(i & 0x7fffffffffffffffn) : i)
	const d = ordered(ia) - ordered(ib)
	return Number(d < 0n ? -d : d)
}

/** Numbers spread over what a game gives these: small and large angles, both signs, the turns of a long game */
function* spread(): Generator<number> {
	let seed = 7
	const next = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff
	for (let i = 0; i < 20000; i++) yield (next() - 0.5) * 2 * [1e-9, 1e-3, 1, 4, 100, 1e4, 1e6][i % 7]
}

describe('the maths of the simulation', () => {
	it('gives sin and cos within a unit or two of Math', () => {
		let worst = 0
		for (const x of spread()) worst = Math.max(worst, ulps(sin(x), Math.sin(x)), ulps(cos(x), Math.cos(x)))
		expect(worst).toBeLessThanOrEqual(2)
	})

	it('gives atan and atan2 within a unit or two of Math', () => {
		let worst = 0
		const values = [...spread()]
		for (let i = 0; i < values.length; i++) {
			const y = values[i]
			const x = values[(i * 7 + 3) % values.length]
			worst = Math.max(worst, ulps(atan(y), Math.atan(y)), ulps(atan2(y, x), Math.atan2(y, x)))
		}
		expect(worst).toBeLessThanOrEqual(2)
	})

	it('answers the edges as Math does', () => {
		for (const [y, x] of [
			[0, 1],
			[-0, 1],
			[0, -1],
			[-0, -1],
			[1, 0],
			[-1, 0],
			[0, 0],
			[-0, -0],
			[Infinity, 1],
			[-Infinity, 1],
			[1, Infinity],
			[1, -Infinity],
			[-1, -Infinity],
			[Infinity, Infinity],
			[Infinity, -Infinity],
			[-Infinity, -Infinity],
			[NaN, 1],
			[1, NaN],
			[3, 1],
			[1e300, 1e-300]
		])
			expect(atan2(y, x), `atan2(${y}, ${x})`).toBe(Math.atan2(y, x))
		for (const x of [0, -0, Infinity, -Infinity, NaN, 1e-12, Math.PI / 2, Math.PI, -Math.PI, 2 * Math.PI]) {
			expect(ulps(sin(x), Math.sin(x)), `sin(${x})`).toBeLessThanOrEqual(1)
			expect(ulps(cos(x), Math.cos(x)), `cos(${x})`).toBeLessThanOrEqual(1)
			expect(ulps(atan(x), Math.atan(x)), `atan(${x})`).toBeLessThanOrEqual(1)
		}
		expect(hypot(3, 4)).toBe(5)
		expect(hypot(-5, 12)).toBe(13)
	})

	it('gives what it gave: the values a replay of another engine will find', () => {
		// computed once with these functions: they are + - * / and sqrt, the same in every engine, so they never change
		expect([sin(1), cos(1), atan(0.5), atan2(1, -2), sin(1234.5678), cos(-98765.4321)]).toMatchSnapshot()
	})
})
