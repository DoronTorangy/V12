import { type GameMap, mapFileStem, mapText, parseMap } from '@v12-engine/engine'
import type { MapPack } from '@v12-engine/client'
import { isMapFilePath } from './testPoints'
import { unzip, zip } from './zip'

/**
 * A map with the files it brings, as one file to pass around (`.vgmap`): a zip of the map file, `map.vgmap.json`, and
 * its files under `assets/`, laid out as in a game's folder
 */

const MAP_ENTRY = 'map.vgmap.json'
const ASSETS = 'assets/'
/** The first bytes of a zip */
const ZIP = [0x50, 0x4b, 0x03, 0x04]

/** A map and its files as the bytes of a `.vgmap` */
export function mapArchive(map: GameMap, pack: MapPack): Uint8Array {
	const files = Object.keys(pack)
		.filter(isMapFilePath)
		.sort()
		.map((path) => ({ path: ASSETS + path, data: pack[path] }))
	return zip([{ path: MAP_ENTRY, data: new TextEncoder().encode(mapText(map)) }, ...files])
}

/** The name a map's `.vgmap` is given */
export const archiveName = (map: GameMap): string => `${mapFileStem(map.name)}.vgmap`

/** Whether bytes are those of a zip, a `.vgmap`, rather than a map file */
export const isArchive = (bytes: Uint8Array): boolean => ZIP.every((byte, i) => bytes[i] === byte)

/** A map and its files back from the bytes of a `.vgmap`. Rejects with what is wrong. What is not a file a map brings is left out */
export async function readMapArchive(bytes: Uint8Array): Promise<{ map: GameMap; pack: MapPack }> {
	const entries = await unzip(bytes)
	const file = entries.find((entry) => entry.path === MAP_ENTRY) ?? entries.find((entry) => entry.path.endsWith('.vgmap.json'))
	if (!file) throw new Error('There is no map in it')
	let data: unknown
	try {
		data = JSON.parse(new TextDecoder().decode(file.data))
	} catch {
		throw new Error('The map in it is not a map file')
	}
	const pack: MapPack = {}
	for (const entry of entries) {
		if (!entry.path.startsWith(ASSETS)) continue
		const path = entry.path.slice(ASSETS.length)
		if (isMapFilePath(path)) pack[path] = entry.data
	}
	return { map: parseMap(data), pack }
}
