import type { PlayerId } from './entity'
import { defineHook } from './hooks'
import type { GameMap } from './map'
import type { MapProblem } from './mapFields'
import type { Message } from './messages'
import type { ObjectiveDef, ObjectiveState } from './objectives'
import type { GamePack } from './packs/pack'
import type { World } from './world'

/*
 * Objectives as data on the map (campaign plan EQ3): a list kept in the map's data (`GameMap.data.objectives`), which
 * the editor's Objectives panel writes, and which the map objectives pack reads (`mapObjectives`): those given at the
 * start are each player's as the world is made from the map, the rest are given by the rules by id
 * (`giveMapObjective`). What becomes of them, done or failed, is the rules' as for any objective (`world.objectives`)
 */

/**
 * The map objectives pack's id
 *
 * @beta
 */
export const MAP_OBJECTIVES = 'core.mapObjectives'

/**
 * The key of the map's data its objectives are kept under (`GameMap.data.objectives`)
 *
 * @beta
 */
export const MAP_OBJECTIVES_KEY = 'objectives'

/**
 * An objective a map gives, as it keeps it: an objective (`ObjectiveDef`: its id, its words, whether the mission needs
 * it, more about it) and when it is given
 *
 * @beta
 */
export interface MapObjective extends ObjectiveDef {
	/**
	 * When it is given: as the game starts (`start`), to every player a person plays (`mapObjectivePlayers`), or when
	 * the rules say (`rule`: `giveMapObjective(world, id)`). Anything but `rule` is the start
	 */
	at: 'start' | 'rule'
}

/** The words of an objective as a file may hold them: a key, or a key with params */
const isWords = (text: unknown): boolean =>
	typeof text === 'string'
		? text.trim() !== ''
		: typeof text === 'object' && text !== null && typeof (text as Message).key === 'string' && (text as Message).key !== ''

/**
 * The objectives a map gives (`GameMap.data.objectives`), in the order it gives them: none for a map with none. What is
 * kept there and is no objective (no id, no words) is left out, so that a file changed by hand breaks no rule that reads
 * it; the map's checks say so (`mapObjectives`)
 *
 * @beta
 */
export function mapObjectivesOf(map: { readonly data: Readonly<Record<string, unknown>> }): MapObjective[] {
	const kept = map.data[MAP_OBJECTIVES_KEY]
	if (!Array.isArray(kept)) return []
	return kept
		.filter(
			(each): each is MapObjective => typeof each === 'object' && each !== null && typeof each.id === 'string' && each.id !== '' && isWords(each.text)
		)
		.map((each) => ({
			id: each.id,
			text: each.text,
			...(each.detail !== undefined && isWords(each.detail) && { detail: each.detail }),
			...(each.required !== undefined && { required: each.required !== false }),
			at: each.at === 'rule' ? 'rule' : 'start'
		}))
}

/**
 * Who is given a map's objective when the rules do not say (`giveMapObjective`): the map's players a person plays, not
 * those it says the computer plays or nobody does (`MapPlayer.controller`), in the order of their ids
 *
 * @beta
 */
export function mapObjectivePlayers(world: World): PlayerId[] {
	return [...world.players.values()]
		.filter((player) => !player.neutral && !player.creeps)
		.filter((player) => {
			const controller = world.map.player(player.id)?.controller
			return controller !== 'computer' && controller !== 'nobody'
		})
		.map((player) => player.id)
		.sort((a, b) => a - b)
}

/**
 * Gives players an objective of the map's, by its id (`MapObjective`): those given by a rule (`at: 'rule'`), when the
 * rules say. To every player a person plays when `players` is left out (`mapObjectivePlayers`); a player who has it
 * already keeps theirs. Its words' params and its progress go with it, as `world.objectives.add`. Throws for an id the
 * map does not have: an id in the code that is not on the map is a mistake
 *
 * @beta
 */
export function giveMapObjective(
	world: World,
	id: string,
	options: { players?: readonly PlayerId[]; params?: Message['params']; progress?: { value: number; max: number } } = {}
): ObjectiveState[] {
	const def = mapObjectivesOf(world.map).find((objective) => objective.id === id)
	if (!def) throw new Error(`The map${world.map.name ? ` "${world.map.name}"` : ''} has no objective "${id}"`)
	const { at: _at, ...objective } = def
	const given: ObjectiveState[] = []
	for (const player of options.players ?? mapObjectivePlayers(world)) {
		if (world.objectives.has(player, id)) continue
		given.push(world.objectives.add(player, objective, { params: options.params, progress: options.progress }))
	}
	return given
}

/**
 * What is wrong with a map's objectives (`GameMap.data.objectives`): one with no id or with another's, one with no
 * words, a list that is not one. Each a click away in the Objectives panel
 *
 * @beta
 */
export function checkMapObjectives(map: GameMap): MapProblem[] {
	const kept = map.data[MAP_OBJECTIVES_KEY]
	if (kept === undefined) return []
	if (!Array.isArray(kept)) return [{ message: 'The map’s objectives are not a list', error: true, rule: 'objectives' }]
	const problems: MapProblem[] = []
	const seen = new Set<string>()
	kept.forEach((each: Partial<MapObjective> | null, index) => {
		const id = typeof each?.id === 'string' ? each.id : ''
		const reveal = { panel: 'objectives', entry: id || String(index) }
		if (!id) problems.push({ message: `Objective ${index + 1} has no id`, error: true, rule: 'objective-id', reveal })
		else if (seen.has(id)) problems.push({ message: `Two objectives have the id "${id}"`, error: true, rule: 'objective-id', reveal })
		seen.add(id)
		if (!isWords(each?.text))
			problems.push({ message: `The objective "${id || index + 1}" has no words`, error: true, rule: 'objective-text', reveal })
	})
	return problems
}

/**
 * Objectives as data on the map (campaign plan EQ3): a map's objectives (`MapObjective`, kept in `GameMap.data.objectives`,
 * written by the editor's Objectives panel) given at the start to every player a person plays, as the world is made
 * from the map; those given by a rule wait for the rules (`giveMapObjective(world, id)`). Done and failed as any
 * objective is (`world.objectives.complete`, `fail`); a game that is won by them has `objectiveVictory` as its
 * `victory`. The map's checks say what is wrong with them (`checkMapObjectives`)
 *
 * @beta
 */
export function mapObjectives(): GamePack {
	const atStart = defineHook({
		hook: 'mapStart',
		id: MAP_OBJECTIVES,
		run(world) {
			for (const objective of mapObjectivesOf(world.map)) if (objective.at === 'start') giveMapObjective(world, objective.id)
		}
	})
	return { id: MAP_OBJECTIVES, hooks: [atStart], check: (map) => checkMapObjectives(map) }
}
