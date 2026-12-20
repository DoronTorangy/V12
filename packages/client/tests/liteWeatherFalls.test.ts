/**
 * The lite twin of the example's `weather.spec.ts` in vitest (with `apps/example/scripts/lite.mjs`' picture of the
 * hollow where it rains, `liteWeatherEase` and `liteSkyWater`'s settling mask): the weather's falls on the effects'
 * own systems (`lite/fx/weather.ts` `FxWeather` on the lite `FxView`, the test renderer), as the map's weather and the
 * ready-made looks say (`presetWeather`). Rain falls with the wind, across the way it blows, and splashes; as many as
 * the quality's effects allow, none of the splashes at low; none at all once the weather is taken away. Snow: big
 * flakes swinging side to side, settling white on the ground (a paint laid), the paint taken up for rain after it.
 * Rain in places falls only there: over the part of a place in view, at its share of the whole, none out of view.
 *
 * Obsolete on lite: rain on Babylon's GPU particles and splashes on its CPU ones (`GPUParticleSystem` beside
 * `ParticleSystem`): the effects have one kind of system, stepped by the client and drawn by a stream of the renderer's.
 *
 * Not on lite (a gap, in the check's list): a storm coming on over the seconds the rules say (`setEnvironment(..., {
 * over })`): the lite world puts a look eased into on at once (`lite/world/environment.ts` TODO(ease)).
 */
import { describe, expect, it } from 'vitest'
import { presetWeather } from '@v12-engine/client'
import type { MapWeather } from '#client/client/maps/looks'
import type { WeatherLook } from '#client/client/weather'
import type { WindNow } from '#client/client/wind'
import type { ParticleSystem } from '#client/lite/fx/particles'
import { FxWeather } from '#client/lite/fx/weather'
import { system } from './liteFxFixture'

const LOOKS = presetWeather() as Record<'rain' | 'snow', WeatherLook>
/** Blowing toward +x, as the spec's wind (around 90, strength 1, no gusts) */
const WIND: WindNow = { x: 1, z: 0, strength: 1, blowing: true }
const FOCUS = { x: 40, z: 40 }

/** The lite weather over the lite effects, the quality's effects as given, the ground's paints kept */
function weather(effects = 1) {
	const { fx } = system({ amount: () => effects })
	const paints: { removed: boolean; color: readonly number[] }[] = []
	const ground = {
		resolution: 1,
		add: (paint: { color: readonly number[] }) => {
			const kept = { removed: false, color: paint.color }
			paints.push(kept)
			return { change() {}, wrote() {}, remove: () => void (kept.removed = true) }
		}
	}
	const falls = new FxWeather(fx, { ground: () => ground as never, size: () => ({ width: 96, depth: 96 }) })
	const set = (map: MapWeather | undefined) => falls.setWeather(map, map ? LOOKS[map.kind as 'rain' | 'snow'] : undefined)
	const frames = (count: number) => {
		for (let i = 0; i < count; i++) falls.frame(1 / 60, FOCUS, 0, WIND)
	}
	const systems = () => (falls as unknown as { falls: { system: ParticleSystem }[] }).falls.map((each) => each.system)
	const splash = () => (falls as unknown as { splash?: { system: ParticleSystem } }).splash
	return { falls, set, frames, systems, splash, paints }
}

describe('rain on the renderer (weather.spec.ts)', () => {
	it('falls with the wind and splashes, as the rules say, as many as the quality allows; none once taken away', () => {
		const high = weather(1)
		high.set({ kind: 'rain', amount: 1, splashes: 1 })
		high.frames(30)
		const [rain] = high.systems()
		expect(high.systems()).toHaveLength(1)
		expect(rain.count).toBeGreaterThan(1000)
		// across the way the wind blows: its way leans toward +x
		expect((rain.way1[0] + rain.way2[0]) / 2).toBeGreaterThan(0.3)
		expect(high.splash()).toBeDefined()
		expect(high.splash()!.system.count).toBeGreaterThan(0)
		// the quality's low effects (0.35): no splashes, less rain
		const low = weather(0.35)
		low.set({ kind: 'rain', amount: 1, splashes: 1 })
		low.frames(30)
		expect(low.splash()).toBeUndefined()
		expect(low.systems()[0].rate).toBeLessThan(rain.rate)
		// taken away: nothing falls
		high.set(undefined)
		expect(high.systems()).toEqual([])
		expect(high.splash()).toBeUndefined()
		expect(high.falls.drawn).toBe(0)
	})
})

describe('snow on the renderer (weather.spec.ts)', () => {
	it('shows big flakes that swing, settling white on the ground; and rain after it takes the white up', () => {
		const { set, frames, systems, paints } = weather()
		set({ kind: 'snow', amount: 1 })
		frames(60)
		const [snow] = systems()
		expect(snow.count).toBeGreaterThan(300)
		expect(snow.maxSize).toBeCloseTo(0.5)
		// side to side: a push of its own each
		expect(snow.nx).toBeGreaterThan(0)
		expect(paints).toHaveLength(1)
		expect(paints[0]).toMatchObject({ removed: false, color: [1, 1, 1] })
		set({ kind: 'rain', amount: 1 })
		frames(30)
		expect(systems()[0].count).toBeGreaterThan(1000)
		expect(paints[0].removed).toBe(true)
		expect(paints.filter((paint) => !paint.removed)).toEqual([])
	})
})

describe('rain in places on the renderer (weather.spec.ts)', () => {
	it('falls only there: over the part of a place in view, at its share; none of a place out of view', () => {
		const { set, frames, systems } = weather()
		set({
			kind: 'rain',
			amount: 1,
			splashes: 0,
			areas: [
				{ id: 1, shape: { kind: 'rect', x: FOCUS.x, z: FOCUS.z, width: 12, depth: 12 } },
				{ id: 2, shape: { kind: 'circle', x: FOCUS.x + 200, z: FOCUS.z + 200, radius: 6 } }
			]
		} as MapWeather)
		frames(30)
		const [here, far] = systems()
		expect(systems()).toHaveLength(2)
		expect(here.count).toBeGreaterThan(50)
		expect(here.rate).toBeGreaterThan(0)
		expect(here.rate).toBeLessThan(4000 / 30)
		expect(far.rate).toBe(0)
		expect(far.count).toBe(0)
	})
})
