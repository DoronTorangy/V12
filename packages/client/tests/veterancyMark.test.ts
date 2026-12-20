/** A unit's rank of veterancy on its plate (master plan OH1, `veterancyMark`): a chevron a rank, nothing without */
import { describe, expect, it } from 'vitest'
import { veterancyMark, veterancyRank } from '#client/client/veterancy'
import type { EntityView } from '#client/client/GameState'

const unit = (rank?: number) => ({ state: { components: rank === undefined ? {} : { 'core.veterancy': { xp: 10, rank } } } }) as EntityView

describe('veterancyMark', () => {
	it('draws nothing for a unit with no rank, and a chevron a rank for one with', () => {
		expect(veterancyRank(unit())).toBe(0)
		expect(veterancyRank(unit(3))).toBe(3)
		const mark = veterancyMark({ size: 6, ranks: 3 })
		expect(mark.width).toBe(22)
		const strokes: number[] = []
		const context = new Proxy({} as Record<string, unknown>, {
			get: (target, name) => (name === 'stroke' ? () => strokes.push(1) : (target[name as string] ?? (() => undefined))),
			set: (target, name, value) => ((target[name as string] = value), true)
		}) as unknown as CanvasRenderingContext2D
		mark.draw(context, unit(), { x: 0, y: 0, width: mark.width, height: mark.height })
		expect(strokes).toHaveLength(0)
		mark.draw(context, unit(3), { x: 0, y: 0, width: mark.width, height: mark.height })
		expect(strokes).toHaveLength(3)
	})
})
