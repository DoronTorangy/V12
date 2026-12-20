/**
 * The lines of the orders queued for what is selected (RV87, `MarksLook.waypoints`): from where each unit is drawn to
 * where it goes now, then from place to place, a flag at each; none for a unit with nothing queued, one hidden, or one
 * the player does not command
 */
import { fake } from '#client/api/testing'
import { describe, expect, it } from 'vitest'
import type { EntityView, GameState } from '#client/client/GameState'
import { orderLines, WAYPOINTS_COLOR } from '#client/client/game/orderLines'

function unit(id: number, own: object | undefined, more: object = {}) {
	return fake<EntityView>({ id, hidden: false, own, at: () => ({ x: id, z: 0 }), ...more })
}

describe('the lines of the orders queued', () => {
	it('go from each unit to where it goes now, then from place to place; none for a unit with nothing queued', () => {
		const units = new Map<number, EntityView>([
			[
				1,
				unit(1, {
					goal: { x: 5, z: 0 },
					waypoints: [
						{ x: 5, z: 5 },
						{ x: 0, z: 5 }
					]
				})
			],
			[2, unit(2, { goal: { x: 9, z: 9 } })],
			[3, unit(3, { waypoints: [{ x: 3, z: 3 }] })],
			[4, unit(4, { waypoints: [{ x: 4, z: 4 }] }, { hidden: true })],
			[5, unit(5, { waypoints: [{ x: 5, z: 5 }] })]
		])
		const state = fake<GameState>({ get: (id: number) => units.get(id), mayCommand: (entity: EntityView) => entity.id !== 5 })
		const lines = orderLines(state, [1, 2, 3, 4, 5, 6], 0.5, WAYPOINTS_COLOR)
		expect(lines.map((line) => line.points)).toEqual([
			[
				{ x: 1, z: 0 },
				{ x: 5, z: 0 }
			],
			[
				{ x: 5, z: 0 },
				{ x: 5, z: 5 }
			],
			[
				{ x: 5, z: 5 },
				{ x: 0, z: 5 }
			],
			// no goal now (it waits, or has just arrived): from where it stands
			[
				{ x: 3, z: 0 },
				{ x: 3, z: 3 }
			]
		])
		expect(lines.every((line) => line.destination && line.color === WAYPOINTS_COLOR)).toBe(true)
	})
})
