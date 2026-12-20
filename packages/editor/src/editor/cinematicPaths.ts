import type { Vec2 } from '@v12-engine/engine'
import type { CinematicDef, LaneItem } from '@v12-engine/client'
import type { EaseRegistry } from '@v12-engine/client'
import type { CameraLaneKey as CameraKey, CameraShot } from '@v12-engine/client'
import { cameraPoseAt } from '@v12-engine/client/common'
import { type CinematicEdit, type CinematicSelection, type ItemRef, itemAt, setItem } from './cinematic'

/*
 * The camera's paths of a cinematic as the editor draws them in the scene (cinematic plan E3): the line on the ground
 * the camera's point goes along between its keys, sampled from the lane itself (`cameraPoseAt`, what plays), so what is
 * drawn is what plays: straight, smooth or bent by a bezier's handles. Each key is a spot on it, and a key reached along
 * a bezier has its handles: the points that pull the curve, as a film editor's motion path in After Effects or
 * Premiere has them. Dragging a key or a handle on the ground is an edit like the timeline's (`moveKey`, `moveHandle`).
 *
 * Plain functions of the def, apart from any renderer: the panel draws them (`panel.draw`) and picks them (`panel.pick`).
 */

/**
 * A key of a camera lane on the ground: where its point is, and its handles where a bezier comes to it or leaves it
 *
 * @beta
 */
export interface PathKey {
	/** The key's item, in its lane */
	ref: ItemRef
	/** The key's time, in seconds */
	at: number
	/** The key's ground point, as a point of the map */
	point: Vec2
	/** Its point is a view's of the map, or a rail's: drawn, not dragged (the view is moved in the editor, the rail is the map's path) */
	fixed: boolean
	/** The handle the curve to it is pulled by (its own path is `bezier`), as a point of the map */
	in?: Vec2
	/** The handle the curve from it is pulled by (the next key's path is `bezier`), as a point of the map */
	out?: Vec2
}

/**
 * A camera lane's path: the line its point takes, and its keys
 *
 * @beta
 */
export interface CameraPathShape {
	/** The id of the camera lane the path is of */
	lane: string
	/** The line the lane's point takes, as points of the map */
	line: Vec2[]
	/** The path's keys, in order of time */
	keys: PathKey[]
}

/**
 * What a path is worked out with: the map's views and paths by name, and the eases a key may name
 *
 * @beta
 */
export interface CameraPathContext {
	/** The camera shot of a view by its name, or `undefined` when there is none */
	view: (name: string) => CameraShot | undefined
	/** The ground path of a name, as points of the map, or `undefined` when there is none */
	path?: (name: string) => readonly Vec2[] | undefined
	/** The eases that are known by name; the engine's own when left out */
	eases?: EaseRegistry
	/** Seconds between two points of the line: a twentieth of a second when left out */
	step?: number
}

const isKey = (item: LaneItem): item is CameraKey => 'value' in item

/**
 * The camera lanes' paths of a cinematic (muted lanes too: they are drawn as the timeline draws them)
 *
 * @beta
 */
export function cameraPaths(def: CinematicDef, context: CameraPathContext): CameraPathShape[] {
	const out: CameraPathShape[] = []
	for (const lane of def.lanes) {
		if (lane.kind !== 'camera') continue
		const keys: PathKey[] = []
		const items = lane.items
		const keyed = items.map((item, index) => ({ item, index })).filter(({ item }) => isKey(item)) as { item: CameraKey; index: number }[]
		for (const [i, { item, index }] of keyed.entries()) {
			const value = item.value as Record<string, unknown>
			const shot = typeof value.view === 'string' ? context.view(value.view) : undefined
			const rail = typeof value.rail === 'string' ? context.path?.(value.rail) : undefined
			const point =
				typeof value.x === 'number' && typeof value.z === 'number'
					? { x: value.x, z: value.z }
					: shot
						? { x: shot.x, z: shot.z }
						: rail?.length
							? rail[Math.min(rail.length - 1, Math.round((typeof value.from === 'number' ? value.from : 0) * (rail.length - 1)))]
							: undefined
			if (!point) continue
			const key: PathKey = { ref: { lane: lane.id, index }, at: item.at, point, fixed: !('x' in value) }
			if (item.path === 'bezier' && i > 0) key.in = offset(point, item.handles?.in)
			const next = keyed[i + 1]?.item
			if (next?.path === 'bezier') key.out = offset(point, item.handles?.out)
			keys.push(key)
		}
		if (!keys.length) continue
		const line: Vec2[] = []
		const from = keys[0].at
		const to = keys[keys.length - 1].at
		const step = Math.max(context.step ?? 0.05, (to - from) / 2000)
		const options = { eases: context.eases, path: context.path }
		// each stretch between two keys sampled with the keys around it alone (a smooth curve looks at one more each
		// side): the same pose as the whole lane gives, without going through every key for every point
		const only = keyed.map(({ item }) => item)
		for (let i = 0; i < only.length; i++) {
			const start = only[i].at
			const end = i + 1 < only.length ? only[i + 1].at : start
			const near = only.slice(Math.max(0, i - 1), Math.min(only.length, i + 3))
			for (let t = start; t < end - 1e-9 || (i === only.length - 1 && t <= end); t += step) {
				const pose = cameraPoseAt(near, Math.min(t, end), context.view, options)
				if (pose) line.push({ x: pose.x, z: pose.z })
				if (i === only.length - 1) break
			}
		}
		out.push({ lane: lane.id, line, keys })
	}
	return out
}

