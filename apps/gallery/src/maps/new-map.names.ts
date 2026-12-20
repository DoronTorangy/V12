// Written by the map editor with new-map.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<NewMapNames>(...)` */
export type NewMapNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type NewMapCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type NewMapRegions = never

/** The points of the map, for `world.map.point(...)` */
export type NewMapPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type NewMapPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type NewMapLights = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const NewMapIds = { regions: {  }, points: {  }, paths: {  } } as const
