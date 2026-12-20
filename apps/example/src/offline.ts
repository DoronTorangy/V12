/**
 * The page with no network (S59): registers the example's service worker (`sw.js`, written into the build by
 * `scripts/offline.ts`), which keeps every file of the build the first time the page is visited and answers from
 * them after. A game on a server still needs its server; everything played in the page does not.
 *
 * Only in a build: a page being developed is served as it is written, and a worker that kept it would show the
 * page of an hour ago
 */
export interface OfflineHooks {
	/** Everything is kept, for the first time: the page now works with no network */
	onReady?: () => void
	/**
	 * A new version is kept, and waits for the pages of the old one to be closed. `apply` takes it now: the page is
	 * loaded again with it
	 */
	onUpdate?: (apply: () => void) => void
	/** The files could not be kept (no room, a file missing): the page works as any page does, with a network */
	onError?: (error: unknown) => void
}

export function keepOffline(hooks: OfflineHooks = {}): void {
	if (!('serviceWorker' in navigator)) return
	const workers = navigator.serviceWorker
	if (!import.meta.env.PROD) {
		// a worker left by a build once served from this address would answer with that build's files
		void workers.getRegistrations().then((all) => all.forEach((registration) => void registration.unregister()))
		return
	}
	// a page nothing answers for yet is being visited for the first time
	const first = !workers.controller
	workers
		.register(`${import.meta.env.BASE_URL}sw.js`)
		.then((registration) => {
			registration.addEventListener('updatefound', () => {
				const worker = registration.installing
				if (!worker) return
				worker.addEventListener('statechange', () => {
					if (worker.state === 'activated' && first) hooks.onReady?.()
					else if (worker.state === 'installed' && !first)
						hooks.onUpdate?.(() => {
							// the new worker takes the page over, and the page starts again as the new version
							workers.addEventListener('controllerchange', () => location.reload(), { once: true })
							worker.postMessage('update')
						})
					else if (worker.state === 'redundant' && first) hooks.onError?.(new Error('the files of the game could not be kept'))
				})
			})
		})
		.catch((error) => hooks.onError?.(error))
}
