/**
 * What the screen makes of an ability's window to be cast again (E2E-PLAN AB8): the button shows the recasts left where
 * charges are shown and the window's time where a cooldown sweeps, and pressing it casts the recast as it is aimed (at
 * once, for one that aims at nothing) rather than as the ability is
 */
import { describe, expect, it } from 'vitest'
import { type AbilityDef, createWorld, type Rules, LocalSession, type UnitTypeDef } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain } from './helpers'
import type { GameView } from '#client/client/view'

const PLAYER = 1

/** Aimed at a spot, then twice more in 4 seconds at nothing: the cooldown after */
const rush: AbilityDef = {
	id: 'rush',
	name: 'Rush',
	target: 'point',
	range: 30,
	cooldown: 12,
	recast: { window: 4, count: 2, target: 'none', effects: [] },
	effects: []
}
const rusher: UnitTypeDef = {
	id: 'rusher',
	name: 'Rusher',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 300, moveSpeed: 4 },
	sight: 10,
	abilities: ['rush']
}
const fixture = fixtureGame()
const game: Rules = { ...fixture, units: [...fixture.units, rusher], abilities: [...fixture.abilities!, rush] }

async function setup() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
	})
	const unit = world.spawn('rusher', PLAYER, { x: 20, z: 20 })
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const hands = new Hands(session, state, ui, { units: { looks: {} } } satisfies GameView)
	const tick = (times = 1) => {
		for (let i = 0; i < times; i++) for (const snapshot of session.update(world.dt)) state.apply(snapshot)
	}
	const button = () => {
		hands.sync()
		return ui.commands().find((command) => command.id === 'ability:rush')!
	}
	return { world, unit, hands, tick, button }
}

describe('an ability with its window to be cast again open', () => {
	it('shows the recasts left and the window going, and a press casts the recast at once', async () => {
		const { world, unit, hands, tick, button } = await setup()
		hands.select([unit.id])
		expect(button()).toMatchObject({ cooldown: 0, disabled: false })
		expect(button().charges).toBeUndefined()

		// the first: aimed at a spot, a click on the ground
		hands.press('ability:rush')
		expect(hands.modes.mode.kind).toBe('ability')
		hands.confirmAbility({ x: 24, z: 20 }, undefined, false)
		tick(world.tickRate)
		const open = button()
		expect(open).toMatchObject({ charges: 2, disabled: false })
		// a second of the four gone
		expect(open.cooldown).toBeGreaterThan(0.7)
		expect(open.cooldown).toBeLessThan(0.8)

		// the recast aims at nothing: a press casts it, no click on the ground asked for
		hands.press('ability:rush')
		expect(hands.modes.mode.kind).toBe('normal')
		tick()
		expect(button()).toMatchObject({ charges: 1, disabled: false })
		hands.press('ability:rush')
		tick()
		// the last made: the cooldown sweeps, nothing left to cast
		const done = button()
		expect(done.charges).toBeUndefined()
		expect(done).toMatchObject({ disabled: true })
		expect(done.cooldown).toBeGreaterThan(0.95)
	})
})
