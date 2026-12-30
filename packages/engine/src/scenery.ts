/**
 * The map's scenery changed while the game runs: a house taken away and its ruin put there, a bridge gone. Scenery is
 * no entity (`MapDoodad`), so a town of hundreds of houses costs the rules nothing until one of them changes; what
 * keeps count of which does is the game's.
 */
import { defineEngineEvent } from './events'
import { hypot } from './exactMath'
import { terrainPatch } from './ground'
import type { MapDoodad } from './map'
import { BLOCKS_BUILD, BLOCKS_WALK, BRIDGE } from './map/types'
import { WATER_DEPTH } from './map/pathProfile'
import { WATER_SURFACE } from './map/terrain'
import { mapInfo } from './names'
import type { World } from './world'

/**
 * How a thing of the scenery goes on the screens as it is taken away (`SceneryChange.falls`): it breaks into pieces of
 * itself. `crumble`: its roof into it and its walls after. `cave`: the same from its middle out, slower, straight down.
 * `topple`: over on its foot, breaking as it lands. `slide`: away along the ground and down, as off a cliff. `sink`: whole,
 * into the ground
 *
 * @beta
 */
export type SceneryFall = 'crumble' | 'cave' | 'topple' | 'slide' | 'sink'

/**
 * What changes of the scenery (`changeScenery`)
 *
 * @beta
 */
export interface SceneryChange {
	/** What goes, by its id (`MapDoodad.id`) */
	remove?: readonly number[]
	/** What comes, whole: a doodad of an id there is one of takes its place */
	put?: readonly MapDoodad[]
	/** How what goes, or is put another in the place of, goes: at once when left out */
	falls?: {
		how: SceneryFall
		/** Seconds it takes to come down: the client's own for its way when left out */
		time?: number
		/** Where it falls to, for what topples or slides: the screen picks when left out */
		to?: { x: number; z: number }
		/** Pieces it breaks into, about: by its size when left out */
		pieces?: number
	}
}

/**
 * The scenery changed while the game runs: told to every screen, to draw it so
 *
 * @beta
 */
export const sceneryChanged = defineEngineEvent<SceneryChange>({ id: 'core.sceneryChanged', replicate: 'everyone' })

/**
 * Changes the scenery of the map as the game goes: what is taken away, what is put there, or put in the place of what
 * has its id. The ways follow: what a thing kept off the cells under it (`blocks`, `bridge`) is let go of, and what the
 * new one does is kept off, as a map would have it (cells shut by hand under it, `GameMap.pathing`, are open once it
 * goes). A bridge that goes leaves the ground under it as the map has it: the water as deep, the gorge. What stands there stays where it is. Gates are
 * `setGate`'s. Every screen is told (`sceneryChanged`), who joins later is given the map as it is now, and saves keep it.
 *
 *	changeScenery(world, { put: [{ ...house, model: 'town/house_ruin' }], falls: { how: 'crumble' } })
 *
 * @beta
 */
export function changeScenery(world: World, change: SceneryChange): void {
	const info = world.state(mapInfo)
	const doodads = [...(info.doodads ?? [])]
	// only of what is asked about: a map has thousands
	const asked = new Set([...(change.remove ?? []), ...(change.put ?? []).map(({ id }) => id)])
	const index = new Map<number, number>()
	for (let i = 0; i < doodads.length; i++) if (asked.has(doodads[i].id)) index.set(doodads[i].id, i)
	/** What stood and what stands of all that changed */
	const touched: MapDoodad[] = []
	const gone = new Set<number>()
	let changed = false
	for (const id of change.remove ?? []) {
		const at = index.get(id)
		if (at === undefined) continue
		touched.push(doodads[at])
		gone.add(id)
		changed = true
	}
	for (const doodad of change.put ?? []) {
		const at = index.get(doodad.id)
		// (what keeps the same off the same cells leaves the ground as it is)
		if (at === undefined) touched.push(doodad)
		else if (!keepsTheSame(doodads[at], doodad)) touched.push(doodads[at], doodad)
		changed = true
		gone.delete(doodad.id)
		if (at === undefined) {
			index.set(doodad.id, doodads.length)
			doodads.push(structuredClone(doodad))
		} else doodads[at] = structuredClone(doodad)
	}
	if (!changed) return
	const after = gone.size ? doodads.filter((doodad) => !gone.has(doodad.id)) : doodads
	world.setState(mapInfo, { ...info, doodads: after })
	const blocking = touched.filter(keepsOff)
	if (blocking.length) {
		const near = byPlace(after, blocking)
		for (const doodad of blocking) blockAgain(world, near(doodad), doodad)
	}
	world.events.emit(sceneryChanged, structuredClone(change) as SceneryChange)
}

