/**
 * Bands (`FxBand`, `lite/fx/bands.ts`), played by `FxView` over the test renderer: a part with one draws one record a
 * frame while it lasts and none after; its curves are read at its age; one along ends ahead of the effect, or at its
 * other end; one that goes on fades out when it is stopped; one is laid over the ground unless it is told to add
 */
import { describe, expect, it } from 'vitest'
import { readFxFile } from '#client/client/fx/file'
import type { FxBand, FxDef } from '#client/client/fx/types'
import { run, system } from './liteFxFixture'

/** Where in a band's record its numbers are (`bands.ts` `update`) */
const AT = { x: 0, z: 2, from: 4, to: 5, alpha: 19, eaten: 27, word: 31, endX: 32, endZ: 34 }
const ADD = 8192

/** Plays one band and keeps what it wrote last */
function played(band: FxBand, timing: { for?: number } = {}, place: { rotation?: number; toward?: { x: number; y: number; z: number } } = {}) {
	const { fx } = system()
	let last: Float32Array | undefined
	const next = fx.bands.next.bind(fx.bands)
	fx.bands.next = () => (last = next())
	const def: FxDef = { parts: [{ ...timing, band }] }
	const handle = fx.play(def, { at: { x: 1, y: 0, z: 2 }, ...place })
	return { fx, handle, read: (at: number) => last![at] }
}

describe('a band of an effect', () => {
	it('is drawn while its part lasts, and not after', () => {
		const { fx } = played({ to: 2 }, { for: 0.5 })
		run(fx, 0.25)
		expect(fx.bands.drawn).toBe(1)
		run(fx, 0.5)
		expect(fx.bands.drawn).toBe(0)
	})

	it('reads its curves at its age', () => {
		const { fx, read } = played({ from: [0, 2], to: [1, 5], erode: [0, 1] }, { for: 1 })
		run(fx, 0.5)
		expect(read(AT.from)).toBeCloseTo(1, 1)
		expect(read(AT.to)).toBeCloseTo(3, 1)
		expect(read(AT.eaten)).toBeCloseTo(0.5, 1)
	})

	it('along, ends ahead of the effect the way it is turned', () => {
		const { fx, read } = played({ shape: 'along', from: 0, to: 3 }, { for: 1 }, { rotation: Math.PI / 2 })
		run(fx, 0.1)
		expect(read(AT.endX)).toBeCloseTo(4)
		expect(read(AT.endZ)).toBeCloseTo(2)
	})

	it('toward, ends where the effect has its other end', () => {
		const { fx, read } = played({ shape: 'along', toward: true }, { for: 1 }, { toward: { x: 7, y: 0, z: -3 } })
		run(fx, 0.1)
		expect(read(AT.endX)).toBeCloseTo(7)
		expect(read(AT.endZ)).toBeCloseTo(-3)
	})

	it('that goes on fades out when it is stopped', () => {
		const { fx, handle, read } = played({ to: 1, fade: 0.4 })
		run(fx, 3)
		expect(read(AT.alpha)).toBe(1)
		handle.stop()
		run(fx, 0.2)
		expect(read(AT.alpha)).toBeGreaterThan(0.2)
		expect(read(AT.alpha)).toBeLessThan(0.8)
		run(fx, 0.4)
		expect(fx.bands.drawn).toBe(0)
	})

	it('is laid over the ground unless it adds', () => {
		const laid = played({ to: 1 }, { for: 1 })
		run(laid.fx, 0.1)
		expect(laid.read(AT.word) & ADD).toBe(0)
		const added = played({ to: 1, blend: 'add' }, { for: 1 })
		run(added.fx, 0.1)
		expect(added.read(AT.word) & ADD).toBe(ADD)
	})

	it('comes through the effects file as it was written', () => {
		const file = { ring: { parts: [{ for: 0.5, band: { from: [0, 2], to: [1, 3], ground: true } }] } }
		expect(readFxFile(file)).toEqual(file)
	})
})
