/** Loading beside a picture that is looked at (`client/turns.ts`): at once behind a loading screen, else between frames, in order */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { besideFrames, loadBeside, loadTurn } from '../src/client/turns'

describe('loading in turns', () => {
	afterEach(() => void vi.unstubAllGlobals())

	it('waits for nothing while nothing is looked at', async () => {
		const frame = vi.fn()
		vi.stubGlobal('requestAnimationFrame', frame)
		expect(besideFrames()).toBe(false)
		await loadTurn()
		expect(frame).not.toHaveBeenCalled()
	})

	it('goes on with the frames, one step after another, until every one who asked has let go', async () => {
		const frames: (() => void)[] = []
		vi.stubGlobal('requestAnimationFrame', (done: () => void) => frames.push(done))
		const [release, other] = [loadBeside(), loadBeside()]
		const done: number[] = []
		const steps = [1, 2, 3].map((step) => loadTurn().then(() => done.push(step)))
		await Promise.resolve()
		expect(done).toEqual([])
		frames.shift()!()
		await Promise.all(steps)
		expect(done).toEqual([1, 2, 3])
		release()
		release()
		expect(besideFrames()).toBe(true)
		other()
		expect(besideFrames()).toBe(false)
	})
})
