/**
 * The player's hands as a game programs them (item 74): buttons of its own on the card, the card edited, presses
 * stepped in on, commands changed before they go, right-clicks, words, and how the player selects
 */
import { describe, expect, it } from 'vitest'
import { pageRuntime } from '#client/client/runtime'
import { LocalSession, type PlayerCommand } from '@v12-engine/engine'
import type { GameClientApi } from '#client/client/clientApi'
import { GameState } from '#client/client/GameState'
import { Hands, iconsOf } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import type { GameButton, GameView } from '#client/client/view'
import { ENEMY, PLAYER, testWorld } from './helpers'

async function setup(view: Omit<GameView, 'units'>) {
	const world = await testWorld()
	const soldier = world.spawn('soldier', PLAYER, { x: 20, z: 20 })
	const other = world.spawn('soldier', PLAYER, { x: 22, z: 20 })
	const worker = world.spawn('worker', PLAYER, { x: 21, z: 22 })
	const enemy = world.spawn('soldier', ENEMY, { x: 30, z: 20 })
	world.step()
	const session = new LocalSession(world, PLAYER)
	const sent: PlayerCommand[] = []
	session.send = (command) => sent.push(command)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const ui = createUi()
	// the hands are made of the client, and the client has them: filled in once both are there
	const client = { state, runtime: pageRuntime } as GameClientApi
	const controller = new Hands(
		session,
		state,
		ui,
		{
			units: { looks: {} },
			...view
		},
		undefined,
		client
	)
	Object.assign(client, { controller })
	return { world, controller, state, sent, ui, soldier, other, worker, enemy }
}

describe('the pictures of the HUD', () => {
	it("takes a type's portrait picture where the set of the game has none of it", () => {
		const looks = { soldier: { height: 1, shapes: [], portrait: { picture: 'images/soldier.webp' } }, worker: { height: 1, shapes: [] } }
		const set = iconsOf({ units: { looks } })
		expect(set.units).toEqual({ soldier: 'images/soldier.webp' })
		expect(set.portraits).toEqual({ soldier: 'images/soldier.webp' })
		const own = iconsOf({ units: { looks }, hud: { icons: { units: { soldier: 'own.svg', worker: 'worker.svg' } } } })
		expect(own.units).toEqual({ soldier: 'own.svg', worker: 'worker.svg' })
		expect(own.portraits).toEqual({ soldier: 'images/soldier.webp' })
	})
	it('leaves the set as it is where no type has one', () => {
		const icons = { units: { worker: 'worker.svg' } }
		expect(iconsOf({ units: { looks: {} }, hud: { icons } })).toBe(icons)
	})
})

