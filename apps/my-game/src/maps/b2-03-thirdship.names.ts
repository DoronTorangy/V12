// Written by the map editor with b2-03-thirdship.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B203ThirdshipNames>(...)` */
export type B203ThirdshipNames =
	| 'anneth'
	| 'edrin'
	| 'galley1'
	| 'galley2'
	| 'galley3'
	| 'halvan'
	| 'ivory'
	| 'quayPier'
	| 'sera'
	| 'tomas'
	| 'tower'
	| 'vey'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B203ThirdshipCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B203ThirdshipRegions =
	| 'fogBanks'
	| 'shoals'

/** The points of the map, for `world.map.point(...)` */
export type B203ThirdshipPoints =
	| 'ivoryRock'
	| 'quay'
	| 'quayLanding'
	| 'resolve'

/** The paths of the map, for `world.map.path(...)` */
export type B203ThirdshipPaths =
	| 'channel'
	| 'galley1Loop'
	| 'galley2Loop'
	| 'galley3Loop'
	| 'veyLoop'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B203ThirdshipLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B203ThirdshipFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B203ThirdshipIds = { regions: { "shoals": 45, "fogBanks": 46 }, points: { "resolve": 41, "quay": 42, "quayLanding": 43, "ivoryRock": 44 }, paths: { "channel": 1, "galley1Loop": 37, "galley2Loop": 38, "galley3Loop": 39, "veyLoop": 40 } } as const
