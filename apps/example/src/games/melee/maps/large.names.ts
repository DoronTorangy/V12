// Written by the map editor with large.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<LargeNames>(...)` */
export type LargeNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type LargeCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type LargeRegions = never

/** The points of the map, for `world.map.point(...)` */
export type LargePoints = never

/** The paths of the map, for `world.map.path(...)` */
export type LargePaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type LargeLights = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const LargeIds = { regions: {  }, points: {  }, paths: {  } } as const
