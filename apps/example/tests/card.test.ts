/**
 * The command card of every unit type, in every game: no two buttons on the same key, or in the same place.
 * The layout and the keys come from the client and the game's view together, which is where a clash would come from.
 */
import { describe, expect, it } from 'vitest'
import { createWorld, type Rules, grantXp, LocalSession, type UnitTypeDef, heroOf } from '@v12-engine/engine'
import { GameState } from '../../../packages/client/src/client/GameState'
import { Hands } from '../../../packages/client/src/client/hands/hands'
import { createUi } from '../../../packages/client/src/client/ui'
import type { GameView } from '../../../packages/client/src/client/view'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'
import { flatTerrain, run } from './helpers'

const PLAYER = 1

/** The cards one of the player's units of this type shows: the first one, and its menus */
async function cardsOf(game: Rules, view: GameView, def: UnitTypeDef) {
	const world = await createWorld({
		terrain: flatTerrain(),
		rules: game,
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
	if (heroOf(entity)) {
		// a hero with everything learned there is to learn, and points left: every button it can have
		grantXp(world, entity, world.settings.heroes.xpForLevel(world.settings.heroes.maxHeroLevel))
		for (const ability of entity.def.hero!.learns) world.issue({ type: 'learn', player: PLAYER, entity: entity.id, ability })
	}
	if (def.revives) {
		// heroes to bring back: a button each
		for (const type of (def.trains ?? []).slice(0, 2)) world.kill(world.spawn(type, PLAYER, { x: 30, z: 30 }))
	}
	run(world, 0.2)
	const session = new LocalSession(world, PLAYER)
	const state = new GameState(world.registry, PLAYER, world.player(PLAYER).team)
	state.apply(session.snapshot())
	const controller = new Hands(session, state, createUi(), view)
	controller.select([entity.id])
	const cards = [{ menu: 'root', buttons: controller.card() }]
	for (const menu of ['build-menu', 'skills-menu']) {
		if (!controller.card().some((button) => button.id === menu)) continue
		controller.press(menu)
		cards.push({ menu, buttons: controller.card() })
		controller.press('cancel')
	}
	return cards
}

/** What is on the same key or the same slot as something else on the card */
function clashes(buttons: { id: string; hotkey: string; slot: number }[]): string[] {
	const found: string[] = []
	const keys = new Map<string, string>()
	const slots = new Map<number, string>()
	for (const button of buttons) {
		const key = button.hotkey.toLowerCase()
		if (key && keys.has(key)) found.push(`${button.id} and ${keys.get(key)} on the key ${button.hotkey}`)
		if (key) keys.set(key, button.id)
		if (button.slot >= 0 && slots.has(button.slot)) found.push(`${button.id} and ${slots.get(button.slot)} in slot ${button.slot}`)
		if (button.slot >= 0) slots.set(button.slot, button.id)
	}
	return found
}

describe('command cards', () => {
	for (const [name, game, view] of [['melee', melee, meleeView]] as const) {
		it(`have one button to a key and to a place, for every unit type of ${name}`, async () => {
			const found: string[] = []
			for (const def of game.units) {
				if (def.kind === 'resource' || def.invulnerable) continue
				for (const { menu, buttons } of await cardsOf(game, view, def)) {
					for (const clash of clashes(buttons)) found.push(`${def.id} (${menu}): ${clash}`)
				}
			}
			expect(found).toEqual([])
		})
	}
})
