/**
 * Part of the lite twin of `environmentLooks.dom.test.ts` (with `liteWorld`'s light of the day against the client's
 * `Daylight`): the environment as the game's and the map's. In the rules (the engine's, on no renderer, as on the
 * client): changed as the game goes, told to every player and kept by a save; eased over the seconds the rules say,
 * the world having it at once. On the screen (`lite/world/environment.ts`, `LiteEnvironment` over the test renderer):
 * the game's defaults under the map's; rain of the ready-made looks falling where the view takes it and a kind with no
 * look falling not at all (`WeatherPart`); the sky and the mist following the hour where the game says how
 * (`DAYLIGHT_COLORS`) and the map says nothing, a map's colour kept at any hour, a game that says nothing the same sky
 * at any hour; a view from far moving the mist away by as much, a new map's mist keeping it, and back.
 *
 * A look eased into over seconds on the screen (`apply(map, { over })`): from what is drawn, each frame part of the way
 * (the mist, the light, the rain coming on through `WeatherPart.ease`), the water and the cloud layer over at half way,
 * the map's lights at once, the whole look at the end.
 *
 * Weather of a game's own in code (`GameView.lite.weather`, the client's `WeatherView`): made as its kind falls, told how
 * much as that changes, its frames and the quality's effects, let go of for another kind or none; a kind whose look is
 * Babylon's code with none for this renderer said once and drawn as nothing. A sky of the game's own in code
 * (`GameView.lite.sky`, the client's `SkyView`) in the place of the dome: told the map's look, every frame of an easing,
 * and the frames.
 */
import { ownSkyPart } from '#client/lite/fx/worldFx'
import { createWorld, loadWorld, LocalSession, type MapEnvironment, saveWorld } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { PRESET_WEATHER, WeatherPart } from '#client/lite/fx/weather'
import { DAYLIGHT_COLORS, LiteDaylight } from '#client/lite/world/daylight'
import { type EnvironmentLooks, LiteEnvironment } from '#client/lite/world/environment'
import { flatTerrain, PLAYER, run } from './helpers'
import { system } from './liteFxFixture'

describe('the environment, in the rules (environmentLooks.dom.test.ts)', () => {
	const world = () =>
		createWorld({ terrain: flatTerrain(32), rules: fixtureGame(), seed: 1, players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }] })

	it('is changed as the game goes, field by field, told to every player and kept by a save', async () => {
		const made = await world()
		const session = new LocalSession(made, PLAYER)
		made.setEnvironment({ sky: [0.6, 0.1, 0.1], weather: { kind: 'ash', amount: 0.7 } })
		made.setEnvironment({ sky: undefined })
		run(made, 0.1)
		const told = session.snapshot().events.filter((event) => event.type === 'environment')
		expect(told.at(-1)).toEqual({ type: 'environment', environment: { weather: { kind: 'ash', amount: 0.7 } } })
		const loaded = await loadWorld(saveWorld(made), { rules: fixtureGame() })
		expect(loaded.map.environment?.weather).toEqual({ kind: 'ash', amount: 0.7 })
	})

	it('is eased into over the seconds the rules say: the world has it at once, the screens are told how long to take', async () => {
		const made = await world()
		const session = new LocalSession(made, PLAYER)
		made.setEnvironment({ weather: { kind: 'rain', amount: 1 } }, { over: 20 })
		run(made, 0.1)
		const told = session.snapshot().events.filter((event) => event.type === 'environment')
		expect(told.at(-1)).toEqual({ type: 'environment', environment: { weather: { kind: 'rain', amount: 1 } }, over: 20 })
		expect(made.map.environment?.weather?.amount).toBe(1)
	})
})

