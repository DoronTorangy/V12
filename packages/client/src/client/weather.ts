import { type AreaShape, shapeAsBox } from '@v12-engine/engine'
import { windDirection, type WindNow } from './wind'
import type { MapWeather, WeatherDirection } from '#client/client/maps/looks'

/**
 * Weather that falls, as particles about the camera (`GameView.world.weather`): how many a second at its most, how fast,
 * how long each lasts, how big, its colour, and whether each is a streak along the way it falls (rain) or drifts
 * (snow). The rest are what the map's weather has when it says nothing of them (`MapWeather`)
 *
 * @beta
 */
export interface WeatherLook {
	/** Particles a second at its most, over the whole box around the camera */
	rate: number
	/** How fast each falls, in cells a second */
	speed: number
	/** How long each lasts, in seconds */
	lifetime: number
	/** The smallest and the largest size of a particle, in cells; each gets one in between */
	size: readonly [number, number]
	/** RGBA, 0 to 1 each */
	color: readonly [number, number, number, number]
	/** Whether each is a streak stretched along the way it falls (rain) instead of a drifting flake (snow) */
	streaks?: boolean
	/** Which way it falls: with the wind when left out */
	direction?: WeatherDirection
	/** Splashes where it meets the ground, 0 to 1: none when left out */
	splashes?: number
	/** A sound that loops while it falls, by name, and how loud at its most */
	sound?: string
	/** How loud the sound is at its most, 0 to 1 */
	volume?: number
	/** How much each swings side to side as it falls, 0 to 1: none when left out */
	swing?: number
	/** How much it tints the ground its colour as it falls, 0 to 1: none when left out */
	settle?: number
}

/** The ready-made weather (`presetWeather`) */
const PRESET_WEATHER: Readonly<Record<string, WeatherLook>> = {
	rain: { rate: 4000, speed: 28, lifetime: 1.1, size: [0.05, 0.08], color: [0.75, 0.8, 0.9, 0.5], streaks: true, splashes: 0.5 },
	snow: { rate: 450, speed: 2.6, lifetime: 11, size: [0.3, 0.5], color: [1, 1, 1, 0.9], swing: 0.6, settle: 0.5 }
}

/**
 * Ready-made weather, for a game to take into its view (`GameView.world.weather`): rain and snow, or those named, with the
 * game's own over them (`{ ...presetWeather(), ash }`). Nothing falls of a kind the view does not have: the client
 * draws no weather of its own (C16)
 *
 * @beta
 */
export function presetWeather(kinds: readonly string[] = Object.keys(PRESET_WEATHER)): Record<string, WeatherLook> {
	return Object.fromEntries(kinds.filter((kind) => PRESET_WEATHER[kind]).map((kind) => [kind, { ...PRESET_WEATHER[kind]! }]))
}

/**
 * How far around where the camera looks the weather falls, in cells
 *
 * @internal
 */
export const WEATHER_REACH = 36

/** The highest it starts above the ground there, in cells */
const MOST_HEIGHT = 26

/** How far a drop goes across for each it falls, in a wind of strength 1: rain, and what drifts */
const RAIN_ACROSS = 0.45

const DRIFT_ACROSS = 1.2

/**
 * How much of what its look's speed and lifetime reach it starts from: the slowest (90% of the speed) with the least of
 * its life (95%) still comes down past it
 */
const REACHED = 0.85

/**
 * Weather as it is drawn: its kind's look with what the map says over it. Speed is in cells a second; the height it
 * starts at is what its look's speed and lifetime reach (`speed × lifetime × 0.85`), at most `MOST_HEIGHT`, the same
 * whatever the map's speed, which shortens its lifetime instead
 *
 * @beta
 */
