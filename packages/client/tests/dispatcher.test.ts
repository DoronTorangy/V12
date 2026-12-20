/**
 * What a right click and a click on a target do (`CommandDispatcher`, through the controller that owns it): the smart
 * command with the selection, the point, the target and the formation, with the marker its guess puts on the ground; the
 * game's own say first; each command waiting for a target (move, attack, follow, repair, harvest, rally) sending what
 * it is and refusing what it cannot, in words
 */
import { describe, expect, it } from 'vitest'
import { createWorld, LocalSession, type PlayerCommand } from '@v12-engine/engine'
import { Hands } from '#client/client/hands/hands'
import { GameState } from '#client/client/GameState'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { fixtureGame } from '@v12-engine/engine/testing'
import { flatTerrain, run } from './helpers'

/** A view that draws nothing of its own */
const plainView: GameView = {
	units: { looks: {} }
}

const PLAYER = 1
const ENEMY = 2
const NEUTRAL = 0

async function setup(view: GameView = plainView) {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: fixtureGame(),
		players: [
			{ id: NEUTRAL, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
			{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1], resources: { gold: 1000, lumber: 1000 } },
			{ id: ENEMY, name: 'Enemy', team: 2, color: [1, 0, 0] }
		]
	})
	const worker = world.spawn('worker', PLAYER, { x: 20, z: 20 })
	const soldier = world.spawn('soldier', PLAYER, { x: 22, z: 20 })
	const foe = world.spawn('soldier', ENEMY, { x: 28, z: 20 })
	const mine = world.spawn('mine', NEUTRAL, { x: 20, z: 28 })
	const hall = world.spawn('hall', PLAYER, { x: 40, z: 40 })
	// the fog lit, so that the player sees what is near their units
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	const send = session.send.bind(session)
	session.send = (command, seq) => (sent.push(command), send(command, seq))
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	const controller = new Hands(session, state, ui, view)
	const pings: { at: { x: number; z: number }; kind: string }[] = []
	controller.onPing = (at, kind) => pings.push({ at, kind })
	const view_ = (id: number) => state.get(id)!
	return { world, session, controller, ui, sent, pings, state, view: view_, worker, soldier, foe, mine, hall }
}

describe('a right click', () => {
	it('sends the smart command with the selection, the point, the target, the queue and the formation', async () => {
		const { controller, sent, soldier, worker, foe } = await setup()
		controller.select([soldier.id, worker.id])
		controller.setFormation('circle')
		controller.smart({ x: 30, z: 30 }, undefined, false)
		controller.smart({ x: 28, z: 20 }, controller.state.get(foe.id), true)
		expect(sent[0]).toEqual({
			type: 'smart',
			entities: [soldier.id, worker.id],
			point: { x: 30, z: 30 },
			target: undefined,
			queue: false,
			formation: 'circle'
		})
		expect(sent[1]).toMatchObject({ type: 'smart', target: foe.id, queue: true })
	})

	it('puts a marker where it was sent: a move, an attack on an enemy a unit can hurt, a gather, a rally', async () => {
		const { controller, pings, soldier, worker, foe, mine, hall } = await setup()
		controller.select([soldier.id])
		controller.smart({ x: 30, z: 30 }, undefined, false)
		controller.smart({ x: 28, z: 20 }, controller.state.get(foe.id), false)
		controller.select([worker.id])
		controller.smart({ x: 20, z: 28 }, controller.state.get(mine.id), false)
		controller.select([hall.id])
		controller.smart({ x: 44, z: 44 }, undefined, false)
		expect(pings.map((ping) => ping.kind)).toEqual(['move', 'attack', 'gather', 'rally'])
	})

	it('sends nothing for a selection that cannot be commanded, and asks the game’s own say only where there is a client to give it', async () => {
		const { controller, sent, foe } = await setup()
		controller.select([foe.id])
		controller.smart({ x: 30, z: 30 }, undefined, false)
		expect(sent).toEqual([])
		const decided: unknown[] = []
		const made = await setup({
			...plainView,
			input: {
				...plainView?.input,
				onRightClick: (context) => {
					decided.push(context.point)
					return true
				}
			}
		})
		// (needs the client the view's functions are given: not in this fixture, so the game's say is not asked)
		made.controller.select([made.soldier.id])
		made.controller.smart({ x: 30, z: 30 }, undefined, false)
		expect(made.sent.some((command) => command.type === 'smart')).toBe(true)
		expect(decided).toEqual([])
	})
})

