/**
 * What of the editor changed (design review D5): a computation that follows some parts of the editor runs again for
 * those, not for the rest; what changes in the middle of a drag is said a few times a second, and at once as it ends
 */
import { createComputed, createRoot } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { EditorChanges } from '#editor/editor/changes'

afterEach(() => vi.useRealTimers())

describe('what of the editor changed', () => {
	it('runs again what follows a part when that part changes, and not for another', () => {
		const changes = new EditorChanges()
		let runs = 0
		const stop = createRoot((dispose) => {
			createComputed(() => (changes.of('map', 'selection'), runs++))
			return dispose
		})
		expect(runs).toBe(1)
		changes.mark('status')
		changes.mark('tool')
		expect(runs).toBe(1)
		changes.mark('map')
		changes.mark('selection')
		expect(runs).toBe(3)
		// two parts at once: once
		changes.mark('map', 'selection')
		expect(runs).toBe(4)
		stop()
	})

	it('tells who listens of the parts it listens to, with which changed', () => {
		const changes = new EditorChanges()
		const heard: string[][] = []
		const stop = changes.on(['view', 'selection'], (changed) => heard.push([...changed]))
		changes.mark('map')
		changes.mark('view')
		changes.mark('selection', 'map')
		stop()
		changes.mark('view')
		expect(heard).toEqual([['view'], ['selection', 'map']])
	})

	it('says what changes during a drag a few times a second, and at once as it ends; and wakes the view each time', () => {
		vi.useFakeTimers()
		let dragging = true
		let woken = 0
		const changes = new EditorChanges(
			() => dragging,
			() => woken++
		)
		const before = changes.of('map')
		for (let i = 0; i < 20; i++) changes.mark('map')
		expect(changes.of('map')).toBe(before)
		vi.advanceTimersByTime(100)
		expect(changes.of('map')).toBe(before + 1)
		changes.mark('map')
		dragging = false
		changes.mark('selection')
		// the map's waiting change said with it, and the timer gone
		expect([changes.of('map'), changes.of('selection'), woken]).toEqual([before + 2, 1, 2])
		vi.advanceTimersByTime(200)
		expect(woken).toBe(2)
	})
})
