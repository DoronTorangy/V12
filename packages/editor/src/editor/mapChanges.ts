/*
 * What changed between two versions of a map, in words, for a review (`v12 map diff --text`, the editor's Versions
 * panel): the size, the parts of the map that changed, each thing added, taken out, moved or resized, and how many
 * cells of each layer of the ground were repainted and where. The picture (`mapDiffPicture`) shows where; this says what.
 */
import { type GameMap, serializeMap } from '@v12-engine/engine'

type Plain = Record<string, unknown>

/** The layers of the ground, and what a cell of each is called in what is said */
const LAYERS = [
	{ key: 'ground', what: 'corners of the ground', perCorner: true },
	{ key: 'levels', what: 'cells of the levels' },
	{ key: 'ramps', what: 'cells of the ramps' },
	{ key: 'water', what: 'cells of the water' },
	{ key: 'tiles', what: 'cells of the paint' }
] as const

/** The lists of things with an id each: how one is called in what is said */
const LISTS: Record<string, string> = {
	players: 'player',
	objects: 'object',
	camps: 'camp',
	regions: 'region',
	points: 'point',
	paths: 'path',
	doodads: 'doodad',
	cameras: 'camera'
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)
const round = (n: number) => Math.round(n * 100) / 100
const at = (x: unknown, z: unknown) => `(${round(Number(x))}, ${round(Number(z))})`

/** What a thing is called: its kind and id, and its name or type where it has one */
function called(list: string, entry: Plain): string {
	const name = typeof entry.name === 'string' ? ` "${entry.name}"` : typeof entry.type === 'string' ? ` (${entry.type})` : ''
	return `${LISTS[list] ?? list.replace(/s$/, '')} ${entry.id}${name}`
}

/** Where a thing is, as words, if it is anywhere: a spot, or the middle of a region's shape */
function placeOf(entry: Plain): string | undefined {
	const shape = entry.shape as Plain | undefined
	const from = shape && typeof shape === 'object' ? shape : entry
	return typeof from.x === 'number' && typeof from.z === 'number' ? at(from.x, from.z) : undefined
}

/** How big a region's shape is, as words */
function sizeOf(entry: Plain): string | undefined {
	const shape = entry.shape as Plain | undefined
	if (!shape || typeof shape !== 'object') return undefined
	if (shape.kind === 'polygon') return `${Array.isArray(shape.points) ? shape.points.length : 0} corners`
	return shape.kind === 'circle' ? `radius ${round(Number(shape.radius))}` : `${round(Number(shape.width))} x ${round(Number(shape.depth))}`
}

/** The fields of a thing that differ, other than where it is and how big its shape is */
function otherFields(before: Plain, after: Plain): string[] {
	return [...new Set([...Object.keys(before), ...Object.keys(after)])].filter(
		(key) => key !== 'id' && key !== 'shape' && !(key === 'x' || key === 'z') && !same(before[key], after[key])
	)
}

/** The things of one list that were added, taken out, moved, resized or changed */
function listChanges(list: string, before: Plain[], after: Plain[]): string[] {
	const old = new Map(before.map((entry) => [entry.id as number, entry]))
	const now = new Map(after.map((entry) => [entry.id as number, entry]))
	const lines: string[] = []
	for (const [id, entry] of now) {
		const was = old.get(id)
		if (!was) {
			lines.push(`added ${called(list, entry)}${placeOf(entry) ? ` at ${placeOf(entry)}` : ''}`)
			continue
		}
		if (same(was, entry)) continue
		const [from, to] = [placeOf(was), placeOf(entry)]
		if (from !== to) lines.push(`moved ${called(list, entry)} from ${from} to ${to}`)
		const [wasSize, size] = [sizeOf(was), sizeOf(entry)]
		if (wasSize !== size) lines.push(`resized ${called(list, entry)} from ${wasSize} to ${size}`)
		else if (!same(was.shape, entry.shape) && from === to) lines.push(`reshaped ${called(list, entry)}`)
		const fields = otherFields(was, entry)
		if (fields.length) lines.push(`changed ${called(list, entry)}: ${fields.join(', ')}`)
	}
	for (const [id, entry] of old) if (!now.has(id)) lines.push(`removed ${called(list, entry)}`)
	return lines
}

