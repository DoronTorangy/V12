// Written by the map editor with cine2.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<Cine2Names>(...)` */
export type Cine2Names = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type Cine2Camps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type Cine2Regions = never

/** The points of the map, for `world.map.point(...)` */
export type Cine2Points = never

/** The paths of the map, for `world.map.path(...)` */
export type Cine2Paths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type Cine2Lights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type Cine2Fx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const Cine2Ids = { regions: {  }, points: {  }, paths: {  } } as const
