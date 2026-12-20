// Written by the map editor with b2-07-harvest.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B207HarvestNames>(...)` */
export type B207HarvestNames =
	| 'anneth'
	| 'bellTower'
	| 'caddoc'
	| 'edrin'
	| 'granary'
	| 'hall'
	| 'hearth'
	| 'hospital'
	| 'lira'
	| 'mael'
	| 'mill'
	| 'quayPier'
	| 'school'
	| 'sera'
	| 'tomas'
	| 'wren'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B207HarvestCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B207HarvestRegions =
	| 'dyke'
	| 'fields'
	| 'moorEdge'
	| 'quay'

/** The points of the map, for `world.map.point(...)` */
export type B207HarvestPoints =
	| 'brannoc'
	| 'quayLanding'
	| 'riderAway'
	| 'riders1'
	| 'riders2'
	| 'riders3'
	| 'riders4'
	| 'riders5'
	| 'riders6'
	| 'ship'
	| 'tarinRiders'

/** The paths of the map, for `world.map.path(...)` */
export type B207HarvestPaths =
	| 'line'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B207HarvestLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B207HarvestFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B207HarvestIds = { regions: { "fields": 658, "dyke": 659, "moorEdge": 660, "quay": 661 }, points: { "riders1": 662, "riders2": 663, "riders3": 664, "riders4": 665, "riders5": 666, "riders6": 667, "brannoc": 668, "tarinRiders": 669, "ship": 670, "quayLanding": 671, "riderAway": 672 }, paths: { "line": 522 } } as const
