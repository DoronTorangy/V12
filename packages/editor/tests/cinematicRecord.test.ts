/**
 * A camera move recorded (CN43): the samples a straight line between their neighbours already gives dropped (a turn
 * the short way round, the lens and what it looks at too), the take put on a camera lane in the place of its keys over
 * the stretch, its clips kept
 */
import { describe, expect, it } from 'vitest'
import { BUILT_IN_LANES, readCinematic, writeCinematic } from '@v12-engine/client'
import { type CameraSample, putTake, simplifyTake, tidyShot } from '#editor/editor/cinematicRecord'

const shot = (at: number, value: Record<string, unknown>): CameraSample => ({
	at,
	value: { x: 0, z: 0, distance: 30, yaw: 0, pitch: 0.9, ...value }
})

describe('a camera move recorded', () => {
	it('keeps the first and the last of a move at one speed along a line, and where it bends', () => {
		const straight = Array.from({ length: 9 }, (_, i) => shot(i * 0.25, { x: i, z: i * 2 }))
		expect(simplifyTake(straight).map((each) => each.at)).toEqual([0, 2])
		// along x to 1s, then along z: the corner kept
		const corner = Array.from({ length: 9 }, (_, i) => shot(i * 0.25, i <= 4 ? { x: i } : { x: 4, z: i - 4 }))
		expect(simplifyTake(corner).map((each) => each.at)).toEqual([0, 1, 2])
		// standing still, then moving off: where it starts to move kept
		const off = Array.from({ length: 9 }, (_, i) => shot(i * 0.25, { x: i < 4 ? 0 : (i - 3) * 2 }))
		expect(simplifyTake(off).map((each) => each.at)).toEqual([0, 0.75, 2])
		// slowing down along a line: more keys where the speed changes than a line gives
		const slowing = Array.from({ length: 9 }, (_, i) => shot(i * 0.25, { x: 16 - (8 - i) ** 2 / 4 }))
		expect(simplifyTake(slowing).length).toBeGreaterThan(2)
		expect(simplifyTake(slowing).length).toBeLessThan(9)
	})

	it('keeps what a little jitter of the hand would not: within the tolerance, a line', () => {
		const shaky = Array.from({ length: 13 }, (_, i) => shot(i * 0.25, { x: i + (i % 2 ? 0.1 : -0.1), yaw: 0.5 + (i % 2 ? 0.004 : -0.004) }))
		expect(simplifyTake(shaky).length).toBe(2)
		expect(simplifyTake(shaky, { position: 0.05, distance: 0.25, angle: 0.01, lens: 0.5 }).length).toBe(13)
	})

	it('turns the short way round, as the camera lane does, and keys a change of lens or of what it looks at', () => {
		// from just under a whole turn to just over none: a small turn, not a long way back
		const round = Array.from({ length: 5 }, (_, i) => shot(i * 0.25, { yaw: (6.2 + i * 0.05) % (Math.PI * 2) }))
		expect(simplifyTake(round).length).toBe(2)
		const lens = [shot(0, {}), shot(0.25, { fov: 40 }), shot(0.5, {})]
		expect(simplifyTake(lens).length).toBe(3)
		const looks = [shot(0, {}), shot(0.25, { lookAt: { unit: 'hero' } }), shot(0.5, {})]
		expect(simplifyTake(looks).length).toBe(3)
	})

	it('puts the take on the camera lane in the place of its keys over the stretch, its clips kept, the keys selected', () => {
		const def = readCinematic(
			{
				id: 'td.fly',
				lanes: [
					{
						id: 'camera',
						kind: 'camera',
						items: [
							{ at: 0, value: { view: 'gate' } },
							{ at: 2, value: { view: 'road' } },
							{ at: 2.5, for: 1, shake: 1 },
							{ at: 3, value: { view: 'ford' } },
							{ at: 6, value: { view: 'end' } }
						]
					}
				]
			},
			{ lanes: [...BUILT_IN_LANES] }
		)
		const { def: after, selection } = putTake(def, 'camera', [shot(1, { x: 1.23456, yaw: 0.123456 }), shot(4, { x: 4 })])
		expect(after.lanes[0].items.map((item) => item.at)).toEqual([0, 1, 2.5, 4, 6])
		expect(selection.items).toEqual([
			{ lane: 'camera', index: 1 },
			{ lane: 'camera', index: 3 }
		])
		expect((after.lanes[0].items[1] as { value: unknown }).value).toEqual({ x: 1.235, z: 0, distance: 30, yaw: 0.1235, pitch: 0.9 })
		// it reads back as a cinematic
		expect(readCinematic(JSON.parse(writeCinematic(after)), { lanes: [...BUILT_IN_LANES] }).lanes[0].items).toHaveLength(5)
		expect(() => putTake(def, 'nope', [])).toThrow(/no lane "nope"/)
		expect(tidyShot({ fov: 40.04, roll: 0.123456 })).toEqual({ fov: 40, roll: 0.1235 })
	})
})
