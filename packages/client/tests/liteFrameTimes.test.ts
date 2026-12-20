/**
 * The renderer's frame timed (`render/src/frameTimes.ts`, `Renderer.timePasses`, `stats().cpu`, `gpuMs`, `passTimes`):
 * the parts of its frame on the processor by laps of the clock, what was sent to the card taken out of the part it was
 * sent in, encoding from the end of the renderer's update to the frame's end; the card's span of a frame and its tasks
 * as Lite tells them, each frame once, a frame or two behind; both averaged over the last second, and nothing kept off.
 */
import { createFrameTimes, FRAME_PARTS } from '@v12-engine/render'
import { describe, expect, it } from 'vitest'

const NONE = { status: 'pending', frameIndex: 0, tasks: [], totalDurationMs: 0 }

describe('the renderer’s frame timed (frameTimes.ts)', () => {
	it('laps its parts, the uploads out of the part they were sent in, encoding after the update', () => {
		let now = 0
		const times = createFrameTimes(() => now)
		// off: no clock read, nothing kept
		expect(times.stamp()).toBe(0)
		times.frame(NONE)
		expect(times.cpu()).toBeUndefined()
		times.on = true
		for (let frame = 0; frame < 10; frame++) {
			let t = times.stamp()
			now += 2
			t = times.lap(0, t)
			// culling, a millisecond of it sending copies
			const sent = times.stamp()
			now += 1
			times.sent(sent)
			now += 0.5
			t = times.lap(2, t)
			now += 0.25
			times.lap(5, t)
			times.updated()
			now += 3
			times.frame(NONE)
			now += 1.25
		}
		const cpu = Object.fromEntries(times.cpu()!.map((part) => [part.name, part.ms]))
		expect(Object.keys(cpu)).toEqual([...FRAME_PARTS])
		expect(cpu.game).toBeCloseTo(2)
		expect(cpu.culling).toBeCloseTo(0.5)
		expect(cpu.uploads).toBeCloseTo(1)
		expect(cpu.uniforms).toBeCloseTo(0.25)
		expect(cpu.encoding).toBeCloseTo(3)
		expect(cpu.cascades).toBe(0)
		// a second on, the frames of then are gone
		now += 2000
		times.frame(NONE)
		expect(times.cpu()!.find((part) => part.name === 'game')!.ms).toBeLessThan(0.3)
		times.clear()
		expect(times.cpu()).toBeUndefined()
	})

	it('keeps the card’s span of each frame told once, its tasks by name, averaged over the last second', () => {
		let now = 0
		const times = createFrameTimes(() => now)
		times.on = true
		expect(times.card()).toBeUndefined()
		const told = (frameIndex: number, span: number) => ({
			status: 'available',
			frameIndex,
			totalDurationMs: span,
			tasks: [
				{ name: 'view', durationMs: span / 2 },
				{ name: 'view', durationMs: 0.5 },
				{ name: 'finish', durationMs: 1 }
			]
		})
		times.frame(told(1, 4))
		now += 8
		// (the same frame told again, as the snapshot stays until the next is read back: counted once)
		times.frame(told(1, 4))
		now += 8
		times.frame(told(2, 6))
		const card = times.card()!
		expect(card.ms).toBeCloseTo(5)
		expect(card.tasks).toEqual([
			{ name: 'view', ms: 3 },
			{ name: 'finish', ms: 1 }
		])
		// none told while it is waited for
		now += 8
		times.frame({ ...NONE, status: 'pending' })
		expect(times.card()!.ms).toBeCloseTo(5)
		now += 2000
		times.frame(NONE)
		expect(times.card()).toBeUndefined()
	})
})
