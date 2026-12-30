/** The fog of war as it is drawn (`GameView.world.fog`): its field's soft edges and pace (`FogField`: `softness`, `open`, `close`, `lifted`), and houses seen whole */
import { describe, expect, it } from 'vitest'
import { FogField } from '#client/lite/world/FogField'

const SIZE = 96
const DARK = 0.06

/** A field over a map nobody has seen but a square of it in the middle */
function field(look: Parameters<FogField['setBrightness']>[0]) {
	const cells = { width: SIZE, depth: SIZE, revealed: false, version: 1, visible: new Uint8Array(SIZE * SIZE), explored: new Uint8Array(SIZE * SIZE) }
	const see = (seen: 0 | 1) => {
		for (let z = 40; z < 56; z++) for (let x = 40; x < 56; x++) cells.visible[z * SIZE + x] = cells.explored[z * SIZE + x] = seen
		cells.version++
	}
	const fog = new FogField(() => cells as never, { write() {} } as never)
	fog.setBrightness({ explored: 0.5, unexplored: DARK, ...look })
	const at = (x: number, z = 48) => fog.brightnessAt(x + 0.5, z + 0.5)
	return { fog, see, at, cells }
}

describe('the fog of war as it is drawn', () => {
	it('softens its edges over as many cells as asked, the same across the squares it is worked out in', () => {
		const { fog, see, at } = field({ softness: 2 })
		see(1)
		fog.update(0)
		expect(at(48)).toBeCloseTo(1, 1)
		expect(at(20)).toBeCloseTo(DARK, 1)
		const edge = Array.from({ length: 13 }, (_, i) => at(34 + i))
		for (let i = 1; i < edge.length; i++) {
			expect(edge[i]).toBeGreaterThanOrEqual(edge[i - 1])
			// no step in it: a third of the way at most from a cell to the next
			expect(edge[i] - edge[i - 1]).toBeLessThan(0.33)
		}
		// (the other side is its mirror, though it lies in another square)
		expect(at(38)).toBeCloseTo(at(57), 1)
	})

	it('opens and closes in the time asked', () => {
		const { fog, see, at, cells } = field({ open: 0.2, close: 2 })
		fog.update(0)
		see(1)
		for (let i = 0; i < 24; i++) fog.update(1 / 60)
		const open = at(48)
		expect(open).toBeGreaterThan(0.8)
		cells.visible.fill(0)
		cells.version++
		for (let i = 0; i < 24; i++) fog.update(1 / 60)
		expect(open - at(48)).toBeLessThan(0.15)
	})

	it('shows the land whole while lifted, at once, and as it was known after', () => {
		const { fog, see, at } = field({})
		see(1)
		fog.update(0)
		fog.lifted = true
		fog.update(1 / 60)
		expect(at(5)).toBe(1)
		expect(fog.at(5, 5, 'visible')).toBe(true)
		fog.lifted = false
		fog.update(1 / 60)
		expect(at(5)).toBeCloseTo(DARK, 1)
		expect(fog.at(5, 5, 'visible')).toBe(false)
	})

	it('leaves what is in sight in full light up to its edge under a shroud, and falls off outside it, raggedly, over a few cells', () => {
		const { fog, see, at, cells } = field({ shroud: true, softness: 2 })
		see(1)
		fog.update(0)
		// the first trees of a wood are seen, not half remembered
		for (let z = 40; z < 56; z++) expect(at(55, z)).toBe(1)
		const beside = (x: number) => Array.from({ length: 12 }, (_, i) => at(x, 42 + i))
		const mean = (all: number[]) => all.reduce((sum, one) => sum + one, 0) / all.length
		const falls = [55, 56, 57, 58, 59, 60].map((x) => mean(beside(x)))
		for (let i = 1; i < falls.length; i++) expect(falls[i]).toBeLessThan(falls[i - 1])
		expect(falls[2]).toBeGreaterThan(0.25)
		expect(at(61)).toBeCloseTo(DARK, 5)
		// no straight line: as far along it, it is darker here and lighter there
		expect(Math.max(...beside(57)) - Math.min(...beside(57))).toBeGreaterThan(0.2)
		// what was seen once is as bright as ever up to its edge too
		cells.visible.fill(0)
		cells.version++
		for (let i = 0; i < 200; i++) fog.update(1 / 30)
		for (let z = 40; z < 56; z++) expect(at(55, z)).toBeCloseTo(0.5, 2)
	})

	it('has an even edge where the shroud says so, and the same one every time', () => {
		const even = field({ shroud: { ragged: 0 }, softness: 2 })
		even.see(1)
		even.fog.update(0)
		expect(even.at(57, 44)).toBeCloseTo(even.at(57, 51), 5)
		const [one, two] = [field({ shroud: true }), field({ shroud: true })]
		for (const each of [one, two]) {
			each.see(1)
			each.fog.update(0)
		}
		expect([...one.fog.bytes]).toEqual([...two.fog.bytes])
	})

	it('works out a map that changes everywhere at once over a few frames, and ends as one worked out in one', () => {
		const [slow, once] = [field({ shroud: true }), field({ shroud: true })]
		slow.fog.update(0)
		for (const { cells } of [slow, once]) {
			for (let i = 0; i < cells.visible.length; i += 37) cells.visible[i] = cells.explored[i] = 1
			cells.version++
		}
		once.fog.update(0)
		let frames = 0
		do slow.fog.update(1 / 60)
		while (!slow.fog.bytes.every((byte, i) => byte === once.fog.bytes[i]) && ++frames < 400)
		expect(frames).toBeGreaterThan(1)
		expect(frames).toBeLessThan(400)
	})

	it('takes a house as seen as the best seen part of it, and as it was once it is gone', () => {
		const { fog, see, at } = field({})
		fog.setWhole([{ x: 57, z: 48, radius: 4 }])
		see(1)
		fog.update(0)
		// (the square seen ends at 56: the far side of the house is lit with the near one, what is past it is not)
		expect(at(59)).toBeGreaterThan(0.9)
		expect(at(64)).toBeCloseTo(DARK, 1)
		fog.setWhole([])
		for (let i = 0; i < 120; i++) fog.update(1 / 30)
		expect(at(59)).toBeCloseTo(DARK, 1)
	})
})
