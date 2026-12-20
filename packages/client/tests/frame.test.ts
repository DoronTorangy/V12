/**
 * The frame of the game as named phases (design review C1): a phase of the game's own goes where it says, and a phase
 * that says so stops the frame there
 */
import { describe, expect, it } from 'vitest'
import { ClientFrame, type FramePhase } from '#client/client/game/frame'

describe('ClientFrame', () => {
	const phase = (name: string, calls: string[], result?: false): FramePhase => ({
		name,
		run: () => {
			calls.push(name)
			return result
		}
	})

	it('puts a phase before or after one by name, at the end when neither is said, and takes it out again', () => {
		const calls: string[] = []
		const frame = new ClientFrame([phase('a', calls), phase('b', calls), phase('c', calls)])
		const remove = frame.add(phase('over', calls), { after: 'b' })
		frame.add(phase('first', calls), { before: 'a' })
		frame.add(phase('last', calls))
		expect(frame.names).toEqual(['first', 'a', 'b', 'over', 'c', 'last'])
		frame.run()
		expect(calls).toEqual(['first', 'a', 'b', 'over', 'c', 'last'])
		remove()
		expect(frame.names).toEqual(['first', 'a', 'b', 'c', 'last'])
		remove()
		expect(frame.names).toEqual(['first', 'a', 'b', 'c', 'last'])
	})

	it('refuses a place by a phase that is not there, and a second phase of a name', () => {
		const frame = new ClientFrame([phase('a', [])])
		expect(() => frame.add(phase('b', []), { after: 'z' })).toThrow(/no phase named "z"/)
		expect(() => frame.add(phase('a', []))).toThrow(/named "a" already/)
	})

	it('ends the frame at a phase that says so', () => {
		const calls: string[] = []
		const frame = new ClientFrame([phase('a', calls), phase('stop', calls, false), phase('c', calls)])
		expect(frame.run()).toBe(false)
		expect(calls).toEqual(['a', 'stop'])
	})
})
