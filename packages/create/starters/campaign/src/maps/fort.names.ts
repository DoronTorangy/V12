// Written by the map editor with fort.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<FortNames>(...)` */
export type FortNames =
	| 'hall'
	| 'hero'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type FortCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type FortRegions = never

/** The points of the map, for `world.map.point(...)` */
export type FortPoints =
	| 'warcamp'

/** The paths of the map, for `world.map.path(...)` */
export type FortPaths =
	| 'road'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type FortLights =
	| 'bonfire'

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type FortFx =
	| 'bonfire'

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const FortIds = { regions: {  }, points: { "warcamp": 28 }, paths: { "road": 1 } } as const
