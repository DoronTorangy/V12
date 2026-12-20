/**
 * Random groups and item tables (the classic random units and drops): what is placed drawn from a group when the
 * game starts, the same for the same seed, and what drops when it dies
 */
import { describe, expect, it } from 'vitest'
import { checkMap, createMap, createRegistry, createWorldFromMap, type GameMap, MAP_CREEPS, MAP_NEUTRAL, mapText, parseMap } from '@v12-engine/engine'
import { MapEditor } from '#editor/editor/MapEditor'
import { editedGame } from './game'

/** The engine's fixture game, with ground tiles: maps of it are what this edits */
const fixture = editedGame()

const registry = createRegistry(fixture)
const object = (type: string, x: number, z: number, extra = {}) => ({
	id: Math.floor(Math.random() * 1e9),
	type,
	owner: MAP_CREEPS,
	x,
	z,
	facing: 0,
	scale: 1,
	...extra
})
const creepsOf = (level: number) =>
	registry.units
		.all()
		.filter((def) => def.kind === 'unit' && def.bounty && (def.level ?? 1) === level)
		.map((def) => def.id)

function map(): GameMap {
	const made = createMap({ width: 32, depth: 32 })
	made.randomGroups = [
		{
			name: 'guards',
			choices: [
				{ type: 'soldier', weight: 3 },
				{ type: 'knight', weight: 1 }
			]
		},
		{ name: 'level-1', level: 1 }
	]
	made.itemTables = [{ name: 'loot', items: [{ item: registry.items.all()[0].id, weight: 1 }] }]
	return made
}

describe('random groups', () => {
	it('draw what is placed when the game starts, the same for the same seed', async () => {
		const made = map()
		for (let i = 0; i < 8; i++) made.objects.push(object('soldier', 4 + i * 3, 8, { random: 'guards' }))
		made.objects.push(object('soldier', 16, 20, { random: 'level-1' }))
		const types = async (seed: number) => {
			const world = await createWorldFromMap({ map: made, rules: fixture, seed })
			return [...world.entities.values()].filter((entity) => entity.owner === MAP_CREEPS).map((entity) => entity.def.id)
		}
		const a = await types(3)
		expect(a).toEqual(await types(3))
		expect(a.slice(0, 8).every((type) => ['soldier', 'knight'].includes(type))).toBe(true)
		expect(creepsOf(1)).toContain(a[8])
	})

	it('make up camps where a camp says @group', async () => {
		const made = map()
		made.camps.push({ id: 1, x: 16, z: 16, units: ['@level-1', '@level-1'] })
		const world = await createWorldFromMap({ map: made, rules: fixture, seed: 1 })
		const creeps = [...world.entities.values()].filter((entity) => entity.owner === MAP_CREEPS)
		expect(creeps).toHaveLength(2)
		for (const creep of creeps) expect(creepsOf(1)).toContain(creep.def.id)
	})
})

describe('item tables', () => {
	it('drop an item where something placed with one dies', async () => {
		const made = map()
		made.objects.push(object('soldier', 16, 16, { drops: 'loot' }))
		const world = await createWorldFromMap({ map: made, rules: fixture, seed: 1 })
		const soldier = [...world.entities.values()].find((entity) => entity.def.id === 'soldier')!
		world.kill(soldier)
		world.step()
		expect(world.items).toHaveLength(1)
		expect(world.items[0].item).toBe(registry.items.all()[0].id)
	})
})

describe('in the editor and the checks', () => {
	it('are kept in the file, set on objects as steps, and checked by name', () => {
		const editor = new MapEditor(createMap({ width: 32, depth: 32 }), registry)
		editor.info.setRandomGroups([{ name: 'guards', choices: [{ type: 'soldier', weight: 1 }] }])
		editor.info.setItemTables([{ name: 'loot', items: [{ item: registry.items.all()[0].id, weight: 1 }], chance: 0.5 }])
		const placed = editor.objects.place('soldier', MAP_NEUTRAL, { x: 10.5, z: 10.5 })!
		editor.objects.setChances([placed.id], { random: 'guards', drops: 'loot' })
		const read = parseMap(JSON.parse(mapText(editor.map)))
		expect(read.randomGroups).toEqual(editor.map.randomGroups)
		expect(read.itemTables).toEqual(editor.map.itemTables)
		expect(read.objects[0]).toMatchObject({ random: 'guards', drops: 'loot' })
		// nothing wrong with the groups and tables (fixture has its own say about town halls)
		expect(checkMap(editor.map, registry).filter((problem) => /group|table/.test(problem.message))).toEqual([])
		editor.info.setRandomGroups([])
		expect(checkMap(editor.map, registry).map((problem) => problem.message)).toContain(
			'It is drawn from "guards", which is no random group of the map'
		)
		editor.undo()
		editor.info.setRandomGroups([{ name: 'nothing', choices: [{ type: 'dragon', weight: 1 }] }])
		expect(checkMap(editor.map, registry).map((problem) => problem.message)).toContain(
			'The random group nothing has nothing of the game to draw from'
		)
	})
})
