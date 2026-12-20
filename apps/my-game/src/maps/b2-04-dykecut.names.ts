// Written by the map editor with b2-04-dykecut.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B204DykecutNames>(...)` */
export type B204DykecutNames =
	| 'anneth'
	| 'caddoc'
	| 'cut1'
	| 'cut2'
	| 'edrin'
	| 'granary'
	| 'hall'
	| 'hearth'
	| 'newSluice'
	| 'oldSluice'
	| 'sera'
	| 'tomas'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B204DykecutCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B204DykecutRegions =
	| 'dyke'
	| 'fields'
	| 'kraal'
	| 'shoal'
	| 'sluices'
	| 'surf'

/** The points of the map, for `world.map.point(...)` */
export type B204DykecutPoints =
	| 'away'
	| 'brannoc'
	| 'riders'
	| 'shoalTop'
	| 'tarinRiders'

/** The paths of the map, for `world.map.path(...)` */
export type B204DykecutPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B204DykecutLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B204DykecutFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B204DykecutIds = { regions: { "fields": 440, "dyke": 441, "surf": 442, "shoal": 443, "sluices": 444, "kraal": 445 }, points: { "riders": 446, "brannoc": 447, "tarinRiders": 448, "away": 449, "shoalTop": 450 }, paths: {  } } as const
