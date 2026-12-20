/**
 * The lite twin of `weather.test.ts` (W2), beside `liteWeatherFalls` (rain with the wind, its splashes and the low
 * effects, snow swinging and settling, rain in places in view) and `liteSkyWater` (the settling mask): the weather on
 * the lite effects (`lite/fx/weather.ts`, `FxWeather` over `FxView` on the test renderer). Its look, the map's fields
 * over its kind's (`falling`: faster lasts less from as high, bigger, its own colour and opacity); which way it falls
 * (`fallAcross`: straight in still air, across with the wind, rain little and snow much, or its own way whatever the
 * wind); snow's flakes, fewer and bigger from as high as they reach the ground in their life, fading in and out,
 * swinging, tinting the ground as much as falls, told again in place; a system as many a second as falls, made again
 * only for another kind or for room it has not got or far more than it needs; falling from upwind of the view; in
 * places from a box over the part of each in view, at its share of the view, none out of view, from above the ground
 * there; settling over its places' mask, or one pixel all over.
 *
 * Obsolete on lite: the weather on the GPU where the renderer can (`WeatherFalls.onGpu`: Babylon's transform feedback
 * or compute particles): the effects' particles are the client's loop drawn by one stream, there is no other kind of
 * system to choose; the drop's picture shared through Babylon's textures (one layer of the effects' sheets here).
 *
 * Its sound (`Falling.sound`): its loop as loud as it falls in view, another for another, none when it stops, on the
 * client's sounds (`FxWeather.sounds`).
 */
import { describe, expect, it } from 'vitest'
import { presetWeather } from '@v12-engine/client'
import type { MapWeather } from '#client/client/maps/looks'
import type { WeatherLook } from '#client/client/weather'
import type { WindNow } from '#client/client/wind'
import type { ParticleSystem } from '#client/lite/fx/particles'
import { fallAcross, falling, FxWeather, WEATHER_REACH } from '#client/lite/fx/weather'
import { system } from './liteFxFixture'

const WEATHER = presetWeather() as Record<'rain' | 'snow', WeatherLook>
const still: WindNow = { x: 0.8, z: 0.6, strength: 0, blowing: false }
const east: WindNow = { x: 1, z: 0, strength: 1, blowing: true }

describe('the weather’s look on lite (weather.test.ts)', () => {
	it('is its kind’s where the map says nothing, the map’s over it', () => {
		const rain = falling(WEATHER.rain)
		expect(rain).toMatchObject({ rate: 4000, speed: 28, lifetime: 1.1, height: 26, streaks: true, splashes: 0.5, volume: 0.6, swing: 0, settle: 0 })
		expect(rain.color).toEqual([0.75, 0.8, 0.9, 0.5])
		const mine = falling(WEATHER.rain, { color: [1, 0, 0], opacity: 0.9, size: 2, speed: 2, splashes: 3, sound: 'rain' })
		expect(mine.color).toEqual([1, 0, 0, 0.9])
		expect(mine.size).toEqual([0.1, 0.16])
		expect(mine.speed).toBe(56)
		expect(mine.lifetime).toBeCloseTo(0.55)
		expect(mine.height).toBe(26)
		expect(mine.splashes).toBe(1)
		expect(mine.sound).toBe('rain')
	})

	it('falls straight in still air, across with the wind (rain little, snow much), or its own way whatever the wind', () => {
		const rain = falling(WEATHER.rain)
		const snow = falling(WEATHER.snow)
		expect(fallAcross(rain, still)).toEqual({ x: 0, z: 0 })
		expect(fallAcross(rain, east).x).toBeCloseTo(0.45)
		expect(fallAcross(snow, east).x).toBeCloseTo(1.2)
		const own = fallAcross({ ...rain, direction: { around: 180, tilt: 45 } }, east)
		expect(own.x).toBeCloseTo(0)
		expect(own.z).toBeCloseTo(1)
	})

	it('of snow: big flakes, fewer, from as high as they reach the ground in their life, swinging and settling', () => {
		const snow = falling(WEATHER.snow)
		expect(snow.size).toEqual([0.3, 0.5])
		expect(snow.rate).toBe(450)
		expect(snow.height).toBeCloseTo(2.6 * 11 * 0.85)
		expect(snow.speed * 0.9 * snow.lifetime * 0.95).toBeGreaterThan(snow.height)
		expect(snow).toMatchObject({ swing: 0.6, settle: 0.5 })
	})
})

