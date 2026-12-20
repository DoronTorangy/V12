// Written by the map editor with helloworld.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<HelloworldNames>(...)` */
export type HelloworldNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type HelloworldCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type HelloworldRegions = never

/** The points of the map, for `world.map.point(...)` */
export type HelloworldPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type HelloworldPaths = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const HelloworldIds = { regions: {  }, points: {  }, paths: {  } } as const
