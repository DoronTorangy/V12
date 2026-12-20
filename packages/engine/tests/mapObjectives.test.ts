/**
 * Objectives as data on the map (campaign plan EQ3): the map's objectives given at the start to the players a person
 * plays as the world is made from the map, those of a rule given by id, kept in a save, and what the map's checks say
 * of them
 */
import {
	checkMapObjectives,
	createMap,
	createWorldFromMap,
	type GameMap,
	type Rules,
	giveMapObjective,
	loadWorld,
	type MapObjective,
	mapObjectives,
	mapObjectivesOf,
	saveWorld
} from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const OBJECTIVES: MapObjective[] = [
	{ id: 'm.raze', text: 'obj.raze', detail: 'obj.raze.detail', at: 'start' },
	{ id: 'm.caravan', text: { key: 'obj.caravan', params: { gold: 200 } }, required: false, at: 'start' },
	{ id: 'm.gate', text: 'obj.gate', at: 'rule' }
]

const game = (): Rules => ({ ...fixtureGame(), packs: [mapObjectives()] })

/** Three players: two people and the computer */
function mapWith(objectives: unknown): GameMap {
	const map = createMap({ width: 32, depth: 32, players: 3 })
	map.players[2].controller = 'computer'
	map.data.objectives = objectives
	return map
}

describe('the objectives of a map', () => {
	it('are given at the start to every player a person plays, in the map’s order; a rule’s wait for the rules', async () => {
		const world = await createWorldFromMap({ map: mapWith(OBJECTIVES), rules: game(), seed: 1 })
		for (const player of [1, 2])
			expect(world.objectives.of(player)).toEqual([
				{ id: 'm.raze', text: { key: 'obj.raze' }, required: true, status: 'open', detail: { key: 'obj.raze.detail' } },
				{ id: 'm.caravan', text: { key: 'obj.caravan', params: { gold: 200 } }, required: false, status: 'open' }
			])
		expect(world.objectives.of(3)).toEqual([])
		// a rule's, by id: to the people, a player who has it keeps theirs; to whom the code says
		expect(giveMapObjective(world, 'm.gate', { players: [1] }).map((objective) => objective.id)).toEqual(['m.gate'])
		expect(giveMapObjective(world, 'm.gate', { params: { left: 3 } })).toEqual([
			{ id: 'm.gate', text: { key: 'obj.gate', params: { left: 3 } }, required: true, status: 'open' }
		])
		expect(world.objectives.has(2, 'm.gate')).toBe(true)
		expect(() => giveMapObjective(world, 'm.nothing')).toThrow(/no objective "m.nothing"/)
		// kept in a save, given again by nobody as it loads
		const loaded = await loadWorld(await saveWorld(world), { rules: game() })
		expect(loaded.objectives.of(1).map((objective) => objective.id)).toEqual(['m.raze', 'm.caravan', 'm.gate'])
		world.dispose()
		loaded.dispose()
	})

	it('are given by no one in a game without the pack', async () => {
		const world = await createWorldFromMap({ map: mapWith(OBJECTIVES), rules: fixtureGame(), seed: 1 })
		expect(world.objectives.of(1)).toEqual([])
		expect(giveMapObjective(world, 'm.gate', { players: [1] })).toHaveLength(1)
		world.dispose()
	})

	it('are read leaving out what is no objective, and checked', () => {
		const kept = [...OBJECTIVES, { id: 'm.raze', text: 'again' }, { text: 'no id' }, { id: 'm.mute' }, 'a word']
		expect(mapObjectivesOf({ data: { objectives: kept } }).map((objective) => `${objective.id}:${objective.at}`)).toEqual([
			'm.raze:start',
			'm.caravan:start',
			'm.gate:rule',
			'm.raze:start'
		])
		expect(mapObjectivesOf({ data: {} })).toEqual([])
		const problems = checkMapObjectives(mapWith(kept))
		expect(problems.map((problem) => `${problem.rule}: ${problem.message}`)).toEqual([
			'objective-id: Two objectives have the id "m.raze"',
			'objective-id: Objective 5 has no id',
			'objective-text: The objective "m.mute" has no words',
			'objective-id: Objective 7 has no id',
			'objective-text: The objective "7" has no words'
		])
		expect(problems[0].reveal).toEqual({ panel: 'objectives', entry: 'm.raze' })
		expect(checkMapObjectives(mapWith({ not: 'a list' }))[0].rule).toBe('objectives')
		expect(checkMapObjectives(mapWith(OBJECTIVES))).toEqual([])
	})
})
