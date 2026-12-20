// Written by the map editor with b1-05-firstfire.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B105FirstfireNames>(...)` */
export type B105FirstfireNames =
	| 'byre'
	| 'edrin'
	| 'granary'
	| 'hall'
	| 'hearth'
	| 'sera'
	| 'tomas'
	| 'wick01'
	| 'wick02'
	| 'wick03'
	| 'wick04'
	| 'wick05'
	| 'wick06'
	| 'wickGranary'
	| 'wickHouse'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B105FirstfireCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B105FirstfireRegions =
	| 'atHall'
	| 'chase'
	| 'dyke'
	| 'fields'
	| 'meadow'
	| 'wickFarm'

/** The points of the map, for `world.map.point(...)` */
export type B105FirstfirePoints =
	| 'archers'
	| 'brannoc'
	| 'cade'
	| 'dawn'
	| 'horses'
	| 'ridersEast'
	| 'ridersNorth'
	| 'ridersSouth'

/** The paths of the map, for `world.map.path(...)` */
export type B105FirstfirePaths =
	| 'dykeRoad'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B105FirstfireLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B105FirstfireFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B105FirstfireIds = { regions: { "wickFarm": 195, "atHall": 196, "meadow": 197, "dyke": 198, "fields": 199, "chase": 200 }, points: { "brannoc": 201, "ridersNorth": 202, "ridersEast": 203, "ridersSouth": 204, "archers": 205, "dawn": 206, "horses": 207, "cade": 208 }, paths: { "dykeRoad": 1 } } as const
