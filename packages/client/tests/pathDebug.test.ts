/**
 * Where units are going, as the debug overlay draws it (`PathDebug`): the path a unit follows, from where it is, in
 * green, to where it will stop; the destinations of its queued orders in yellow, one line to the next; the selected
 * units' alone, or the player's all when nothing is selected; nothing while it is off; refreshed a few times a second
 */
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession } from '@v12-engine/engine'
import { PathDebug, PATH_COLOR, QUEUED_COLOR } from '#client/client/debug/PathDebug'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain, run } from './helpers'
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
	const a = world.spawn('soldier', PLAYER, { x: 10, z: 10 })
	const b = world.spawn('soldier', PLAYER, { x: 10, z: 20 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const controller = new Hands(session, state, createUi(), plainView)
	const debug = new PathDebug(session, state, controller)
	/** The game takes what was sent, and the screen is told */
	const settle = (seconds = 0.4) => {
		run(world, seconds)
		for (const snapshot of session.update(seconds)) state.apply(snapshot)
	}
	return { world, controller, debug, settle, a, b }
}

describe('the routes of units', () => {
	it('are none while it is off, however units go', async () => {
		const { controller, debug, settle, a } = await setup()
		controller.select([a.id])
		controller.smart({ x: 40, z: 10 }, undefined, false)
		settle()
		debug.update(1)
		expect(debug.lines(1)).toEqual([])
	})

	it('are a green line from where the unit is to where it will stop', async () => {
		const { controller, debug, settle, a } = await setup()
		debug.enabled = true
		controller.select([a.id])
		controller.smart({ x: 40, z: 10 }, undefined, false)
		settle()
		debug.update(1)
		const lines = debug.lines(1)
		expect(lines).toHaveLength(1)
		expect(lines[0]).toMatchObject({ color: PATH_COLOR, destination: true })
		expect(lines[0].points.length).toBeGreaterThanOrEqual(2)
		expect(lines[0].points.at(-1)!.x).toBeCloseTo(40, 0)
		expect(lines[0].points[0].x).toBeLessThan(40)
	})

	it('go on in yellow through the destinations of the orders queued behind', async () => {
		const { controller, debug, settle, a } = await setup()
		debug.enabled = true
		controller.select([a.id])
		controller.smart({ x: 40, z: 10 }, undefined, false)
		controller.smart({ x: 40, z: 30 }, undefined, true)
		controller.smart({ x: 10, z: 30 }, undefined, true)
		settle()
		debug.update(1)
		const lines = debug.lines(1)
		expect(lines.filter((line) => line.color === PATH_COLOR)).toHaveLength(1)
		const queued = lines.filter((line) => line.color === QUEUED_COLOR)
		expect(queued).toHaveLength(2)
		// each from the one before: the first from where the path ends
		expect(queued[0].points[0].x).toBeCloseTo(40, 0)
		expect(queued[1].points[0]).toEqual(queued[0].points[1])
	})

	it('are the selected units’ alone, or all the player’s when none is selected', async () => {
		const { controller, debug, settle, a, b } = await setup()
		debug.enabled = true
		controller.select([a.id, b.id])
		controller.smart({ x: 40, z: 15 }, undefined, false)
		settle()
		controller.select([a.id])
		debug.update(1)
		expect(debug.lines(1)).toHaveLength(1)
		controller.select([])
		debug.update(1)
		expect(debug.lines(1)).toHaveLength(2)
	})

	it('are worked out a few times a second, not each frame', async () => {
		const { controller, debug, settle, a } = await setup()
		debug.enabled = true
		controller.select([a.id])
		debug.update(1)
		controller.smart({ x: 40, z: 10 }, undefined, false)
		settle()
		// the frame after: too soon to ask again
		debug.update(0.01)
		expect(debug.lines(1)).toEqual([])
		debug.update(0.3)
		expect(debug.lines(1)).toHaveLength(1)
	})

	it('are drawn on the minimap alone when only that is asked for', async () => {
		const { controller, debug, settle, a } = await setup()
		debug.onMinimap = true
		controller.select([a.id])
		controller.smart({ x: 40, z: 10 }, undefined, false)
		settle()
		debug.update(1)
		expect(debug.lines(1)).toHaveLength(1)
	})
})
