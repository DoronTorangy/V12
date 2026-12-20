/**
 * The lite twin of `debugCheats.test.ts`, `debugSpawn.test.ts` and, in part, `debugView.test.ts`: the debug tools on the
 * renderer of our own (`lite/client/debugTools.ts`' `LiteDebugTools`, on the test renderer): the cheats in code (EQ1)
 * each a debug command sent where the player may use them and nothing where not, an item and a level for what is
 * selected that can take them; the spawn tool (S20) with the game's prefabs; the debug view (the sun's reach:
 * `renderer.debug`) switched on and off and left off once let go, one it has not refused by name. The other views on
 * lite (the navmesh, the levels, the picks, the fog: `debugViews.ts`) are `liteDebugViews.dom`'s
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { describe, expect, it } from 'vitest'
import { PhaseTimes } from '#client/client/debug/PhaseTimes'
import { type LiteDebugHost, LiteDebugTools } from '#client/lite/client/debugTools'

/** A host with what the cheats read: who is selected, what each carries and its level; the commands sent are kept */
function host(debug = true) {
	const sent: { type: string; [key: string]: unknown }[] = []
	// 1 a hero with room, 2 a hero with full hands, 3 a footman
	const entities = new Map<number, { inventory?: (object | null)[]; level?: number }>([
		[1, { inventory: [{ id: 9 }, null], level: 2 }],
		[2, { inventory: [{ id: 8 }], level: 5 }],
		[3, {}]
	])
	const state = {
		debug: debug ? { noCooldowns: false, noManaCosts: false, invulnerable: true, speed: 1 } : undefined,
		players: new Map([[1, { id: 1, name: 'Player' }]]),
		player: () => ({ name: 'Player' }),
		get: (id: number) => entities.get(id)
	}
	const registry = {
		day: {},
		units: { all: () => [{ id: 'soldier', name: 'Soldier' }] },
		prefabs: { all: () => [{ id: 'test.outpost', name: 'Outpost' }, { id: 'test.camp' }] },
		unit: (id: string) => ({ id, name: 'Soldier', kind: 'unit' }),
		items: { all: () => [{ id: 'sword', name: 'Sword' }, { id: 'ring' }], has: (id: string) => id === 'sword' || id === 'ring' },
		formations: { all: () => [] }
	}
	const renderer = createTestRenderer()
	const client = {
		lite: renderer,
		state,
		session: { send: (command: never) => sent.push(command), registry, fog: () => ({ revealed: false }) },
		controller: { selection: [1, 2, 3] },
		view: {},
		ui: {},
		fps: () => 60,
		focus: () => ({ x: 0, z: 0 }),
		fx: () => undefined
	} as unknown as LiteDebugHost
	return { tools: new LiteDebugTools(client, new PhaseTimes()), sent, renderer }
}

describe('the cheats in code (debugCheats.test.ts, lite)', () => {
	it('send their debug commands: the fog, the switches, the hour, resources, experience, won and lost', () => {
		const { tools, sent } = host()
		expect(tools.reveal()).toBe(true)
		tools.cheat('invulnerable', false)
		tools.setHour(21)
		tools.giveResources(1000)
		tools.giveExperience(500)
		tools.win()
		tools.lose()
		expect(sent).toEqual([
			{ type: 'debug.reveal', on: true },
			{ type: 'debug.cheat', cheat: 'invulnerable', on: false },
			{ type: 'debug.hour', hour: 21 },
			{ type: 'debug.give', amount: 1000 },
			{ type: 'debug.experience', amount: 500 },
			{ type: 'debug.win' },
			{ type: 'debug.lose' }
		])
		// what is so is the simulation's say
		expect(tools.cheating('invulnerable')).toBe(true)
		expect(tools.revealed).toBe(false)
		expect(tools.toggles.find((toggle) => toggle.id === 'invulnerable')?.get()).toBe(true)
	})

	it('give an item to what is selected that has room, and a level to its heroes', () => {
		const { tools, sent } = host()
		expect(tools.itemOptions()).toEqual([
			{ id: 'sword', name: 'Sword' },
			{ id: 'ring', name: 'ring' }
		])
		expect(tools.giveItem('sword')).toBe(1)
		expect(tools.giveItem('nothing')).toBe(0)
		expect(tools.setLevel(4)).toBe(2)
		expect(tools.levelUp([1, 3])).toBe(1)
		expect(sent).toEqual([
			{ type: 'debug.giveItem', entity: 1, item: 'sword' },
			{ type: 'debug.setLevel', entities: [1, 2], level: 4 },
			{ type: 'debug.setLevel', entities: [1], level: 3 }
		])
	})

	it('send nothing where the player may not use the debug tools', () => {
		const { tools, sent } = host(false)
		expect(tools.reveal()).toBe(false)
		expect(tools.win()).toBe(false)
		expect(tools.giveItem('sword')).toBe(0)
		expect(tools.setLevel(3)).toBe(0)
		expect(sent).toEqual([])
	})
})

describe('the spawn tool (debugSpawn.test.ts, lite)', () => {
	it('lists the prefabs of the game beside the unit types', () => {
		const { tools } = host()
		expect(tools.spawnOptions()?.prefabs).toEqual([
			{ id: 'test.outpost', name: 'Outpost' },
			{ id: 'test.camp', name: 'test.camp' }
		])
	})

	it('sends a prefab where the map is clicked, and a unit type as before', () => {
		const { tools, sent } = host()
		tools.setSpawnTool({ player: 1, unitType: '', prefab: 'test.outpost', count: 1 })
		tools.spawnAt({ x: 12, z: 30 })
		expect(sent).toMatchObject([{ type: 'debug.spawnPrefab', prefab: 'test.outpost', at: { x: 12, z: 30 } }])
		tools.setSpawnTool({ player: 1, unitType: 'soldier', count: 3 })
		tools.spawnAt({ x: 1, z: 2 })
		expect(sent.at(-1)).toMatchObject({ type: 'debug.spawn', unitType: 'soldier', owner: 1, point: { x: 1, z: 2 }, count: 3 })
	})
})

describe('the debug view (debugView.test.ts, lite: the sun’s reach and the cascades where nothing else is given)', () => {
	it('turns the view on, and leaves the picture as it was when none is asked for, and once let go', async () => {
		const { tools, renderer } = host()
		expect(tools.view.views.map((view) => view.kind)).toEqual(['sun', 'cascades', 'wireframe', 'overdraw'])
		expect(tools.view.shown).toBe(null)
		await tools.view.show('sun')
		expect(tools.view.shown).toBe('sun')
		expect(renderer.debug).toBe(1)
		// one it has not: refused by its name, none shown
		await expect(tools.view.show('normals')).rejects.toThrow(/normals/)
		expect(tools.view.shown).toBe(null)
		expect(renderer.debug).toBe(0)
		await tools.view.show('sun')
		const choice = tools.choices.find((each) => each.id === 'debug-view')!
		expect(choice.get()).toBe('sun')
		choice.set('')
		await Promise.resolve()
		expect(renderer.debug).toBe(0)
		await tools.view.show('sun')
		tools.dispose()
		expect(renderer.debug).toBe(0)
	})

})
