import {
	type AreaShape,
	type CellRect,
	clamp,
	type GameMap,
	type MapDetailLevel,
	type MapPath,
	PROFILE_SMOOTH,
	profileReach,
	type Vec2
} from '@v12-engine/engine'

/* Small things the parts of the map editor share: rounding, rectangles of cells, how many of what */

export const MAX_NAME = 64

/** The look's places that may lie over a region by its name (`{ region }`): the mist's, the weather's, the cloud layer's, the picture's zones */
export const REGION_AREA_KINDS = ['mistAreas', 'weatherAreas', 'cloudPatches', 'pictureZones'] as const

/** Whether a detail level names a region: drawn over it, or not over it (`!name`), or loaded as the camera comes over it */
export const levelNamesRegion = (level: MapDetailLevel, region: string): boolean =>
	level.region === region || level.region === `!${region}` || (typeof level.load === 'object' && level.load.region === region)

export const FULL_TURN = Math.PI * 2
/** Places and sizes are kept to a hundredth: what a drag gives is finer than anyone means */
export const fine = (value: number) => Math.round(value * 100) / 100

/** The cells around a point, as far as a reach */
export const around = (point: Vec2, reach: number): CellRect => ({ x: point.x - reach, z: point.z - reach, width: reach * 2, depth: reach * 2 })

/** The rectangle around two, or the one there is */
export function union(a: CellRect | undefined, b: CellRect): CellRect {
	if (!a) return b
	const x = Math.min(a.x, b.x)
	const z = Math.min(a.z, b.z)
	return { x, z, width: Math.max(a.x + a.width, b.x + b.width) - x, depth: Math.max(a.z + a.depth, b.z + b.depth) - z }
}

/**
 * The cells a path can paint or carve: around its points, as far as half its width and a cell, and with a profile as
 * far as its banks and the land its bed is smoothed from (`PROFILE_SMOOTH`). Of some of its points alone (`only`, by
 * index), what a change to those can change: the segments either side of each
 */
export function pathArea(path: Pick<MapPath, 'points' | 'width' | 'profile'>, only?: readonly number[]): CellRect {
	const reach = path.profile ? Math.max(path.width / 2, profileReach(path)) + PROFILE_SMOOTH + 1 : path.width / 2 + 1
	const points = only
		? [...new Set(only.flatMap((i) => [i - 1, i, i + 1]))].filter((i) => i >= 0 && i < path.points.length).map((i) => path.points[i])
		: path.points
	const xs = points.map((point) => point.x)
	const zs = points.map((point) => point.z)
	const x = Math.min(...xs) - reach
	const z = Math.min(...zs) - reach
	return { x, z, width: Math.max(...xs) + reach - x, depth: Math.max(...zs) + reach - z }
}

/**
 * Where a change to a path changes the ground, when it paints or carves it: where it was and where it is, or, when
 * only some of its points moved (a point dragged), around those alone, before and after. Nothing for a path that does
 * neither
 */
export function pathChangeArea(before: MapPath | undefined, after: MapPath | undefined): CellRect | undefined {
	const grounded = (path: MapPath | undefined): path is MapPath => !!path && (path.paint !== undefined || !!path.profile) && path.points.length > 0
	if (!grounded(before) && !grounded(after)) return undefined
	if (grounded(before) && grounded(after) && before.points.length === after.points.length) {
		const { points: _, ...was } = before
		const { points: __, ...is } = after
		if (JSON.stringify(was) === JSON.stringify(is)) {
			const moved = after.points.flatMap((point, i) => (point.x !== before.points[i].x || point.z !== before.points[i].z ? [i] : []))
			if (!moved.length) return undefined
			return union(pathArea(before, moved), pathArea(after, moved))
		}
	}
	let area: CellRect | undefined
	for (const path of [before, after]) if (grounded(path)) area = union(area, pathArea(path))
	return area
}

/** "3 objects", "1 camp" */
export const some = (count: number, what: string) => `${count} ${what}${count === 1 ? '' : 's'}`

/** What one thing and several of a kind are called: a collection's words (`MapCollection.words`) */
export interface KindWords {
	one: string
	many: string
}

/** How many objects and camps, for the name of an operation: "3 objects and 1 camp" */
export const counted = (objects: number, camps: number): string =>
	countedAll([
		[{ one: 'object', many: 'objects' }, objects],
		[{ one: 'camp', many: 'camps' }, camps]
	])

/**
 * How many of each kind, for the name of an operation, in the order given: "2 objects, 1 region and 1 clearing". A
 * kind is said by its words (a collection's own, or the words themselves); kinds of none are left out
 */
export function countedAll(counts: Iterable<readonly [{ words: KindWords } | KindWords, number]>): string {
	const parts: string[] = []
	for (const [kind, count] of counts) {
		if (!count) continue
		const words = 'words' in kind ? kind.words : kind
		parts.push(`${count} ${count === 1 ? words.one : words.many}`)
	}
	if (!parts.length) return 'nothing'
	return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
}

/** The smallest a region is across, in cells */
const MIN_REGION = 1

/** A shape made to fit on a map: its middle on it, and at least a cell big */
export function fitShape(map: Pick<GameMap, 'width' | 'depth'>, shape: AreaShape): AreaShape {
	const { width, depth } = map
	const x = fine(clamp(shape.x, 0, width))
	const z = fine(clamp(shape.z, 0, depth))
	if (shape.kind === 'circle') return { kind: 'circle', x, z, radius: fine(clamp(shape.radius, MIN_REGION / 2, Math.max(width, depth))) }
	if (shape.kind === 'polygon') return { kind: 'polygon', x, z, points: shape.points.map((point) => ({ x: fine(point.x), z: fine(point.z) })) }
	return { kind: 'rect', x, z, width: fine(clamp(shape.width, MIN_REGION, width * 2)), depth: fine(clamp(shape.depth, MIN_REGION, depth * 2)) }
}

/** A place on a map, to a hundredth */
export const onMap = (map: Pick<GameMap, 'width' | 'depth'>, at: Vec2): Vec2 => ({
	x: fine(clamp(at.x, 0, map.width)),
	z: fine(clamp(at.z, 0, map.depth))
})

/** Fields changed in place: `undefined` takes a field away */
export function assignFields(holder: object, change: object): void {
	for (const [key, value] of Object.entries(change)) {
		if (value === undefined) delete (holder as Record<string, unknown>)[key]
		else (holder as Record<string, unknown>)[key] = value
	}
}
