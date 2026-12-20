/*
 * A page opened from the editor's Run panel, watched from it (E2E plan EDF5): the address asks for a scene and a map and
 * names the run (`?run=<id>&scene=<id>&map=<name>`), and the page says over a channel of its origin that it is alive, what
 * it shows and how fast it draws, and closes when told. Only while a page is being developed; what a built page does with
 * such an address is nothing.
 */

/**
 * The channel a page opened from the editor and the editor's Run panel speak over (`BroadcastChannel`, so of one origin alone)
 *
 * @beta
 */
export const RUN_CHANNEL = 'v12-run'

/**
 * What a page opened from the editor and its Run panel say to each other: `beat`, each second, from the page; `gone`, as
 * it leaves; `close`, from the panel, for the page of that id
 *
 * @beta
 */
export type RunMessage =
	{ kind: 'beat'; id: string; scene?: string; fps: number; hidden: boolean } | { kind: 'gone'; id: string } | { kind: 'close'; id: string }

/** How often the page says it is alive, in milliseconds */
const BEAT = 1000

/**
 * Says to the editor's Run panel that this page is alive, what it shows and how fast it draws, and closes the page when
 * the panel says so. `startApp` and `launch` call it on a page being developed that was opened as a run; a page of its
 * own shell calls it with what it shows. Gives back what stops it
 *
 * @beta
 */
export function watchRun(id: string, scene: () => string | undefined = () => undefined): () => void {
	if (typeof BroadcastChannel === 'undefined') return () => {}
	const channel = new BroadcastChannel(RUN_CHANNEL)
	const say = (message: RunMessage) => channel.postMessage(message)
	let frames = 0
	let frame = 0
	const count = () => {
		frames++
		frame = requestAnimationFrame(count)
	}
	frame = requestAnimationFrame(count)
	let since = performance.now()
	const beat = () => {
		const now = performance.now()
		const fps = now > since ? (frames * 1000) / (now - since) : 0
		frames = 0
		since = now
		say({ kind: 'beat', id, ...((name) => (name === undefined ? {} : { scene: name }))(scene()), fps: Math.round(fps), hidden: document.hidden })
	}
	const timer = setInterval(beat, BEAT)
	const gone = () => say({ kind: 'gone', id })
	window.addEventListener('pagehide', gone)
	channel.onmessage = (event: MessageEvent<RunMessage>) => {
		if (event.data.kind === 'close' && event.data.id === id) window.close()
	}
	// said at once: the panel need not wait a second to know the page is there
	queueMicrotask(beat)
	let stopped = false
	return () => {
		if (stopped) return
		stopped = true
		clearInterval(timer)
		cancelAnimationFrame(frame)
		window.removeEventListener('pagehide', gone)
		gone()
		channel.close()
	}
}