/** The lite weather over the lite effects, its ground's paints kept (with the size of their masks) */
function weather(more: { regions?: boolean } = {}) {
	const { fx } = system()
	const paints: { color: readonly number[]; opacity: number; removed: boolean; mask: { width: number; height: number } }[] = []
	const ground = {
		resolution: 1,
		add: (paint: { color: readonly number[]; opacity: number; mask: { width: number; height: number } }) => {
			const kept = { color: paint.color, opacity: paint.opacity, removed: false, mask: { width: paint.mask.width, height: paint.mask.height } }
			paints.push(kept)
			return { change: (change: Partial<typeof kept>) => Object.assign(kept, change), wrote() {}, remove: () => void (kept.removed = true) }
		}
	}
	const falls = new FxWeather(fx, {
		ground: () => ground as never,
		size: () => ({ width: 128, depth: 128 }),
		...(more.regions && { regions: () => [{ id: 1, name: 'swamp', shape: { kind: 'circle' as const, x: 100, z: 100, radius: 10 } }] })
	})
	const set = (map: MapWeather | undefined) => falls.setWeather(map, map ? WEATHER[map.kind as 'rain' | 'snow'] : undefined)
	const systems = () => (falls as unknown as { falls: { system: ParticleSystem; min: number[]; max: number[] }[] }).falls
	return { fx, falls, set, systems, paints }
}

describe('snow on lite (weather.test.ts)', () => {
	it('fades in and out, swings, and tints the ground its colour as much as falls, told again in place', () => {
		const { set, systems, paints } = weather()
		set({ kind: 'snow', amount: 0.5 })
		const flakes = systems()[0].system
		expect(Array.from(flakes.colourTimes)).toEqual([0, 0.08, 0.94, 1])
		expect(
			Array.from(flakes.colours)
				.filter((_, i) => i % 4 === 3)
				.map((value) => +value.toFixed(2))
		).toEqual([0, 0.9, 0.9, 0])
		expect(flakes.nx).toBeCloseTo(0.6 * 6)
		expect(paints).toHaveLength(1)
		expect(paints[0].opacity).toBeCloseTo(0.5 * 0.5 * 0.6)
		set({ kind: 'snow', amount: 1, color: [0.9, 0.9, 1] })
		// told again: the same system, its colours as said; the same paint changed
		expect(systems()[0].system).toBe(flakes)
		expect(flakes.colours[2]).toBe(1)
		expect(paints).toHaveLength(1)
		expect(paints[0].opacity).toBeCloseTo(0.3)
		expect(paints[0].color).toEqual([0.9, 0.9, 1])
		// none to settle: the paint goes; rain neither fades in nor swings
		set({ kind: 'rain', amount: 1, splashes: 0 })
		expect(paints[0].removed).toBe(true)
		const rain = systems()[0].system
		expect(Array.from(rain.colourTimes)).toEqual([0, 1])
		expect(rain.nx).toBe(0)
	})
})

