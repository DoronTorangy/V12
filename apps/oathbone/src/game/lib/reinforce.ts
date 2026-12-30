/**
 * Units that come in: a band at a place, in ranks, going where they are told, or standing where they came.
 *
 *     reinforce(world, { player: PLAYER, units: { shoalguard: 4, barbcaster: 3 }, at: 'pier' })
 *     reinforce(world, { player: ENEMY, units: { shardrunner: 6 }, at: 'northRoad', to: 'gate' }) // fights its way there
 *
 * An enemy's band is larger on hard and smaller on easy (`NUMBERS`), unless `exact` is set. Gives the units
 */
import { type Entity, exactMath, type PlayerId, type World } from '@v12-engine/engine'
import { type Folk } from 'folk'
import { PLAYER } from '../../ids'
import { difficultyOf, NUMBERS } from '../difficulty'
import { order, type Place, placeOf } from './units'

export type Band = Partial<Record<Folk, number>>

export interface Reinforcements {
	player: PlayerId
	units: Band
	at: Place
	/** Where they go, fighting what they meet; `peaceful`: walking past it */
	to?: Place
	peaceful?: boolean
	/** The way they face as they come, in radians: towards where they go when left out */
	facing?: number
	exact?: boolean
}

/** How far they stand from one another, and how many in a rank */
const STEP = 1.6
const RANK = 5

/** How many of each come, by the difficulty: at least one of each that was named */
export function bandOf(world: World, player: PlayerId, units: Band, exact = false): [Folk, number][] {
	const times = exact || !world.areEnemies(player, PLAYER) ? 1 : NUMBERS[difficultyOf(world)].enemies
	return (Object.entries(units) as [Folk, number][]).map(([type, count]) => [type, count && Math.max(1, Math.round(count * times))])
}

export function reinforce(world: World, { player, units, at, to, peaceful, facing, exact }: Reinforcements): Entity[] {
	const from = placeOf(world, at)
	const goal = to === undefined ? undefined : placeOf(world, to)
	const towards = facing ?? (goal ? exactMath.atan2(goal.x - from.x, goal.z - from.z) : 0)
	const [ahead, aside] = [
		{ x: exactMath.sin(towards), z: exactMath.cos(towards) },
		{ x: exactMath.cos(towards), z: -exactMath.sin(towards) }
	]
	const made: Entity[] = []
	for (const [type, count] of bandOf(world, player, units, exact)) {
		for (let i = 0; i < count; i++) {
			const [across, back] = [((made.length % RANK) - (RANK - 1) / 2) * STEP, Math.floor(made.length / RANK) * STEP]
			const x = from.x + aside.x * across - ahead.x * back
			const z = from.z + aside.z * across - ahead.z * back
			made.push(world.spawn(type, player, { x, z }, { facing: towards }))
		}
	}
	if (goal) order(world, made, { type: peaceful ? 'move' : 'attackMove', point: goal })
	return made
}
