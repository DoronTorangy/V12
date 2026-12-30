import { loadTurn } from '@v12-engine/client'

/** Work of many small steps, done beside what is on the screen: a little of it at a time, and the page's own turn between */

/** Milliseconds of it at a time: with a frame's own work, still a frame */
const AT_ONCE = 3

/** Runs `work` to its end and gives what it made; nothing where it is no longer wanted (`wanted`) */
export async function inSteps<T>(work: Generator<void, T>, wanted: () => boolean = () => true): Promise<T | undefined> {
	for (;;) {
		const until = performance.now() + AT_ONCE
		do {
			const step = work.next()
			if (step.done) return step.value
		} while (performance.now() < until)
		await new Promise((next) => setTimeout(next))
		await loadTurn()
		if (!wanted()) return undefined
	}
}
