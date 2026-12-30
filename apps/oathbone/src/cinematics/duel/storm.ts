/**
 * The weather of the duel, from its first second to its last: rain, wind, fog that drifts low over the hill, and lightning. Between two strokes it is
 * blue-black; a stroke is three or four hard blinks of all the light there is, from the north-east, and its thunder comes as long after it as it was far.
 *
 * ```ts
 * storm(film)                                          // all of it, with the strokes of the film's score (`STRIKES`)
 * storm(film, { strikes: [{ at: 8, how: 'great' }] })  // or with others
 * lightning(film, 42.3, 'near')                        // and one more
 * ```
 *
 * What is drawn of it is in `look/horizon/` (`tempest.ts`), what the light is like between the strokes in `environments.duel`
 */
import type { MapEnvironment, Vec2 } from '@v12-engine/engine'
import type { Bolt } from '../../look/horizon/tempest'
import { calm, tempest } from '../../look/horizon/tempest'
import { environments } from '../../look/environments'
import { chance, type Film, sound } from '../kit'
import { C, GROUND, round } from './places'

/**
 * A stroke of lightning. `far`: the fog lights up behind the dead trees, and it grumbles; `near`: the hill in hard light, and a crack; `great`: the
 * same with a bolt to be seen, longer and brighter
 */
export type Strike = 'far' | 'near' | 'great'

/** The strokes of the film, by its second (`shots.ts` cuts on some of them) */
export const STRIKES: readonly { at: number; how: Strike }[] = [
	{ at: 8, how: 'great' },
	{ at: 14.6, how: 'near' },
	{ at: 28.6, how: 'far' },
	{ at: 38.1, how: 'near' },
	{ at: 54.5, how: 'far' },
	{ at: 61.95, how: 'great' },
	{ at: 67.8, how: 'near' },
	{ at: 90, how: 'great' },
	{ at: 95.1, how: 'near' },
	{ at: 111.5, how: 'far' },
	// (the army's outline, and then the faces)
	{ at: 116.5, how: 'great' },
	{ at: 124, how: 'far' },
	{ at: 134, how: 'far' },
	{ at: 137.5, how: 'great' },
	{ at: 140.1, how: 'near' }
]

/** What each is like: how much of the light there is of it, when it blinks and how brightly, how long after it the thunder comes, how loud, how hard the ground shakes */
const KINDS: Record<
	Strike,
	{ light: number; blinks: readonly [after: number, bright: number][]; thunder: { sound: string; after: number; volume: number }; shake: number }
> = {
	far: {
		light: 0.32,
		blinks: [
			[0, 0.7],
			[0.06, 0.2],
			[0.15, 1],
			[0.24, 0.45],
			[0.42, 0.7],
			[0.5, 0.25],
			[0.75, 0]
		],
		thunder: { sound: 'duel-thunder-far', after: 1.6, volume: 0.75 },
		shake: 0
	},
	near: {
		light: 0.8,
		blinks: [
			[0, 1],
			[0.05, 0.16],
			[0.11, 0.85],
			[0.17, 0.1],
			[0.27, 0.6],
			[0.36, 0.22],
			[0.55, 0]
		],
		thunder: { sound: 'duel-thunder-near', after: 0.35, volume: 0.9 },
		shake: 0.12
	},
	great: {
		light: 1,
		blinks: [
			[0, 1],
			[0.06, 0.2],
			[0.13, 1],
			[0.21, 0.3],
			[0.29, 0.95],
			[0.4, 0.5],
			[0.56, 0.72],
			[0.68, 0.24],
			[0.95, 0]
		],
		thunder: { sound: 'duel-thunder-near', after: 0.16, volume: 1 },
		shake: 0.26
	}
}

type Rgb = [number, number, number]
const CALM = environments.duel
const mixed = (from: Rgb, to: Rgb, t: number): Rgb => [0, 1, 2].map((i) => from[i] + (to[i] - from[i]) * t) as Rgb

