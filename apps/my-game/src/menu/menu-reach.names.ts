// Written by the map editor with menu-reach.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<MenuReachNames>(...)` */
export type MenuReachNames =
	| 'bellTower'
	| 'granary'
	| 'hall'
	| 'hearth'
	| 'quay'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type MenuReachCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type MenuReachRegions = never

/** The points of the map, for `world.map.point(...)` */
export type MenuReachPoints =
	| 'hearthView'
	| 'quayView'

/** The paths of the map, for `world.map.path(...)` */
export type MenuReachPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type MenuReachLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type MenuReachFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const MenuReachIds = { regions: {  }, points: { "hearthView": 133, "quayView": 134 }, paths: {  } } as const
