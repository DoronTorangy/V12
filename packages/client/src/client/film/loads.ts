/**
 * What the page is still loading, for whoever films it: a frame waits for all of it, so that nothing pops into a film a
 * few frames late. In a game played it may: there the clock on the wall does not wait. What is asked of the network, decoded and
 * compiled is counted where every page asks for it (`fetch`, an image's address, `decodeAudioData`, a pipeline made in
 * the background), for as long as a film is made (`watch` to `unwatch`); the client's own waits are added by `wait`
 */

/** The longest one load is waited for, in milliseconds: a stream that never ends, a server that does not answer */
const PATIENCE = 20_000

/** Any of the page's functions */
type Asked = (this: unknown, ...args: unknown[]) => unknown

export class Loads {
	private readonly open = new Set<Promise<unknown>>()
	private readonly undo: (() => void)[] = []

	constructor(
		private readonly now: () => number,
		private readonly turn: () => Promise<void> = nextTurn
	) {}

	/** One more to wait for, however it ends */
	wait(promise: PromiseLike<unknown>): void {
		const one = Promise.resolve(promise)
			.catch(() => undefined)
			.then(() => void this.open.delete(one))
		this.open.add(one)
	}

	/** How many it waits for now */
	get count(): number {
		return this.open.size
	}

	/** Counts what the page asks for from now on */
	watch(page: typeof globalThis = globalThis): void {
		this.over(page, 'fetch')
		this.over(page, 'createImageBitmap')
		for (const read of ['arrayBuffer', 'blob', 'json', 'text']) this.over(page.Response?.prototype, read)
		this.over(page.BaseAudioContext?.prototype, 'decodeAudioData')
		this.over(page.HTMLImageElement?.prototype, 'decode')
		for (const make of ['createRenderPipelineAsync', 'createComputePipelineAsync']) this.over(page.GPUDevice?.prototype, make)
		// a picture by its address: until it is there, or known not to be
		const image = page.HTMLImageElement?.prototype
		const src = image && Object.getOwnPropertyDescriptor(image, 'src')
		if (!src?.set) return
		const waitFor = this.wait.bind(this)
		Object.defineProperty(image, 'src', {
			...src,
			set(this: HTMLImageElement, value: string) {
				src.set!.call(this, value)
				if (!value || this.complete) return
				waitFor(
					new Promise<void>((done) => {
						this.addEventListener('load', () => done(), { once: true })
						this.addEventListener('error', () => done(), { once: true })
					})
				)
			}
		})
		this.undo.push(() => Object.defineProperty(image, 'src', src))
	}

	/** The page's own functions put back */
	unwatch(): void {
		for (const undo of this.undo.splice(0)) undo()
	}

	/** Each call of a function that gives a promise, waited for */
	private over(on: object | undefined, name: string): void {
		const own = on && Object.getOwnPropertyDescriptor(on, name)
		if (!own || typeof own.value !== 'function') return
		const asked = own.value as Asked
		const loads = this
		Object.defineProperty(on, name, {
			...own,
			value: function (this: unknown, ...args: unknown[]) {
				const given = asked.apply(this, args) as Promise<unknown>
				if (typeof given?.then === 'function') loads.wait(given)
				return given
			}
		})
		this.undo.push(() => Object.defineProperty(on, name, own))
	}

	/**
	 * Settles once nothing is loading: what one load leads to (a file read, then decoded, then sent to the card) is seen
	 * through to its end. What does not end in twenty seconds is given up on: how many that were
	 */
	async settled(): Promise<number> {
		const began = this.now()
		for (;;) {
			await this.turn()
			if (!this.open.size) {
				// (what the last of them led to is asked for a turn after)
				await this.turn()
				if (!this.open.size) return 0
			}
			if (this.now() - began > PATIENCE) {
				const { size } = this.open
				this.open.clear()
				return size
			}
		}
	}
}

/** A turn of the page's own loop: what has come in is heard, at once and not four milliseconds later as a timeout's */
function nextTurn(): Promise<void> {
	return new Promise((done) => {
		const { port1, port2 } = new MessageChannel()
		port1.onmessage = () => {
			port1.close()
			done()
		}
		port2.postMessage(0)
	})
}
