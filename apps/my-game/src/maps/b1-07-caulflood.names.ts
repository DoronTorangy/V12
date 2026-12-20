// Written by the map editor with b1-07-caulflood.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B107CaulfloodNames>(...)` */
export type B107CaulfloodNames =
	| 'anneth'
	| 'beacon'
	| 'bridge'
	| 'edrin'
	| 'hall'
	| 'hearth'
	| 'mael'
	| 'sera'
	| 'tarin'
	| 'tomas'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B107CaulfloodCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B107CaulfloodRegions =
	| 'bridgeDeck'
	| 'eastBank'
	| 'floodH1'
	| 'floodH2'
	| 'floodH3'
	| 'floodH4'
	| 'hummock'
	| 'kraal'
	| 'reachFields'
	| 'tor'

/** The points of the map, for `world.map.point(...)` */
export type B107CaulfloodPoints =
	| 'boats'
	| 'brannoc'
	| 'breach1'
	| 'breach2'
	| 'breach3'
	| 'clerk'
	| 'herd'
	| 'legion'

/** The paths of the map, for `world.map.path(...)` */
export type B107CaulfloodPaths =
	| 'headlandRoad'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B107CaulfloodLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B107CaulfloodFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B107CaulfloodIds = { regions: { "floodH1": 1, "floodH2": 2, "floodH3": 3, "floodH4": 4, "reachFields": 223, "bridgeDeck": 259, "hummock": 263, "kraal": 264, "tor": 265, "eastBank": 266 }, points: { "breach1": 224, "breach2": 225, "breach3": 226, "boats": 233, "clerk": 261, "legion": 262, "brannoc": 267, "herd": 268 }, paths: { "headlandRoad": 258 } } as const
