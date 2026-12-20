// Written by the map editor with b1-03-kraal.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B103KraalNames>(...)` */
export type B103KraalNames =
	| 'anneth'
	| 'beacon'
	| 'edrin'
	| 'gate'
	| 'guestFire'
	| 'herder'
	| 'mael'
	| 'pell'
	| 'tarin'
	| 'tomas'
	| 'ysolt'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B103KraalCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B103KraalRegions =
	| 'atGate'
	| 'atHerder'
	| 'atPell'
	| 'atYsolt'
	| 'fields'
	| 'ford'
	| 'kraal'
	| 'reach'

/** The points of the map, for `world.map.point(...)` */
export type B103KraalPoints =
	| 'bird'
	| 'brannoc'
	| 'marketSite'

/** The paths of the map, for `world.map.path(...)` */
export type B103KraalPaths =
	| 'dykeLine'
	| 'fenceLine'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B103KraalLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B103KraalFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B103KraalIds = { regions: { "fields": 225, "ford": 226, "kraal": 227, "atGate": 228, "atYsolt": 229, "atHerder": 230, "atPell": 231, "reach": 232 }, points: { "brannoc": 233, "marketSite": 234, "bird": 235 }, paths: { "dykeLine": 236, "fenceLine": 237 } } as const
