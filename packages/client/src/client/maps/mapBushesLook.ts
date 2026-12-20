/*
 * The groups of a look of grass as data, checked (`readMapBushes`): its shape, sizes, turning, colours, where it grows,
 * its seed and patches, its light and its levels by distance, how it looks ruined and burning, how it is walked through, what it
 * draws and whether its models cast shadows (`FoliageParts`, `walked`). Each throws with a readable message on a field that is not of its group or not of its
 * kind; what is left out stays left out.
 */
import type { FoliageParts } from '#client/client/foliageLook'

/**
 * The groups this reads, by name: those of `FoliageParts` that the grass draws from (`FoliageLayer`), how it looks
 * ruined (`ruined`) and burning (`fire`), how it is walked through (`walked`), and what a style draws (`draw`: grass or the game's models, `BushModels`) and whether its models
 * cast shadows (`shadow`)
 */
export const LOOK_GROUP_KEYS = [
	'shape',
	'sizes',
	'rotation',
	'colors',
	'placing',
	'seed',
	'noise',
	'light',
	'levels',
	'ruined',
	'fire',
	'walked',
	'draw',
	'shadow',
	'scatter'
] as const

type Reader = (value: unknown, what: string) => unknown

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

const number =
	(min = -Infinity, max = Infinity): Reader =>
	(value, what) => {
		if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
			throw new Error(`${what} is a number${min > -Infinity ? ` from ${min}` : ''}${max < Infinity ? ` to ${max}` : ''}`)
		return value
	}
const whole =
	(min: number, max: number): Reader =>
	(value, what) => {
		const n = number(min, max)(value, what) as number
		if (!Number.isInteger(n)) throw new Error(`${what} is a whole number from ${min} to ${max}`)
		return n
	}
const share = number(0, 1)
const boolean: Reader = (value, what) => {
	if (typeof value !== 'boolean') throw new Error(`${what} is true or false`)
	return value
}
const oneOf =
	(...words: readonly (string | number)[]): Reader =>
	(value, what) => {
		if (!words.includes(value as string)) throw new Error(`${what} is ${words.join(', ')}`)
		return value
	}
const rgb: Reader = (value, what) => {
	if (!Array.isArray(value) || value.length !== 3) throw new Error(`${what} is a colour, [r, g, b] from 0 to 1`)
	return value.map((each, i) => share(each, `${what}[${i}]`))
}
/** A colour that may say how much of it is seen (`FoliageColor`): [r, g, b], or [r, g, b, a], each from 0 to 1 */
const rgba: Reader = (value, what) => {
	if (!Array.isArray(value) || (value.length !== 3 && value.length !== 4))
		throw new Error(`${what} is a colour, [r, g, b] or [r, g, b, a] (how much of it is seen) from 0 to 1`)
	return value.map((each, i) => share(each, `${what}[${i}]`))
}
/** Two numbers, the least and the greatest: given either way round, kept in order */
const pair =
	(min = -Infinity, max = Infinity): Reader =>
	(value, what) => {
		if (!Array.isArray(value) || value.length !== 2) throw new Error(`${what} is [least, greatest]`)
		const [a, b] = value.map((each, i) => number(min, max)(each, `${what}[${i}]`) as number)
		return [Math.min(a, b), Math.max(a, b)]
	}
/** One number, or two: the least and the greatest (`FoliageRange`) */
const range =
	(min = -Infinity, max = Infinity): Reader =>
	(value, what) =>
		typeof value === 'number' ? number(min, max)(value, what) : pair(min, max)(value, `${what} (a number, or [least, greatest])`)
/** A path under the game's assets, of a kind its ending says */
const path =
	(ending: RegExp, example: string): Reader =>
	(value, what) => {
		if (typeof value !== 'string' || !value || value.includes('..') || value.startsWith('/') || !ending.test(value))
			throw new Error(`${what} is a file of the game's: "${example}"`)
		return value
	}
/** A name of the game's (a paint of the ground), or `false` for none */
const nameOrNone: Reader = (value, what) => {
	if (value !== false && (typeof value !== 'string' || !value)) throw new Error(`${what} is a name, or false for none`)
	return value
}
const names: Reader = (value, what) => {
	if (!Array.isArray(value) || value.some((each) => typeof each !== 'string' || !each)) throw new Error(`${what} is a list of tiles' ids`)
	return [...value]
}

/** A group of fields, each read by its reader: a field not of the group refused */
const group =
	(fields: Record<string, Reader>, required: readonly string[] = []): Reader =>
	(value, what) => {
		if (!isObject(value)) throw new Error(`${what} is { ${Object.keys(fields).join(', ')} }`)
		const out: Record<string, unknown> = {}
		for (const key of Object.keys(value)) {
			const read = fields[key]
			if (!read) throw new Error(`${what}.${key}: not a field of it (${Object.keys(fields).join(', ')})`)
			if (value[key] !== undefined) out[key] = read(value[key], `${what}.${key}`)
		}
		for (const key of required) if (out[key] === undefined) throw new Error(`${what}.${key} is wanted`)
		return out
	}

const noise = group({ scale: number(0.1), amount: share }, ['amount'])
const edge = group({ cells: number(0), to: share }, ['cells', 'to'])

