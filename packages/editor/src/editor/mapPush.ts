import { groundDifference, type MapObject, type PlayerCommand, type Registry, type Terrain, terrainPatch } from '@v12-engine/engine'
import { groundCommand, mapObjectCommand, placeCommand, unplaceCommand } from '@v12-engine/engine/debug'

/*
 * Map edits pushed into the game played here (EQ10): what changed of the map since the last push, as the debug
 * commands that make the world played the same: what was placed put down (`debug.mapObject`), what was moved moved
 * (`debug.place`), what was taken off the map taken out (`debug.unplace`), the ground reshaped where it changed
 * (`debug.ground`). Commands, through the simulation, so a replay and a test point saved after hold them
 */

/**
 * What of the map was pushed into the game played here last: what stands on it by id, and its ground as the world
 * has it (`startingTerrain`)
 *
 * @beta
 */
export interface PushedMap {
	/** What stands on it, by id, each a copy (`objectsById`) */
	objects: ReadonlyMap<number, MapObject>
	/** Its ground, as a world made of it has it */
	ground: Terrain
}

/** What stands on a map, by id, each a copy: what a push compares with next time */
export const objectsById = (objects: readonly MapObject[]): Map<number, MapObject> =>
	new Map(objects.map((object) => [object.id, structuredClone(object)]))

/** The fields of an object a unit is moved by: changed alone, it is moved, not put down again */
const MOVED: ReadonlySet<string> = new Set(['x', 'z', 'facing'])

/** Whether two objects of the map differ in no field but those (`MOVED`) */
const onlyMoved = (a: MapObject, b: MapObject): boolean => {
	for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
		if (MOVED.has(key)) continue
		if (JSON.stringify(a[key as keyof MapObject]) !== JSON.stringify(b[key as keyof MapObject])) return false
	}
	return true
}

/**
 * The debug commands that make a world played from `before` the map `after` is (`PushedMap`), and what each of them is
 * (how many were `placed`, `changed` (moved, or put down again) and `removed`, and whether the `ground` was), in the order they are to be sent: what is taken away first, so that a
 * building put down again finds its own cells free. An object of the map changed in more than where it stands and how
 * it is turned (its type, owner, health, a field of the game's), or a structure moved, is taken away and put down again
 * as it is now. A ground of another size is not pushed: `resized` says so
 *
 * @beta
 */
export function mapPushCommands(
	before: PushedMap,
	after: PushedMap,
	registry: Registry
): { commands: PlayerCommand[]; placed: number; changed: number; removed: number; ground: boolean; resized: boolean } {
	const removed: number[] = []
	const placed: MapObject[] = []
	const moved: MapObject[] = []
	for (const [id, was] of before.objects) {
		const now = after.objects.get(id)
		if (!now) removed.push(id)
		else if (JSON.stringify(now) === JSON.stringify(was)) continue
		else if (onlyMoved(was, now) && registry.units.has(now.type) && registry.unit(now.type).kind === 'unit') moved.push(now)
		else (removed.push(id), placed.push(now))
	}
	for (const [id, now] of after.objects) if (!before.objects.has(id)) placed.push(now)
	const commands: PlayerCommand[] = []
	if (removed.length) commands.push(unplaceCommand.make({ objects: removed }))
	for (const object of moved) commands.push(placeCommand.make({ object: object.id, point: { x: object.x, z: object.z }, facing: object.facing }))
	for (const object of placed) commands.push(mapObjectCommand.make({ object: structuredClone(object) }))
	// the ground: what changed of it, every layer, the game's layers of cells too (one gone is a layer of nothing)
	const resized = before.ground.width !== after.ground.width || before.ground.depth !== after.ground.depth
	const rect = resized ? undefined : groundDifference(before.ground, after.ground)
	if (rect) {
		const patch = terrainPatch(after.ground, rect)
		for (const layer of Object.keys(before.ground.cells))
			if (!(layer in after.ground.cells)) (patch.cells ??= {})[layer] = new Array<number>(rect.width * rect.depth).fill(0)
		commands.push(groundCommand.make({ patch }))
	}
	const replaced = placed.filter((object) => before.objects.has(object.id)).length
	return {
		commands,
		placed: placed.length - replaced,
		changed: moved.length + replaced,
		removed: removed.length - replaced,
		ground: !!rect,
		resized
	}
}