/** What a doodad makes of the cells it reaches, as a map does (`blockByDoodads`): 0 for nothing */
const keepsOff = (doodad: MapDoodad): number =>
	!doodad.radius ? 0 : doodad.bridge ? BRIDGE : doodad.gate ? BLOCKS_BUILD : doodad.blocks === 'walk' ? BLOCKS_WALK : doodad.blocks ? BLOCKS_BUILD : 0

/** Whether two keep the same off the same cells */
const keepsTheSame = (a: MapDoodad, b: MapDoodad): boolean =>
	keepsOff(a) === keepsOff(b) && (!keepsOff(a) || (a.x === b.x && a.z === b.z && a.radius === b.radius && (a.y ?? 0) === (b.y ?? 0)))

/** Cells across a square in which `byPlace` keeps the scenery */
const SQUARE = 8

/** The squares a doodad reaches into */
function squares({ x, z, radius = 0 }: MapDoodad): string[] {
	const out: string[] = []
	for (let cz = Math.floor((z - radius) / SQUARE); cz <= Math.floor((z + radius) / SQUARE); cz++)
		for (let cx = Math.floor((x - radius) / SQUARE); cx <= Math.floor((x + radius) / SQUARE); cx++) out.push(`${cx},${cz}`)
	return out
}

/** What keeps anything off the ground about each of some doodads, found in one pass over all of the map's however many change */
function byPlace(doodads: readonly MapDoodad[], about: readonly MapDoodad[]): (doodad: MapDoodad) => MapDoodad[] {
	const kept = new Map<string, MapDoodad[]>()
	for (const doodad of about) for (const square of squares(doodad)) kept.set(square, [])
	for (const doodad of doodads) if (keepsOff(doodad)) for (const square of squares(doodad)) kept.get(square)?.push(doodad)
	return (doodad) => [...new Set(squares(doodad).flatMap((square) => kept.get(square) ?? []))]
}

/** The cells a doodad reaches, what is kept off them worked out again of all that stand now: nothing is told where nothing changed */
function blockAgain(world: World, doodads: readonly MapDoodad[], changed: MapDoodad): void {
	const { terrain } = world
	const radius = changed.radius!
	const x = Math.max(Math.floor(changed.x - radius), 0)
	const z = Math.max(Math.floor(changed.z - radius), 0)
	const width = Math.min(Math.ceil(changed.x + radius), terrain.width) - x
	const depth = Math.min(Math.ceil(changed.z + radius), terrain.depth) - z
	if (width <= 0 || depth <= 0) return
	const about = doodads.filter(
		(each) =>
			keepsOff(each) &&
			each.x + each.radius! > x &&
			each.x - each.radius! < x + width &&
			each.z + each.radius! > z &&
			each.z - each.radius! < z + depth
	)
	const patch = terrainPatch(terrain, { x, z, width, depth })
	let other = false
	for (let cz = 0; cz < depth; cz++)
		for (let cx = 0; cx < width; cx++) {
			const reaches = (each: MapDoodad) => hypot(x + cx + 0.5 - each.x, z + cz + 0.5 - each.z) <= each.radius!
			if (!reaches(changed)) continue
			const cell = cz * width + cx
			let kind = 0
			for (const each of about) {
				if (!reaches(each)) continue
				const own = keepsOff(each)
				kind = own === BRIDGE || kind === BRIDGE ? BRIDGE : Math.max(kind, own)
			}
			const was = patch.blocked[cell]
			if (was === kind) continue
			other = true
			patch.blocked[cell] = kind
			const row = width + 1
			for (const v of [cz * row + cx, cz * row + cx + 1, (cz + 1) * row + cx, (cz + 1) * row + cx + 1]) {
				if (was === BRIDGE) patch.heights[v] = Math.min(patch.heights[v], bed(world, x + (v % row), z + Math.floor(v / row), patch.waterHeights[v]))
				else if (kind === BRIDGE) {
					const deck = Math.max(patch.waterHeights[v], patch.heights[v]) + (changed.y ?? 0)
					patch.heights[v] = Math.max(patch.heights[v], deck)
				}
			}
		}
	if (other) world.reshapeGround(patch)
}

/** How high the ground is at a corner of the cells, or the bed of the water there, as a map's terrain has it: under a bridge that is no more */
function bed(world: World, x: number, z: number, surface: number): number {
	const { terrain } = world
	let deep = 0
	for (let cz = z - 1; cz <= z; cz++)
		for (let cx = x - 1; cx <= x; cx++)
			if (cx >= 0 && cz >= 0 && cx < terrain.width && cz < terrain.depth) deep += WATER_DEPTH[terrain.water[cz * terrain.width + cx]] ?? 0
	// (a terrain keeps where water would stand of dry corners too: so far under the land)
	return surface + WATER_SURFACE - deep / 4
}
