// Written by the map editor with gallery.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<GalleryNames>(...)` */
export type GalleryNames = never

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type GalleryCamps = never

/** The regions of the map, for `world.areas` and `enteredArea` */
export type GalleryRegions =
	| 'Adventurers’ gear'
	| 'Animations'
	| 'Characters'
	| 'Dungeon'
	| 'Dungeon kit'
	| 'Fantasy RTS'
	| 'Farm'
	| 'Forest'
	| 'Items'
	| 'Props'
	| 'Resources'
	| 'Skeletons’ gear'
	| 'Trees'
	| 'Village'
	| 'Weapon bits'
	| 'Weapons'

/** The points of the map, for `world.map.point(...)` */
export type GalleryPoints = never

/** The paths of the map, for `world.map.path(...)` */
export type GalleryPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type GalleryLights = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const GalleryIds = { regions: { "Fantasy RTS": 811, "Farm": 812, "Village": 813, "Forest": 814, "Dungeon kit": 815, "Trees": 816, "Dungeon": 817, "Animations": 818, "Characters": 819, "Props": 820, "Weapons": 821, "Weapon bits": 822, "Resources": 823, "Adventurers’ gear": 824, "Items": 825, "Skeletons’ gear": 826 }, points: {  }, paths: {  } } as const
