/**
 * Abilities changed at runtime on the screen (E2E-PLAN AB16, the ability changes pack): a hero's ability in the place of
 * one it learns for a while (a stolen ultimate, an awakened stance) shows in that one's place on its panel and its card,
 * and the one it took the place of is back there after
 */
import { describe, expect, it } from 'vitest'
import { abilityChangesPack, createWorld, learn, LocalSession, swapAbility } from '@v12-engine/engine'
import { fixtureGame } from '@v12-engine/engine/testing'
import { heroesViewPack } from '#client/client/hands/heroesHud'
import { GameState } from '#client/client/GameState'
import { Hands } from '#client/client/hands/hands'
import { createUi } from '#client/client/ui'
import { flatTerrain, run } from './helpers'

const PLAYER = 1

describe("a hero's ability in the place of another for a while", () => {
	it('shows in its place on the panel and the card, and the other is back after', async () => {
		const fixture = fixtureGame()
		const world = await createWorld({
			terrain: flatTerrain(),
			rules: { ...fixture, packs: [...fixture.packs!, abilityChangesPack()] },
			players: [
				{ id: 0, name: 'Neutral', team: 0, color: [1, 1, 0], neutral: true },
				{ id: PLAYER, name: 'Player', team: 1, color: [0, 0, 1] }
			]
		})
		const hero = world.spawn('hero', PLAYER, { x: 20, z: 20 })
		run(world, 0.2)
		learn(world, hero, 'heal')
		const session = new LocalSession(world, PLAYER)
		const state = new GameState(world.registry, PLAYER, 1)
		const ui = createUi()
		const hands = new Hands(session, state, ui, { units: { looks: {} }, packs: [heroesViewPack()] })
		const catchUp = () => {
			for (const snapshot of session.update(world.dt)) state.apply(snapshot)
			hands.sync()
		}
		catchUp()
		hands.select([hero.id])
		catchUp()
		expect(ui.slot('hero')!.abilities.map((ability) => ability.id)).toEqual(['heal', 'guard'])
		const other = world.registry.abilities.all().find((def) => !['heal', 'guard'].includes(def.id) && def.target !== 'passive')!
		swapAbility(world, hero, 'heal', other.id, { until: 2 })
		run(world, 0.1)
		catchUp()
		expect(ui.slot('hero')!.abilities.map((ability) => ability.id)).toEqual([other.id, 'guard'])
		expect(ui.slot('hero')!.innate.map((ability) => ability.id)).not.toContain(other.id)
		expect(hands.commandCard.buttons().some((button) => button.ability?.id === other.id)).toBe(true)
		run(world, 2)
		catchUp()
		expect(ui.slot('hero')!.abilities.map((ability) => ability.id)).toEqual(['heal', 'guard'])
		expect(hands.commandCard.buttons().some((button) => button.ability?.id === other.id)).toBe(false)
		world.dispose()
	})
})
