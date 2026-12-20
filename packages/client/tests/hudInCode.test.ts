/**
 * The HUD as a game has it (item 75): its resources written its way or kept hidden, the stats and activity of what is
 * selected, the messages, and scenes of its own
 */
import { describe, expect, it } from 'vitest'
import { LocalSession } from '@v12-engine/engine'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import type { GameView } from '#client/client/view'
import { createScenes } from '@v12-engine/client/app'
import { PLAYER, testWorld } from './helpers'
import { sceneRef } from '#client/app/types'

async function setup(view: Omit<GameView, 'units'>) {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	ui.filterMessage = view.hud?.onMessage
	const controller = new Hands(session, state, ui, {
		units: { looks: {} },
		...view
	})
	return { world, session, state, controller, ui, soldier }
}

describe('the HUD', () => {
	it('writes resources the game’s way, and leaves out what it keeps hidden', async () => {
		const { controller, ui, world, session, state } = await setup({
			hud: {
				resources: { gold: { format: (amount) => `${(amount / 1000).toFixed(1)}k` }, lumber: { hidden: true } }
			}
		})
		world.player(PLAYER).resources.gold = 1500
		state.apply(session.snapshot())
		controller.sync()
		const amounts = ui.resources().amounts
		expect(amounts.find((amount) => amount.id === 'gold')?.text).toBe('1.5k')
		expect(amounts.some((amount) => amount.id === 'lumber')).toBe(false)
	})

	it('shows the stats and the activity of what is selected as the game words them', async () => {
		const { controller, ui, soldier } = await setup({
			hud: {
				stats: (_entity, lines) => [
					...lines.filter((line) => line.id === 'armor'),
					{ id: 'morale', label: 'Morale', value: 'High', hint: 'How brave' }
				],
				activity: (entity) => (entity.def.id === 'soldier' ? 'Standing guard' : undefined)
			}
		})
		controller.select([soldier.id])
		controller.sync()
		const [item] = ui.selection()
		expect(item.stats.map((line) => line.id)).toEqual(['armor', 'morale'])
		expect(item.activity).toBe('Standing guard')
	})

	it('passes messages through the game: reworded, or kept quiet', async () => {
		const { ui } = await setup({ hud: { onMessage: (text) => (text.startsWith('Not enough') ? null : text.toUpperCase()) } })
		ui.pushMessage('Not enough gold')
		ui.pushMessage('Your base is under attack', 'info')
		expect(ui.messages().map((message) => message.text)).toEqual(['YOUR BASE IS UNDER ATTACK'])
	})
})

describe('scenes of a game’s own', () => {
	it('are added to what the app opens, and to its list', () => {
		// an app's scenes, with one of its own already
		const scenes = createScenes([{ id: 'menu', name: 'Menu', open: () => () => {} }], [{ label: 'Menu', scene: sceneRef('menu') }])
		scenes.register({ id: 'test.campaign', name: 'Campaign', open: () => () => {} }, { label: 'Campaign' })
		// again, as a module loaded again does: still once on the list (L22)
		scenes.register({ id: 'test.campaign', name: 'Campaign', open: () => () => {} }, { label: 'Campaign' })
		expect(scenes.find('test.campaign')?.name).toBe('Campaign')
		expect(scenes.entries().at(-1)).toMatchObject({ label: 'Campaign', scene: { id: 'test.campaign' } })
		expect(scenes.entries().filter((entry) => entry.scene.id === 'test.campaign')).toHaveLength(1)
	})
})
