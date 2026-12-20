import type { GameMap } from '@v12-engine/engine'

/** A map of an app's `maps` by name, as a copy (a game changes nothing of what the next one starts from): fetched first where it is lazy (`LazyMaps`). Loaded as a scene opens, not with the start screen */
export async function appMap(maps: Readonly<Record<string, GameMap | (() => Promise<GameMap>)>>, name: string): Promise<GameMap> {
	const given = maps[name]
	return structuredClone(typeof given === 'function' ? await given() : given)
}
