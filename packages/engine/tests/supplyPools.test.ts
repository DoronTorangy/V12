/**
 * Supply decided in code, and more than one pool (S15): what buildings provide is changed by the game's `supplyCap`
 * hook (and held under the game's most); a unit in a queue takes what the game's supply rule says, not its type's
 * number; and a game with a pool of its own (commanders, here) counts it as it counts food, and refuses past its cap
 */
import { messageSent } from '@v12-engine/engine'
import { describe, expect, it } from 'vitest'
import { createWorld, defineHook, type Rules, type Message, type World, productionOf } from '@v12-engine/engine'
import { fixtureGame, flatTerrain } from '@v12-engine/engine/testing'

const NEUTRAL = 0
const PLAYER = 1
const fixture = fixtureGame()

/** The fixture game, with a captain who takes a commander's place, and a barracks that gives two */
const withCommand: Rules = {
	...fixture,
	settings: { ...fixture.settings, supply: { pools: { command: { name: 'Command', max: 3 } } } },
	units: fixture.units.map((unit) =>
		unit.id === 'soldier' ? { ...unit, supply: { command: 1 } } : unit.id === 'barracks' ? { ...unit, supplyGiven: { command: 2 } } : unit
	)
}

async function world(game: Rules = fixture): Promise<World> {
	return createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 7,
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 5000, lumber: 5000 } }
		]
	})
}

describe('supply decided in code', () => {
	it('is what the buildings provide, as the game’s supplyCap hook changes it, under the most', async () => {
		const w = await world()
		w.spawn('supply', PLAYER, { x: 10, z: 10 })
		w.step()
		const supply = w.player(PLAYER).supplyCap
		expect(supply).toBeGreaterThan(0)

		// a starting amount of ten, given in code
		w.hooks.add(defineHook({ hook: 'supplyCap', id: 'test.start', run: (_world, cap) => void (cap.pool === 'supply' && (cap.cap += 10)) }))
		w.step()
		expect(w.player(PLAYER).supplyCap).toBe(supply + 10)
		w.hooks.add(defineHook({ hook: 'supplyCap', id: 'test.lots', run: (_world, cap) => void (cap.cap += 1000) }))
		w.step()
		expect(w.player(PLAYER).supplyCap).toBe(w.settings.supply.max)
	})

	it('counts what is in a queue by the game’s supply rule', async () => {
		const free = await world({ ...fixture, settings: { ...fixture.settings, supply: { of: () => 0 } } })
		free.spawn('supply', PLAYER, { x: 10, z: 10 })
		const barracks = free.spawn('barracks', PLAYER, { x: 20, z: 20 })
		free.step()
		free.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		free.step()
		expect(productionOf(barracks)?.queue).toHaveLength(1)
		expect(free.player(PLAYER).supplyUsed).toBe(0)
	})
})

describe('a pool of the game’s own', () => {
	it('is counted as food is, held under its most, and refuses what would go past its cap', async () => {
		const w = await world(withCommand)
		const told: Message[] = []
		w.events.on(messageSent, ({ message }) => void told.push(message))
		w.spawn('supply', PLAYER, { x: 10, z: 10 })
		w.spawn('supply', PLAYER, { x: 14, z: 10 })
		const barracks = w.spawn('barracks', PLAYER, { x: 20, z: 20 })
		w.spawn('soldier', PLAYER, { x: 30, z: 30 })
		w.step()
		expect(w.player(PLAYER).supplies).toEqual({ command: { used: 1, cap: 2 } })

		w.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		w.step()
		expect(w.player(PLAYER).supplies.command.used).toBe(2)
		w.issue({ type: 'train', player: PLAYER, building: barracks.id, unitType: 'soldier' })
		w.step()
		expect(productionOf(barracks)?.queue).toHaveLength(1)
		expect(told.some((message) => message.key === 'supplyBlocked' && message.params?.pool === 'command')).toBe(true)

		// a second barracks: four provided, three at most
		w.spawn('barracks', PLAYER, { x: 26, z: 20 })
		w.step()
		expect(w.player(PLAYER).supplies.command.cap).toBe(3)
	})
})