/** The light of the place with so much of a stroke in it: the key light hard and white, the fog bright from behind, and thinner, so that what stands in it is seen */
export function lit(much: number): Partial<MapEnvironment> {
	const { light, sky, fog, horizon, mist } = CALM
	return {
		sky: mixed(sky, [0.5, 0.6, 0.74], much),
		light: {
			...light,
			ambient: light.ambient + 0.1 * much,
			ambientColor: mixed(light.ambientColor, [0.74, 0.84, 1], much),
			sun: light.sun + 2.6 * much,
			sunColor: mixed(light.sunColor, [0.92, 0.97, 1], much)
		},
		fog: { ...fog, color: mixed(fog.color, [0.4, 0.5, 0.64], much), end: fog.end + 34 * much },
		mist: { areas: mist.areas.map((area) => ({ ...area, color: mixed(area.color, [0.42, 0.52, 0.66], much) })) },
		horizon: {
			...horizon,
			sky: {
				high: mixed(horizon.sky.high, [0.26, 0.33, 0.44], much),
				low: mixed(horizon.sky.low, [0.4, 0.5, 0.64], much),
				glow: mixed(horizon.sky.glow, [0.92, 1, 1.05], much)
			},
			clouds: {
				...horizon.clouds,
				lit: mixed(horizon.clouds.lit, [0.72, 0.82, 0.96], much),
				shade: mixed(horizon.clouds.shade, [0.13, 0.17, 0.24], much)
			}
		}
	}
}

/** One stroke at a second of the film. `at`: where its bolt comes down (to the north-east, 62 metres out, where nothing is said), with `great` or where `bolt` is asked for */
export function lightning(
	film: Film,
	second: number,
	how: Strike = 'near',
	{ at, bolt = how === 'great' }: { at?: Vec2; bolt?: boolean } = {}
): void {
	const { light, blinks, thunder, shake } = KINDS[how]
	const luck = chance(Math.round(second * 10))
	const place = at ?? round(28 + luck * 30, 58 + luck * 10)
	for (const [after, bright] of blinks)
		film.set(second + after, () => {
			film.cut.env.apply(lit(light * bright), 0)
			tempest.flash = light * bright
		})
	if (bolt) {
		const drawn = { ...place, high: 58, wide: 22, seed: 1 + Math.floor(luck * 90) }
		const lasts = blinks[blinks.length - 1][0] * 0.62
		film.flow(second, second + lasts, () => ({
			frame: (time) => {
				const now = blinks.filter(([after]) => second + after <= time).at(-1)?.[1] ?? 0
				tempest.bolt = { ...drawn, bright: now * (1 - ((time - second) / lasts) * 0.5) } satisfies Bolt
			},
			end: () => (tempest.bolt = undefined)
		}))
	}
	sound(film, second + thunder.after, thunder.sound, { volume: thunder.volume })
	if (shake) film.at(second + thunder.after, () => film.cut.shake(shake))
}

/** Metres a second the wind carries the rain: from the south-west, into the light */
const WIND: Vec2 = { x: 3.4, z: 2.3 }

/** All of it, for the whole of the film */
export function storm(film: Film, { strikes = STRIKES }: { strikes?: readonly { at: number; how: Strike }[] } = {}): void {
	const { cut } = film
	const wet = { middle: C, reach: 48, level: GROUND - 0.055, pools: 19 }
	film.flow(0, Infinity, () => {
		Object.assign(tempest, { wet, wind: WIND, rain: 1 })
		return {
			frame: (time) => {
				tempest.clock = film.world(time)
				tempest.rate = (film.world(time + 0.05) - tempest.clock) / 0.05
			},
			end: calm
		}
	})
	film.set(0, () => cut.env.apply(lit(0), 0))
	for (const { at, how } of strikes) lightning(film, at, how)

	// fog that creeps about the hill: thick where it falls away, a breath of it over the top
	film.during(0, Infinity, () => {
		const banks = Array.from({ length: 16 }, (_, i) =>
			cut.fx('ground-mist', {
				at: round(i * 22.5 + chance(i) * 14, 19 + chance(i + 40) * 13),
				scale: 1.7,
				params: { color: '#5a6b85', opacity: 0.2, rate: 1.4 }
			})
		)
		const breaths = [40, 160, 280].map((lies) =>
			cut.fx('ground-mist', { at: round(lies, 9), scale: 1.1, params: { color: '#5a6b85', opacity: 0.07, rate: 0.9 } })
		)
		return () => [...banks, ...breaths].forEach((each) => each?.stop())
	})
	const loops = (name: string, volume: number) =>
		film.during(0, Infinity, () => {
			const played = cut.audio.sound(name, { volume, loop: true })
			return () => played?.stop()
		})
	loops('duel-rain', 0.8)
	loops('duel-wind', 0.5)
}
