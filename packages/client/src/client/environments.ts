import type { MapEnvironment } from '@v12-engine/engine'

/*
 * Environments by name (`GameView.world.environments`): looks a game gives its maps to start from, winter, a swamp, dusk.
 * Put on a map they replace what makes its look (its sky, light, mist, wind, clouds, weather, water) and keep what is
 * the map's own (its sounds, music, grounds, borders of tiles and cliffs)
 */

/**
 * The parts of a map's look a named environment is made of, and replaces as a whole when put on a map
 *
 * @beta
 */
export const LOOK_FIELDS = [
	'sky',
	'clouds',
	'cloudLayer',
	'light',
	'fog',
	'mist',
	'wind',
	'weather',
	'water'
] as const satisfies readonly (keyof MapEnvironment)[]

/**
 * A map's look with a named one put on it: each part of the look (`LOOK_FIELDS`) as the named one has it, or none where
 * it has none; the rest of the map's as it was
 *
 * @beta
 */
export function withEnvironment(map: MapEnvironment | undefined, preset: MapEnvironment): MapEnvironment {
	const out: MapEnvironment = { ...map }
	for (const part of LOOK_FIELDS) {
		if (preset[part] === undefined) delete out[part]
		else Object.assign(out, { [part]: structuredClone(preset[part]) })
	}
	return out
}

/** How far apart two values of a look are: 0 the same, 1 as far as can be */
function apart(a: unknown, b: unknown): number {
	if (a === undefined && b === undefined) return 0
	if (a === undefined || b === undefined) return 1
	if (typeof a === 'number' && typeof b === 'number') return Math.min(Math.abs(a - b) / Math.max(Math.abs(a), Math.abs(b), 1), 1)
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return 1
		return a.length ? a.reduce((sum: number, value, i) => sum + apart(value, b[i]), 0) / a.length : 0
	}
	if (typeof a === 'object' && typeof b === 'object' && a && b) {
		const keys = new Set([...Object.keys(a), ...Object.keys(b)])
		let sum = 0
		for (const key of keys) sum += apart((a as Record<string, unknown>)[key], (b as Record<string, unknown>)[key])
		return keys.size ? sum / keys.size : 0
	}
	return a === b ? 0 : 1
}

/**
 * The named environment a map's look is nearest to, and how near (0 the same, 1 nothing alike): none when there are none
 *
 * @beta
 */
export function nearestEnvironment(
	look: MapEnvironment | undefined,
	presets: Readonly<Record<string, MapEnvironment>>
): { name: string; distance: number } | undefined {
	let best: { name: string; distance: number } | undefined
	for (const [name, preset] of Object.entries(presets)) {
		let sum = 0
		for (const part of LOOK_FIELDS) sum += apart(look?.[part], preset[part])
		const distance = sum / LOOK_FIELDS.length
		if (!best || distance < best.distance) best = { name, distance }
	}
	return best
}