export interface Falling {
	/** Particles a second at its most, with the map's amount over the look's */
	rate: number
	/** How fast each falls, in cells a second, with the map's speed over the look's */
	speed: number
	/** How long each lasts, in seconds; shortened where the map's speed would make it fall past its height */
	lifetime: number
	/** How high above the ground each starts, in cells */
	height: number
	/** The smallest and the largest size of a particle, in cells, with the map's size over the look's */
	size: readonly [number, number]
	/** RGBA, 0 to 1 each */
	color: readonly [number, number, number, number]
	/** Whether each is a streak along the way it falls */
	streaks: boolean
	/** Which way it falls: with the wind when left out */
	direction?: WeatherDirection
	/** Splashes where it meets the ground, 0 to 1; 0 for none */
	splashes: number
	/** A sound that loops while it falls, by name */
	sound?: string
	/** How loud the sound is at its most, 0 to 1 */
	volume: number
	/** How much each swings side to side as it falls, 0 to 1 */
	swing: number
	/** How much it tints the ground its colour as it falls, 0 to 1 */
	settle: number
}

/**
 * A kind's look with what the map's weather says over it (`MapWeather` over `WeatherLook`)
 *
 * @beta
 */
export function falling(look: WeatherLook, weather: Partial<MapWeather> = {}): Falling {
	const fast = Math.max(weather.speed ?? 1, 0.05)
	const big = Math.max(weather.size ?? 1, 0.05)
	const rgb = weather.color ?? look.color.slice(0, 3)
	return {
		rate: look.rate,
		speed: look.speed * fast,
		lifetime: look.lifetime / fast,
		height: Math.min(look.speed * look.lifetime * REACHED, MOST_HEIGHT),
		size: [look.size[0] * big, look.size[1] * big],
		color: [rgb[0], rgb[1], rgb[2], Math.min(Math.max(weather.opacity ?? look.color[3], 0), 1)],
		streaks: !!look.streaks,
		direction: weather.direction ?? look.direction,
		splashes: Math.min(Math.max(weather.splashes ?? look.splashes ?? 0, 0), 1),
		sound: weather.sound ?? look.sound,
		volume: Math.min(Math.max(weather.volume ?? look.volume ?? 0.6, 0), 1),
		swing: Math.min(Math.max(weather.swing ?? look.swing ?? 0, 0), 1),
		settle: Math.min(Math.max(weather.settle ?? look.settle ?? 0, 0), 1)
	}
}

/**
 * How far it goes across for each cell it falls, and which way: by its own direction, or the wind's (`WindNow`)
 *
 * @beta
 */
export function fallAcross(fall: Pick<Falling, 'direction' | 'streaks'>, wind: WindNow): { x: number; z: number } {
	if (fall.direction) {
		const across = Math.tan((Math.min(Math.max(fall.direction.tilt, 0), 80) * Math.PI) / 180)
		const way = windDirection(fall.direction.around)
		return { x: way.x * across, z: way.z * across }
	}
	if (!wind.blowing) return { x: 0, z: 0 }
	const across = wind.strength * (fall.streaks ? RAIN_ACROSS : DRIFT_ACROSS)
	return { x: wind.x * across, z: wind.z * across }
}

/** Places weather falls in, drawn at most at once (`MapWeather.areas`): the rest are left out */
export const WEATHER_AREAS = 8

/** How much of each cell a place covers, 0 to 1, soft at its edge: what it settles on */
function cover(given: AreaShape, x: number, z: number): number {
	const shape = shapeAsBox(given)
	const edge =
		shape.kind === 'circle'
			? shape.radius - Math.hypot(x - shape.x, z - shape.z)
			: Math.min(shape.width / 2 - Math.abs(x - shape.x), shape.depth / 2 - Math.abs(z - shape.z))
	return Math.min(Math.max(edge + 0.5, 0), 1)
}

/**
 * Where weather in places settles: a cell a pixel, its alpha how much of the most of the places covers it, by their amounts
 *
 * @internal
 */
export function settleMask(places: readonly { shape?: AreaShape; amount: number }[], width: number, depth: number): Uint8Array {
	const pixels = new Uint8Array(width * depth * 4)
	for (let z = 0; z < depth; z++)
		for (let x = 0; x < width; x++) {
			let most = 0
			for (const place of places) if (place.shape) most = Math.max(most, cover(place.shape, x + 0.5, z + 0.5) * place.amount)
			const at = (z * width + x) * 4
			pixels[at] = pixels[at + 1] = pixels[at + 2] = 255
			pixels[at + 3] = Math.round(most * 255)
		}
	return pixels
}