/** Whether a value is a list of things with ids: a list of the map's look (its lights, effects, decals, sounds) */
const listOfIds = (value: unknown): value is Plain[] =>
	Array.isArray(value) && value.every((entry) => !!entry && typeof entry === 'object' && typeof (entry as Plain).id === 'number')

/** What changed of the map's look: its lists thing by thing (`added decal 3 at (4, 5)`), each other part by its name */
function lookChanges(before: Plain, after: Plain): string[] {
	const lines: string[] = []
	for (const part of [...new Set([...Object.keys(before), ...Object.keys(after)])]) {
		if (same(before[part], after[part])) continue
		if ([before[part], after[part]].every((value) => value === undefined || listOfIds(value)))
			lines.push(...listChanges(part, (before[part] ?? []) as Plain[], (after[part] ?? []) as Plain[]))
		else lines.push(`changed the look's ${part}`)
	}
	return lines
}

/** How many cells of a layer differ, and the box around them */
function repainted(before: GameMap, after: GameMap, key: (typeof LAYERS)[number]['key'], perCorner: boolean): { count: number; box?: string } {
	const [a, b] = [before[key], after[key]]
	const row = after.width + (perCorner ? 1 : 0)
	let count = 0
	let [x0, z0, x1, z1] = [Infinity, Infinity, -Infinity, -Infinity]
	for (let i = 0; i < b.length; i++) {
		if (a[i] === b[i]) continue
		count++
		const [x, z] = [i % row, Math.floor(i / row)]
		x0 = Math.min(x0, x)
		x1 = Math.max(x1, x)
		z0 = Math.min(z0, z)
		z1 = Math.max(z1, z)
	}
	return count ? { count, box: `x ${x0}..${x1}, z ${z0}..${z1}` } : { count }
}

/**
 * What changed from one version of a map to another, a line each: nothing for two that are the same. Maps of different
 * sizes say how the size changed and no more of the ground (its cells are not the same cells); the look's lists (its
 * lights, effects, decals) thing by thing, as the map's own. What `map diff --text` prints, and the Versions panel shows
 *
 * @beta
 */
export function mapChanges(before: GameMap, after: GameMap): string[] {
	const lines: string[] = []
	const [was, now] = [serializeMap(before) as unknown as Plain, serializeMap(after) as unknown as Plain]
	const resized = before.width !== after.width || before.depth !== after.depth
	if (resized) lines.push(`resized the map from ${before.width} x ${before.depth} to ${after.width} x ${after.depth}`)
	const skip = new Set<string>(['format', 'width', 'depth', ...LAYERS.map((layer) => layer.key)])
	for (const key of [...new Set([...Object.keys(was), ...Object.keys(now)])]) {
		if (skip.has(key) || same(was[key], now[key])) continue
		if (key in LISTS && Array.isArray(was[key] ?? []) && Array.isArray(now[key] ?? [])) {
			lines.push(...listChanges(key, (was[key] ?? []) as Plain[], (now[key] ?? []) as Plain[]))
		} else if (key === 'environment') {
			lines.push(...lookChanges((was[key] ?? {}) as Plain, (now[key] ?? {}) as Plain))
		} else if (['string', 'number', 'boolean'].includes(typeof now[key]) && ['string', 'number', 'boolean'].includes(typeof was[key])) {
			lines.push(`${key}: ${JSON.stringify(was[key])} -> ${JSON.stringify(now[key])}`)
		} else lines.push(`changed ${key}`)
	}
	if (!resized) {
		for (const { key, what, ...rest } of LAYERS) {
			const { count, box } = repainted(before, after, key, 'perCorner' in rest)
			if (count) lines.push(`${count} ${what} repainted (${box})`)
		}
	}
	return lines
}
