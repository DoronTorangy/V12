import type { FoliageOnTiles, FoliageParts, FoliageWalked } from '#client/client/foliageLook'
import { LOOK_GROUP_KEYS, readLookGroups } from './mapBushesLook'
/*
 * How the bushes of a game's layers of cells look, as data: what a map says of them (`MapEnvironment.bushes`), and
 * what a game's `cellLayers.json` says (the client's `readCellLayersFile`). A look alone: the rules see a layer by its
 * cells, never by how it is drawn. The client lays the game's file over its code, and the map's over both
 * (`layMapBushes`): the map's wins.
 */

/**
 * A model drawn as a bush (`MapBushes.models`): a GLB of the game's, or one the map brings
 *
 * @beta
 */
export interface MapBushModel {
	/** The model's path, as `ModelDef.src` gives it: `forest/bush_common.glb`, or a file the map brings */
	src: string
	/** How much bigger or smaller than it was made: 1 when left out */
	scale?: number
	/** How often it is picked among the others: 1 when left out */
	weight?: number
}

/**
 * How bushes are shaken by who goes into them (`MapBushes.shake`)
 *
 * @beta
 */
export interface MapBushShake {
	/** How far they bend, 1 as made, 0 for not at all: 1 when left out */
	strength?: number
	/** How far around one in them they are bent, in cells: 1.6 when left out */
	radius?: number
	/** About how many seconds the wobble takes to settle once nobody moves them: 1.2 when left out */
	settle?: number
	/** How much harder they shake as one steps in than as one moves about in them: 2 when left out */
	entry?: number
	/** Who shakes them, of the units the player sees: `all` (when left out), `friends` (own and allies'), `none` */
	who?: 'all' | 'friends' | 'none'
}

/**
 * How grass and bushes move as they are walked through (`MapBushes.walked`), as data: the client's `FoliageWalked`,
 * `who` one of its words
 *
 * @beta
 */
export type MapBushWalked = Omit<FoliageWalked, 'who'> & {
	/** Who moves them, of the units the player sees: `all` (when left out), `friends` (own and allies'), `none` */
	who?: 'all' | 'friends' | 'none'
}

/**
 * How one style of a layer's bushes looks, as data (`MapBushes.styles`): any of a look's fields, over the layer's
 *
 * @beta
 */
export type MapBushStyle = Omit<MapBushes, 'styles' | 'on'>

/**
 * How the bushes over one of the game's layers of cells look, as data: each field over what the game says (its view's
 * `foliage` look, with its `cellLayers.json` over it); what is left out is the game's. The client's `FoliageLook`
 * with nothing in it that is code: its groups (`FoliageParts`: `shape`, `colors`, `wind` and the rest) as the look
 * has them, and each style's look over the layer's (`styles`)
 *
 * @beta
 */
