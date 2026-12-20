/**
 * A command card of any size (S17): melee's card comes out as it was on the 4 by 3 card (every unit type's buttons
 * in the very slots kept from before the card had a size), and a game's card of another size puts a unit's abilities on
 * its last row, what a smaller card has no slot for in free ones (Cancel last), and what a place hires on its first free row
 */
import { describe, expect, it } from 'vitest'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { createWorld, type Rules, LocalSession, type UnitTypeDef } from '@v12-engine/engine'
import { GameState } from '../../../packages/client/src/client/GameState'
import { Hands } from '../../../packages/client/src/client/hands/hands'
import { createUi } from '../../../packages/client/src/client/ui'
import type { GameView } from '../../../packages/client/src/client/view'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { flatTerrain, run } from './helpers'

const PLAYER = 1
const KEPT = join(import.meta.dirname, 'cards', 'melee.json')

/** The card one of the player's units of this type shows, and its menus: each button's slot, by id */
async function layout(game: Rules, view: GameView, def: UnitTypeDef): Promise<Record<string, Record<string, number>>> {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
		seed: 7,
		players: [
			{
				id: PLAYER,
				name: 'Player',
				team: 1,
				color: [0, 0, 1],
				resources: Object.fromEntries((game.resources ?? []).map((r) => [r.id, 10000])),
				// of the unit's race, for its card to have what its race makes
				...(def.race && { race: def.race })
			}
		]
	})
	const entity = world.spawn(def.id, PLAYER, { x: 24, z: 24 })
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const controller = new Hands(session, state, createUi(), view)
	controller.select([entity.id])
	const slots = () => Object.fromEntries(controller.card().map((button) => [button.id, button.slot]))
	const cards: Record<string, Record<string, number>> = { root: slots() }
	for (const menu of ['build-menu', 'skills-menu']) {
		if (!controller.card().some((button) => button.id === menu)) continue
		controller.press(menu)
		cards[menu] = slots()
		// a builder with more than the card holds: the rest on a page of their own
		if (controller.card().some((button) => button.id === 'build-more')) {
			controller.press('build-more')
			cards['build-more'] = slots()
		}
		controller.press('cancel')
	}
	return cards
}

async function meleeCards() {
	const all: Record<string, Record<string, Record<string, number>>> = {}
	for (const def of melee.units) all[def.id] = await layout(melee, meleeView, def)
	return all
}

describe('a command card of any size', () => {
	it('comes out for melee as it was, every button in its slot', async () => {
		const cards = await meleeCards()
		// made once with the card as it was before it had a size, and kept
		if (process.env.KEEP_CARDS) writeFileSync(KEPT, `${JSON.stringify(cards, null, '\t')}\n`)
		expect(cards).toEqual(JSON.parse(readFileSync(KEPT, 'utf8')))
	})

	it('puts abilities on the last row of a card of the game’s size, and what has no slot in free ones, Cancel last', async () => {
		const footman = melee.units.find((unit) => unit.id === 'footman')!
		const wide = await layout(
			melee,
			{
				...meleeView,
				hud: {
					...meleeView?.hud,
					cardSize: { columns: 5, rows: 3 }
				}
			},
			footman
		)
		const abilities = Object.entries(wide.root).filter(([id]) => id.startsWith('ability:') || id.startsWith('cast:'))
		for (const [, slot] of abilities) expect(slot).toBeGreaterThanOrEqual(10)

		const small = await layout(
			melee,
			{
				...meleeView,
				hud: {
					...meleeView?.hud,
					cardSize: { columns: 3, rows: 2 }
				}
			},
			footman
		)
		const placed = Object.values(small.root).filter((slot) => slot >= 0)
		expect(Math.max(...placed)).toBeLessThan(6)
		expect(new Set(placed).size).toBe(placed.length)
	})
})
