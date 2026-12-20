// Written by the map editor with b1-06-queensgift.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<B106QueensgiftNames>(...)` */
export type B106QueensgiftNames =
	| 'agent01'
	| 'agent02'
	| 'agent03'
	| 'agent04'
	| 'agent05'
	| 'agent06'
	| 'anneth'
	| 'edrin'
	| 'galley'
	| 'hall'
	| 'hearth'
	| 'pell'
	| 'sera'
	| 'sluice01'
	| 'sluice02'
	| 'sluice03'
	| 'sluice04'
	| 'sluice05'
	| 'sluice06'
	| 'sluice07'
	| 'sluice08'
	| 'sluice09'
	| 'sluice10'
	| 'sluice11'
	| 'sluice12'
	| 'tomas'
	| 'wickDog2'
	| 'wickDogs'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type B106QueensgiftCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type B106QueensgiftRegions =
	| 'fields01'
	| 'fields02'
	| 'fields03'
	| 'fields04'
	| 'fields05'
	| 'fields06'
	| 'fields07'
	| 'fields08'
	| 'fields09'
	| 'fields10'
	| 'fields11'
	| 'fields12'
	| 'hallYard'
	| 'reeds'
	| 'sea'

/** The points of the map, for `world.map.point(...)` */
export type B106QueensgiftPoints =
	| 'gangplank'

/** The paths of the map, for `world.map.path(...)` */
export type B106QueensgiftPaths =
	| 'dyke'

/** The lights of the map that are named, for `client.lights.named(...)` */
export type B106QueensgiftLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type B106QueensgiftFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const B106QueensgiftIds = { regions: { "fields01": 491, "fields02": 492, "fields03": 493, "fields04": 494, "fields05": 495, "fields06": 496, "fields07": 497, "fields08": 498, "fields09": 499, "fields10": 500, "fields11": 501, "fields12": 502, "reeds": 503, "hallYard": 545, "sea": 546 }, points: { "gangplank": 512 }, paths: { "dyke": 490 } } as const