/** How it burns (`FoliageFireLook`): effects and sounds by name or `false`, the light `true`, `false` or how, the colour, how bright and smoky, the ash */
const FIRE = group({
	flames: nameOrNone,
	smoke: nameOrNone,
	embers: nameOrNone,
	light: (value, what) =>
		typeof value === 'boolean' ? value : group({ color: rgb, range: number(0, 100), intensity: number(0, 20) })(value, `${what} (or true, false)`),
	color: rgb,
	bright: number(0, 4),
	smoky: number(0, 4),
	scorch: (value, what) => (value === false ? false : share(value, `${what} (or false)`)),
	sound: nameOrNone,
	catches: nameOrNone
})

const READERS: Record<(typeof LOOK_GROUP_KEYS)[number], Reader> = {
	shape: group({
		kind: oneOf('tuft', 'blade', 'cross', 'mesh'),
		blades: whole(1, 16),
		width: number(0.001),
		taper: share,
		curve: number(-2, 2),
		droop: share,
		spread: number(0),
		segments: (value, what) =>
			typeof value === 'number'
				? whole(1, 4)(value, what)
				: Array.isArray(value) && value.length === 3
					? value.map((each, i) => whole(1, 4)(each, `${what}[${i}]`))
					: (() => {
							throw new Error(`${what} is a whole number from 1 to 4, or three: near, further, far`)
						})(),
		cards: oneOf(2, 3),
		texture: path(/\.(png|jpe?g|webp|ktx2)$/i, 'textures/fern.png'),
		alphaCutoff: share,
		src: path(/\.(glb|gltf)$/i, 'forest/fern.glb')
	}),
	sizes: group({ each: pair(0.01), width: pair(0.01), noise, edge }),
	rotation: group({
		yaw: range(),
		faceWind: share,
		lean: range(0, 89),
		leanTo: (value, what) =>
			typeof value === 'number' ? number()(value, what) : oneOf('random', 'wind')(value, `${what} (or degrees around from north)`),
		upright: boolean
	}),
	colors: group({
		foot: rgba,
		tip: rgba,
		stops: (value, what) => {
			if (!Array.isArray(value)) throw new Error(`${what} is a list of { at, color }`)
			return value.map((each, i) => group({ at: share, color: rgba }, ['at', 'color'])(each, `${what}[${i}]`))
		},
		vary: share,
		hue: share,
		saturation: share,
		patches: group({ scale: number(0.1), amount: share, to: rgba }, ['amount', 'to']),
		ground: share,
		dry: group({ to: rgba, amount: share }, ['to', 'amount']),
		tint: rgba
	}),
	placing: group({
		clump: noise,
		edge,
		jitter: share,
		slope: pair(0, 90),
		tiles: names,
		notTiles: names,
		keepOff: group({ water: boolean, cliffs: boolean, buildings: boolean, doodads: boolean, roads: boolean })
	}),
	seed: whole(-2147483648, 2147483647),
	noise: number(0.1),
	light: group({ shadows: boolean, normals: oneOf('up', 'true'), translucency: share, specular: share, footFade: share }),
	levels: group({ mid: number(0), far: number(0), cull: number(0), midKeeps: share, farKeeps: share, fade: number(0) }),
	// how it looks cut, crushed and burnt (`FoliageRuined`), the ground's paint under it by name
	ruined: group({ stubble: share, crushed: rgba, burnt: rgba, paint: group({ cut: nameOrNone, burnt: nameOrNone }) }),
	// how it burns on the screen (`FoliageFireLook`), or `false` for no flames, smoke, light or sound
	fire: (value, what) => (value === false ? false : FIRE(value, `${what} (or false)`)),
	// how it is walked through (`FoliageWalked`, `MapBushWalked`): `who` one of its words, `radius` cells or by each one's size; `false` for not at all
	walked: (value, what) =>
		value === false
			? false
			: group({
					bend: number(0),
					radius: (each, at) => (each === 'size' ? each : number(0)(each, `${at} (or 'size')`)),
					wobble: number(0),
					settle: number(0),
					entry: number(0),
					who: oneOf('all', 'friends', 'none'),
					flatten: share,
					recover: number(0),
					trail: boolean
				})(value, what),
	draw: oneOf('grass', 'models'),
	shadow: (value, what) => (value === 'near' ? value : boolean(value, `${what} (or 'near')`)),
	scatter: (value, what) => {
		if (!Array.isArray(value)) throw new Error(`${what} is a list of { shape, src, density, height, colors, sizes }`)
		return value.map((each, i) => scatterKind(each, `${what}[${i}]`))
	}
}

/** Flowers mixed into the grass (`FoliageScatter`): a list of kinds, each how many to a cell and its shape or model */
const scatterKind = group(
	{
		shape: READERS.shape,
		src: path(/\.(glb|gltf)$/i, 'forest/flower.glb'),
		density: number(0),
		height: number(0),
		colors: (value, what) => {
			if (!Array.isArray(value)) throw new Error(`${what} is a list of colours`)
			return value.map((each, i) => rgba(each, `${what}[${i}]`))
		},
		sizes: pair(0.01)
	},
	['density']
)

/**
 * The groups of a look of grass as data (`LOOK_GROUP_KEYS`), checked, into `look`: throws on a field that is not of
 * its group or not of its kind, naming it (`what`, then the group and the field)
 *
 * @internal
 */
export function readLookGroups(data: Record<string, unknown>, look: FoliageParts, what: string): void {
	const out = look as Record<string, unknown>
	for (const key of LOOK_GROUP_KEYS) if (data[key] !== undefined) out[key] = READERS[key](data[key], `${what}.${key}`)
}
