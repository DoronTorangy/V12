/**
 * What the address of a page opened from the editor asks of it (E2E plan EDF5)
 *
 * @beta
 */
export interface RunAsked {
	/** The run's id, the panel's name for this page */
	id: string
	/** The scene's id the page was asked to open */
	scene?: string
	/** The map's name the page was asked to open */
	map?: string
}

/**
 * What the page's address asks as a run (`?run=<id>&scene=<id>&map=<name>`). Nothing for an address that names no run
 *
 * @beta
 */
export function runAsked(search: string = typeof location === 'undefined' ? '' : location.search): RunAsked | undefined {
	const asked = new URLSearchParams(search)
	const id = asked.get('run')
	if (!id) return undefined
	const scene = asked.get('scene')
	const map = asked.get('map')
	return { id, ...(scene && { scene }), ...(map && { map }) }
}

/**
 * `watchRun` fetched as a page opened as a run needs it: every other page, a player's among them, carries none of its
 * code. Gives back what stops it, at once, whether it has come yet or not
 *
 * @internal
 */
export function watchRunLater(id: string, scene: () => string | undefined): () => void {
	let stop: (() => void) | undefined
	let stopped = false
	void import('./runWatch').then(({ watchRun }) => {
		if (!stopped) stop = watchRun(id, scene)
	})
	return () => {
		stopped = true
		stop?.()
	}
}
