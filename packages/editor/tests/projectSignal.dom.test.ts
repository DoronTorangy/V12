/**
 * Whether there is a project is a signal (D12): what reads it through Solid, a panel's Save or the Content's folders,
 * follows as the project is found, where it once read "none" before the dev server had answered and kept it
 */
import { createEffect, createRoot } from 'solid-js'
import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
	vi.unstubAllGlobals()
	vi.resetModules()
})

describe('whether there is a project', () => {
	it('is followed by what reads it through Solid, once the dev server has answered', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(() => Promise.resolve({ ok: true, json: async () => ({ editor: true }) }))
		)
		const { Project } = await import('#editor/editor/project')
		const project = new Project()
		const seen: boolean[] = []
		const stop = createRoot((dispose) => {
			createEffect(() => seen.push(project.has()))
			return dispose
		})
		await project.find()
		await new Promise((resolve) => setTimeout(resolve, 0))
		stop()
		expect(seen).toEqual([false, true])
	})
})
