// Written by the map editor with b2-05-spire.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B205SpireNames>(...)` */
export type B205SpireNames =
	| 'anneth'
	| 'edrin'
	| 'glyphDoor'
	| 'ironDoor'
	| 'sera'
	| 'tarin'
	| 'throne'
	| 'ysolt'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B205SpireCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B205SpireRegions =
	| 'deepHall'
	| 'doorE'
	| 'doorW'
	| 'eastHall'
	| 'healersTower'
	| 'ironHall'
	| 'lagoon'
	| 'longWay'
	| 'pumpSite'
	| 'spire'
	| 'throneHall'
	| 'westHall'

/** The points of the map, for `world.map.point(...)` */
export type B205SpirePoints =
	| 'agentsExit'
	| 'alcove1'
	| 'alcove2'
	| 'alcove3'
	| 'alcove4'
	| 'alcove5'
	| 'alcove6'
	| 'causewayE'
	| 'causewayW'
	| 'eastHallMiddle'
	| 'iron'
	| 'westHallMiddle'

/** The paths of the map, for `world.map.path(...)` */
export type B205SpirePaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B205SpireLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B205SpireFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B205SpireIds = { regions: { "doorW": 29, "westHall": 30, "healersTower": 31, "ironHall": 32, "eastHall": 33, "doorE": 34, "throneHall": 35, "deepHall": 36, "longWay": 37, "spire": 38, "pumpSite": 39, "lagoon": 40 }, points: { "causewayW": 41, "causewayE": 42, "iron": 43, "eastHallMiddle": 44, "westHallMiddle": 45, "agentsExit": 46, "alcove1": 47, "alcove2": 48, "alcove3": 49, "alcove4": 50, "alcove5": 51, "alcove6": 52 }, paths: {  } } as const
