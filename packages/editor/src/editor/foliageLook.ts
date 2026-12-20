import type { MapEnvironment } from '@v12-engine/engine'
import type { FoliageLookParts, MapBushes, MapBushStyle, PresetFoliageName } from '@v12-engine/client'
import { foliageLookParts, PRESET_FOLIAGE_NAMES, presetFoliage, readMapBushes } from '@v12-engine/client/common'
import type { MapEditor } from './MapEditor'

/*
 * A look of grass and bushes as the Terrain panel's Grass and bushes fold sets it, field by field: read by its groups
 * (`foliageLookParts`, whatever the entry says the old way), a field set or taken out, and written back by its groups
 * (`lookEntryOf`) as far as the maps' reader takes them (`readMapBushes`). The ready-made looks to start from
 * (`FOLIAGE_PRESETS`), a look made up at random within what reads well (`randomLook`), and a map's looks of bushes set as
 * one step of its history, steps of one slider made one (`setMapBushes`).
 */

/**
 * Where a field of a look is: a field of its own (`height`, `density`, `seed`), or a group's field (`['wind', 'sway']`).
 * A group's field that is itself a few fields (`['sizes', 'noise']`) is set whole
 *
 * @beta
 */
export type LookPath = readonly [string] | readonly [string, string]

/** Whether the maps' reader takes a field of a look today, by trying it */
function readerTakes(field: string, sample: unknown): boolean {
	try {
		readMapBushes({ [field]: sample }, 'look')
		return true
	} catch {
		return false
	}
}

/**
 * The parts of a look the maps' reader (`readMapBushes`) takes today among those still being built: what the editor
 * writes and offers of them. A part it refuses is not written into an entry (a map or `cellLayers.json` with it would not
 * load), and its rows are not shown: `walked` is written as the old `shake` (its bend, reach, settling, stepping in and
 * who) until the reader takes it
 *
 * @beta
 */
export const LOOK_TAKES = {
	/** How it is walked through (`FoliageWalked`): as `shake` where not */
	walked: readerTakes('walked', {}),
	/** How it looks ruined (`FoliageRuined`) */
	ruined: readerTakes('ruined', {}),
	/** How it burns (`FoliageFireLook`) */
	fire: readerTakes('fire', {}),
	/** Whether models cast shadows (`shadow`) */
	shadow: readerTakes('shadow', true),
	/** What is drawn, said by its word (`draw`): models where `models` names any where not */
	draw: readerTakes('draw', 'grass')
} as const

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)

/** A copy of a value of a look as data: what is left out (`undefined`) and code (`who` as a function) gone */
function plain(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(plain)
	if (!isObject(value)) return value
	const out: Record<string, unknown> = {}
	for (const [key, each] of Object.entries(value)) if (each !== undefined && typeof each !== 'function') out[key] = plain(each)
	return out
}

/** A look's own fields by its groups as an entry: what the reader takes, `walked` as `shake` where it takes no `walked` */
function ownEntry(look: Omit<FoliageLookParts, 'styles'>): MapBushStyle {
	const out = plain(look) as Record<string, unknown>
	for (const part of ['ruined', 'fire', 'shadow', 'draw'] as const) if (!LOOK_TAKES[part]) delete out[part]
	if (!LOOK_TAKES.walked && out.walked !== undefined) {
		const walked = out.walked as false | Record<string, unknown>
		delete out.walked
		if (walked === false) out.shake = false
		else {
			const { bend, radius, settle, entry, who } = walked
			out.shake = plain({ strength: bend, radius, settle, entry, who: typeof who === 'string' ? who : undefined })
		}
	}
	return out as MapBushStyle
}

/**
 * A look by its groups (`FoliageLookParts`) as a map's or `cellLayers.json`'s entry says it: by its groups too
 * (`colors.foot`, `wind.sway`, never `color` or `sway`), each style's the same, as far as the maps' reader takes them
 * (`LOOK_TAKES`): `walked` as `shake` where it takes no `walked`, the parts it refuses left out, `who` given as code
 * left out
 *
 * @beta
 */
export function lookEntryOf(look: FoliageLookParts): MapBushes {
	const { styles, ...own } = look
	const out: MapBushes = ownEntry(own)
	if (styles) {
		out.styles = {}
		for (const [value, style] of Object.entries(styles)) out.styles[Number(value)] = style === false ? false : ownEntry(style)
	}
	return out
}

