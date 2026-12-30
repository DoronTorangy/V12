/** What the parts of mission III speak of alike: the five stones by their names on the map, who holds how many, and a few people */
import { cinematic, type Entity, type LineDef, type World } from '@v12-engine/engine'
import type { Speaker } from '../../../cast'
import { ENEMY, PLAYER } from '../../../ids'
import type { Word } from '../../../words/en'
import { away, isSomeone, type Place, placeOf, stonesOf } from '../../lib/index'

export const STONES = ['cairn', 'kites', 'giant', 'ford', 'fold'] as const
export type Stone = (typeof STONES)[number]
/** How many of the five it takes to call the storm down */
export const NEEDED = 4

export const held = (world: World): number => stonesOf(world, PLAYER).length
export const theirs = (world: World): number => stonesOf(world, ENEMY).length

/** Whether somebody of the player's stands within so far of a place */
export const near = (world: World, place: Place, reach: number): boolean => {
	const at = placeOf(world, place)
	return world.query({ near: at, radius: reach, owner: PLAYER, kinds: ['unit'], where: isSomeone }).length > 0
}

/** The stone nearest a place, of those given */
export const nearestOf = (world: World, names: readonly string[], to: Place): string | undefined => {
	const from = placeOf(world, to)
	return [...names].sort((a, b) => away(placeOf(world, a), from) - away(placeOf(world, b), from))[0]
}

export const heroOfType = (world: World, type: string): Entity | undefined => world.find({ owner: PLAYER, type })[0]

/** A line, by who says it; short ones are over sooner */
export const says = (speaker: Speaker, text: Word, seconds = 3): LineDef => ({ speaker, text, seconds })

/** A film of the mission, and a wait for its end. For the player alone: nobody else at this table has a screen to see it end on */
export const film = (id: string) => cinematic<undefined>(`windsteads.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
