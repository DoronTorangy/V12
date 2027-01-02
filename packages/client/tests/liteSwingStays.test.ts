/** What cuts the swing of a unit shown where its player's screen predicts it: a walk, and not being evened out by a little */
import { describe, expect, it } from 'vitest'
import { fake } from '#client/api/testing'
import type { EntityView } from '#client/client/GameState'
import { type Acting, staysToStrike } from '#client/lite/units/actions'

const swordsman = (predicted: boolean) => fake<Acting>({ entity: fake<EntityView>({ pos: { x: 5, z: 5 }, predicted }) })

describe('a predicted unit that swings', () => {
	it('stands to strike while it is evened out by a little, and walks once it has gone a step', () => {
		const record = swordsman(true)
		expect(staysToStrike(record, true)).toBe(true)
		record.entity.pos.x = 5.1
		expect(staysToStrike(record, true)).toBe(true)
		record.entity.pos.x = 5.4
		expect(staysToStrike(record, true)).toBe(false)
	})

	it('measures the next swing from where that one began, and walks as ever once the blow fell', () => {
		const record = swordsman(true)
		staysToStrike(record, true)
		record.entity.pos.x = 8
		expect(staysToStrike(record, false)).toBe(false)
		expect(staysToStrike(record, true)).toBe(true)
	})

	it('is for those predicted only: the host says of the others where they are', () => {
		expect(staysToStrike(swordsman(false), true)).toBe(false)
	})
})
