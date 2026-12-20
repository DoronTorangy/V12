import { errorFields, type Logger } from '@v12-engine/engine'
import { clientLog } from './log'

/**
 * What a part is taken apart with
 *
 * @beta
 */
export interface Disposable {
	/** Takes the part apart */
	dispose(): void
}

/**
 * The owner of what a part makes (C12): each thing kept at the line it is made (`own`), what to undo besides
 * (`onDispose`), what it hears (`listen`, which owns the stopping), all taken apart in the reverse order of
 * their making by one `dispose`. Safe halfway through being made, and twice; every step is taken whatever the one
 * before it did, and one that throws is said in the log. What is kept after the end is taken apart at once
 *
 * @beta
 */
export class Lifetime {
	private readonly steps: (() => void)[] = []
	private ended = false

	constructor(
		/** What is said in the log of a step that throws: `a part of <what> could not be disposed` */
		private readonly what = 'the client',
		private readonly log: Logger = clientLog
	) {}

	/** Whether it was taken apart */
	get disposed(): boolean {
		return this.ended
	}

	/** Keeps a thing, to dispose it with the rest. Gives it back, so that it is kept where it is made */
	own<T extends Disposable>(thing: T): T {
		this.onDispose(() => thing.dispose())
		return thing
	}

	/** What to undo with the rest: nothing, for a part with nothing to undo */
	onDispose(step: (() => void) | undefined | void): void {
		if (!step) return
		if (this.ended) this.run(step)
		else this.steps.push(step)
	}

	/**
	 * Hears something until the end: `subscribe` starts hearing and gives what stops it, which is run with the rest
	 * (`lifetime.listen(() => renderer.onFrame(step))`)
	 */
	listen(subscribe: () => (() => void) | undefined | void): void {
		this.onDispose(subscribe())
	}

	/** Takes everything kept apart, the last kept first */
	dispose(): void {
		if (this.ended) return
		this.ended = true
		for (const step of this.steps.splice(0).reverse()) this.run(step)
	}

	private run(step: () => void): void {
		try {
			step()
		} catch (error) {
			this.log.error('client', `a part of ${this.what} could not be disposed`, { error: errorFields(error) })
		}
	}
}
