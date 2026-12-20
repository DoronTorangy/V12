import type { Entity, PlayerId } from './entity'
import { exactMath } from './exactMath'
import { dist, type Vec2 } from './math'
import type { World } from './world'

/*
 * What a player starts a map with (campaign plan RC1): a hall and workers put down at their start location, for players
 * the map places nothing for. As data (`StartingBaseData`: the hall, the workers, what else, all by unit type id, which is
 * what a race made in the editor's Data panel has, and what `checkRaces` can check), or as code (`StartingBaseCode`: a
 * function that puts down whatever it likes). `startingBase` is what the data form does, for code to call as well
 */

/**
 * A start in code: puts down a base at the start location, whatever it likes
 *
 * @beta
 */
export interface StartingBaseCode {
	/** Puts down a base at the start location. Only for players the map places nothing for */
	spawn(world: World, player: PlayerId, at: Vec2): void
}

/**
 * A start as data: a hall at the start location and workers on the side of the closest gold mine, as in a classic melee
 * game (`startingBase` puts it down). Every id is a unit type of the game's (`checkRaces` says where one is not)
 *
 * @beta
 */
export interface StartingBaseData {
	/** The unit type put down at the start location: a town hall */
	hall: string
	/** The workers put down beside it, facing the closest gold mine */
	workers: { type: string; count: number }
	/** What else is put down with the workers, in the same row after them: a race's first fighter */
	units?: { type: string; count: number }[]
	/**
	 * What the race builds on the closest gold mine to gather it, put down there already standing (the undead's cursed
	 * mine). With it, the closest mine is found at any distance; without, the workers face a mine within 20 cells
	 */
	onMine?: string
	/** How far from the hall the workers stand: 5 cells when left out */
	distance?: number
	/** The angle between two workers in the row, in radians: 0.35 when left out */
	spread?: number
}

/**
 * What each player gets at the beginning of a game on a map, for players the map places nothing for: as data
 * (`StartingBaseData`: a hall, workers and what else by unit type, editable in the Data panel) or as code (`StartingBaseCode`). What
 * they start with of each resource is in its `ResourceDef`
 *
 * @beta
 */
export type StartingBase = StartingBaseCode | StartingBaseData

/** Whether a start is the data form */
export const isStartingBaseData = (start: StartingBase): start is StartingBaseData => !('spawn' in start)

/** How far the workers stand from their hall, and the angle between two of them, when the data does not say */
const DISTANCE = 5
const SPREAD = 0.35

/**
 * Puts down what a start as data says (`StartingBaseData`): the hall at the point, what the race builds on the closest gold
 * mine (`onMine`) on it, and the workers and the other units in a row on the side of the hall that faces the mine,
 * facing it. With no mine in reach, the row faces north. A classic melee start; a race's `start` as data does this
 *
 * @beta
 */
export function placeStartingBase(world: World, player: PlayerId, at: Vec2, start: StartingBaseData): void {
	const hall = world.spawn(start.hall, player, at)
	let nearest: Entity | undefined
	for (const entity of world.entities.values()) {
		if (entity.def.resource?.id !== 'gold') continue
		if (!nearest || dist(entity.pos, hall.pos) < dist(nearest.pos, hall.pos)) nearest = entity
	}
	// the workers face a mine within 20 cells; a race that gathers at a building of its own puts that on the closest one at any distance
	const mine = nearest && (dist(nearest.pos, hall.pos) <= 20 || start.onMine) ? nearest : undefined
	if (mine && start.onMine) world.spawn(start.onMine, player, mine.pos)
	const angle = mine ? exactMath.atan2(mine.pos.x - hall.pos.x, mine.pos.z - hall.pos.z) : 0
	const types: string[] = []
	for (const { type, count } of [start.workers, ...(start.units ?? [])]) for (let i = 0; i < count; i++) types.push(type)
	const distance = start.distance ?? DISTANCE
	const spread = start.spread ?? SPREAD
	types.forEach((type, i) => {
		const side = (i - (types.length - 1) / 2) * spread
		world.spawn(
			type,
			player,
			{ x: hall.pos.x + exactMath.sin(angle + side) * distance, z: hall.pos.z + exactMath.cos(angle + side) * distance },
			{ facing: angle }
		)
	})
}

/**
 * Puts down a player's start at a point, whichever form it is in: the code's `spawn`, or the base the data describes
 * (`startingBase`). Nothing for no start
 *
 * @beta
 */
export function spawnStartingBase(world: World, start: StartingBase | undefined, player: PlayerId, at: Vec2): void {
	if (!start) return
	if (isStartingBaseData(start)) placeStartingBase(world, player, at, start)
	else start.spawn(world, player, at)
}

/** The unit type ids a start as data names, each with where it is said (`start.hall`, `startingBase.units[1].type`); none for code */
export function startIds(start: StartingBase | undefined): { where: string; id: string }[] {
	if (!start || !isStartingBaseData(start)) return []
	const out = [
		{ where: 'startingBase.hall', id: start.hall },
		{ where: 'startingBase.workers.type', id: start.workers.type },
		...(start.units ?? []).map((unit, index) => ({ where: `startingBase.units[${index}].type`, id: unit.type }))
	]
	if (start.onMine !== undefined) out.push({ where: 'startingBase.onMine', id: start.onMine })
	return out
}
