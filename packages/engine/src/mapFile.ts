import { type GameMap, type MapFile, serializeMap } from './map'
import { BY_ID, fieldsOf } from './map/schema'

/** The order the parts of a map come in in its file. What is not listed comes after, by name */
const PARTS: (keyof MapFile)[] = [
	'format',
	'name',
	'description',
	'author',
	'meantFor',
	'loading',
	'explored',
	'silence',
	'game',
	'width',
	'depth',
	'cliffHeight',
	'data',
	'editor',
	'players',
	'regions',
	'points',
	'paths',
	'doodads',
	'cameras',
	'randomGroups',
	'itemTables',
	'definitions',
	'forces',
	'races',
	'environment',
	'day',
	'camps',
	'objects',
	'tileset',
	'preview'
]
/** The layers come last: lines nobody reads, a row of the ground to each (the map's table says which: `MAP_FIELDS`) */
const LAYERS: (keyof MapFile)[] = [...fieldsOf('layer', 'layers').map((field) => field.key as keyof MapFile)]
/** Lists with one entry to a line, in the order of their ids */
const LISTS = new Set<string>(BY_ID)
/** The order of what an entry holds. What is not listed comes after, by name */
const FIELDS = [
	'id',
	'name',
	'type',
	'owner',
	'team',
	'color',
	'race',
	'start',
	'x',
	'z',
	'facing',
	'scale',
	'look',
	'units',
	'shape',
	'points',
	'width',
	'paint',
	'keepClear',
	'profile',
	'health',
	'mana',
	'level',
	'abilities',
	'items',
	'amount',
	'underConstruction',
	'lifetime',
	'orders',
	'data'
]

/** The keys of something in a set order: those listed first, in that order, then the rest by name */
function inOrder(value: object, first: readonly string[]): string[] {
	const keys = Object.keys(value)
	const listed = first.filter((key) => keys.includes(key))
	return [...listed, ...keys.filter((key) => !first.includes(key)).sort()]
}

const entryText = (entry: Record<string, unknown>): string =>
	`{ ${inOrder(entry, FIELDS)
		.filter((key) => entry[key] !== undefined)
		.map((key) => `${JSON.stringify(key)}: ${JSON.stringify(entry[key])}`)
		.join(', ')} }`

/**
 * A map as the text of its file, written to be read by a person comparing two versions of it: every part on a line
 * of its own in a set order, one object to a line in the order of their ids with what each holds in a set order
 * too, and the layers last. Moving one object changes one line, whatever was done before
 *
 * @beta
 */
export function mapText(map: GameMap): string {
	const file = serializeMap(map) as unknown as Record<string, unknown>
	const lines = inOrder(file, [...PARTS, ...LAYERS])
		// the rest, which this version does not know, goes between what it knows and the layers
		.sort((a, b) => Number(LAYERS.includes(a as keyof MapFile)) - Number(LAYERS.includes(b as keyof MapFile)))
		.map((key) => {
			const value = file[key]
			// the game's layers of cells: a row to a line, as the layers of the ground
			if (key === 'cells' && value && typeof value === 'object')
				return `\t"cells": {\n${Object.entries(value as Record<string, string[]>)
					.map(([id, rows]) => `\t\t${JSON.stringify(id)}: [\n${rows.map((row) => `\t\t\t${JSON.stringify(row)}`).join(',\n')}\n\t\t]`)
					.join(',\n')}\n\t}`
			// a layer of the ground: a row to a line, so that a change to one row changes one line, which git merges
			if (LAYERS.includes(key as keyof MapFile) && Array.isArray(value))
				return `\t${JSON.stringify(key)}: [\n${value.map((row) => `\t\t${JSON.stringify(row)}`).join(',\n')}\n\t]`
			if (!LISTS.has(key) || !Array.isArray(value)) return `\t${JSON.stringify(key)}: ${JSON.stringify(value)}`
			if (!value.length) return `\t${JSON.stringify(key)}: []`
			const entries = [...(value as { id: number }[])].sort((a, b) => a.id - b.id)
			return `\t${JSON.stringify(key)}: [\n${entries.map((entry) => `\t\t${entryText(entry as unknown as Record<string, unknown>)}`).join(',\n')}\n\t]`
		})
	return `{\n${lines.join(',\n')}\n}\n`
}

