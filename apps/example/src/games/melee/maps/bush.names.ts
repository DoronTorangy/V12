// Written by the map editor with bush.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<BushNames>(...)` */
export type BushNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type BushCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type BushRegions = never

/** The points of the map, for `world.map.point(...)` */
export type BushPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type BushPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type BushLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type BushFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const BushIds = { regions: {  }, points: {  }, paths: {  } } as const
