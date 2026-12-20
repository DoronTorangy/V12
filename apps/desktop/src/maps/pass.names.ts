// Written by the map editor with pass.vgmap.json, anew with every save: not to be changed by hand

/** What is named on the map, for `world.named<PassNames>(...)` */
export type PassNames =
	| 'guard1'
	| 'guard2'
	| 'guard3'
	| 'hero'
	| 'prisoner1'
	| 'prisoner2'
	| 'prisoner3'
	| 'trader'
	| 'warlord'

/** The camps that are named on the map, for `campNamed(world, ...)` */
export type PassCamps =
	| 'cell guard'

/** The regions of the map, for `world.areas` and `enteredArea` */
export type PassRegions =
	| 'cells'
	| 'gate'
	| 'yard'

/** The points of the map, for `world.map.point(...)` */
export type PassPoints =
	| 'back'
	| 'hold'

/** The paths of the map, for `world.map.path(...)` */
export type PassPaths = never

/** The lights of the map that are named, for `client.lights.named(...)` */
export type PassLights = never

/** The effects of the map that are named, for `client.mapFx.named(...)` */
export type PassFx = never

/** The ids of the regions, points and paths by name: what a field that names one keeps (it is handed the name) */
export const PassIds = { regions: { "gate": 5, "yard": 8, "cells": 15 }, points: { "hold": 7, "back": 22 }, paths: {  } } as const
