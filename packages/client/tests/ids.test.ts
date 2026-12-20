/**
 * Ids the compiler checks (L27): a game's ids are text to the engine, and a slip in one was found when the game ran,
 * if it was found. Named once (`defineIds`), the compiler checks them in the rules and in the view; left as text, a
 * view that names what its rules do not have is said so when the game is put together (`checkGame`)
 */
import { describe, expect, it, vi } from 'vitest'
import { defineIds, type IdOf } from '@v12-engine/engine'
import type { GameView } from '#client/client/view'
import { checkGame, loadedGame } from '#client/client/game'
import { fallbackLook } from '#client/client/looks'
import { fixtureGame } from '@v12-engine/engine/testing'

describe('ids named once', () => {
	it('are themselves, by name, and say when one is there twice', () => {
		const UNITS = defineIds('knight', 'archer')
		expect(UNITS).toEqual({ knight: 'knight', archer: 'archer' })
		expect(Object.isFrozen(UNITS)).toBe(true)
		expect(() => defineIds('knight', 'knight')).toThrow('"knight" is there twice')
		// @ts-expect-error: a slip in an id does not compile
		expect(UNITS.knigt).toBeUndefined()
	})

	it('are what the compiler checks a view by: no look for a type there is none of, none forgotten', () => {
		const UNITS = defineIds('knight', 'archer')
		type Unit = IdOf<typeof UNITS>
		const look = fallbackLook
		const whole: GameView<Unit> = {
			units: { looks: { knight: look, archer: look } }
		}
		const slip: GameView<Unit> = {
			// @ts-expect-error: `archr` is no unit type
			units: { looks: { knight: look, archer: look, archr: look } }
		}
		const forgotten: GameView<Unit> = {
			// @ts-expect-error: the archer has no look
			units: { looks: { knight: look } }
		}
		// a view with its ids named is a view like any other
		const plain: GameView = whole
		expect([plain, slip, forgotten]).toHaveLength(3)
	})

	it('and its messages: words for every key, and for the engine’s own where the game has others', () => {
		type Key = 'won' | 'lost'
		const whole: GameView<string, string, Key> = {
			units: { looks: {} },
			hud: {
				messages: { won: 'You won', lost: 'You lost', queueFull: 'No more room' }
			}
		}
		const forgotten: GameView<string, string, Key> = {
			units: { looks: {} },
			hud: {
				// @ts-expect-error: no words for `lost`
				messages: { won: 'You won' }
			}
		}
		const slip: GameView<string, string, Key> = {
			units: { looks: {} },
			hud: {
				// @ts-expect-error: `wonn` is no key of the game's, nor of the engine's
				messages: { won: 'You won', lost: 'You lost', wonn: '' }
			}
		}
		expect([whole, forgotten, slip]).toHaveLength(3)
	})
})

describe('a game put together', () => {
	const look = fallbackLook

	it('says what of its view its rules do not have, with what was most likely meant', () => {
		const view: GameView = {
			units: {
				looks: { soldier: look, soldeir: look }
			},
			hud: {
				icons: { abilities: { nothingLikeIt: 'x.png' } },
				resources: { gold: {}, lumbar: {} },
				heroStats: ['attackDamage', 'atackSpeed']
			}
		}
		const problems = checkGame({ rules: fixtureGame(), view })
		expect(problems.map((problem) => [problem.where, problem.id])).toEqual([
			['view.units.looks', 'soldeir'],
			['view.hud.resources', 'lumbar'],
			['view.hud.icons.abilities', 'nothingLikeIt'],
			['view.hud.heroStats', 'atackSpeed']
		])
		expect(problems[0].message).toBe('view.units.looks has "soldeir", which is no unit type of its rules. Did you mean "soldier"?')
		expect(problems[1].message).toContain('Did you mean "lumber"?')
		// nothing near it: nothing is guessed
		expect(problems[2].message).not.toContain('Did you mean')
	})

	it('warns of each when it is defined, throws when asked to, or says nothing', () => {
		const rules = { ...fixtureGame(), id: 'ids-test' }
		const view: GameView = {
			units: { looks: { soldeir: look } }
		}
		const warned = vi.spyOn(console, 'warn').mockImplementation(() => {})
		loadedGame(rules, view)
		expect(warned).toHaveBeenCalledTimes(1)
		expect(String(warned.mock.calls[0][0])).toContain('The game "ids-test": view.units.looks has "soldeir"')
		loadedGame(rules, view, [], false)
		expect(warned).toHaveBeenCalledTimes(1)
		expect(() => loadedGame(rules, view, [], 'throw')).toThrow(/does not fit together:\n- view\.units\.looks has "soldeir"/)
		warned.mockRestore()
	})
})