export interface MapBushes extends FoliageParts {
	/** Models drawn in place of the tall grass, one picked for each by `weight`: tall grass when empty */
	models?: MapBushModel[]
	/** The colour at the foot of the blades, 0 to 1 each: of the grass, not of models. A fourth, how much of it is seen (`FoliageColor`) */
	color?: [number, number, number] | [number, number, number, number]
	/** The colour at the tips of the blades, 0 to 1 each. A fourth, how much of them is seen */
	tip?: [number, number, number] | [number, number, number, number]
	/** How tall it stands, in cells: a model is sized to it where it is given */
	height?: number
	/** Tufts to a cell, or models to a cell (a part of one is a chance of one) */
	density?: number
	/** How much each differs in size, the smallest and the biggest of 1 */
	size?: [number, number]
	/** How far a model leans each its own way, at most, in degrees */
	tilt?: number
	/** How much it sways in the wind, 0 for none */
	sway?: number
	/** How it is shaken by who goes into it; `false` for not at all */
	shake?: MapBushShake | false
	/** Whether it is see-through around the player's own units in it */
	seeThrough?: boolean
	/** The sound of moving through it, by name; `false` for none */
	sound?: string | false
	/** How loud it is, 1 the loudest */
	volume?: number
	/** An effect played where one steps into it, by name (the view's `fx`); `false` for none */
	leaves?: string | false
	/** Thinned out with the distance: fewer past `from` cells from the camera, down to the part `keep` at `to` */
	far?: { from: number; to: number; keep?: number }
	/** How it moves as it is walked through, and whether the grass stays down (`MapBushWalked`); `false` for not at all */
	walked?: MapBushWalked | false
	/**
	 * The look of each style of the layer, by the value of its cells (1 to 255): over the layer's own, field by field, or
	 * `false` for a style nothing is drawn of. What the editor writes of a patch given its own settings
	 */
	styles?: Record<number, MapBushStyle | false>
	/** Grass grown from the ground's paint, on every cell of these tiles nothing of the layer is painted on (`FoliageOnTiles`): the layer's alone, never a style's */
	on?: FoliageOnTiles
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

function number(value: unknown, what: string, min = -Infinity, max = Infinity): number {
	if (typeof value !== 'number' || !Number.isFinite(value) || value < min || value > max)
		throw new Error(`${what} is a number${min > -Infinity ? ` from ${min}` : ''}${max < Infinity ? ` to ${max}` : ''}`)
	return value
}

/** A colour that may say how much of it is seen (a `FoliageColor`): [r, g, b], or [r, g, b, a] */
function rgba(value: unknown, what: string): [number, number, number] | [number, number, number, number] {
	if (!Array.isArray(value) || (value.length !== 3 && value.length !== 4))
		throw new Error(`${what} is a colour, [r, g, b] or [r, g, b, a] (how much of it is seen) from 0 to 1`)
	return value.map((each, i) => number(each, `${what}[${i}]`, 0, 1)) as [number, number, number]
}

function model(value: unknown, what: string): MapBushModel {
	if (!isObject(value)) throw new Error(`${what} is a model: { src, scale, weight }`)
	const { src } = value
	if (typeof src !== 'string' || !src || src.includes('..') || src.startsWith('/') || !/\.(glb|gltf)$/i.test(src))
		throw new Error(`${what}.src is a model of the game's, a GLB: "forest/bush.glb"`)
	const out: MapBushModel = { src }
	if (value.scale !== undefined) out.scale = number(value.scale, `${what}.scale`, 0.001)
	if (value.weight !== undefined) out.weight = number(value.weight, `${what}.weight`, 0)
	return out
}

/** The fields of a look's wind (`FoliageWind`) */
const WIND_KEYS = ['sway', 'stiffness', 'waves', 'flutter', 'lean', 'speed', 'sheen'] as const

/** The fields of a look of bushes that are read today: the wind's, and the groups the grass draws (`LOOK_GROUP_KEYS`, `walked` among them); the styles apart */
const KEYS = new Set([
	'models',
	'color',
	'tip',
	'height',
	'density',
	'size',
	'tilt',
	'sway',
	'wind',
	'shake',
	'seeThrough',
	'sound',
	'volume',
	'leaves',
	'far',
	// the groups the grass draws from (`readLookGroups`)
	...LOOK_GROUP_KEYS
])

/**
 * A layer's look of bushes as data, checked: a map's (`MapEnvironment.bushes`) or a game file's entry, or `false` for
 * no bushes drawn. Throws on what is wrong: a field that is not of a look, a colour out of range, a model that is no GLB,
 * a style that is no value of a layer (1 to 255); each style's look checked as the layer's is
 *
 * @beta
 */
export function readMapBushes(data: unknown, what: string): MapBushes | false {
	if (data === false) return false
	if (!isObject(data)) throw new Error(`${what} is a look of bushes, or false for none`)
	const { styles, on, ...fields } = data
	const look: MapBushes = readBushLook(fields, what)
	if (styles !== undefined) look.styles = readBushStyles(styles, `${what}.styles`)
	if (on !== undefined) look.on = readOnTiles(on, `${what}.on`)
	return look
}

/** Where grass grows from the ground's paint (`FoliageOnTiles`), checked */
function readOnTiles(data: unknown, what: string): FoliageOnTiles {
	if (!isObject(data)) throw new Error(`${what} is where it grows from the ground's paint: { tiles, style, density, height }`)
	for (const key of Object.keys(data))
		if (!['tiles', 'style', 'density', 'height'].includes(key)) throw new Error(`${what}.${key}: not a field of it (tiles, style, density, height)`)
	const { tiles } = data
	if (!Array.isArray(tiles) || tiles.some((each) => typeof each !== 'string' || !each)) throw new Error(`${what}.tiles is a list of tiles' ids`)
	const out: FoliageOnTiles = { tiles: [...(tiles as string[])] }
	if (data.style !== undefined) {
		const style = number(data.style, `${what}.style`, 1, 255)
		if (!Number.isInteger(style)) throw new Error(`${what}.style is a value of the layer, 1 to 255`)
		out.style = style
	}
	if (data.density !== undefined) out.density = number(data.density, `${what}.density`, 0)
	if (data.height !== undefined) out.height = number(data.height, `${what}.height`, 0)
	return out
}

/** A look's styles as data, by value, checked: each a look as the layer's is (`readBushLook`), or `false` for none drawn */
function readBushStyles(data: unknown, what: string): Record<number, MapBushStyle | false> {
	if (!isObject(data)) throw new Error(`${what} is the looks of styles by their value: { "2": { … } }`)
	const out: Record<number, MapBushStyle | false> = {}
	for (const [key, style] of Object.entries(data)) {
		const value = Number(key)
		if (!(Number.isInteger(value) && value >= 1 && value <= 255 && String(value) === key))
			throw new Error(`${what}.${key}: a style is a value from 1 to 255`)
		if (style === false) out[value] = false
		else if (!isObject(style)) throw new Error(`${what}.${key} is a look of bushes, or false for none drawn`)
		else out[value] = readBushLook(style, `${what}.${key}`)
	}
	return out
}

/** The fields of a look of bushes, checked: a layer's or a style's (where `styles` is not a field) */
function readBushLook(data: Record<string, unknown>, what: string): MapBushStyle {
	const look: MapBushes = {}
	for (const key of Object.keys(data))
		if (!KEYS.has(key)) throw new Error(`${what}.${key}: not a field of a look of bushes (${[...KEYS].join(', ')})`)
	if (data.models !== undefined) {
		if (!Array.isArray(data.models)) throw new Error(`${what}.models is a list of models`)
		look.models = data.models.map((each, i) => model(each, `${what}.models[${i}]`))
	}
	if (data.color !== undefined) look.color = rgba(data.color, `${what}.color`)
	if (data.tip !== undefined) look.tip = rgba(data.tip, `${what}.tip`)
	for (const key of ['height', 'density', 'tilt', 'sway', 'volume'] as const)
		if (data[key] !== undefined) look[key] = number(data[key], `${what}.${key}`, 0)
	if (data.size !== undefined) {
		if (!Array.isArray(data.size) || data.size.length !== 2) throw new Error(`${what}.size is [smallest, biggest]`)
		const [small, big] = data.size.map((each, i) => number(each, `${what}.size[${i}]`, 0.01))
		look.size = [Math.min(small, big), Math.max(small, big)]
	}
	if (data.seeThrough !== undefined) {
		if (typeof data.seeThrough !== 'boolean') throw new Error(`${what}.seeThrough is true or false`)
		look.seeThrough = data.seeThrough
	}
	for (const key of ['sound', 'leaves'] as const) {
		const value = data[key]
		if (value === undefined) continue
		if (value !== false && (typeof value !== 'string' || !value)) throw new Error(`${what}.${key} is a name, or false for none`)
		look[key] = value as string | false
	}
	if (data.shake !== undefined) {
		if (data.shake === false) look.shake = false
		else {
			if (!isObject(data.shake)) throw new Error(`${what}.shake is how it shakes, or false for not`)
			const shake: MapBushShake = {}
			for (const key of ['strength', 'radius', 'settle', 'entry'] as const)
				if (data.shake[key] !== undefined) shake[key] = number(data.shake[key], `${what}.shake.${key}`, 0)
			if (data.shake.who !== undefined) {
				if (data.shake.who !== 'all' && data.shake.who !== 'friends' && data.shake.who !== 'none')
					throw new Error(`${what}.shake.who is all, friends or none`)
				shake.who = data.shake.who
			}
			look.shake = shake
		}
	}
	if (data.far !== undefined) {
		if (!isObject(data.far)) throw new Error(`${what}.far is { from, to, keep }`)
		look.far = { from: number(data.far.from, `${what}.far.from`, 0), to: number(data.far.to, `${what}.far.to`, 0) }
		if (data.far.keep !== undefined) look.far.keep = number(data.far.keep, `${what}.far.keep`, 0, 1)
	}
	if (data.wind !== undefined) {
		if (!isObject(data.wind)) throw new Error(`${what}.wind is how it moves in the wind: { sway, stiffness, waves, flutter, lean, speed, sheen }`)
		const wind: NonNullable<MapBushes['wind']> = {}
		for (const key of Object.keys(data.wind))
			if (!WIND_KEYS.includes(key as (typeof WIND_KEYS)[number]))
				throw new Error(`${what}.wind.${key}: not a field of the wind (${WIND_KEYS.join(', ')})`)
		for (const key of WIND_KEYS)
			if (data.wind[key] !== undefined)
				wind[key] = number(data.wind[key], `${what}.wind.${key}`, 0, key === 'stiffness' || key === 'sheen' ? 1 : undefined)
		look.wind = wind
	}
	readLookGroups(data, look, what)
	return look
}
