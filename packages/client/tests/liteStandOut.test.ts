/** What moves told from the land (`GameView.units.standOut`): what is written on the card for it, in play and in a film */
import { describe, expect, it, vi } from 'vitest'
import { MODEL_MATERIAL_FLOATS, MODEL_RIM_AT } from '#client/lite/units/shaders'
import { StandOut } from '#client/lite/units/standOut'

const block = (rim: readonly number[] = [0, 0, 0, 0]) => {
	const data = new Float32Array(MODEL_MATERIAL_FLOATS)
	data.set([1, 0.5, 0.25])
	data.set(rim, MODEL_RIM_AT)
	return { data, write: vi.fn() }
}
const colourOf = ({ data }: { data: Float32Array }) => [...data.slice(0, 3)]
const rimIn = ({ data }: { data: Float32Array }) => [...data.slice(MODEL_RIM_AT, MODEL_RIM_AT + 4)]

describe('units told from the land', () => {
	it('lights what moves alike on a bright land and a dark one, no further than so far', () => {
		const standOut = new StandOut(1.5)
		const one = block()
		standOut.add(one, false)
		standOut.land = 3
		expect(colourOf(one)).toEqual([0.5, 0.25, 0.125])
		standOut.land = 1
		expect(colourOf(one)).toEqual([1.5, 0.75, 0.375])
		standOut.land = 0.1
		expect(colourOf(one)).toEqual([2, 1, 0.5])
	})

	it('writes nothing while the light changes by less than one sees', () => {
		const standOut = new StandOut(1.5)
		const one = block()
		standOut.add(one, false)
		standOut.land = 3
		one.write.mockClear()
		standOut.land = 3.01
		expect(one.write).not.toHaveBeenCalled()
	})

	it('gives an edge of light, and takes both away for a film', () => {
		const standOut = new StandOut(1.5, [0.5, 0.5, 1, 4])
		standOut.land = 3
		const one = block()
		standOut.add(one, false)
		expect(rimIn(one)).toEqual([0.5, 0.5, 1, 4])

		standOut.film = true
		expect(colourOf(one)).toEqual([1, 0.5, 0.25])
		expect(rimIn(one).slice(0, 3)).toEqual([0, 0, 0])

		standOut.film = false
		expect(colourOf(one)).toEqual([0.5, 0.25, 0.125])
	})

	it('leaves an edge of light of its own, and the land its own light, where nothing is said', () => {
		const own = [0.25, 0.5, 0.75, 2]
		const standOut = new StandOut(undefined, [1, 1, 1, 4])
		standOut.land = 3
		const one = block(own)
		standOut.add(one, true)
		expect(colourOf(one)).toEqual([1, 0.5, 0.25])
		expect(rimIn(one)).toEqual(own)
		standOut.film = true
		expect(rimIn(one)).toEqual(own)
	})

	it('forgets one let go of', () => {
		const standOut = new StandOut(1)
		const one = block()
		standOut.add(one, false).dispose()
		standOut.land = 2
		expect(colourOf(one)).toEqual([1, 0.5, 0.25])
	})
})
