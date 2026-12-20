// Written by the map editor with dev.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<DevNames>(...)` */
export type DevNames =
	| 'gate'
	| 'hall'
	| 'mine'
	| 'shipyard'
	| 'tavern'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type DevCamps =
	| 'campCoast'
	| 'campHills'
	| 'campMeadow'
	| 'campMiddle'

/** The regions of the map, for `world.areas` and `enteredArea` */
export type DevRegions =
	| 'base'
	| 'coast'
	| 'graves'
	| 'hills'
	| 'hollow'
	| 'meadow'
	| 'middle'
	| 'river'

/** The points of the map, for `world.map.point(...)` */
export type DevPoints =
	| 'dryField'
	| 'ford'
	| 'tallGrass'

/** The paths of the map, for `world.map.path(...)` */
export type DevPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type DevLights =
	| 'gateBrazier'
	| 'gateBrazier'
	| 'gateSpot'
	| 'gateSpot'
	| 'lantern'
	| 'lantern'
	| 'lantern'
	| 'lantern'
	| 'middleSpot'
	| 'middleSpot'
	| 'middleSpot'
	| 'middleSpot'

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type DevFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const DevIds = { regions: { "hills": 35, "river": 37, "coast": 44, "base": 100, "meadow": 116, "hollow": 120, "middle": 152, "graves": 173 }, points: { "ford": 38, "tallGrass": 117, "dryField": 118 }, paths: {  } } as const