const offset = (point: Vec2, by: Vec2 | undefined): Vec2 => ({ x: point.x + (by?.x ?? 0), z: point.z + (by?.z ?? 0) })
const round = (n: number) => Math.round(n * 100) / 100

/**
 * What of a path is under a point of the screen: a key, or one of its handles
 *
 * @beta
 */
export interface PathGrab {
	/** The key (or the key whose handle) that is grabbed */
	ref: ItemRef
	/** Which part of the key is grabbed: the key itself, or its `in` or `out` handle */
	part: 'key' | 'in' | 'out'
}

/**
 * The key or handle of the paths nearest a point of the screen, within `reach` pixels: `project` puts a point of the
 * map on the screen (none for one behind the camera). Handles before keys, as they sit on top
 *
 * @beta
 */
export function grabAt(
	paths: readonly CameraPathShape[],
	project: (point: Vec2) => { x: number; y: number } | null,
	x: number,
	y: number,
	reach = 12
): PathGrab | undefined {
	let best: { grab: PathGrab; distance: number } | undefined
	const consider = (point: Vec2 | undefined, grab: PathGrab, bias: number) => {
		const at = point && project(point)
		if (!at) return
		const distance = Math.hypot(at.x - x, at.y - y) - bias
		if (distance <= reach && (!best || distance < best.distance)) best = { grab, distance }
	}
	for (const path of paths)
		for (const key of path.keys) {
			consider(key.in, { ref: key.ref, part: 'in' }, 1)
			consider(key.out, { ref: key.ref, part: 'out' }, 1)
			if (!key.fixed) consider(key.point, { ref: key.ref, part: 'key' }, 0)
		}
	return best?.grab
}

/**
 * A camera key's point moved on the ground (its handles go with it, as they are offsets)
 *
 * @beta
 */
export function moveKey(def: CinematicDef, ref: ItemRef, to: Vec2): CinematicEdit {
	const key = itemAt(def, ref) as CameraKey | undefined
	if (!key || !('value' in key) || !('x' in key.value)) return { def, selection: { items: [ref], markers: [] } }
	return setItem(def, ref, { value: { ...key.value, x: round(to.x), z: round(to.z) } })
}

/**
 * A handle of a camera key moved on the ground: kept as the offset from its key's point
 *
 * @beta
 */
export function moveHandle(def: CinematicDef, ref: ItemRef, side: 'in' | 'out', to: Vec2, point: Vec2): CinematicEdit {
	const key = itemAt(def, ref) as CameraKey | undefined
	if (!key || !('value' in key)) return { def, selection: { items: [ref], markers: [] } }
	return setItem(def, ref, { handles: { ...key.handles, [side]: { x: round(to.x - point.x), z: round(to.z - point.z) } } })
}

/**
 * Whether what is selected has a camera key: its path's handles are dragged in the scene meanwhile
 *
 * @beta
 */
export const selectsCameraKey = (def: CinematicDef, selection: CinematicSelection): boolean =>
	selection.items.some((ref) => {
		const item = itemAt(def, ref)
		return !!item && 'value' in item && def.lanes.find((lane) => lane.id === ref.lane)?.kind === 'camera'
	})