describe('a command waiting for its target', () => {
	it('move goes to a point or after a unit, with the marker', async () => {
		const { controller, sent, pings, soldier, foe } = await setup()
		controller.select([soldier.id])
		controller.press('move')
		expect(controller.modes.mode.kind).toBe('target')
		controller.confirmTarget({ x: 30, z: 30 }, undefined, false)
		expect(sent.at(-1)).toMatchObject({ type: 'order', entities: [soldier.id], order: { type: 'move', point: { x: 30, z: 30 } } })
		controller.press('move')
		controller.confirmTarget({ x: 28, z: 20 }, controller.state.get(foe.id), false)
		expect(sent.at(-1)).toMatchObject({ order: { type: 'move', target: foe.id } })
		expect(pings.map((ping) => ping.kind)).toEqual(['move', 'move'])
	})

	it('attack goes at a point or a target, and is marked as one when the target is an enemy it can hurt', async () => {
		const { controller, sent, pings, soldier, foe } = await setup()
		controller.select([soldier.id])
		controller.press('attack')
		controller.confirmTarget({ x: 28, z: 20 }, controller.state.get(foe.id), false)
		expect(sent.at(-1)).toMatchObject({ type: 'attack', entities: [soldier.id], target: foe.id })
		expect(pings.at(-1)?.kind).toBe('attack')
	})

	it('attack is taken by a tower, which cannot move', async () => {
		const { world, session, state, controller, sent, foe } = await setup()
		const tower = world.spawn('tower', PLAYER, { x: 24, z: 20 })
		run(world, 0.2)
		state.apply(session.snapshot())
		controller.select([tower.id])
		controller.modes.mode = { kind: 'target', command: 'attack' }
		controller.confirmTarget({ x: 28, z: 20 }, controller.state.get(foe.id), false)
		const attack = sent.at(-1) as { type: string; entities: number[] }
		expect(attack.type).toBe('attack')
		expect(attack.entities).toEqual([tower.id])
	})

	it('follow takes a unit and refuses anything else, saying so', async () => {
		const { controller, ui, sent, soldier, worker, hall } = await setup()
		controller.select([soldier.id])
		controller.press('follow')
		controller.confirmTarget({ x: 40, z: 40 }, controller.state.get(hall.id), false)
		expect(ui.messages().at(-1)?.text).toMatch(/unit/i)
		expect(sent.some((command) => command.type === 'order')).toBe(false)
		controller.confirmTarget({ x: 20, z: 20 }, controller.state.get(worker.id), false)
		expect(sent.at(-1)).toMatchObject({ order: { type: 'follow', target: worker.id } })
	})

	it('harvest wants a resource, and repair a hurt building of the player’s', async () => {
		const { controller, ui, sent, worker, mine, hall } = await setup()
		controller.select([worker.id])
		controller.press('harvest')
		controller.confirmTarget({ x: 30, z: 30 }, undefined, false)
		expect(ui.messages().length).toBeGreaterThan(0)
		controller.confirmTarget({ x: 20, z: 28 }, controller.state.get(mine.id), false)
		expect(sent.at(-1)).toMatchObject({ order: { type: 'harvest', target: mine.id } })
		// a building that is not hurt is not repaired
		controller.press('repair')
		const before = sent.length
		controller.confirmTarget({ x: 40, z: 40 }, controller.state.get(hall.id), false)
		expect(sent.length).toBe(before)
	})

	it('rally sends the buildings that train, where it is told', async () => {
		const { controller, sent, hall } = await setup()
		controller.select([hall.id])
		controller.press('rally')
		controller.confirmTarget({ x: 44, z: 30 }, undefined, false)
		expect(sent.at(-1)).toMatchObject({ type: 'rally', buildings: [hall.id], point: { x: 44, z: 30 } })
	})
})
