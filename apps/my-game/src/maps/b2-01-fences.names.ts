// Written by the map editor with b2-01-fences.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B201FencesNames>(...)` */
export type B201FencesNames =
	| 'anneth'
	| 'edrin'
	| 'fenn'
	| 'granary'
	| 'hall'
	| 'hearth'
	| 'kraalFire'
	| 'redhandFire'
	| 'sera'
	| 'steward'
	| 'stoneMarker'
	| 'tarin'
	| 'tomas'
	| 'ysolt'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B201FencesCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B201FencesRegions =
	| 'fence01'
	| 'fence02'
	| 'fence03'
	| 'fence04'
	| 'fence05'
	| 'fence06'
	| 'fence07'
	| 'fence08'
	| 'fence09'
	| 'fence10'
	| 'flatsIn'
	| 'kraal'
	| 'meadow'
	| 'newLand'
	| 'redhandTents'

/** The points of the map, for `world.map.point(...)` */
export type B201FencesPoints =
	| 'fennStart'
	| 'ford'
	| 'kraalGate'
	| 'redhandCamp'
	| 'stone'
	| 'watchman'

/** The paths of the map, for `world.map.path(...)` */
export type B201FencesPaths =
	| 'line'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B201FencesLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B201FencesFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B201FencesIds = { regions: { "fence01": 379, "fence02": 380, "fence03": 381, "fence04": 382, "fence05": 383, "fence06": 384, "fence07": 385, "fence08": 386, "fence09": 387, "fence10": 388, "flatsIn": 658, "newLand": 659, "kraal": 660, "redhandTents": 661, "meadow": 662 }, points: { "ford": 390, "stone": 391, "redhandCamp": 663, "fennStart": 664, "watchman": 665, "kraalGate": 666 }, paths: { "line": 302 } } as const
