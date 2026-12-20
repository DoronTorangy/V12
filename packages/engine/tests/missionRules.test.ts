/**
 * Mission rules as data (campaign plan MS1): the rules a map keeps run by the mission rules pack: each action of the
 * closed set, a condition of the computer players' language asked as a player, once against every time and every so
 * often, a save mid-mission keeping a timer and what fired, the same seed the same game, and what the map's checks say
 */
import {
	type CinematicCue,
	checkMissionRules,
	createMap,
	createWorldFromMap,
	definePrefab,
	type EventKey,
	type GameMap,
	type Rules,
	lineSaid,
	loadWorld,
	mapObjectives,
	type MissionRule,
	missionRulesOf,
	missionRuleState,
	ruleFired,
	saveWorld,
	tellRules,
	type World
} from '@v12-engine/engine'
import { type Brain, defineBrain, missionRules } from '@v12-engine/engine/ai'
import { fixtureGame, run, worldHash } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const watch = definePrefab({ id: 'm.watch', contents: { objects: [{ type: 'soldier', owner: 'owner', x: 0, z: 0 }] } })

const game = (own?: MissionRule[]): Rules => ({
	...fixtureGame(),
	prefabs: [watch],
	packs: [mapObjectives(), missionRules(own ? { rules: own } : {})]
})

/** Three players, two people and the computer; a soldier of the first's standing in the region "gate" from the start */
function mapWith(rules: unknown): GameMap {
	const map = createMap({ width: 64, depth: 64, players: 3 })
	map.players[2].controller = 'computer'
	map.regions.push({ id: 1, name: 'gate', shape: { kind: 'rect', x: 10, z: 10, width: 6, depth: 6 } })
	map.points.push({ id: 2, name: 'camp', x: 40, z: 40, facing: 0 })
	map.objects.push({ id: 3, type: 'soldier', owner: 1, x: 10, z: 10, facing: 0, scale: 1, name: 'watchman' })
	map.data.objectives = [
		{ id: 'm.hold', text: 'obj.hold', at: 'start' },
		{ id: 'm.gate', text: 'obj.gate', at: 'rule' }
	]
	map.data.rules = rules
	return map
}

const made = (rules: unknown, seed = 1, own?: MissionRule[]) => createWorldFromMap({ map: mapWith(rules), rules: game(own), seed })

const cinematicCued: EventKey<CinematicCue> = { id: 'cinematicCue' }

