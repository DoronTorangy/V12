/**
 * What the screen makes of abilities with charges and of missiles thrown in an arc (campaign plan GP5): the button's
 * number of uses left, the sweep of the refill once none are left, and the height of what flies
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

/** Two uses, one back every 4 seconds; and a stone thrown 3 high */
const roll: AbilityDef = { id: 'roll', name: 'Roll', target: 'none', charges: { count: 2, refill: 4 }, effects: [] }
const lob: AbilityDef = {
	id: 'lob',
	name: 'Lob',
	target: 'point',
	range: 30,
	effects: [{ type: 'missile', toPoint: true, distance: 30, arc: { height: 3, time: 1 } }]
}
const roller: UnitTypeDef = {
	id: 'roller',
	name: 'Roller',
	kind: 'unit',
	radius: 0.4,
	stats: { health: 300, moveSpeed: 4 },
	sight: 10,
	abilities: ['roll', 'lob']
}
const fixture = fixtureGame()
const game: Rules = { ...fixture, units: [...fixture.units, roller], abilities: [...fixture.abilities!, roll, lob] }

async function setup() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }]
	})
	const unit = world.spawn('roller', PLAYER, { x: 20, z: 20 })
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const hands = new Hands(session, state, ui, { units: { looks: {} } } satisfies GameView)
	const tick = () => {
		for (const snapshot of session.update(world.dt)) state.apply(snapshot)
	}
	const button = () => {
		hands.sync()
		return ui.commands().find((command) => command.id === 'ability:roll')!
	}
	return { world, unit, state, hands, tick, button }
}

describe('an ability with charges on the card', () => {
	it('shows how many uses are left, and how far the next is once none are', async () => {
		const { world, unit, hands, tick, button } = await setup()
		hands.select([unit.id])
		expect(button()).toMatchObject({ charges: 2, cooldown: 0, disabled: false })

		const cast = () => {
			world.issue({ type: 'cast', player: PLAYER, entities: [unit.id], ability: 'roll' })
			tick()
		}
		cast()
		expect(button()).toMatchObject({ charges: 1, cooldown: 0, disabled: false })
		cast()
		const empty = button()
		expect(empty).toMatchObject({ charges: 0, disabled: true })
		// most of the 4 seconds of the first one's refill still to go
		expect(empty.cooldown).toBeGreaterThan(0.8)
		expect(empty.cooldown).toBeLessThan(1)
	})
})

describe('a missile thrown in an arc on the screen', () => {
	it('is told how high it is, and where it was a tick ago', async () => {
		const { world, unit, state, tick } = await setup()
		world.issue({ type: 'cast', player: PLAYER, entities: [unit.id], ability: 'lob', point: { x: 40, z: 20 } })
		for (let i = 0; i < world.tickRate / 2; i++) tick()
		const [flying] = state.missiles.values()
		expect(flying.arc).toBeGreaterThan(2.5)
		expect(flying.prevArc).toBeGreaterThan(2)
		expect(flying.prevArc).not.toBe(flying.arc)
	})
})
