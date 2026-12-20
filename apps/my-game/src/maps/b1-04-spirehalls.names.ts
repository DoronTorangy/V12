// Written by the map editor with b1-04-spirehalls.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B104SpirehallsNames>(...)` */
export type B104SpirehallsNames =
	| 'anneth'
	| 'boats'
	| 'edrin'
	| 'healersTable'
	| 'pole1'
	| 'pole2'
	| 'pole3'
	| 'pole4'
	| 'pole5'
	| 'pole6'
	| 'sera'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B104SpirehallsCamps =
	| 'eastCrabs'
	| 'galleryCrabs'
	| 'jarCrab'
	| 'libraryEels'
	| 'stairEels'

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B104SpirehallsRegions =
	| 'entry'
	| 'exit'
	| 'gallery1'
	| 'gallery2'
	| 'gallery3'
	| 'hallOfJars'
	| 'hole'
	| 'library'
	| 'shoal'
	| 'stairA'
	| 'stairB'
	| 'stairC'
	| 'tower'

/** The points of the map, for `world.map.point(...)` */
export type B104SpirehallsPoints =
	| 'book'
	| 'healersPage'
	| 'jar1'
	| 'jar2'
	| 'jar3'
	| 'jar4'
	| 'jar5'
	| 'jar6'

/** The paths of the map, for `world.map.path(...)` */
export type B104SpirehallsPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B104SpirehallsLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B104SpirehallsFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B104SpirehallsIds = { regions: { "shoal": 25, "tower": 26, "entry": 27, "exit": 28, "gallery1": 29, "stairA": 30, "gallery2": 31, "stairB": 32, "library": 33, "stairC": 34, "hallOfJars": 35, "gallery3": 36, "hole": 37 }, points: { "healersPage": 2, "jar1": 3, "jar2": 4, "jar3": 5, "jar4": 6, "jar5": 7, "jar6": 8, "book": 9 }, paths: {  } } as const