describe('the rules of a map', () => {
	it('do each action of the closed set as their condition turns true', async () => {
		const world = await made([
			{
				id: 'r.gate',
				when: { region: { name: 'gate' } },
				once: true,
				do: [
					{ objective: { id: 'm.gate' } },
					{ say: { speaker: 'm.commander', text: 'line.gate', seconds: 3, unit: 'gatekeeper', emotion: 'stern' } },
					{ cinematic: { id: 'm.intro', to: [1] } },
					{ spawn: { prefab: 'm.watch', at: 'camp', owner: 2 } },
					{ tell: { computer: 3, word: 'attack', data: { at: 'gate' } } },
					{ relation: { a: 1, b: 2, how: 'ally' } },
					{ timer: { id: 'bell', seconds: 2, label: 'timer.bell' } }
				]
			},
			{ id: 'r.bell', when: { told: 'bell' }, do: [{ objective: { id: 'm.gate', do: 'complete' } }, { win: true }] },
			{ id: 'r.lose', as: 2, when: { objective: { id: 'm.hold', status: 'failed' } }, do: [{ lose: { to: [2] } }] }
		])
		world.computers.seat(3, { brain: defineBrain({ id: 'm.camp', modules: [] }) })
		const said: string[] = []
		const cued: string[] = []
		const fired: string[] = []
		world.events.on(lineSaid, (line) =>
			said.push(`${line.speaker}${line.unit ? ` (${line.unit}, ${line.emotion})` : ''}: ${line.text.key} to ${line.to?.join(',') ?? 'everyone'}`)
		)
		world.events.on(cinematicCued, (cue) => cued.push(`${cue.id} to ${cue.to?.join(',') ?? 'everyone'}`))
		world.events.on(ruleFired, ({ rule }) => fired.push(rule))
		world.objectives.fail(2, 'm.hold')
		expect(world.sides.allies(1, 2)).toBe(false)
		run(world, 1.5)
		expect(fired).toEqual(['r.gate', 'r.lose'])
		expect(missionRuleState(world, 'r.gate')).toEqual({ holds: true, count: 1, fired: 3 })
		// the objective given to the people, the line said to them, the cinematic played to whom it says
		expect(world.objectives.of(1).map((objective) => `${objective.id}:${objective.status}`)).toEqual(['m.hold:open', 'm.gate:open'])
		expect(world.objectives.has(2, 'm.gate')).toBe(true)
		// said by a unit of the map's, in a mood: its face talks in the portrait box (DL1)
		expect(said).toEqual(['m.commander (gatekeeper, stern): line.gate to 1,2'])
		expect(cued).toEqual(['m.intro to 1'])
		// a soldier of the second player's at the camp, the computer told, the two allies, a timer on the first's screen
		const spawned = [...world.units.values()].filter((entity) => entity.def.id === 'soldier' && entity.owner === 2)
		expect(spawned.map((entity) => [Math.round(entity.pos.x), Math.round(entity.pos.z)])).toEqual([[40, 40]])
		expect((world.computers.get(3)!.computer as Brain).told('attack').map((told) => told.data)).toEqual([{ at: 'gate' }])
		expect(world.sides.allies(1, 2)).toBe(true)
		expect(world.timers.list().map((timer) => timer.timer)).toEqual(['core.missionRules.timer'])
		expect(world.timers.shownTo(1).map((timer) => timer.label.key)).toEqual(['timer.bell'])
		// the second player out, the game on
		expect(world.player(2).defeated).toBe(true)
		expect(world.winner).toBeNull()
		// the bell rings: the rules are told, the objective done, the game won by the first's team
		run(world, 3)
		expect(fired).toEqual(['r.gate', 'r.lose', 'r.bell'])
		expect(world.objectives.of(1).find((objective) => objective.id === 'm.gate')?.status).toBe('done')
		expect(world.winner).toBe(world.player(1).team)
		expect(world.timers.list()).toEqual([])
		expect(world.timers.shownTo(1)).toEqual([])
		world.dispose()
	})

	it('fire once, or each time their condition turns true, or again every so often while it holds', async () => {
		const world = await made([
			{ id: 'r.once', when: { told: 'ping' }, once: true, do: [{ say: { speaker: 's', text: 'once' } }] },
			{ id: 'r.each', when: { told: 'ping' }, do: [{ say: { speaker: 's', text: 'each' } }] },
			{ id: 'r.every', when: { time: { after: 0 } }, every: 1, do: [{ say: { speaker: 's', text: 'every' } }] },
			{ id: 'r.never', when: { region: { name: 'gate', of: 'enemy' } }, do: [{ say: { speaker: 's', text: 'never' } }] }
		])
		const count = (id: string) => missionRuleState(world, id)?.count ?? 0
		tellRules(world, 'ping')
		run(world, 1.2)
		expect([count('r.once'), count('r.each')]).toEqual([1, 1])
		// nothing told: the word was heard once
		run(world, 1)
		expect([count('r.once'), count('r.each')]).toEqual([1, 1])
		tellRules(world, 'ping', { n: 2 })
		run(world, 1)
		expect([count('r.once'), count('r.each')]).toEqual([1, 2])
		expect(count('r.every')).toBeGreaterThanOrEqual(3)
		expect(missionRuleState(world, 'r.never')).toEqual({ holds: false, count: 0 })
		world.dispose()
	})

	it('are kept in a save mid-mission: the timer waits on, what fired fires no more, the game goes on the same', async () => {
		const rules = [
			{
				id: 'r.start',
				when: { time: { after: 0 } },
				once: true,
				do: [{ timer: { id: 'bell', seconds: 3 } }, { spawn: { prefab: 'm.watch', at: 'camp', owner: 2 } }]
			},
			{ id: 'r.bell', when: { told: 'bell' }, once: true, do: [{ objective: { id: 'm.gate' } }] }
		]
		const world = await made(rules)
		run(world, 1.5)
		expect(missionRuleState(world, 'r.start')?.count).toBe(1)
		expect(world.timers.list()).toHaveLength(1)
		const loaded = await loadWorld(await saveWorld(world), { rules: game() })
		expect(missionRuleState(loaded, 'r.start')?.count).toBe(1)
		expect(loaded.timers.list()).toHaveLength(1)
		run(world, 3)
		run(loaded, 3)
		for (const each of [world, loaded]) {
			expect(missionRuleState(each, 'r.start')?.count).toBe(1)
			expect(missionRuleState(each, 'r.bell')?.count).toBe(1)
			expect(each.objectives.has(1, 'm.gate')).toBe(true)
			expect([...each.units.values()].filter((entity) => entity.def.id === 'soldier' && entity.owner === 2)).toHaveLength(1)
		}
		expect(worldHash(loaded)).toBe(worldHash(world))
		world.dispose()
		loaded.dispose()
	})

	it('play the same game for the same seed, chance and all', async () => {
		const rules = [{ id: 'r.luck', when: { chance: 0.5 }, every: 1, do: [{ spawn: { prefab: 'm.watch', at: 'camp', owner: 2 } }] }]
		const hashes: string[] = []
		const counts: number[] = []
		for (const seed of [5, 5, 6]) {
			const world = await made(rules, seed)
			run(world, 8)
			hashes.push(worldHash(world))
			counts.push(missionRuleState(world, 'r.luck')?.count ?? 0)
			world.dispose()
		}
		expect(hashes[0]).toBe(hashes[1])
		expect(counts[0]).toBe(counts[1])
		expect(counts[0]).toBeGreaterThan(0)
	})

	it('run beside the rules of the game’s code, and not at all without the pack', async () => {
		const own: MissionRule[] = [{ id: 'c.start', when: { time: { after: 0 } }, once: true, do: [{ objective: { id: 'm.gate', to: [2] } }] }]
		const world = await made([{ id: 'r.start', when: { time: { after: 0 } }, once: true, do: [{ objective: { id: 'm.gate', to: [1] } }] }], 1, own)
		run(world, 1)
		expect(world.objectives.has(1, 'm.gate')).toBe(true)
		expect(world.objectives.has(2, 'm.gate')).toBe(true)
		world.dispose()
		const without: World = await createWorldFromMap({
			map: mapWith([{ id: 'r', when: { time: { after: 0 } }, do: [{ lose: true }] }]),
			rules: fixtureGame(),
			seed: 1
		})
		run(without, 2)
		expect(without.player(1).defeated).toBe(false)
		expect(missionRuleState(without, 'r')).toBeUndefined()
		without.dispose()
	})

	it('are read leaving out what is no rule, and checked', () => {
		const kept = [
			{ id: 'r.gate', when: { region: { name: 'gate' } }, do: [{ objective: { id: 'm.gate' } }, { dance: true }], every: 2, once: false },
			{
				id: 'r.gate',
				when: { all: [{ region: { name: 'moat' } }, { not: { time: { before: 10 } } }] },
				do: [{ objective: { id: 'm.nothing' } }],
				as: 9
			},
			{ when: { told: 'x' }, do: [] },
			{ id: 'r.mute' },
			{
				id: 'r.names',
				when: { time: { after: 1 } },
				do: [
					{ spawn: { prefab: 'm.none', at: 'nowhere', owner: 7 } },
					{ tell: { computer: 8, word: 'w' } },
					{ say: { speaker: 's', text: 't', to: [6] } }
				]
			},
			'a word'
		]
		expect(missionRulesOf({ data: { rules: kept } })).toEqual([
			{ id: 'r.gate', when: { region: { name: 'gate' } }, do: [{ objective: { id: 'm.gate' } }], every: 2, once: false },
			{
				id: 'r.gate',
				when: { all: [{ region: { name: 'moat' } }, { not: { time: { before: 10 } } }] },
				do: [{ objective: { id: 'm.nothing' } }],
				as: 9
			},
			{
				id: 'r.names',
				when: { time: { after: 1 } },
				do: [
					{ spawn: { prefab: 'm.none', at: 'nowhere', owner: 7 } },
					{ tell: { computer: 8, word: 'w' } },
					{ say: { speaker: 's', text: 't', to: [6] } }
				]
			}
		])
		expect(missionRulesOf({ data: {} })).toEqual([])
		const problems = checkMissionRules(mapWith(kept))
		expect(problems.map((problem) => `${problem.rule}: ${problem.message}`)).toEqual([
			'rule-action: The rule "r.gate" has an action of no form the rules know (dance)',
			'rule-id: Two rules have the id "r.gate"',
			'rule-name: The rule "r.gate" asks about a region "moat" the map has not',
			'rule-name: The rule "r.gate" is asked as a player 9 the map has not',
			'rule-name: The rule "r.gate" names an objective "m.nothing" the map has not',
			'rule-id: Rule 3 has no id',
			'rule-action: The rule "3" does nothing',
			'rule-when: The rule "r.mute" has no condition',
			'rule-action: The rule "r.mute" does nothing',
			'rule-name: The rule "r.names" spawns at "nowhere", which the map has not',
			'rule-name: The rule "r.names" spawns for a player 7 the map has not',
			'rule-name: The rule "r.names" tells a player 8 the map has not',
			'rule-name: The rule "r.names" is for a player 6 the map has not',
			'rule-id: Rule 6 has no id',
			'rule-when: The rule "6" has no condition',
			'rule-action: The rule "6" does nothing'
		])
		expect(problems[0].reveal).toEqual({ panel: 'rules', entry: 'r.gate' })
		expect(problems.find((problem) => problem.message.includes('does nothing'))?.error).toBe(false)
		expect(checkMissionRules(mapWith({ not: 'a list' }))[0].rule).toBe('rules')
		expect(checkMissionRules(mapWith([{ id: 'r', when: { told: 'go' }, do: [{ win: true }] }]))).toEqual([])
	})
})
