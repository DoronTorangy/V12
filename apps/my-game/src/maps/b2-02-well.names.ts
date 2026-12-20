// Written by the map editor with b2-02-well.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B202WellNames>(...)` */
export type B202WellNames =
	| 'anneth'
	| 'barrel1'
	| 'barrel2'
	| 'barrel3'
	| 'barrel4'
	| 'edrin'
	| 'farmer'
	| 'market'
	| 'quill'
	| 'rider'
	| 'tarin'
	| 'tomas'
	| 'wagon1'
	| 'wagon2'
	| 'wagon3'
	| 'well'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B202WellCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B202WellRegions =
	| 'barrels'
	| 'farms'
	| 'kraal'
	| 'riderLead'
	| 'wagons'

/** The points of the map, for `world.map.point(...)` */
export type B202WellPoints =
	| 'cross'
	| 'northRoad'
	| 'redhandRoad'
	| 'tor'
	| 'traderCamp'

/** The paths of the map, for `world.map.path(...)` */
export type B202WellPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B202WellLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B202WellFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B202WellIds = { regions: { "wagons": 151, "barrels": 152, "riderLead": 153, "farms": 154, "kraal": 155 }, points: { "cross": 146, "traderCamp": 147, "northRoad": 148, "redhandRoad": 149, "tor": 150 }, paths: {  } } as const
