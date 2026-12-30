/** Who and what the harbour's rules go by, by the names the map has for them (`scripts/maps/harbor.ts`) */
import { type Entity, heroesOf, type Vec2, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { away, placeOf } from '../../lib/index'

/** Whose the attacks are: neither camp's, or their computer players would call them home */
export const RAID = 5

const hero = (world: World, type: string): Entity | undefined => heroesOf(world, PLAYER).find((one) => one.def.id === type)
/** (by who they are: heroes that come over from mission I bring names of their own) */
export const orsenOf = (world: World) => hero(world, 'tidesworn')
export const harrowOf = (world: World) => hero(world, 'whalebane')
export const vaelaOf = (world: World) => hero(world, 'krakenbride')

export const lampOf = (world: World): Entity | undefined => world.named('great-lamp')

/** Whether one is there, and on his feet */
export const isBy = (world: World, one: Entity | undefined, place: Vec2 | string, within: number): boolean =>
	!!one?.alive && !one.hidden && away(one.pos, placeOf(world, place)) <= within

/** Any of the player's who can walk, near a place */
export const visited = (world: World, place: string, radius: number): boolean =>
	world.query({ near: placeOf(world, place), radius, kinds: ['unit'] }).some((one) => one.owner === PLAYER)
