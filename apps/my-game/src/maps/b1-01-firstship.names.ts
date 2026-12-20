// Written by the map editor with b1-01-firstship.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B101FirstshipNames>(...)` */
export type B101FirstshipNames =
	| 'anneth'
	| 'annethBoat'
	| 'boat01'
	| 'boat02'
	| 'boat03'
	| 'boat04'
	| 'boat05'
	| 'boat06'
	| 'boat07'
	| 'boat08'
	| 'boat09'
	| 'boat10'
	| 'boat11'
	| 'boat12'
	| 'boat13'
	| 'boat14'
	| 'boat15'
	| 'boat16'
	| 'boat17'
	| 'edrin'
	| 'edrinBoat'
	| 'halvan'
	| 'patience'
	| 'sera'
	| 'tomas'
	| 'tomasBoat'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B101FirstshipCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B101FirstshipRegions =
	| 'bar'
	| 'dunes'
	| 'flats'
	| 'shoalA'
	| 'shoalB'
	| 'shoalC'
	| 'shoalD'
	| 'shoalE'
	| 'shoalF'

/** The points of the map, for `world.map.point(...)` */
export type B101FirstshipPoints =
	| 'landing'
	| 'rider'
	| 'torch01'
	| 'torch02'
	| 'torch03'
	| 'torch04'
	| 'torch05'
	| 'torch06'
	| 'torch07'
	| 'torch08'

/** The paths of the map, for `world.map.path(...)` */
export type B101FirstshipPaths =
	| 'channel'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B101FirstshipLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B101FirstshipFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B101FirstshipIds = { regions: { "shoalA": 1, "shoalB": 2, "shoalC": 3, "shoalD": 4, "shoalE": 5, "shoalF": 6, "flats": 7, "dunes": 8, "bar": 9 }, points: { "rider": 11, "torch01": 12, "torch02": 13, "torch03": 14, "torch04": 15, "torch05": 16, "torch06": 17, "torch07": 18, "torch08": 19, "landing": 20 }, paths: { "channel": 10 } } as const
