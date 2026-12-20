/**
 * The editor left alone (master plan OD2): idle a while after the last hand or change, drawing then as its setting
 * says (as always, 15 a second, or not at all), and woken by a key, the pointer or a change
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorIdle, IDLE_AFTER, IDLE_FPS, type WhenIdle } from '#editor/editor/parts/idle'
import { parsePrefs } from '#editor/editor/prefs'

/** An engine as far as the rule acts on it */
function engine() {
	const loops = new Set<() => void>()
	return {
		maxFPS: undefined as number | undefined,
		loops,
		runRenderLoop: (loop: () => void) => void loops.add(loop),
		stopRenderLoop: (loop?: () => void) => void (loop ? loops.delete(loop) : loops.clear())
	}
}

describe('the editor left alone', () => {
	beforeEach(() => vi.useFakeTimers({ toFake: ['performance'] }))
	afterEach(() => vi.useRealTimers())

	const make = (whenIdle: WhenIdle, maxFps = 0, mayIdle = () => true) => {
		const fake = engine()
		const idle = new EditorIdle({ engine: fake as never, rule: () => ({ whenIdle, maxFps }), mayIdle, frame: () => {} })
		idle.start()
		return { fake, idle }
	}

	it('draws as always when so set', () => {
		const { fake, idle } = make('full')
		vi.advanceTimersByTime(IDLE_AFTER + 10)
		idle.check()
		expect(idle.idle).toBe(false)
		expect(fake.loops.size).toBe(1)
		idle.dispose()
	})

	it('draws 15 a second once idle, under a lower cap; as always again once a key is pressed', () => {
		const { fake, idle } = make('slow', 60)
		idle.check()
		expect(idle.idle).toBe(false)
		vi.advanceTimersByTime(IDLE_AFTER + 10)
		idle.check()
		expect(idle.idle).toBe(true)
		expect(fake.maxFPS).toBe(IDLE_FPS)
		document.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
		expect(idle.idle).toBe(false)
		expect(fake.maxFPS).toBe(60)
		idle.dispose()
	})

	it('stops drawing once idle, and starts again with the pointer; never while a game is played over it', () => {
		const { fake, idle } = make('stop')
		vi.advanceTimersByTime(IDLE_AFTER + 10)
		idle.check()
		expect(fake.loops.size).toBe(0)
		document.dispatchEvent(new PointerEvent('pointermove'))
		expect(fake.loops.size).toBe(1)
		idle.dispose()
		let playing = true
		const played = make('stop', 0, () => !playing)
		vi.advanceTimersByTime(IDLE_AFTER + 10)
		played.idle.check()
		expect(played.idle.idle).toBe(false)
		playing = false
		played.idle.check()
		expect(played.idle.idle).toBe(true)
		played.idle.dispose()
	})

	it('is kept with the prefs: as always when nothing was said', () => {
		expect(parsePrefs(null).whenIdle).toBe('full')
		expect(parsePrefs(JSON.stringify({ whenIdle: 'stop' })).whenIdle).toBe('stop')
		expect(parsePrefs(JSON.stringify({ whenIdle: 'sometimes' })).whenIdle).toBe('full')
	})
})
