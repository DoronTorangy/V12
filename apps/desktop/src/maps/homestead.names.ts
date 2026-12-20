// Written by the map editor with homestead.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<HomesteadNames>(...)` */
export type HomesteadNames =
	| 'campHall'
	| 'escort1'
	| 'escort2'
	| 'hall'
	| 'hero'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type HomesteadCamps =
	| 'caravan guard'

/** The regions of the map, for `world.areas` and `enteredArea` */
export type HomesteadRegions =
	| 'caravan'
	| 'ford'
	| 'redHandCamp'

/** The points of the map, for `world.map.point(...)` */
export type HomesteadPoints =
	| 'camp'
	| 'outpost'

/** The paths of the map, for `world.map.path(...)` */
export type HomesteadPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type HomesteadLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type HomesteadFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const HomesteadIds = { regions: { "ford": 12, "caravan": 13, "redHandCamp": 20 }, points: { "outpost": 11, "camp": 19 }, paths: {  } } as const