describe('the weather drawn on lite (weather.test.ts)', () => {
	it('is a system as many a second as falls, made again only for another kind or for room it has not got, or far more than it needs', () => {
		const { falls, set, systems } = weather()
		const rateOf = () => {
			falls.frame(1 / 60, { x: 50, z: 50 }, 0, still)
			return systems()[0].system.rate
		}
		set({ kind: 'rain', amount: 0.5, splashes: 0 })
		const rain = systems()[0].system
		expect(rateOf()).toBe(2000)
		set({ kind: 'rain', amount: 1, splashes: 0, color: [1, 0, 0] })
		expect(systems()[0].system).toBe(rain)
		expect(rateOf()).toBe(4000)
		expect(rain.colours[0]).toBe(1)
		// faster: fewer at once, room it has
		set({ kind: 'rain', amount: 1, splashes: 0, speed: 2 })
		expect(systems()[0].system).toBe(rain)
		// slower: more than it has room for, another; far faster, far fewer, another, smaller
		set({ kind: 'rain', amount: 1, splashes: 0, speed: 0.5 })
		const slower = systems()[0].system
		expect(slower).not.toBe(rain)
		expect(slower.capacity).toBeGreaterThan(rain.capacity)
		set({ kind: 'rain', amount: 1, splashes: 0, speed: 8 })
		expect(systems()[0].system).not.toBe(slower)
		expect(systems()[0].system.capacity).toBeLessThan(rain.capacity)
		const before = systems()[0].system
		set({ kind: 'snow', amount: 1 })
		expect(systems()).toHaveLength(1)
		expect(systems()[0].system).not.toBe(before)
		set(undefined)
		expect(systems()).toEqual([])
	})

	it('plays its sound as loud as it falls, another for another, none when it stops (Falling.sound)', () => {
		const { falls, set } = weather()
		const heard: string[] = []
		const player = {
			loop: (name: string) => (heard.push(`loop ${name}`), { volume: (level: number) => void heard.push(`${name} at ${level.toFixed(2)}`), stop: () => void heard.push(`${name} stopped`) })
		}
		falls.sounds = () => player
		const frame = () => falls.frame(1 / 60, { x: 50, z: 50 }, 0, still)
		set({ kind: 'rain', amount: 0.5, splashes: 0, sound: 'rain', volume: 0.8 })
		frame()
		// its volume times how much there is, all of the view
		expect(heard).toEqual(['loop rain', 'rain at 0.40'])
		frame()
		expect(heard).toHaveLength(2)
		set({ kind: 'rain', amount: 1, splashes: 0, sound: 'rain', volume: 0.8 })
		frame()
		expect(heard.at(-1)).toBe('rain at 0.80')
		// another sound: the first stopped, the other looped
		set({ kind: 'rain', amount: 1, splashes: 0, sound: 'storm', volume: 0.8 })
		frame()
		expect(heard.slice(-3)).toEqual(['rain stopped', 'loop storm', 'storm at 0.80'])
		// it stops falling: none
		set(undefined)
		expect(heard.at(-1)).toBe('storm stopped')
		// no player: nothing played
		falls.sounds = () => undefined
		set({ kind: 'rain', amount: 1, splashes: 0, sound: 'rain' })
		const before = heard.length
		frame()
		expect(heard).toHaveLength(before)
	})

	it('falls the wind’s way, from upwind, so that what falls on the view came from there', () => {
		const { falls, set, systems } = weather()
		set({ kind: 'rain', amount: 1, splashes: 0 })
		falls.frame(1 / 60, { x: 50, z: 50 }, 3, east)
		const rain = systems()[0].system
		expect(rain.way1[0]).toBeCloseTo(0.42)
		expect(rain.way2[0]).toBeCloseTo(0.48)
		expect(rain.ey).toBe(3 + 26)
		expect(rain.ex).toBeCloseTo(50 - 0.45 * 26)
		expect(rain.ez).toBeCloseTo(50)
		falls.frame(1 / 60, { x: 50, z: 50 }, 3, still)
		expect(rain.way1[0]).toBeCloseTo(-0.03)
		expect(rain.ex).toBe(50)
	})
})

describe('weather in places on lite (weather.test.ts)', () => {
	it('falls in each place from a box over the part of it in view, as many a second as that part is of the view', () => {
		const { falls, set, systems } = weather({ regions: true })
		set({
			kind: 'rain',
			amount: 1,
			splashes: 0,
			areas: [
				{ id: 1, shape: { kind: 'rect', x: 20, z: 20, width: 10, depth: 20 } },
				{ id: 2, shape: { region: 'swamp' }, amount: 0.5 },
				{ id: 3, shape: { region: 'gone' } }
			]
		} as MapWeather)
		// a system a place that is there; the one over a region not on the map left out
		expect(systems()).toHaveLength(2)
		expect(systems()[0].system.capacity).toBeLessThan(systems()[1].system.capacity * 2)
		falls.frame(1 / 60, { x: 20, z: 20 }, 0, still)
		const [rect, swamp] = systems()
		const view = (2 * WEATHER_REACH) ** 2
		expect(rect.system.rate).toBeCloseTo((4000 * 200) / view)
		expect(swamp.system.rate).toBe(0)
		expect([rect.min[0], rect.min[2], rect.max[0], rect.max[2]]).toEqual([-5, -10, 5, 10])
		expect([rect.system.ex, rect.system.ey, rect.system.ez]).toEqual([20, 26, 20])
		// half of the rectangle in view: half as many, from over that half
		falls.frame(1 / 60, { x: 20 + 36, z: 20 }, 0, still)
		expect(rect.system.rate).toBeCloseTo((4000 * 100) / view)
		expect(rect.system.ex).toBeCloseTo(22.5)
		// the swamp in view: a circle falls over the square of its area, as much as it says
		falls.frame(1 / 60, { x: 100, z: 100 }, 0, still)
		const side = 10 * Math.sqrt(Math.PI)
		expect(swamp.system.rate).toBeCloseTo((4000 * 0.5 * side * side) / view)
		expect(rect.system.rate).toBe(0)
	})

	it('settles over its places’ mask, the map’s size; one pixel all over', () => {
		const { set, paints } = weather({ regions: true })
		set({
			kind: 'snow',
			amount: 1,
			areas: [
				{ id: 1, shape: { kind: 'rect', x: 20, z: 20, width: 10, depth: 10 } },
				{ id: 2, shape: { region: 'swamp' }, amount: 0.5 }
			]
		} as MapWeather)
		expect(paints[0].mask).toEqual({ width: 128, height: 128 })
		set({ kind: 'snow', amount: 1 })
		expect(paints.at(-1)!.mask).toEqual({ width: 1, height: 1 })
	})
})
