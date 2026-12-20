// Written by the map editor with b1-08-compact.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B108CompactNames>(...)` */
export type B108CompactNames =
	| 'anneth'
	| 'edrin'
	| 'halvan'
	| 'kesh'
	| 'keshAwning'
	| 'pavilion'
	| 'prefect'
	| 'sera'
	| 'stone'
	| 'tarin'
	| 'tomas'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B108CompactCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B108CompactRegions =
	| 'eastBank'
	| 'island'
	| 'legion'
	| 'reachBank'
	| 'reedsDown'
	| 'reedsUp'
	| 'tomasReeds'

/** The points of the map, for `world.map.point(...)` */
export type B108CompactPoints =
	| 'brannoc'
	| 'garrick'
	| 'headlandRoad'
	| 'retreat'
	| 'riders'

/** The paths of the map, for `world.map.path(...)` */
export type B108CompactPaths =
	| 'gravel'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B108CompactLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B108CompactFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B108CompactIds = { regions: { "island": 73, "reachBank": 74, "eastBank": 75, "reedsUp": 76, "reedsDown": 77, "tomasReeds": 78, "legion": 79 }, points: { "brannoc": 80, "riders": 81, "garrick": 82, "retreat": 83, "headlandRoad": 84 }, paths: { "gravel": 1 } } as const
