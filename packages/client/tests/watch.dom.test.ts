/**
 * The client's state for any framework (S47): followed with `watch` and read all at once with `snapshot`, from code
 * with no Solid in it (on a page: Solid's server side, which a Node test gets, runs no effects)
 */
import { describe, expect, it } from 'vitest'
import { createReplays, watch } from '@v12-engine/client'
import { createUi } from '#client/client/ui'

describe('watch', () => {
	it('tells what changed, not what was there, and stops when told to', () => {
		const ui = createUi()
		const heard: unknown[] = []
		const stop = ui.watch(
			() => ui.idleWorkers(),
			(count) => heard.push(count)
		)
		expect(heard).toEqual([])
		ui.setIdleWorkers(3)
		ui.setIdleWorkers(3)
		ui.setIdleWorkers(5)
		expect(heard).toEqual([3, 5])
		stop()
		ui.setIdleWorkers(9)
		expect(heard).toHaveLength(2)
	})

	it('can tell what is there as it starts, and follows a value worked out of several', () => {
		const ui = createUi()
		const heard: number[] = []
		watch(
			() => ui.idleWorkers() + ui.stats().entities,
			(sum) => heard.push(sum),
			{ immediate: true }
		)
		ui.setIdleWorkers(2)
		ui.setStats({ fps: 1, tick: 1, entities: 10, speed: 1 })
		expect(heard).toEqual([0, 2, 12])
	})

	it('hears a batch once, with the controllers as well', () => {
		const ui = createUi()
		const heard: unknown[] = []
		ui.watch(
			() => [ui.idleWorkers(), ui.legend()],
			(value) => heard.push(value)
		)
		ui.batch(() => {
			ui.setIdleWorkers(1)
			ui.setLegend(true)
		})
		expect(heard).toEqual([[1, true]])
		const replays = createReplays({ play: () => {} })
		const said: string[] = []
		watch(replays.said, (words) => said.push(words))
		void replays.open(new Blob(['nope'])).then(() => expect(said).toHaveLength(1))
	})
})

describe('snapshot', () => {
	it('is all of the HUD’s state as plain data that survives being sent as text', () => {
		const ui = createUi()
		ui.setIdleWorkers(4)
		ui.setHiddenParts(new Set(['clock']))
		const taken = ui.snapshot()
		expect(taken.idleWorkers).toBe(4)
		expect(taken.hiddenParts).toEqual(['clock'])
		expect(JSON.parse(JSON.stringify(taken))).toEqual(taken)
		// a copy of the moment: what changes after is not in it
		ui.setIdleWorkers(7)
		expect(taken.idleWorkers).toBe(4)
		expect(ui.snapshot().idleWorkers).toBe(7)
	})
})
