// Written by the map editor with cin.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<CinNames>(...)` */
export type CinNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type CinCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type CinRegions = never

/** The points of the map, for `world.map.point(...)` */
export type CinPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type CinPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type CinLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type CinFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const CinIds = { regions: {  }, points: {  }, paths: {  } } as const
