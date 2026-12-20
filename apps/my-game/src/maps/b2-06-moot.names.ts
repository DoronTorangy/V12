// Written by the map editor with b2-06-moot.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B206MootNames>(...)` */
export type B206MootNames =
	| 'anneth'
	| 'brannoc'
	| 'edrin'
	| 'fire'
	| 'moss'
	| 'rook'
	| 'stone'
	| 'tallow'
	| 'tallowWife'
	| 'tarin'
	| 'tomas'
	| 'vesk'
	| 'ysolt'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B206MootCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B206MootRegions =
	| 'campHarrow'
	| 'campMoss'
	| 'campRedhand'
	| 'campTallow'
	| 'campVesk'
	| 'ring'
	| 'tor'
	| 'ysoltTent'

/** The points of the map, for `world.map.point(...)` */
export type B206MootPoints =
	| 'redhandAway'
	| 'tomasCamp'
	| 'torFoot'

/** The paths of the map, for `world.map.path(...)` */
export type B206MootPaths =
	| 'torRoad'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B206MootLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B206MootFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B206MootIds = { regions: { "tor": 140, "ring": 141, "ysoltTent": 142, "campHarrow": 143, "campMoss": 144, "campTallow": 145, "campVesk": 146, "campRedhand": 147 }, points: { "torFoot": 148, "tomasCamp": 149, "redhandAway": 150 }, paths: { "torRoad": 2 } } as const
