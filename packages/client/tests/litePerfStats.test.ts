/**
 * The lite twin of `perfStats.test.ts`: the stats window's numbers on the renderer (`lite/client/debugTools.ts`,
 * `LitePerf`), over the test renderer: the frames of the last second slower than 20 ms and the slowest, which an
 * average hides; measured only while someone looks.
 */
import { createTestRenderer } from '@v12-engine/render/testing'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PhaseTimes } from '#client/client/debug/PhaseTimes'
import { LitePerf, type LiteDebugHost } from '#client/lite/client/debugTools'
import { litePassTimes } from '#client/lite/client/passTimes'

afterEach(() => vi.restoreAllMocks())

describe('LitePerf (perfStats.test.ts)', () => {
	it('counts the slow frames of the last second, and the slowest, while it measures', () => {
		let now = 0
		vi.spyOn(performance, 'now').mockImplementation(() => now)
		// (its card a stand-in: the stats read the adapter's name)
		const renderer = createTestRenderer({ card: true })
		const host = { lite: renderer, fps: () => 60 } as unknown as LiteDebugHost
		const stats = new LitePerf(host, new PhaseTimes())
		const frame = (ms: number) => {
			now += ms
			stats.frame()
			renderer.frame(ms)
		}
		// not measuring: nothing kept
		frame(50)
		stats.enabled = true
		for (let i = 0; i < 30; i++) frame(16)
		frame(45)
		frame(25)
		for (let i = 0; i < 10; i++) frame(16)
		let sample = stats.sample(0)!
		expect(sample.slowFrames).toBe(2)
		expect(sample.slowestFrame).toBe(45)
		// a second on, they are gone
		for (let i = 0; i < 70; i++) frame(16)
		sample = stats.sample(0)!
		expect(sample.slowFrames).toBe(0)
		expect(sample.slowestFrame).toBe(16)
		stats.enabled = false
		expect(stats.sample(0)).toBeUndefined()
	})

	it('times the renderer’s frame while it measures: the card’s span of a frame, and the renderer’s parts after the game’s phases (its Babylon rows none)', () => {
		const renderer = createTestRenderer({ card: true })
		const host = { lite: renderer, fps: () => 120 } as unknown as LiteDebugHost
		const phases = new PhaseTimes()
		const stats = new LitePerf(host, phases)
		expect(renderer.timing.on).toBe(false)
		stats.enabled = true
		expect(renderer.timing.on).toBe(true)
		renderer.timing.passes = [{ name: 'view', ms: 2 }]
		renderer.timing.gpuMs = 4.5
		renderer.timing.cpu = [
			{ name: 'game', ms: 1.5 },
			{ name: 'culling', ms: 0.25 },
			{ name: 'cascades', ms: 0.5 },
			{ name: 'encoding', ms: 0.75 }
		]
		const sample = stats.sample(0)!
		expect(sample.gpuTime).toBe(4.5)
		expect(sample.drawing).toEqual([
			{ name: 'culling', ms: 0.25 },
			{ name: 'cascades', ms: 0.5 },
			{ name: 'encoding', ms: 0.75 }
		])
		expect(sample.sceneTime).toBeCloseTo(1.5)
		expect(sample.cpuTime).toBeCloseTo(1.5)
		// the quality's offer timing it too: the window shut does not stop it under the offer
		litePassTimes(renderer).timePasses(true)
		stats.enabled = false
		expect(renderer.timing.on).toBe(true)
		litePassTimes(renderer).timePasses(false)
		expect(renderer.timing.on).toBe(false)
	})
})
