/**
 * The weathers of the weather example, as looks of the map (`MapEnvironment`): each the sky, the clouds, the light,
 * the wind, the mist and what falls, for an amount of it from 0 (hardly any) to 1 (all it gets). The rules set one for
 * every player (`world.setEnvironment(look, { over })`), and every screen eases into it
 */
import type { MapEnvironment } from '@v12-engine/engine'

/** The weathers there are */
export type WeatherKind = 'clear' | 'rain' | 'storm' | 'snow'

/** Between two numbers, `t` of the way */
const mix = (a: number, b: number, t: number) => a + (b - a) * t
/** Between two colours, `t` of the way */
const mixRgb = (a: readonly number[], b: readonly number[], t: number): [number, number, number] => [
	mix(a[0], b[0], t),
	mix(a[1], b[1], t),
	mix(a[2], b[2], t)
]

/** Each weather's look, for an amount of it from 0 to 1 */
export const WEATHER: Record<WeatherKind, (amount: number) => Partial<MapEnvironment>> = {
	// a clear day: a few clouds, a light breeze, nothing falling (what fell fades out)
	clear: (amount) => ({
		sky: [0.5, 0.7, 0.92],
		clouds: { cover: mix(0.1, 0.4, amount), color: [1, 1, 1] },
		cloudLayer: { height: 22, cover: mix(0.1, 0.35, amount), opacity: 0.5, shadows: 0.4 },
		light: { sunUp: 45, sunAround: 200, sun: 1.4, sunColor: [1, 0.95, 0.85], ambient: 0.6, ambientColor: [0.9, 0.95, 1] },
		wind: { around: 80, strength: 0.25, gusts: 0.3 },
		weather: { kind: 'rain', amount: 0 },
		fog: { start: 70, end: 200 },
		mist: {}
	}),
	// rain from a grey sky: the more of it, the darker and windier, the more splashes
	rain: (amount) => ({
		sky: mixRgb([0.55, 0.62, 0.7], [0.36, 0.4, 0.46], amount),
		clouds: { cover: mix(0.6, 0.9, amount), color: mixRgb([0.85, 0.87, 0.9], [0.6, 0.62, 0.66], amount) },
		cloudLayer: { height: 18, cover: mix(0.5, 0.75, amount), opacity: 0.6, shadows: 0.45 },
		light: {
			sunUp: 40,
			sunAround: 200,
			sun: mix(0.9, 0.6, amount),
			sunColor: [0.9, 0.93, 1],
			ambient: mix(0.6, 0.5, amount),
			ambientColor: [0.8, 0.85, 0.95]
		},
		wind: { around: 100, strength: mix(0.3, 0.6, amount), gusts: 0.5 },
		weather: { kind: 'rain', amount: mix(0.25, 1, amount), splashes: mix(0.3, 0.8, amount) },
		fog: { start: mix(60, 35, amount), end: mix(180, 120, amount) },
		mist: { ground: { base: 0, top: 1.5, density: mix(0.1, 0.3, amount), color: [0.6, 0.64, 0.7] } }
	}),
	// a storm: dark, a gale slanting the rain, low cloud racing over
	storm: (amount) => ({
		sky: mixRgb([0.3, 0.33, 0.38], [0.16, 0.18, 0.22], amount),
		clouds: { cover: 0.95, speed: 2.5, color: [0.42, 0.44, 0.48] },
		cloudLayer: { height: 14, cover: mix(0.7, 0.9, amount), opacity: 0.75, shadows: 0.6, scale: 18 },
		light: {
			sunUp: 35,
			sunAround: 200,
			sun: mix(0.55, 0.35, amount),
			sunColor: [0.75, 0.82, 1],
			ambient: mix(0.45, 0.35, amount),
			ambientColor: [0.6, 0.66, 0.8]
		},
		wind: { around: 120, strength: mix(0.75, 1, amount), gusts: 0.9 },
		weather: { kind: 'rain', amount: 1, splashes: 1, size: 1.2, speed: 1.3 },
		fog: { start: mix(35, 20, amount), end: mix(120, 80, amount) },
		mist: { ground: { base: 0, top: 2.5, density: mix(0.25, 0.45, amount), color: [0.4, 0.43, 0.5] } }
	}),
	// snow: a white sky, the flakes drifting, the ground going white the more falls
	snow: (amount) => ({
		sky: mixRgb([0.78, 0.82, 0.88], [0.7, 0.73, 0.78], amount),
		clouds: { cover: 0.85, speed: 0.4, color: [0.92, 0.93, 0.96] },
		cloudLayer: { height: 20, cover: 0.6, opacity: 0.5, shadows: 0.3 },
		light: { sunUp: 25, sunAround: 190, sun: 0.9, sunColor: [0.95, 0.97, 1], ambient: 0.75, ambientColor: [0.88, 0.92, 1] },
		wind: { around: 60, strength: mix(0.15, 0.45, amount), gusts: 0.4 },
		weather: { kind: 'snow', amount: mix(0.3, 1, amount), settle: mix(0.4, 0.9, amount) },
		fog: { start: mix(55, 30, amount), end: mix(170, 110, amount), color: [0.85, 0.87, 0.9] },
		mist: { ground: { base: 0, top: 1.5, density: 0.2, color: [0.9, 0.92, 0.95] } }
	})
}