describe('the command card', () => {
	it('says of what a building trains what its type says it is, or only that it trains it', async () => {
		const { controller, world, state } = await setup({})
		const barracks = world.spawn('barracks', PLAYER, { x: 10, z: 10 })
		world.step()
		state.apply(new LocalSession(world, PLAYER).snapshot())
		const about = () => {
			controller.select([barracks.id])
			return controller.card().find((button) => button.id === 'train:soldier')?.description
		}
		expect(about()).toBe('Train Soldier')
		const { def } = world.find({ type: 'soldier' })[0]
		def.description = 'Holds the line'
		expect(about()).toBe('Holds the line')
		delete def.description
	})

	it('has buttons of the game’s own that run code, send its commands, aim and open menus', async () => {
		const pressed: string[] = []
		const aimed: number[] = []
		const { controller, soldier, enemy, sent, state } = await setup({
			hud: {
				cardButtons: ({ primary, menu }) =>
					primary?.def.id !== 'soldier'
						? []
						: (
								[
									{ id: 'shout', label: 'Shout', hotkey: 'Y', slot: 11, onPress: ({ primary }) => void pressed.push(`shout ${primary!.id}`) },
									{ id: 'formations', label: 'Formations', opens: 'formations' },
									{ id: 'wedge', label: 'Wedge', menu: 'formations', command: { type: 'mod', command: 'wedge', args: {} } as never },
									{
										id: 'mark',
										label: 'Mark',
										target: { unit: true, hint: 'Mark: click a unit', onTarget: ({ target }) => void aimed.push(target!.id) }
									}
								] satisfies GameButton[] as GameButton[]
							).filter((button) => (button.menu ?? 'root') === menu || !button.menu)
			}
		})
		controller.select([soldier.id])
		const card = controller.card()
		expect(card.find((button) => button.id === 'game:shout')).toMatchObject({ slot: 11, hotkey: 'Y' })
		// a slot of its own when it says none
		const mark = card.find((button) => button.id === 'game:mark')!
		expect(card.filter((button) => button.slot === mark.slot)).toHaveLength(1)

		controller.hotkey('y')
		expect(pressed).toEqual([`shout ${soldier.id}`])

		controller.press('game:mark')
		expect(controller.mode).toEqual({ kind: 'target', command: 'game:mark' })
		// the card put together again while it waits for the click (as the HUD does), it still knows what it waits for
		expect(controller.card().some((button) => button.id === 'game:mark')).toBe(false)
		expect(controller.hint()).toBe('Mark: click a unit')
		controller.confirmTarget({ x: 30, z: 20 }, state.get(enemy.id), false)
		expect(aimed).toEqual([enemy.id])

		controller.press('game:formations')
		expect(controller.card().map((button) => button.id)).toEqual(['cancel', 'game:wedge'])
		controller.press('game:wedge')
		expect(sent.at(-1)).toMatchObject({ type: 'mod', command: 'wedge' })
		controller.press('cancel')
		expect(controller.card().some((button) => button.id === 'move')).toBe(true)
	})

	it('is the game’s to edit, and a press the game’s to step in on', async () => {
		const { controller, soldier, sent } = await setup({
			hud: {
				editCard: (buttons) =>
					buttons.filter((button) => button.id !== 'patrol').map((button) => (button.id === 'stop' ? { ...button, label: 'Halt' } : button))
			},
			input: {
				// a tutorial that allows only Hold
				onPress: (button) => button.id !== 'hold'
			}
		})
		controller.select([soldier.id])
		const card = controller.card()
		expect(card.some((button) => button.id === 'patrol')).toBe(false)
		expect(card.find((button) => button.id === 'stop')!.label).toBe('Halt')
		controller.press('stop')
		expect(sent).toEqual([])
		controller.press('hold')
		expect(sent.map((command) => command.type)).toEqual(['order'])
	})

	it('speaks the game’s words', async () => {
		const { controller, soldier } = await setup({
			hud: { messages: { 'card.move': 'March', moveHint: 'March where?' } }
		})
		controller.select([soldier.id])
		expect(controller.card().find((button) => button.id === 'move')!.label).toBe('March')
		controller.press('move')
		expect(controller.hint()).toBe('March where?')
	})
})

describe('commands', () => {
	it('go through the game’s hands first: changed, fanned out or stopped', async () => {
		const { controller, soldier, other, sent } = await setup({
			input: {
				beforeSend: (command) =>
					command.type === 'stop'
						? null
						: command.type === 'order' && 'order' in command && command.order.type === 'hold'
							? [command, { ...command, queue: true }]
							: undefined
			}
		})
		controller.select([soldier.id, other.id])
		controller.press('stop')
		controller.press('hold')
		expect(sent.map((command) => command.type)).toEqual(['order', 'order'])
	})

	it('of a right-click are the game’s to take, or to mark its own way', async () => {
		const pings: string[] = []
		let takeIt = true
		const { controller, soldier, sent } = await setup({
			input: {
				onRightClick: ({ target }) => (takeIt ? true : { ping: target ? 'attack' : null })
			}
		})
		controller.onPing = (_point, kind) => void pings.push(kind)
		controller.select([soldier.id])
		controller.smart({ x: 25, z: 25 }, undefined, false)
		expect(sent).toEqual([])
		takeIt = false
		controller.smart({ x: 25, z: 25 }, undefined, false)
		expect(sent.map((command) => command.type)).toEqual(['smart'])
		expect(pings).toEqual([])
	})
})

describe('selecting', () => {
	it('goes by the game’s order, its pick for the card, and its limit', async () => {
		const { controller, soldier, other, worker } = await setup({
			input: {
				selection: {
					// workers first
					order: (a, b) => Number(!a.def.harvester) - Number(!b.def.harvester),
					primary: (selected) => selected.find((entity) => entity.def.id === 'soldier'),
					max: 2
				}
			}
		})
		controller.select([soldier.id, other.id, worker.id])
		expect(controller.selection).toEqual([worker.id, soldier.id])
		expect(controller.primary()!.id).toBe(soldier.id)
	})
})