/**
 * What a map file is called, without what comes after the first dot: the name of the map in small letters, with a
 * dash for whatever is not a letter or a number. `The Pass!` is `the-pass`
 *
 * @beta
 */
export function mapFileStem(name: string): string {
	return (
		name
			.trim()
			.toLowerCase()
			.replace(/[^a-z0-9]+/g, '-')
			.replace(/^-|-$/g, '') || 'map'
	)
}

/** A stem as the start of the name of a type: `the-pass` is `ThePass` */
const typeName = (stem: string) => {
	const name = stem.replace(/(^|-)([a-z0-9])/g, (_, __, letter: string) => letter.toUpperCase())
	// a type does not start with a number
	return /^[0-9]/.test(name) ? `Map${name}` : name
}

/** A name as TypeScript writes text, in single quotes as the rest of the code has it. Whatever is in it stays inside */
const quoted = (name: string) => `'${JSON.stringify(name).slice(1, -1).replace(/\\"/g, '"').replace(/'/g, "\\'")}'`

/** The names as a type: one to a line, so that naming one more thing changes one line */
const union = (names: string[]) =>
	names.length
		? [...names]
				.sort()
				.map((name) => `\n\t| ${quoted(name)}`)
				.join('')
		: ' never'

/**
 * The names of what is on a map as TypeScript, for a game's code to use: `world.named<RoadNames>('gaet')` does not
 * compile. The editor writes it next to the map (`road.names.ts` for `road.vgmap.json`), anew with every save
 *
 * @beta
 */
export function mapNamesSource(stem: string, map: GameMap): string {
	const type = typeName(stem)
	const objects = map.objects.flatMap((object) => (object.name ? [object.name] : []))
	const camps = map.camps.flatMap((camp) => (camp.name ? [camp.name] : []))
	const regions = map.regions.map((region) => region.name)
	const points = map.points.map((point) => point.name)
	const paths = map.paths.map((path) => path.name)
	// what the client draws (its lights and effects) by name, as plain data: the engine knows nothing more of them
	const lights = namesIn(map.environment, 'lights')
	const effects = namesIn(map.environment, 'fx')
	return [
		`// Written by the map editor with ${stem}.vgmap.json, anew with every save: not to be changed by hand`,
		'',
		`/** What is named on the map, for \`world.named<${type}Names>(...)\` */`,
		`export type ${type}Names =${union(objects)}`,
		'',
		`/** The camps that are named on the map, for \`campNamed(world, ...)\` */`,
		`export type ${type}Camps =${union(camps)}`,
		'',
		`/** The regions of the map, for \`world.areas\` and \`enteredArea\` */`,
		`export type ${type}Regions =${union(regions)}`,
		'',
		`/** The points of the map, for \`world.map.point(...)\` */`,
		`export type ${type}Points =${union(points)}`,
		'',
		`/** The paths of the map, for \`world.map.path(...)\` */`,
		`export type ${type}Paths =${union(paths)}`,
		'',
		`/** The lights of the map that are named, for \`client.lights.named(...)\` */`,
		`export type ${type}Lights =${union(lights)}`,
		'',
		`/** The effects of the map that are named, for \`client.mapFx.named(...)\` */`,
		`export type ${type}Fx =${union(effects)}`,
		'',
		`/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */`,
		`export const ${type}Ids = ${idsOf(map)} as const`,
		''
	].join('\n')
}

/** The names of the things of a list of a map's environment that have one (`lights`, `fx`), as plain data */
function namesIn(environment: object | undefined, list: string): string[] {
	const things = (environment as Record<string, unknown> | undefined)?.[list]
	if (!Array.isArray(things)) return []
	return things.flatMap((thing) =>
		typeof (thing as { name?: unknown })?.name === 'string' && (thing as { name: string }).name ? [(thing as { name: string }).name] : []
	)
}

/** The ids of a map's regions, points and paths by name, as the text of an object */
function idsOf(map: GameMap): string {
	const part = (things: readonly { id: number; name: string }[]) =>
		`{ ${things.map((thing) => `${JSON.stringify(thing.name)}: ${thing.id}`).join(', ')} }`
	return `{ regions: ${part(map.regions)}, points: ${part(map.points)}, paths: ${part(map.paths)} }`
}
