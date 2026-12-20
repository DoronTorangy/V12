/**
 * The lite twin of `weatherEase.test.ts`: weather in places eased into, on the effects' own systems
 * (`lite/fx/weather.ts`, `FxWeather`). The room its particles were made for follows the place's amount and the
 * weather's speed, both eased frame by frame: its systems are made again only where the room needed outgrows what
 * they have (half as much again ahead), not every frame of an easing; at the end there is room for as many as fall
 * at once, as when set at once.
 */
import type { MapEnvironment } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { presetWeather } from '@v12-engine/client'
import { blendEnvironment } from '#client/client/ease'
import type { MapWeather } from '#client/client/maps/looks'
import type { WeatherLook } from '#client/client/weather'
import type { FxView } from '#client/lite/fx/FxView'
import type { ParticleSystem } from '#client/lite/fx/particles'
import { ParticleStore } from '#client/lite/fx/store'
import { FxWeather } from '#client/lite/fx/weather'

const WEATHER = presetWeather() as Record<'rain' | 'snow', WeatherLook>
const FRAMES = 60

/** The effects as far as the weather uses them: a layer of the sheets, the store its systems are owned in */
function weatherOf() {
	const store = new ParticleStore()
	const owned: ParticleSystem[] = []
	const own = store.own.bind(store)
	store.own = (system) => {
		owned.push(system)
		own(system)
	}
	const fx = { sheets: { drawn: () => 0 }, store, host: { groundAt: () => 1, amount: () => 1 } } as unknown as FxView
	return { weather: new FxWeather(fx), owned }
}

function eased(from: MapEnvironment, to: MapEnvironment) {
	const { weather, owned } = weatherOf()
	const look = WEATHER[to.weather!.kind as 'rain']
	weather.setWeather(from.weather as MapWeather, look)
	const before = owned.length
	let room = 0
	let systems: ParticleSystem[] = []
	for (let i = 1; i <= FRAMES; i++) {
		weather.setWeather(blendEnvironment(from, to, i / FRAMES).weather as MapWeather, look)
		systems = (weather as unknown as { falls: { system: ParticleSystem }[] }).falls.map((each) => each.system)
		room = Math.max(room, ...systems.map((system) => system.capacity))
	}
	return { made: owned.length - before, room, systems }
}

const area = (amount: number) => ({ id: 1, shape: { kind: 'rect' as const, x: 20, z: 20, width: 30, depth: 30 }, amount })

describe('weather in places, eased into (weatherEase.test.ts)', () => {
	it('makes its systems again only as the room they need outgrows what they have', () => {
		const { made } = eased(
			{ weather: { kind: 'rain', amount: 1, speed: 1, splashes: 0, areas: [area(0.2), { ...area(0.5), id: 2 }] } },
			{ weather: { kind: 'rain', amount: 1, speed: 1.5, splashes: 0, areas: [area(1), { ...area(1), id: 2 }] } }
		)
		// two places, sixty frames: not 120
		expect(made).toBeLessThanOrEqual(2 * 4)
	})

	it('has the room for as many as fall at once, at the end as when set at once', () => {
		const to: MapEnvironment = { weather: { kind: 'rain', amount: 1, splashes: 0, areas: [area(1)] } }
		const { systems } = eased({ weather: { kind: 'rain', amount: 1, splashes: 0, areas: [area(0.1)] } }, to)
		const { weather: atOnce } = weatherOf()
		atOnce.setWeather(to.weather as MapWeather, WEATHER.rain)
		const needed = (atOnce as unknown as { falls: { system: ParticleSystem }[] }).falls[0].system.capacity
		expect(systems[0].capacity).toBeGreaterThanOrEqual(needed)
		expect(systems[0].capacity).toBeLessThan(needed * 2)
	})
})
