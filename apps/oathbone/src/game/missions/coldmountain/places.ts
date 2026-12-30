/** Who and where, for all the parts of the mission: the seats only this map has, its people by name, small questions of the ground */
import { areaShapeOf, type Entity, inShape, type Vec2, type World } from '@v12-engine/engine'
import { PLAYER } from '../../../ids'
import { away, isSomeone } from '../../lib/index'

/** Whom the mission moves itself, so that no computer takes them off their posts: the gates' guards with Ashka, and what comes out of the dark */
export const GUARD = 5
export const DUSK = 6

export const TEAM = { player: 1, mountain: 2, dusk: 3 }

/** Orsen's own, who came up here with him */
export const COMPANIONS = ['orsen', 'vaela', 'torrun', 'sylie'] as const

export const orsenOf = (world: World): Entity | undefined => world.named('orsen')
export const ashkaOf = (world: World): Entity | undefined => world.named('ashka')
export const malcorOf = (world: World): Entity | undefined => world.named('malcor')

export function within(world: World, region: string): (at: Vec2) => boolean {
	const shape = areaShapeOf({ region }, world.map.regions)
	return (at) => !!shape && inShape(shape, at)
}

/** Those of a player who fight or can be hurt, in a region of the map */
export function peopleIn(world: World, owner: number, region: string): Entity[] {
	const inside = within(world, region)
	return world.find({ owner }).filter((one) => isSomeone(one) && !one.hidden && inside(one.pos))
}

/** The player's near a place, those on their feet */
export const ownNear = (world: World, at: Vec2, radius: number): Entity[] =>
	world.find({ owner: PLAYER }).filter((one) => isSomeone(one) && !one.hidden && away(one.pos, at) <= radius)

/** What is left of one, 0 to 1 */
export const partOf = (one: Entity | undefined): number => (one?.alive ? one.health / one.maxHealth : 0)

export const spot = (world: World, name: string): Vec2 => {
	const { x, z } = world.map.point(name)
	return { x, z }
}
