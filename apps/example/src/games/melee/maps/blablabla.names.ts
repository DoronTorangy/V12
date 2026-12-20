// Written by the map editor with blablabla.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<BlablablaNames>(...)` */
export type BlablablaNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type BlablablaCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type BlablablaRegions = never

/** The points of the map, for `world.map.point(...)` */
export type BlablablaPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type BlablablaPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type BlablablaLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type BlablablaFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const BlablablaIds = { regions: {  }, points: {  }, paths: {  } } as const
