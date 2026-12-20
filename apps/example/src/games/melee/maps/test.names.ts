// Written by the map editor with test.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<TestNames>(...)` */
export type TestNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type TestCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type TestRegions = never

/** The points of the map, for `world.map.point(...)` */
export type TestPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type TestPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type TestLights = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const TestIds = { regions: {  }, points: {  }, paths: {  } } as const
