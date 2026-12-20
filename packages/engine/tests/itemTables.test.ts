/**
 * Items with a level and a class, and item tables that draw by them (campaign plan GP3): a line of a table names an
 * item, or any of a level, a class or both, its weight shared among the game's items that match; a creep placed with
 * such a table drops one of them as it dies, the same one from the same seed
 */
import { checkMap, createMap, createRegistry, createWorldFromMap, type GameMap, type ItemDef } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { describe, expect, it } from 'vitest'

const item = (id: string, level: number, kind: string): ItemDef => ({ id, name: id, cost: {}, level, class: kind })
const game = {
	...fixtureGame(),
	items: [item('ring', 1, 'permanent'), item('crown', 3, 'permanent'), item('scroll', 3, 'charged'), item('gem', 3, 'permanent')]
}

/** A map with creeps placed that drop from the tables given */
function mapWith(tables: GameMap['itemTables'], drops: string, count = 6): GameMap {
	const map = createMap({ width: 48, depth: 48, players: 1, game: game.id })
	map.itemTables = tables
	for (let i = 0; i < count; i++) map.objects.push({ id: i + 1, type: 'creep', owner: 0, x: 10 + i * 3, z: 10, drops } as never)
	return map
}

/** What the creeps drop as they all die */
async function drops(map: GameMap, seed = 4): Promise<string[]> {
	const world = await createWorldFromMap({ map, rules: game, seed })
	for (const entity of [...world.entities.values()].filter((each) => each.def.id === 'creep')) world.kill(entity)
	world.step()
	const dropped = world.items.map((each) => each.item)
	world.dispose()
	return dropped
}

describe('item tables by level and class', () => {
	it('draw any item of a level, of a class, or both, and an item by id as before', async () => {
		const level = await drops(mapWith([{ name: 'rich', items: [{ level: 3, weight: 1 }] }], 'rich', 12))
		expect(level).toHaveLength(12)
		expect(new Set(level)).toEqual(new Set(['crown', 'scroll', 'gem']))
		const both = await drops(mapWith([{ name: 'kept', items: [{ level: 3, class: 'permanent', weight: 1 }] }], 'kept', 12))
		expect(new Set(both)).toEqual(new Set(['crown', 'gem']))
		expect(await drops(mapWith([{ name: 'one', items: [{ item: 'ring', weight: 1 }] }], 'one', 3))).toEqual(['ring', 'ring', 'ring'])
		// a level nothing has: nothing
		expect(await drops(mapWith([{ name: 'none', items: [{ level: 9, weight: 1 }] }], 'none', 3))).toEqual([])
	})

	it('share a line’s weight among those that match, and draw the same from the same seed', async () => {
		// a ring by id at 1 against all of level 3 at 1: the ring as likely as the three together
		const map = mapWith(
			[
				{
					name: 'mixed',
					items: [
						{ item: 'ring', weight: 1 },
						{ level: 3, weight: 1 }
					]
				}
			],
			'mixed',
			40
		)
		const once = await drops(map)
		expect(await drops(map)).toEqual(once)
		const rings = once.filter((each) => each === 'ring').length
		expect(rings).toBeGreaterThan(10)
		expect(rings).toBeLessThan(30)
	})

	it('a table that draws nothing of the game is a problem of the map', () => {
		const map = mapWith([{ name: 'none', items: [{ level: 9, weight: 1 }] }], 'none', 1)
		const rules = (tables: GameMap['itemTables']) => checkMap({ ...map, itemTables: tables }, createRegistry(game)).map((problem) => problem.rule)
		expect(rules(map.itemTables)).toContain('empty-item-table')
		expect(rules([{ name: 'none', items: [{ class: 'charged', weight: 1 }] }])).not.toContain('empty-item-table')
	})
})
