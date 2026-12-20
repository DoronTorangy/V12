/**
 * Melee put together (`checkGame`): its view names nothing its rules do not have. How a game is checked is the
 * client's own test (`packages/client/tests/ids.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { checkGame } from '../../../packages/client/src/client/game'
import { melee } from '#example/games/melee/index'
import { meleeView } from '#example/games/melee/view/index'

describe('melee put together', () => {
	it('finds nothing wrong with the games of this repository', () => {
		expect(checkGame({ rules: melee, view: meleeView })).toEqual([])
	})
})
