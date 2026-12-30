/**
 * Where everything of "The Dead Get Up" is, which its map, its rules and its films all read: the last good grass is a wheel. Its hub is the
 * oldest of the five stones, inside a ring of turf that people piled up before there was a war; the other four stand at the ends of four
 * ways, one towards each of the armies: Windhollow in the south, Brinehold in the west, Coldforge in the north, the Mothveil in the east
 */
import { cinematic, type Entity, type LineDef, type Vec2, type World } from '@v12-engine/engine'
import type { Folk } from 'folk'
import type { Speaker } from '../../../cast'
import { ALLY, ENEMY, PLAYER, RIVAL } from '../../../ids'
import type { Word } from '../../../words/en'

const at = (x: number, z: number): Vec2 => ({ x, z })

/** The seats: three armies that are each other's enemies too, and who has none any more */
export const BRINE = ENEMY
export const FORGE = RIVAL
export const MOTH = 5
export const DEAD = 6
export const KIN = ALLY
export const ARMIES = [BRINE, FORGE, MOTH] as const

/** The hub, and how far the good grass goes from it */
export const HUB = at(150, 128)
export const GRASSLAND = 68
/** The ring of turf round the hub */
export const RING = 25
export const STONES = {
	south: at(150, 82),
	west: at(102, 128),
	hub: HUB,
	north: at(150, 174),
	river: at(198, 128)
} as const
export type Stone = keyof typeof STONES
export const STONE_NAMES = Object.keys(STONES) as Stone[]

/** Windhollow's camp, and the folds behind it */
export const CAMP = at(150, 48)
/** The river's two fords: the one in the north is the way out, over the other the Mothveil come */
export const FORD = at(150, 207)
export const OVER = at(150, 232)
export const RIVER_FORD = at(221, 128)
/** Where each army comes from, and where it stands before it does */
export const FROM = { [BRINE]: at(34, 128), [FORGE]: at(150, 243), [MOTH]: at(264, 128) } as const
export const POSTS = { [BRINE]: at(66, 128), [FORGE]: at(150, 222), [MOTH]: at(240, 128) } as const
/** The bank Orsen looks on from */
export const BANK = at(60, 141)

/** The herds: where each is kept as the day begins, and which stone's grass it is driven to once that is held. The last three stay behind */
export const FOLDS: readonly Vec2[] = [at(133, 58), at(128, 49), at(134, 40), at(143, 37), at(157, 37), at(166, 40), at(172, 49), at(167, 58)]
export const GRAZING: Record<Stone, Vec2> = {
	south: at(165, 92),
	west: at(114, 143),
	hub: at(166, 139),
	north: at(134, 164),
	river: at(184, 113)
}

/** The ways from each stone to the north ford, for a herd that is driven */
export const FLIGHT: Record<Stone | 'camp', readonly Vec2[]> = {
	camp: [at(150, 66), at(157, 84), at(166, 104), at(170, 128), at(162, 152), at(155, 176), at(150, 194), FORD, OVER],
	south: [at(166, 104), at(170, 128), at(162, 152), at(155, 176), at(150, 194), FORD, OVER],
	hub: [at(157, 152), at(155, 176), at(150, 194), FORD, OVER],
	west: [at(114, 152), at(126, 172), at(140, 190), at(149, 198), FORD, OVER],
	north: [at(146, 186), at(150, 197), FORD, OVER],
	river: [at(186, 146), at(174, 168), at(160, 188), at(151, 198), FORD, OVER]
}

export const RIDER: Folk = 'hornrider'
export const torrunOf = (world: World): Entity | undefined => world.named('torrun')
export const ilkaOf = (world: World): Entity | undefined => world.named('ilka')
export const kellOf = (world: World): Entity | undefined => world.named('kell')

/** A line, by who says it; short ones are over sooner */
export const says = (speaker: Speaker, text: Word, seconds = 3): LineDef => ({ speaker, text, seconds })
/** One line on the field, for which nothing waits */
export const calls = (world: World, speaker: Speaker, text: Word, seconds = 3): void => void world.dialog.say(PLAYER, { speaker, text, seconds })
export const film = (id: string) => cinematic<undefined>(`stones.${id}`, { to: PLAYER, hold: true, wait: 'ended' })
