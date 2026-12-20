/**
 * A building that may turn into one of several on the card (campaign plan GP6): a button for each, the first at the
 * upgrade's place and key, the others where what it makes goes, and each pressed into its own
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, LocalSession, productionOf, type UnitTypeDef } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain } from './helpers'
import type { GameView } from '#client/client/view'

const PLAYER = 1

const fixture = fixtureGame()
const keep = fixture.units.find((def) => def.id === 'keep')!
const castle: UnitTypeDef = { ...keep, id: 'castle', name: 'Castle', provides: ['hall', 'keep'], upgradesTo: undefined }
const citadel: UnitTypeDef = { ...castle, id: 'citadel', name: 'Citadel', hotkey: 'D' }
const game: Rules = {
	...fixture,
	units: [...fixture.units.map((def) => (def.id === 'keep' ? { ...def, upgradesTo: ['castle', 'citadel'] } : def)), castle, citadel]
}

async function setup() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
	})
	world.player(PLAYER).resources.gold = 5000
	world.player(PLAYER).resources.lumber = 5000
	const building = world.spawn('keep', PLAYER, { x: 20, z: 20 })
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const hands = new Hands(session, state, ui, { units: { looks: {} } } satisfies GameView)
	const tick = () => {
		for (const snapshot of session.update(world.dt)) state.apply(snapshot)
	}
	const card = () => {
		hands.sync()
		return ui.commands().filter((command) => command.id.startsWith('upgrade-building'))
	}
	return { world, building, hands, tick, card }
}

describe('a building that may turn into one of several', () => {
	it('has a button for each on the card, the first at the upgrade’s place, and turns into the one pressed', async () => {
		const { building, hands, tick, card } = await setup()
		hands.select([building.id])
		const [first, second] = card()
		expect(card()).toHaveLength(2)
		expect(first).toMatchObject({ id: 'upgrade-building:castle', label: 'Castle', slot: 8, hotkey: 'U', disabled: false })
		expect(second).toMatchObject({ id: 'upgrade-building:citadel', label: 'Citadel', hotkey: 'D', disabled: false })
		expect(second.slot).not.toBe(8)
		expect(second.description).toMatch(/Upgrade to a Citadel/)

		hands.press('upgrade-building:citadel')
		tick()
		tick()
		expect(productionOf(building)!.queue.map((item) => item.id)).toEqual(['citadel'])
		// one at a time: both are in progress now
		expect(card().every((button) => button.disabled && button.description === 'In progress')).toBe(true)
	})
})
