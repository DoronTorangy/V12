/**
 * A game got ready in the page (L23, AP4): a game made with `createGame` loaded (`loadGame`: its view fetched once,
 * checked against its rules, the game known to the page by its id), and the rules and the view put together as one
 * (`loadedGame`), where the two were matched by id in tables kept by hand, one for the scenes and one for the server
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { createGame, type ModDef } from '@v12-engine/engine'
import { gameById, knownGames, knownRules, loadedGame, loadGame, registerGame, registerMod, unregisterGame, mergeMods } from '#client/client/game'
import { fixtureGame } from '@v12-engine/engine/testing'
import type { GameView } from '#client/client/view'

const rules = { ...fixtureGame(), id: 'test-game' }
/** A view that draws nothing of its own */
const view: GameView = {
	units: { looks: {} }
}
afterEach(() => void unregisterGame('test-game'))

const richer: ModDef = { id: 'test-richer', name: 'Richer', version: '1.0.0', apply: () => {} }

describe('a game loaded', () => {
	it('is its rules and its view, known to the page by the id of its rules once registered: putting it together registers nothing', () => {
		const game = loadedGame(rules, view)
		expect(game).toMatchObject({ id: 'test-game', rules, view })
		expect(gameById('test-game')).toBeUndefined()
		registerGame(game)
		expect(gameById('test-game')).toBe(game)
		expect(knownGames()).toContain(game)
		expect(knownRules()['test-game']).toBe(rules)
		expect(gameById('nothing')).toBeUndefined()
		expect(unregisterGame('test-game')).toBe(true)
		expect(gameById('test-game')).toBeUndefined()
	})

	it('registered again takes the place of one of the same id, as a module loaded again does', () => {
		registerGame(loadedGame(rules, view))
		const again = loadedGame({ ...rules, name: 'Again' }, view)
		registerGame(again)
		expect(gameById('test-game')).toBe(again)
		expect(knownGames().filter((game) => game.id === 'test-game')).toHaveLength(1)
	})

	it('is found with mods on it by the name they give it, with the look of the game under them', () => {
		const game = loadedGame(rules, view)
		registerGame(game)
		// a mod the page does not have: no game
		expect(gameById('test-game+test-richer')).toBeUndefined()
		registerMod(richer)
		const found = gameById('test-game+test-richer')!
		expect(found.rules.id).toBe('test-game+test-richer')
		expect(found.view).toBe(view)
		expect(mergeMods(game, [richer]).id).toBe(found.id)
		expect(mergeMods(game, [])).toBe(game)
	})

	it('of a createGame: its view fetched once, as it is loaded, and the game known to the page from then on', async () => {
		const fetch = vi.fn(() => Promise.resolve({ view }))
		const game = createGame(rules).view(fetch)
		expect(fetch).not.toHaveBeenCalled()
		const [one, two] = await Promise.all([loadGame(game), loadGame(game)])
		expect(one).toBe(two)
		expect(fetch).toHaveBeenCalledTimes(1)
		expect(one).toMatchObject({ id: 'test-game', rules: game.toRules(), view })
		expect(gameById('test-game')).toBe(one)
	})

	it('of a createGame checks its view against its rules as the game says, and tries a fetch that failed again', async () => {
		const wrong: GameView = { units: { looks: { soldeir: { height: 1, shapes: [] } } } }
		await expect(loadGame(createGame({ ...rules, checkView: 'throw' }).view(wrong))).rejects.toThrow(/does not fit together:\n- view\.units\.looks has "soldeir"/)
		let fetches = 0
		const flaky = createGame(rules).view(() => (fetches++ === 0 ? Promise.reject(new Error('offline')) : Promise.resolve({ default: view })))
		await expect(loadGame(flaky)).rejects.toThrow('offline')
		expect((await loadGame(flaky)).view).toBe(view)
		expect(fetches).toBe(2)
	})
})
