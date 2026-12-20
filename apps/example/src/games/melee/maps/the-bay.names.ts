// Written by the map editor with the-bay.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<TheBayNames>(...)` */
export type TheBayNames =
	| 'the island alchemist'
	| 'the island tavern'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type TheBayCamps =
	| 'the island guard'

/** The regions of the map, for `world.areas` and `enteredArea` */
export type TheBayRegions = never

/** The points of the map, for `world.map.point(...)` */
export type TheBayPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type TheBayPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type TheBayLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type TheBayFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const TheBayIds = { regions: {  }, points: {  }, paths: {  } } as const
