/**
 * The stats of a game whose simulation runs in a worker of the page (RV77): the systems are measured there as the stats
 * window asks (`SessionTiming.profile`), and their share comes back with its timing, for the window to list
 */
import { describe, expect, it } from 'vitest'
import { LiteDebugTools as DebugTools } from '#client/lite/client/debugTools'

describe('the debug tools of a game in a worker', () => {
	it('ask the worker to measure its systems, and list what it said', () => {
		const asked: boolean[] = []
		const systems = [{ name: 'movement', phase: 'simulate', ms: 0.4 }]
		const session = { can: { timing: { timing: () => ({ tick: 1, tickMax: 2, send: 0.1, systems }), profile: (on: boolean) => asked.push(on) } } }
		// the tools with no more than measuring reads: the frame's numbers, and a client whose world is elsewhere
		const tools = Object.assign(Object.create(DebugTools.prototype) as object, { perf: { enabled: false }, client: { session } }) as unknown as DebugTools
		tools.profile(true)
		tools.profile(false)
		expect(asked).toEqual([true, false])
		expect(tools.timing()).toEqual({ systems, computers: [] })
	})

	it('list none where the simulation says nothing of them: a server’s game', () => {
		const tools = Object.assign(Object.create(DebugTools.prototype) as object, { perf: { enabled: false }, client: { session: { can: {} } } }) as unknown as DebugTools
		tools.profile(true)
		expect(tools.timing()).toEqual({ systems: [], computers: [] })
	})
})