/**
 * An entry said again by its groups (`lookEntryOf` of `foliageLookParts`): one that says a field the old way (`color`,
 * `tip`, `size`, `sway`, `shake`, `tilt`, `far`) with each moved to its group, nothing lost; `false` and none as they are
 *
 * @beta
 */
export function regrouped<T extends MapBushes | false | undefined>(entry: T): T {
	return (entry ? lookEntryOf(foliageLookParts(entry)) : entry) as T
}

/**
 * What a look says at a field (`LookPath`): none where it does not say, or where its group is turned off (`false`)
 *
 * @beta
 */
export function lookAt(look: object | false | undefined, path: LookPath): unknown {
	if (!look) return undefined
	const top = (look as Record<string, unknown>)[path[0]]
	if (path.length === 1) return top
	return isObject(top) ? top[path[1]] : undefined
}

/**
 * An entry of a look with one field set, or taken out (`undefined`): read by its groups first (an old flat field moved
 * to its group, nothing lost) and written by its groups (`lookEntryOf`). A group whose last field is taken out goes
 * with it; a field set in a group turned off (`false`) turns it on with that field alone. `styles` kept as they are
 *
 * @beta
 */
export function withLookField(entry: MapBushes | false | undefined, path: LookPath, value: unknown): MapBushes {
	const look: Record<string, unknown> = entry ? { ...foliageLookParts(entry) } : {}
	const [key, field] = path
	if (field === undefined) {
		if (value === undefined) delete look[key]
		else look[key] = value
	} else {
		const group = isObject(look[key]) ? { ...(look[key] as Record<string, unknown>) } : {}
		if (value !== undefined) {
			group[field] = value
			look[key] = group
		} else if (Object.keys(group).length) {
			delete group[field]
			if (Object.keys(group).length) look[key] = group
			else delete look[key]
		}
	}
	return lookEntryOf(look as FoliageLookParts)
}

/**
 * An entry with its look put in the place of what it says (a preset picked, a look pasted): its styles and its models
 * kept, every other field the look's, by its groups
 *
 * @beta
 */
export function withLook(entry: MapBushes | false | undefined, look: MapBushStyle): MapBushes {
	const own = entry || {}
	const out: MapBushes = lookEntryOf(foliageLookParts({ ...structuredClone(look) }))
	delete (out as MapBushes).styles
	if (own.models !== undefined && out.models === undefined) out.models = own.models.map((model) => ({ ...model }))
	if (own.styles) out.styles = regrouped({ styles: own.styles }).styles
	// where it grows from the ground's paint is the layer's, not a look's
	delete out.on
	if (own.on) out.on = structuredClone(own.on)
	return out
}

/**
 * An entry with a look laid over it, field by field, a group field by field (Randomize): what the look leaves out stays
 * as it was, by its groups
 *
 * @beta
 */
export function withLookOver(entry: MapBushes | false | undefined, look: MapBushStyle): MapBushes {
	let out: MapBushes = regrouped(entry || undefined) ?? {}
	for (const [key, value] of Object.entries(foliageLookParts(look))) {
		if (isObject(value)) for (const [field, each] of Object.entries(value)) out = withLookField(out, [key, field], each)
		else out = withLookField(out, [key], value)
	}
	return out
}

/**
 * A look's own fields as one is copied to be pasted elsewhere (a style, a layer, another map): by its groups, as an
 * entry says them, its styles and its models left behind
 *
 * @beta
 */
export function lookToCopy(look: Omit<FoliageLookParts, 'styles'>): MapBushStyle {
	const { models: _, on: __, ...rest } = ownEntry(look) as MapBushes
	return rest
}

/**
 * The ready-made looks of grass a layer or a style starts from, by name (the Grass and bushes fold's Presets): the
 * client's own grass as it is drawn when nothing is said (`Default`), then the client's ready-made looks
 * (`presetFoliage`: a meadow, tall grass, dry grass, reeds, wheat, snow grass, a thicket, a hedge) by the names it gives
 * them (`PRESET_FOLIAGE_NAMES`): one list, the code's and the editor's. Each a look as data, by its groups
 *
 * @beta
 */