describe('the environment on the renderer (environmentLooks.dom.test.ts)', () => {
	function stage(looks: Partial<EnvironmentLooks> = {}, day: ConstructorParameters<typeof LiteDaylight>[0] = null) {
		const renderer = createTestRenderer()
		const daylight = new LiteDaylight(day)
		const backdrops: number[][] = []
		const environment = new LiteEnvironment(renderer, daylight, undefined, {
			size: () => ({ width: 32, depth: 32 }),
			backdrop: (colour) => void backdrops.push([...colour]),
			...looks
		})
		const backdrop = () => backdrops.at(-1) ?? environment.backdrop
		return { renderer, daylight, environment, backdrop }
	}

	it('eases into a look over the seconds the rules say: part of the way each frame, the slow parts at half way, all at the end', () => {
		const { fx } = system()
		const rain = new WeatherPart(fx, PRESET_WEATHER)
		const told: string[] = []
		const slow = { apply: (look: MapEnvironment) => void told.push(`slow ${look.sky?.[0]}`) }
		const { environment, renderer } = stage({ parts: [rain, slow] })
		const calm = { kind: 'rain', amount: 0 }
		environment.apply({ fog: { start: 10, end: 100 }, sky: [0.2, 0.2, 0.2] })
		environment.frame({ x: 16, z: 16 }, 0, 0.1)
		expect(environment.easingNow).toBe(false)
		told.length = 0
		// a storm coming on over ten seconds
		environment.apply(
			{ fog: { start: 0, end: 20 }, sky: [0.6, 0.6, 0.6], weather: { kind: 'rain', amount: 1 }, cloudLayer: { cover: 0.9 } },
			{ over: 10 }
		)
		expect(environment.easingNow).toBe(true)
		// (what does not ease, at once)
		expect(told).toEqual(['slow 0.6'])
		// not there yet: the mist part of the way, the rain coming on, the cloud layer not yet
		expect(renderer.world.haze?.end).toBe(100)
		environment.frame({ x: 16, z: 16 }, 0, 2)
		expect(renderer.world.haze!.end).toBeCloseTo(84)
		const early = rain.falls.amount
		expect(early).toBeCloseTo(0.2)
		expect(renderer.world.clouds).toBeUndefined()
		// half way: the slow parts over
		environment.frame({ x: 16, z: 16 }, 0, 3.5)
		expect(rain.falls.amount).toBeGreaterThan(early)
		expect(renderer.world.clouds).toBeDefined()
		// the end: the look whole
		environment.frame({ x: 16, z: 16 }, 0, 5)
		expect(environment.easingNow).toBe(false)
		expect(renderer.world.haze).toMatchObject({ start: 0, end: 20 })
		expect(rain.falls.amount).toBe(1)
		// at once where it says no seconds
		environment.apply({ fog: { start: 10, end: 100 }, weather: calm as never })
		expect(environment.easingNow).toBe(false)
		expect(renderer.world.haze).toMatchObject({ start: 10, end: 100 })
	})

	it('draws weather of the game’s own in code: made as its kind falls, told how much, let go of for another kind or none', () => {
		const { fx } = system()
		const told: string[] = []
		const said: string[] = []
		const storm = (({ renderer }: { renderer: unknown }) => {
			told.push(`made${renderer ? '' : ' with no renderer'}`)
			return {
				set: (amount: number) => void told.push(`set ${amount}`),
				frame: (dt: number, focus: { x: number }) => void told.push(`frame ${dt} at ${focus.x}`),
				setDetail: (amount: number) => void told.push(`detail ${amount}`),
				dispose: () => void told.push('gone')
			}
		}) as never
		const babylons = (() => ({})) as never
		const part = new WeatherPart(
			fx,
			{ ...PRESET_WEATHER, ash: babylons, blizzard: babylons },
			{},
			{ storm, blizzard: storm },
			(message) => void said.push(message)
		)
		part.apply({ weather: { kind: 'storm', amount: 0.5 } } as MapEnvironment)
		part.apply({ weather: { kind: 'storm', amount: 0.8 } } as MapEnvironment)
		part.frame(0.1, { x: 16, z: 16 }, 0, { x: 0, z: 0, strength: 0, blowing: false })
		part.setDetail(0.35)
		expect(told).toEqual(['made', 'detail 1', 'set 0.5', 'set 0.8', 'frame 0.1 at 16', 'detail 0.35'])
		// nothing of the effects' own falls the while
		expect(part.falls.drawn).toBe(0)
		// another kind of its own: the first let go of, the other made; rain: let go of
		told.length = 0
		part.apply({ weather: { kind: 'blizzard', amount: 1 } } as MapEnvironment)
		part.apply({ weather: { kind: 'rain', amount: 1 } } as MapEnvironment)
		expect(told).toEqual(['gone', 'made', 'detail 0.35', 'set 1', 'gone'])
		// Babylon's code with none for this renderer: nothing falls, said once
		part.apply({ weather: { kind: 'ash', amount: 1 } } as MapEnvironment)
		part.apply({ weather: { kind: 'ash', amount: 0.5 } } as MapEnvironment)
		expect(said).toHaveLength(1)
		expect(said[0]).toMatch(/ash.*Babylon's/)
		part.dispose()
	})

	it('draws a sky of the game’s own in code in the place of the dome: told the map’s look, each frame of an easing, the frames', () => {
		const told: string[] = []
		const renderer = createTestRenderer()
		const terrain = flatTerrain(4)
		const sky = ownSkyPart(
			(given) => {
				// what it is made from: the renderer, and the ground its far land begins at
				expect(given).toEqual({ renderer, terrain })
				return {
					set: (look) => void told.push(`sky ${look.sky?.[0]}`),
					frame: (dt) => void told.push(`frame ${dt}`),
					groundChanged: (area) => void told.push(`ground ${area?.x}`),
					dispose: () => void told.push('gone')
				}
			},
			renderer,
			terrain
		)
		const { environment } = stage({ parts: [sky] })
		environment.apply({ sky: [0.2, 0.2, 0.2] })
		environment.frame({ x: 16, z: 16 }, 0, 0.5)
		environment.apply({ sky: [0.6, 0.6, 0.6] }, { over: 1 })
		environment.frame({ x: 16, z: 16 }, 0, 0.5)
		environment.frame({ x: 16, z: 16 }, 0, 0.6)
		expect(told).toEqual(['sky 0.2', 'frame 0.5', 'sky 0.4', 'frame 0.5', 'sky 0.6', 'frame 0.6'])
		// and where the ground or the water changed, for a sky that draws a far land and water of its own
		environment.groundChanged({ x: 3, z: 4, width: 2, depth: 2 })
		expect(told.at(-1)).toBe('ground 3')
		environment.dispose()
		expect(told.at(-1)).toBe('gone')
	})

	it('has the game’s defaults under the map’s', () => {
		const { environment, renderer } = stage({ defaults: { sky: [0.1, 0.1, 0.2], fog: { start: 10, end: 50 } } })
		environment.apply({ sky: [0.5, 0.2, 0.1] })
		expect(environment.current).toMatchObject({ sky: [0.5, 0.2, 0.1], fog: { start: 10, end: 50 } })
		expect(renderer.world.haze).toMatchObject({ start: 10, end: 50 })
		expect(environment.backdrop).toEqual([0.5, 0.2, 0.1])
	})

	it('has the ready-made rain fall where the view takes it, and a kind with no look fall not at all', () => {
		const { fx } = system()
		const rainy = new WeatherPart(fx, PRESET_WEATHER)
		rainy.apply({ weather: { kind: 'rain', amount: 0.5 } } as MapEnvironment)
		rainy.frame(0.1, { x: 16, z: 16 }, 0, { x: 0, z: 0, strength: 0, gust: 0 } as never)
		expect(rainy.falls.drawn).toBeGreaterThan(0)
		rainy.apply({ weather: { kind: 'ash', amount: 1 } } as MapEnvironment)
		rainy.frame(0.1, { x: 16, z: 16 }, 0, { x: 0, z: 0, strength: 0, gust: 0 } as never)
		expect(rainy.falls.drawn).toBe(0)
		rainy.apply({} as MapEnvironment)
		expect(rainy.falls.drawn).toBe(0)
	})

	it('has the sky and the mist follow the hour where the game says how and the map says nothing; a map’s colour is kept', () => {
		const day = { length: 480, start: 8, dawn: 6, dusk: 18 }
		const { environment, daylight, renderer, backdrop } = stage({ daylight: DAYLIGHT_COLORS }, day)
		environment.apply({ clouds: { cover: 0.5 }, fog: { start: 20, end: 80 } })
		daylight.update(12)
		const noon = { clear: [...backdrop()], fog: [...renderer.world.haze!.colour] }
		daylight.update(0)
		// night: a darker, bluer sky and mist
		expect(backdrop()[0] + backdrop()[1]).toBeLessThan(noon.clear[0] + noon.clear[1])
		expect(renderer.world.haze!.colour[0]).toBeLessThan(noon.fog[0])
		expect(backdrop()[2]).toBeGreaterThan(backdrop()[0])
		// dusk: warm
		daylight.update(18)
		expect(backdrop()[0]).toBeGreaterThan(backdrop()[2] * 0.8)
		// a map's own sky and mist are kept at any hour
		environment.apply({ clouds: { cover: 0.5 }, sky: [0.2, 0.9, 0.2], fog: { start: 20, end: 80, color: [1, 0, 0] } })
		daylight.update(0)
		expect(backdrop()).toEqual([0.2, 0.9, 0.2])
		expect(renderer.world.haze!.colour).toEqual([1, 0, 0])
		// a view from far: the mist moves away by as much, a new map's mist keeping it, and comes back
		environment.overview = 100
		expect([renderer.world.haze!.start, renderer.world.haze!.end]).toEqual([120, 180])
		environment.apply({ fog: { start: 30, end: 90 } })
		expect([renderer.world.haze!.start, renderer.world.haze!.end]).toEqual([130, 190])
		environment.overview = 0
		expect([renderer.world.haze!.start, renderer.world.haze!.end]).toEqual([30, 90])
	})

	it('has the same sky at any hour where the game says nothing of the hour’s colours', () => {
		const { environment, daylight, backdrop } = stage({}, { length: 480, start: 8, dawn: 6, dusk: 18 })
		environment.apply({ clouds: { cover: 0.5 } })
		daylight.update(12)
		const before = [...backdrop()]
		daylight.update(0)
		expect(backdrop()).toEqual(before)
	})
})
