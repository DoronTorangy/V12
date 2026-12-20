// Written by the map editor with b1-02-saltground.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B102SaltgroundNames>(...)` */
export type B102SaltgroundNames =
	| 'anneth'
	| 'edrin'
	| 'halvan'
	| 'sera'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B102SaltgroundCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B102SaltgroundRegions =
	| 'fields'
	| 'flatsA'
	| 'flatsB'
	| 'flatsC'
	| 'hummock'
	| 'reedBank'
	| 'river'
	| 'saltMeadow'
	| 'shoalRubble'

/** The points of the map, for `world.map.point(...)` */
export type B102SaltgroundPoints =
	| 'cattle'
	| 'clerk'
	| 'hearth'
	| 'people'
	| 'pumpSite'

/** The paths of the map, for `world.map.path(...)` */
export type B102SaltgroundPaths =
	| 'dykeLine'
	| 'headlandRoad'
	| 'patrol'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B102SaltgroundLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B102SaltgroundFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B102SaltgroundIds = { regions: { "flatsA": 1, "flatsB": 2, "flatsC": 3, "hummock": 4, "reedBank": 5, "river": 6, "shoalRubble": 7, "saltMeadow": 8, "fields": 9 }, points: { "hearth": 10, "pumpSite": 11, "clerk": 12, "cattle": 13, "people": 14 }, paths: { "headlandRoad": 15, "dykeLine": 16, "patrol": 17 } } as const
