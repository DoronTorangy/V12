/** The frame counter at the top of the screen: what it says, how often, and that the renderer is timed only while its times are shown */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FrameCounter } from '#client/lite/client/frameCounter'

type Renderer = ConstructorParameters<typeof FrameCounter>[1]

function counter() {
	const root = document.createElement('div')
	const timePasses = vi.fn()
	const stats = vi.fn(() => ({ cpu: [{ ms: 1.25 }, { ms: 2 }], gpuMs: 6.42 }))
	const shown = new FrameCounter(root, { stats, timePasses } as unknown as Renderer, () => 119.6)
	return { root, timePasses, stats, shown, said: () => root.querySelector('[data-frame-counter]')?.textContent }
}

describe('the frame counter', () => {
	let made: ReturnType<typeof counter>
	beforeEach(() => void (made = counter()))

	it('is not there until it is asked for, and gone once it is not', () => {
		const { shown, said, stats } = made
		shown.frame(1)
		expect(said()).toBeUndefined()
		expect(stats).not.toHaveBeenCalled()
		shown.fps = true
		shown.frame(0.01)
		expect(said()).toBe('120 FPS')
		shown.fps = false
		expect(said()).toBeUndefined()
	})

	it('says what a frame takes, and has the renderer timed only as long', () => {
		const { shown, said, timePasses } = made
		shown.fps = true
		expect(timePasses).not.toHaveBeenCalled()
		shown.times = true
		shown.frame(0.01)
		expect(said()).toBe('120 FPS   CPU 3.3 ms   GPU 6.4 ms')
		expect(timePasses.mock.lastCall).toEqual([true])
		shown.dispose()
		expect(timePasses.mock.lastCall).toEqual([false])
		expect(said()).toBeUndefined()
	})

	it('is read anew twice a second, not every frame', () => {
		const { shown, stats } = made
		shown.times = true
		for (let i = 0; i < 60; i++) shown.frame(1 / 60)
		expect(stats.mock.calls.length).toBeGreaterThanOrEqual(2)
		expect(stats.mock.calls.length).toBeLessThanOrEqual(3)
	})
})
