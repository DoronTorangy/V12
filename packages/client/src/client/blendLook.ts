import { lerp, type MapEnvironment } from '@v12-engine/engine'
import type { MapPictureLook } from '#client/client/maps/looks'
import type { MapWeather } from '#client/client/maps/looks'

/*
 * (`blendLook`, Babylon-free: `ease.ts` gives it the client's picture) Easing from one look of the map to another (`world.setEnvironment(change, { over })`): every number and colour of
 * the two found part of the way between, what one of them has and the other has not grown from or faded to nothing
 * (rain from none at all, the wind from still, mist from thin air), and what cannot be part way (a kind of weather, a
 * sound) taken as the new one has it. Another kind of weather fades the old out and then the new in
 */

/** Two values part of the way from one to the other: numbers, colours and objects of them; the rest is the second */
function blend(from: unknown, to: unknown, t: number): unknown {
	if (typeof from === 'number' && typeof to === 'number') return lerp(from, to, t)
	if (Array.isArray(from) && Array.isArray(to)) {
		if (from.length !== to.length) return to
		return to.map((value, i) => blend(from[i], value, t))
	}
	if (from && to && typeof from === 'object' && typeof to === 'object' && !Array.isArray(from) && !Array.isArray(to)) {
		const out: Record<string, unknown> = {}
		const a = from as Record<string, unknown>
		const b = to as Record<string, unknown>
		for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
			if (!(key in b) || b[key] === undefined) continue
			out[key] = key in a && a[key] !== undefined ? blend(a[key], b[key], t) : b[key]
		}
		return out
	}
	return to
}

/** How far mist by distance starts and ends where there is none: past where anything is drawn */
const NO_FOG = { start: 500, end: 1000 }

/** What stands for a part of the look where there is none of it: the other with nothing of it, so it grows or fades */
function nothingLike<K extends keyof MapEnvironment>(key: K, other: NonNullable<MapEnvironment[K]>): MapEnvironment[K] | undefined {
	switch (key) {
		case 'weather':
			return { ...(other as MapWeather), amount: 0 } as MapEnvironment[K]
		case 'wind':
			return { ...(other as NonNullable<MapEnvironment['wind']>), strength: 0 } as MapEnvironment[K]
		case 'fog':
			return { ...(other as NonNullable<MapEnvironment['fog']>), ...NO_FOG } as MapEnvironment[K]
		case 'clouds':
			return { ...(other as NonNullable<MapEnvironment['clouds']>), cover: 0 } as MapEnvironment[K]
		case 'mist': {
			const mist = other as NonNullable<MapEnvironment['mist']>
			return {
				...(mist.ground && { ground: { ...mist.ground, density: 0 } }),
				...(mist.areas && { areas: mist.areas.map((area) => ({ ...area, density: 0 })) })
			} as MapEnvironment[K]
		}
		case 'glow':
			// as the game says: all of it once
			return { strength: 1, night: 1, spread: 1 } as MapEnvironment[K]
		case 'lamps':
			return { brightness: 1, from: 0.25, full: 0.75 } as MapEnvironment[K]
		default:
			return undefined
	}
}

/** The weather part of the way: another kind fades the old one out over the first half, the new one in over the second */
function blendWeather(from: MapWeather | undefined, to: MapWeather | undefined, t: number): MapWeather | undefined {
	if (!from && !to) return undefined
	const a = from ?? nothingLike('weather', to!)!
	const b = to ?? nothingLike('weather', from!)!
	if (a.kind !== b.kind) {
		if (t < 0.5) return { ...a, amount: a.amount * (1 - t * 2) }
		return { ...b, amount: b.amount * (t * 2 - 1) }
	}
	const blended = blend(a, b, t) as MapWeather
	// what makes the particles anew is not eased: their speed (it is how many there can be at once)
	return { ...blended, speed: b.speed, kind: b.kind }
}

/**
 * A look of the map part of the way from one to another, `t` from 0 (the first) to 1 (the second), its picture's look
 * blended by `blendPicture` (the client's `blendEnvironment` with Babylon's picture's, the lite world's with its own:
 * this file reads nothing of Babylon's)
 *
 * @internal
 */
export function blendLook(
	from: MapEnvironment,
	to: MapEnvironment,
	t: number,
	blendPicture: (from: MapPictureLook, to: MapPictureLook, t: number) => MapPictureLook
): MapEnvironment {
	const at = Math.min(Math.max(t, 0), 1)
	if (at >= 1) return to
	const out: MapEnvironment = {}
	for (const key of new Set([...Object.keys(from), ...Object.keys(to)]) as Set<keyof MapEnvironment>) {
		if (key === 'weather') {
			const weather = blendWeather(from.weather, to.weather, at)
			if (weather && (to.weather || weather.amount > 0)) out.weather = weather
			continue
		}
		if (key === 'picture') {
			// from and to the picture as drawn where there is none: each number and colour eased, by day and at night
			const a = from.picture ?? {}
			const b = to.picture ?? {}
			const night = a.night || b.night ? blendPicture({ ...a, ...a.night }, { ...b, ...b.night }, at) : undefined
			out.picture = { ...blendPicture(a, b, at), ...(night && { night }) }
			continue
		}
		const a = from[key]
		const b = to[key]
		if (a === undefined && b === undefined) continue
		const was = a ?? (b !== undefined ? nothingLike(key, b as never) : undefined)
		const will = b ?? (a !== undefined ? nothingLike(key, a as never) : undefined)
		// what has no nothing to grow from (a sky's colour, the light, the sounds) is the new one's from the start
		if (was === undefined || will === undefined) {
			if (b !== undefined) Object.assign(out, { [key]: b })
			continue
		}
		const blended = blend(was, will, at)
		// the wind turns the short way round: from 350 to 10 by north, not back through the south
		if (key === 'wind') {
			const from = (was as NonNullable<MapEnvironment['wind']>).around
			const to = (will as NonNullable<MapEnvironment['wind']>).around
			const turn = ((((to - from) % 360) + 540) % 360) - 180
			const wind = blended as NonNullable<MapEnvironment['wind']>
			wind.around = from + turn * at
		}
		Object.assign(out, { [key]: blended })
	}
	return out
}
