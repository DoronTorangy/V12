/**
 * The map's rules in the editor (campaign plan MS1): added, changed, moved and taken away in the map's data, their
 * actions too, each a step of the history; the names a rule picks from, and whether the game runs them
 */
import { checkMissionRules, createMap, createRegistry, definePrefab, type Rules, mapObjectives, missionRulesOf } from '@v12-engine/engine'
import { missionRules } from '@v12-engine/engine/ai'
import { describe, expect, it } from 'vitest'
import { MapEditor } from '#editor/editor/MapEditor'
import { EditorObjectives, type ObjectivesHost } from '#editor/editor/parts/objectives'
import { EditorRules, type RulesHost } from '#editor/editor/parts/rules'

const game: Rules = {
	id: 'rules-test',
	name: 'Rules',
	units: [],
	prefabs: [definePrefab({ id: 'camp', name: 'A camp', contents: { objects: [] } })],
	packs: [mapObjectives(), missionRules()],
	victory: null
}

/** The rules part over a map's editor, with a view of one speaker and one cinematic, and a file of another */
function rulesOver(doc: MapEditor, registry = createRegistry(game)) {
	const host = {
		get map() {
			return doc.map
		},
		registry,
		view: { cinematics: { speakers: { 'm.commander': { name: 'The commander' } }, defs: { intro: {} } } },
		checks: { cinematics: { ids: () => ['outro'] } },
		edit: (action: (editor: MapEditor) => void, name?: string) => (name ? doc.run(name, () => action(doc)) : action(doc))
	}
	const objectives = new EditorObjectives(host as unknown as ObjectivesHost)
	return new EditorRules({ ...host, objectives } as unknown as RulesHost)
}

function mapWith() {
	const map = createMap({ width: 32, depth: 32, tileset: [], players: 2 })
	map.players[1].controller = 'computer'
	map.regions.push({ id: 1, name: 'gate', shape: { kind: 'rect', x: 8, z: 8, width: 4, depth: 4 } })
	map.points.push({ id: 2, name: 'camp', x: 20, z: 20, facing: 0 })
	map.data.objectives = [{ id: 'm.gate', text: 'Hold the gate', at: 'rule' }]
	return map
}

describe('the map’s rules in the editor', () => {
	it('are added, changed, moved and taken away in the map’s data, each a step', () => {
		const doc = new MapEditor(mapWith(), createRegistry(game))
		const rules = rulesOver(doc)
		expect(rules.run()).toBe(true)
		expect(rules.list()).toEqual([])
		const steps = doc.steps.undo.length
		// a new rule asks about the map's first region, once, and does nothing yet
		expect(rules.add()).toBe(0)
		expect(rules.list()).toEqual([{ id: 'rule.1', when: { region: { name: 'gate' } }, do: [], once: true }])
		expect(rules.add({ id: 'm.bell', when: { told: 'bell' }, do: [{ win: true }], once: false })).toBe(1)
		// its first action gives the map's objective by a rule; the next are what is asked
		rules.addAction(0)
		rules.addAction('rule.1', { say: { speaker: 'm.commander', text: 'line.gate' } })
		rules.setAction(0, 1, { say: { speaker: 'm.commander', text: 'line.gate', seconds: 4 } })
		rules.set('rule.1', { id: 'm.gate', every: 30, as: 2 })
		rules.move(0, 1)
		rules.removeAction('m.gate', 0)
		expect(doc.steps.undo.length).toBe(steps + 8)
		// as the map keeps them: what is at its default left out
		expect(doc.map.data.rules).toEqual([
			{ id: 'm.bell', when: { told: 'bell' }, do: [{ win: true }] },
			{
				id: 'm.gate',
				when: { region: { name: 'gate' } },
				do: [{ say: { speaker: 'm.commander', text: 'line.gate', seconds: 4 } }],
				once: true,
				every: 30,
				as: 2
			}
		])
		expect(missionRulesOf(doc.map).map((rule) => rule.id)).toEqual(['m.bell', 'm.gate'])
		expect(checkMissionRules(doc.map, createRegistry(game))).toEqual([])
		doc.undo()
		expect(rules.list()[1].do).toHaveLength(2)
		rules.set(1, { every: undefined, as: undefined })
		expect(doc.map.data.rules).toMatchObject([{ id: 'm.bell' }, { id: 'm.gate', once: true }])
		expect('every' in (doc.map.data.rules as object[])[1]).toBe(false)
		rules.remove('m.bell')
		rules.remove(0)
		// none left: the key goes
		expect('rules' in doc.map.data).toBe(false)
	})

	it('offer the names of the map’s and the game’s, and an action of each kind to start from', () => {
		const doc = new MapEditor(mapWith(), createRegistry(game))
		const rules = rulesOver(doc)
		expect(rules.places()).toEqual(['camp', 'gate'])
		expect(rules.prefabs()).toEqual([{ id: 'camp', name: 'A camp' }])
		expect(rules.cinematics()).toEqual(['intro', 'outro'])
		expect(rules.speakers()).toEqual(['m.commander'])
		expect(rules.blank('objective')).toEqual({ objective: { id: 'm.gate' } })
		expect(rules.blank('say')).toEqual({ say: { speaker: 'm.commander', text: '' } })
		expect(rules.blank('cinematic')).toEqual({ cinematic: { id: 'intro' } })
		expect(rules.blank('spawn')).toEqual({ spawn: { prefab: 'camp', at: 'camp', owner: 2 } })
		expect(rules.blank('tell')).toEqual({ tell: { computer: 2, word: 'attack' } })
		expect(rules.blank('relation')).toEqual({ relation: { a: 1, b: 2, how: 'enemy' } })
		expect(rules.blank('timer')).toEqual({ timer: { id: 'timer', seconds: 60 } })
		expect(rules.blank('win')).toEqual({ win: true })
		expect(rules.blank('lose')).toEqual({ lose: true })
	})

	it('keep what a file says that is no rule, for the checks to say and the panel to mend', () => {
		const map = mapWith()
		map.data.rules = [{ when: { told: 'x' } }, { id: 'm.twice', when: { time: { after: 1 } }, do: [{ win: true }] }, { id: 'm.twice' }]
		const doc = new MapEditor(map, createRegistry(game))
		const rules = rulesOver(doc)
		expect(rules.list()).toEqual([
			{ id: '', when: { told: 'x' }, do: [] },
			{ id: 'm.twice', when: { time: { after: 1 } }, do: [{ win: true }] },
			{ id: 'm.twice', when: {}, do: [] }
		])
		expect(checkMissionRules(doc.map).map((problem) => problem.rule)).toEqual(['rule-id', 'rule-action', 'rule-id', 'rule-when', 'rule-action'])
		rules.set(0, { id: 'm.first', do: [{ lose: true }] })
		rules.set(2, { id: 'm.third', when: { told: 'y' }, do: [{ win: true }] })
		expect(checkMissionRules(doc.map)).toEqual([])
	})

	it('are run by a game with the mission rules pack alone', () => {
		const doc = new MapEditor(mapWith(), createRegistry(game))
		expect(rulesOver(doc, createRegistry({ ...game, packs: [mapObjectives()] })).run()).toBe(false)
	})
})
