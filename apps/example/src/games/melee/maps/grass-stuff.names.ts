// Written by the map editor with grass-stuff.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<GrassStuffNames>(...)` */
export type GrassStuffNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type GrassStuffCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type GrassStuffRegions = never

/** The points of the map, for `world.map.point(...)` */
export type GrassStuffPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type GrassStuffPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type GrassStuffLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type GrassStuffFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const GrassStuffIds = { regions: {  }, points: {  }, paths: {  } } as const
