/**
 * The great scenery, put on a map by its name: houses that can burn and fall, walls, gates, halls, the landmarks. What is known of each
 * is in `src/look/scenery.json` (written by `art/scenery/standing.py` from the models): how large it is, where it keeps people off
 */
import { BLOCKS_WALK, type GameMap, type Vec2 } from '@v12-engine/engine'
import scenery from '../../../src/look/scenery.json'
import { doodad, type DoodadOptions, played } from './map'

interface Known {
	wide: number
	deep: number
	high: number
	/** Where nobody walks: x and z of the middle, how wide and how deep, as the model stands unturned. None: walked through */
	blocks?: number[][]
	/** A bridge: the height of its road, as the model stands */
	road?: number
}
const known = scenery as unknown as Record<string, Known | undefined>

export type SetDown = Omit<DoodadOptions, 'blocks'>

/** What is known of a model, by its name (`farmhouse_1`) */
export function sizeOf(name: string): Known {
	const about = known[`harrowfell/${name}`]
	if (!about) throw new Error(`scenery.json knows no ${name}: art/scenery/standing.py writes it from the models`)
	return about
}

/**
 * Sets a thing of `public/models/harrowfell` down and shuts the cells under it, along its walls and not in a circle: a gate keeps its way
 * through, a long house its length. When it comes down (`src/game/lib/fall.ts`) the cells about its middle open again
 */
export function setDown(map: GameMap, name: string, at: Vec2, options: SetDown = {}): void {
	const { blocks = [], wide, deep } = sizeOf(name)
	const { yaw = 0, scale = 1 } = options
	// (a circle within its walls, which the engine takes away with it)
	const middle = blocks.some(([x, z, w, d]) => Math.abs(x) < w / 2 && Math.abs(z) < d / 2)
	doodad(map, `harrowfell/${name}`, at, { ...options, ...(middle && { blocks: Math.max(0.5, Math.min(wide, deep) * 0.42 * scale) }) })
	const shut = (map.pathing ??= new Uint8Array(map.width * map.depth))
	const [sin, cos] = [Math.sin(yaw), Math.cos(yaw)]
	const reach = (Math.hypot(wide, deep) / 2 + 1) * scale
	for (let cz = Math.floor(at.z - reach); cz <= at.z + reach; cz++)
		for (let cx = Math.floor(at.x - reach); cx <= at.x + reach; cx++) {
			if (!played(map, cx, cz, -2) || cx < 0 || cz < 0 || cx >= map.width || cz >= map.depth) continue
			const [dx, dz] = [(cx + 0.5 - at.x) / scale, (cz + 0.5 - at.z) / scale]
			const [x, z] = [dx * cos - dz * sin, dx * sin + dz * cos]
			// (what covers less than half a cell leaves it open)
			if (blocks.some(([bx, bz, w, d]) => Math.abs(x - bx) <= w / 2 && Math.abs(z - bz) <= d / 2)) shut[cz * map.width + cx] |= BLOCKS_WALK
		}
}

/** Pieces that join along x, one after another along a line: a wall. Gives where each stands, for names, breaches and falls */
export function wallAlong(
	map: GameMap,
	line: readonly Vec2[],
	names: string | readonly string[],
	options: SetDown = {}
): { at: Vec2; yaw: number }[] {
	const list = typeof names === 'string' ? [names] : names
	const out: { at: Vec2; yaw: number }[] = []
	for (let k = 0; k + 1 < line.length; k++) {
		const [a, b] = [line[k], line[k + 1]]
		const far = Math.hypot(b.x - a.x, b.z - a.z)
		// (a wall is as wide as it joins: 6 cells, whatever stands out of it)
		const long = 6 * (options.scale ?? 1)
		const count = Math.max(1, Math.round(far / long))
		const yaw = Math.atan2(-(b.z - a.z), b.x - a.x)
		for (let i = 0; i < count; i++) {
			const share = (i + 0.5) / count
			const at = { x: a.x + (b.x - a.x) * share, z: a.z + (b.z - a.z) * share }
			setDown(map, list[out.length % list.length], at, { ...options, yaw })
			out.push({ at, yaw })
		}
	}
	return out
}
