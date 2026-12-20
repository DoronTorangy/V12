import { describe, expect, it } from 'vitest'
import { FAR_FPS, flightPose, KEEP_FPS, summarise, verdictOf } from '../src/client/qualityProbe'

describe('what a flight of the camera says of the card', () => {
	it('keeps the preset that keeps its frames, and goes down a step or two under', () => {
		expect(verdictOf('high', 144)).toBe('high')
		expect(verdictOf('high', KEEP_FPS)).toBe('high')
		expect(verdictOf('high', KEEP_FPS - 1)).toBe('medium')
		expect(verdictOf('high', FAR_FPS - 1)).toBe('low')
		expect(verdictOf('medium', FAR_FPS - 1)).toBe('low')
		expect(verdictOf('medium', 40)).toBe('low')
		expect(verdictOf('low', 5)).toBe('low')
	})

	it('asks less of a card the player capped: 30 frames a second kept is the cap kept', () => {
		expect(verdictOf('high', 28, 30)).toBe('high')
		expect(verdictOf('high', 20, 30)).toBe('medium')
		expect(verdictOf('high', 28)).toBe('medium')
	})

	it('takes the median frame, and the slowest 5 % as the low', () => {
		const frames = [...Array.from({ length: 95 }, () => 10), ...Array.from({ length: 5 }, () => 100)]
		const test = summarise('high', frames)
		expect(test.ms).toBe(10)
		expect(test.fps).toBe(100)
		expect(test.low).toBe(10)
		expect(test.frames).toBe(100)
		expect(test.seconds).toBeCloseTo(1.45, 5)
		expect(test.keeps).toBe(true)
		const heavy = summarise('high', Array.from({ length: 40 }, () => 25))
		expect(heavy).toMatchObject({ fps: 40, verdict: 'medium', keeps: false })
	})

	it('a hitch or two does not decide it: the median does', () => {
		const frames = Array.from({ length: 120 }, (_, i) => (i % 40 === 0 ? 200 : 12))
		expect(summarise('high', frames).verdict).toBe('high')
	})

	it('flies the same path whatever came before: it starts where the camera is and turns a quarter', () => {
		const start = { x: 10, z: 20, distance: 50, yaw: 0.5, pitch: 0.9 }
		expect(flightPose(start, 0)).toMatchObject({ x: 10, z: 20, yaw: 0.5, distance: 50, pitch: 0.9 })
		const end = flightPose(start, 1)
		expect(end.yaw).toBeCloseTo(0.5 + Math.PI / 2, 9)
		expect(end.x).toBeCloseTo(10, 9)
		expect(flightPose(start, 0.5).x).toBeCloseTo(40, 9)
		expect(flightPose(start, 0.37)).toEqual(flightPose(start, 0.37))
	})
})
