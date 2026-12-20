/**
 * What the HUD shows is put together ten times a second, and only when something it is put together from may have
 * changed: the game (a snapshot came in), or what the player did with their hands. Paused, nothing is done
 */
import { describe, expect, it, vi } from 'vitest'
import { createWorld, LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain } from './helpers'
import type { GameView } from '#client/client/view'

/** A view that draws nothing of its own */
const plainView: GameView = {
	units: { looks: {} }
}

const PLAYER = 1

async function setup() {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: fixtureGame(),
		players: [{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } }]
	})
	const registry = world.registry
	const worker = registry.units.all().find((def) => def.harvester && def.builds?.length)!
	const soldier = registry.units.all().find((def) => def.attacks?.length && !def.hero && !def.harvester && !def.footprint)!
	const a = world.spawn(worker.id, PLAYER, { x: 20, z: 20 })
	const b = world.spawn(soldier.id, PLAYER, { x: 24, z: 20 })
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const controller = new Hands(session, state, ui, plainView)
	// how many times the HUD was put together: each time, the card is handed to it
	const built = vi.spyOn(ui, 'setCommands')
	/** A tick of the game, and what the screen learns of it */
	const tick = () => {
		for (const snapshot of session.update(world.dt)) state.apply(snapshot)
	}
	return { controller, ui, built, tick, worker: a, soldier: b }
}

describe('the HUD', () => {
	it('is not put together again when nothing changed', async () => {
		const { controller, built } = await setup()
		controller.sync()
		controller.sync()
		controller.sync()
		expect(built).toHaveBeenCalledTimes(1)
	})

	it('is put together again after a snapshot', async () => {
		const { controller, built, tick } = await setup()
		controller.sync()
		tick()
		controller.sync()
		expect(built).toHaveBeenCalledTimes(2)
	})

	it('follows what the player does, with no snapshot in between', async () => {
		const { controller, ui, built, worker, soldier } = await setup()
		controller.sync()

		controller.select([worker.id])
		controller.sync()
		expect(ui.selection().map((item) => item.id)).toEqual([worker.id])
		expect(built).toHaveBeenCalledTimes(2)

		// a menu of the card
		controller.press('build-menu')
		controller.sync()
		expect(ui.commands().some((button) => button.id.startsWith('build:'))).toBe(true)
		controller.press('cancel')
		controller.sync()

		// a mode: waiting for a target
		controller.press('move')
		controller.sync()
		expect(ui.mode().kind).toBe('target')
		controller.cancel()
		controller.sync()

		// a control group
		controller.select([worker.id, soldier.id])
		controller.assignGroup(1)
		controller.sync()
		expect(ui.groups().map((group) => group.number)).toEqual([1])
		controller.deleteGroup(1)
		controller.sync()
		expect(ui.groups()).toEqual([])

		// the hint of a tool outside the game
		controller.hintOverride = 'Spawn something'
		controller.sync()
		expect(ui.mode().hint).toBe('Spawn something')
		expect(built).toHaveBeenCalledTimes(9)
	})
})
