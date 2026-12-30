// Written by the map editor with glade.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<GladeNames>(...)` */
export type GladeNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type GladeCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type GladeRegions = never

/** The points of the map, for `world.map.point(...)` */
export type GladePoints = never

/** The paths of the map, for `world.map.path(...)` */
export type GladePaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type GladeLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type GladeFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const GladeIds = { regions: {  }, points: {  }, paths: {  } } as const
