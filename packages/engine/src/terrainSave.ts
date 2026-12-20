/**
 * A terrain as plain data and back: in a save (`save.ts`), in a map's ground (`ground.ts`), and sent to a remote player
 * as the game starts. Of nothing but the terrain and its bytes, so that what keeps a terrain loads nothing of a save
 */
import { packArray, packBytes, unpackBytes } from './bytes'
import { Terrain } from './terrain'

/**
 * A terrain as plain data: in a save, and sent to a remote player as the game starts
 *
 * @beta
 */
export interface TerrainSave {
	/** Cells across the map */
	width: number
	/** Cells along the map */
	depth: number
	/**
	 * Each layer as packed bytes (see `packBytes`), or, where every cell holds the same, that value: a map without water
	 * or cliffs, of one ground, says so in a few characters rather than a few hundred thousand
	 */
	heights: string | number
	/** The cliff level per cell, packed or as the one value every cell holds */
	levels: string | number
	/** The `WATER_*` value per cell, packed or as the one value every cell holds */
	water: string | number
	/** The height of the water's surface per vertex, packed or as the one value every vertex holds */
	waterHeights: string | number
	/** The paint per cell, packed or as the one value every cell holds */
	tiles: string | number
	/** What scenery keeps off each cell. Left out by saves from before there was any */
	blocked?: string | number
	/** The game's layers of cells (`Terrain.cells`), by id, as the other layers. Left out when there are none */
	cells?: Record<string, string | number>
	/** The part of the map play happens in, when it is not all of it */
	bounds?: { x: number; z: number; width: number; depth: number }
}

/** The one value every element of a layer holds, or nothing when they are not all the same */
function uniform(layer: Float32Array | Uint8Array): number | undefined {
	const first = layer[0] ?? 0
	for (let i = 1; i < layer.length; i++) if (layer[i] !== first) return undefined
	return first
}

const packLayer = (layer: Float32Array | Uint8Array): string | number =>
	uniform(layer) ?? (layer instanceof Float32Array ? packArray(layer) : packBytes(layer))

/**
 * A terrain as plain data, see `TerrainSave`
 *
 * @internal
 */
export function saveTerrain(terrain: Terrain): TerrainSave {
	return {
		width: terrain.width,
		depth: terrain.depth,
		heights: packLayer(terrain.heights),
		levels: packLayer(terrain.levels),
		water: packLayer(terrain.water),
		waterHeights: packLayer(terrain.waterHeights),
		tiles: packLayer(terrain.tiles),
		blocked: packLayer(terrain.blocked),
		...(Object.keys(terrain.cells).length && {
			cells: Object.fromEntries(Object.entries(terrain.cells).map(([id, layer]) => [id, packLayer(layer)]))
		}),
		...(terrain.bounds && { bounds: { ...terrain.bounds } })
	}
}

/**
 * A terrain back from `saveTerrain`
 *
 * @internal
 */
export function loadTerrain(save: TerrainSave): Terrain {
	const { width, depth } = save
	const cells = width * depth
	const verts = (width + 1) * (depth + 1)
	const packed = (key: keyof TerrainSave, length: number) => {
		const unpacked = unpackBytes(save[key] as string, length)
		if (!unpacked) throw new Error(`Save: the ${key} of the terrain is not the size of it`)
		return unpacked
	}
	// a layer of one value is that value in every cell
	const bytes = (key: keyof TerrainSave, length: number) => {
		const value = save[key]
		return typeof value === 'number' ? new Uint8Array(length).fill(value) : packed(key, length)
	}
	const floats = (key: keyof TerrainSave) => {
		const value = save[key]
		return typeof value === 'number' ? new Float32Array(verts).fill(value) : new Float32Array(packed(key, verts * 4).buffer)
	}
	const terrain = new Terrain(width, depth, floats('heights'), bytes('levels', cells), {
		water: bytes('water', cells),
		waterHeights: floats('waterHeights'),
		tiles: bytes('tiles', cells),
		blocked: save.blocked === undefined ? undefined : bytes('blocked', cells),
		cells: Object.fromEntries(
			Object.entries(save.cells ?? {}).map(([id, value]) => {
				if (typeof value === 'number') return [id, new Uint8Array(cells).fill(value)]
				const unpacked = unpackBytes(value, cells)
				if (!unpacked) throw new Error(`Save: the cells of ${id} are not the size of the terrain`)
				return [id, unpacked]
			})
		)
	})
	if (save.bounds) terrain.bounds = { ...save.bounds }
	return terrain
}
