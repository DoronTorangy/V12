/**
 * Melee's own cinematic lane (`cheerLane`): listed on its view, read by its own reader. How a game's lane plays is the
 * client's own test (`packages/client/tests/cinematicLanes.test.ts`)
 */
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, LaneRegistry, readCinematic } from '@v12-engine/client'
import { cheerLane } from '#example/games/melee/view/cheerLane'
import { meleeView } from '#example/games/melee/view/index'

describe("melee's cheer lane", () => {
	it('is listed on its view, and reads its items by its own reader', () => {
		expect(meleeView.cinematics?.lanes).toContain(cheerLane)
		expect(new LaneRegistry([...BUILT_IN_LANES, ...meleeView.cinematics?.lanes!]).kinds()).toContain('melee.cheer')
		expect(() =>
			readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'melee.cheer', items: [{ at: 0, who: 'them' }] }] }, { lanes: [cheerLane] })
		).toThrow('x.lanes[0].items[0].who is one of me, enemy, everyone')
		const read = readCinematic({ id: 'x', lanes: [{ id: 'c', kind: 'melee.cheer', items: [{ at: 0 }] }] }, { lanes: [cheerLane] })
		expect(read.lanes[0].items[0]).toEqual({ at: 0, who: 'everyone' })
	})
})