export const FOLIAGE_PRESETS: Readonly<Record<string, MapBushStyle>> = {
	Default: {
		height: 0.6,
		density: 3,
		shape: { kind: 'tuft', blades: 5, width: 0.09, curve: 0.3 },
		sizes: { each: [0.8, 1.25] },
		rotation: { yaw: [0, 360] },
		colors: { foot: [0.2, 0.42, 0.12], tip: [0.55, 0.72, 0.28], vary: 0.12 },
		wind: { sway: 1, stiffness: 0.4, waves: 1, flutter: 0.3 }
	},
	...Object.fromEntries((Object.keys(presetFoliage) as PresetFoliageName[]).map((name) => [PRESET_FOLIAGE_NAMES[name], presetFoliage[name]]))
}

/**
 * The game's file of looks of grass to start from, by name (`FoliagePresets`): written by Save as preset
 *
 * @beta
 */
export const FOLIAGE_PRESETS_FILE = 'foliagePresets.json'

/**
 * The game's looks of grass to start from, by name, as its `foliagePresets.json` keeps them
 *
 * @beta
 */
export type FoliagePresets = Record<string, MapBushStyle>

/**
 * The game's `foliagePresets.json`, checked: each a look of grass as data (`readMapBushes`). Throws on what is wrong
 *
 * @beta
 */
export function readFoliagePresets(data: unknown): FoliagePresets {
	if (typeof data !== 'object' || data === null || Array.isArray(data)) throw new Error(`${FOLIAGE_PRESETS_FILE} is looks of grass by name`)
	const out: FoliagePresets = {}
	for (const [name, look] of Object.entries(data)) {
		const read = readMapBushes(look, name)
		if (read === false) throw new Error(`${name} is a look of grass`)
		const { styles: _, ...own } = read
		out[name] = own
	}
	return out
}

/**
 * A whole number for a seed, at random: what the dice by the Seed gives
 *
 * @beta
 */
export const randomLookSeed = (random: () => number = Math.random): number => Math.floor(random() * 2_000_000_000) - 1_000_000_000

/**
 * A look of grass made up at random within what reads well (the fold's Randomize): its height, how thick, its blades,
 * how much each differs, its colours (a green, a dry green or a straw, light at the tips), its patches and how it
 * moves in the wind, and a new seed. What it leaves out stays as it was
 *
 * @beta
 */
export function randomLook(random: () => number = Math.random): MapBushStyle {
	const between = (least: number, most: number, places = 2) => {
		const scale = 10 ** places
		return Math.round((least + random() * (most - least)) * scale) / scale
	}
	const unit = (value: number) => Math.round(Math.min(1, Math.max(0, value)) * 1000) / 1000
	// a green to a straw, the tips lighter
	const dry = random()
	const foot: [number, number, number] = [
		unit(0.15 + dry * 0.3 + between(-0.03, 0.03)),
		unit(0.38 - dry * 0.04 + between(-0.04, 0.04)),
		unit(0.1 + dry * 0.08)
	]
	const lighter = between(1.4, 1.9)
	const tip: [number, number, number] = [unit(foot[0] * lighter + 0.05), unit(foot[1] * lighter), unit(foot[2] * lighter + 0.05)]
	const small = between(0.6, 0.9)
	return {
		height: between(0.6, 2.2),
		density: between(2, 6, 0),
		shape: { kind: random() < 0.5 ? 'tuft' : 'blade', blades: between(3, 8, 0), width: between(0.05, 0.12), curve: between(0.1, 0.5) },
		sizes: { each: [small, between(small + 0.2, small + 0.7)] },
		colors: { foot, tip, vary: between(0.05, 0.2) },
		placing: { clump: { amount: between(0, 0.5) } },
		wind: { sway: between(0.6, 1.4), stiffness: between(0.2, 0.7) },
		seed: randomLookSeed(random)
	}
}

/**
 * Sets a map's looks of bushes (`MapEnvironment.bushes`), as one step of its history: one after another with the same
 * `merge` key (a slider dragged, a key held on it) are one step, the first's before and the last's after
 *
 * @beta
 */
export function setMapBushes(doc: MapEditor, bushes: MapEnvironment['bushes'], name: string, merge?: string): void {
	if (merge === undefined) return doc.look.setEnvironment({ bushes }, name)
	const before = structuredClone(doc.map.environment?.bushes)
	const after = structuredClone(bushes)
	const put = (value: MapEnvironment['bushes']) => {
		const environment: MapEnvironment = { ...doc.map.environment }
		if (value) environment.bushes = structuredClone(value)
		else delete environment.bushes
		if (Object.keys(environment).length) doc.map.environment = environment
		else delete doc.map.environment
	}
	doc.step({ name, do: () => put(after), undo: () => put(before), merge })
}
