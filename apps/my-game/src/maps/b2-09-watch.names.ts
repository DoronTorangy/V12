// Written by the map editor with b2-09-watch.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B209WatchNames>(...)` */
export type B209WatchNames =
	| 'beacon1'
	| 'beacon2'
	| 'beacon3'
	| 'caddoc'
	| 'hesk'
	| 'tarin'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B209WatchCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B209WatchRegions =
	| 'bog'
	| 'graves'
	| 'kraal1'
	| 'kraal2'
	| 'kraal3'
	| 'meadow'
	| 'moorEdge'

/** The points of the map, for `world.map.point(...)` */
export type B209WatchPoints =
	| 'bandStart'
	| 'cross'
	| 'dropped1'
	| 'dropped2'
	| 'dropped3'
	| 'farBank'
	| 'tarinLeaves'

/** The paths of the map, for `world.map.path(...)` */
export type B209WatchPaths =
	| 'bandPath'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B209WatchLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B209WatchFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B209WatchIds = { regions: { "graves": 434, "meadow": 435, "moorEdge": 436, "bog": 437, "kraal1": 438, "kraal2": 439, "kraal3": 440 }, points: { "cross": 441, "farBank": 442, "tarinLeaves": 443, "dropped1": 444, "dropped2": 445, "dropped3": 446, "bandStart": 447 }, paths: { "bandPath": 91 } } as const
