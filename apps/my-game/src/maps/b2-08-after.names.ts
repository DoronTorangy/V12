// Written by the map editor with b2-08-after.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B208AfterNames>(...)` */
export type B208AfterNames =
	| 'anneth'
	| 'bellTower'
	| 'caddoc'
	| 'hall'
	| 'hearth'
	| 'hospital'
	| 'school'
	| 'teacher'
	| 'tomasBody'
	| 'wick'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B208AfterCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B208AfterRegions =
	| 'burnt'
	| 'circle'
	| 'hallFloor'
	| 'legion'

/** The points of the map, for `world.map.point(...)` */
export type B208AfterPoints =
	| 'legionPoint'
	| 'quay'
	| 'ridge'
	| 'tarinRiders'

/** The paths of the map, for `world.map.path(...)` */
export type B208AfterPaths =
	| 'ascarRoad'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B208AfterLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B208AfterFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B208AfterIds = { regions: { "circle": 185, "hallFloor": 186, "burnt": 187, "legion": 188 }, points: { "ridge": 189, "legionPoint": 190, "tarinRiders": 191, "quay": 192 }, paths: { "ascarRoad": 1 } } as const
