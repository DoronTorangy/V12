/**
 * Easing from one look of the map to another (W6): numbers and colours part of the way; what one has and the other
 * not grows from or fades to nothing; another kind of weather fades out, then in; what cannot be part way is the new one's
 */
import { describe, expect, it } from 'vitest'
import { blendEnvironment } from '#client/client/ease'

describe('a look part of the way to another', () => {
	it('has its numbers and colours part of the way, and is the new one at the end', () => {
		const from = { sky: [0, 0, 0] as [number, number, number], fog: { start: 100, end: 200, color: [1, 1, 1] as [number, number, number] } }
		const to = { sky: [1, 0.5, 0] as [number, number, number], fog: { start: 20, end: 60, color: [0, 0, 0] as [number, number, number] } }
		const half = blendEnvironment(from, to, 0.5)
		expect(half.sky).toEqual([0.5, 0.25, 0])
		expect(half.fog).toEqual({ start: 60, end: 130, color: [0.5, 0.5, 0.5] })
		expect(blendEnvironment(from, to, 1)).toBe(to)
		expect(blendEnvironment(from, to, 0)).toEqual(from)
	})

	it('grows rain from none, the wind from still and mist from thin air; and fades them away to none', () => {
		const to = {
			weather: { kind: 'rain', amount: 0.8 },
			wind: { around: 90, strength: 1 },
			mist: { ground: { base: 0, top: 4, density: 0.6 } },
			fog: { start: 40, end: 120 }
		}
		const quarter = blendEnvironment({}, to, 0.25)
		expect(quarter.weather).toEqual({ kind: 'rain', amount: 0.2 })
		expect(quarter.wind).toEqual({ around: 90, strength: 0.25 })
		expect(quarter.mist?.ground?.density).toBeCloseTo(0.15)
		// mist by distance comes in from past where anything is drawn
		expect(quarter.fog?.start).toBeCloseTo(500 + (40 - 500) * 0.25)
		const going = blendEnvironment(to, {}, 0.75)
		expect(going.weather?.amount).toBeCloseTo(0.2)
		expect(going.wind?.strength).toBeCloseTo(0.25)
		expect(blendEnvironment(to, {}, 1)).toEqual({})
	})

	it('fades one kind of weather out over the first half, and the next in over the second', () => {
		const from = { weather: { kind: 'rain', amount: 1, color: [0, 0, 1] as [number, number, number] } }
		const to = { weather: { kind: 'snow', amount: 0.6 } }
		expect(blendEnvironment(from, to, 0.25).weather).toEqual({ kind: 'rain', amount: 0.5, color: [0, 0, 1] })
		expect(blendEnvironment(from, to, 0.75).weather).toEqual({ kind: 'snow', amount: 0.3 })
	})

	it('has what cannot be part way as the new one from the start: a sound, a light, the speed of what falls', () => {
		const from = { weather: { kind: 'rain', amount: 1, speed: 1, sound: 'drizzle' } }
		const to = { weather: { kind: 'rain', amount: 1, speed: 2, sound: 'storm' }, light: { sun: 0.5 } }
		const half = blendEnvironment(from, to, 0.5)
		expect(half.weather).toEqual({ kind: 'rain', amount: 1, speed: 2, sound: 'storm' })
		expect(half.light).toEqual({ sun: 0.5 })
	})

	it('eases the picture from the picture as drawn, and back to it; the glow and the lamps from as the game says', () => {
		const to = { picture: { exposure: 2, bloom: 1, night: { tint: [0, 0, 1] as [number, number, number], tintAmount: 0.5 } } }
		const half = blendEnvironment({}, to, 0.5)
		expect(half.picture?.exposure).toBeCloseTo(1.5)
		expect(half.picture?.bloom).toBeCloseTo(0.5)
		expect(half.picture?.night?.tintAmount).toBeCloseTo(0.25)
		expect(blendEnvironment(to, {}, 0.5).picture?.exposure).toBeCloseTo(1.5)
		expect(blendEnvironment({}, { glow: { strength: 3 } }, 0.5).glow?.strength).toBeCloseTo(2)
		expect(blendEnvironment({}, { lamps: { brightness: 0 } }, 0.5).lamps?.brightness).toBeCloseTo(0.5)
	})
})
