import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { type NavigationBuilder, navigationWorker } from '#engine/navigation/builds'

/**
 * A builder of navigations in a worker thread of this process (S37): what a server builds with, so that the world of
 * one game being made does not hold up the ticks of the others (two seconds for a map of 512 cells a side). One
 * thread, made the first time and kept, which keeps the process alive only while it builds. Nothing where the
 * worker's file is not there: in this repository, which runs the engine as it is written, it builds on the thread
 * that asks
 *
 * @beta
 */
export function nodeNavigationBuilder(): NavigationBuilder | undefined {
	// the worker's file sits next to this one in the build: named so, a bundler leaves the address alone
	const file = 'navigation-worker.js'
	const script = new URL(file, import.meta.url)
	if (script.protocol !== 'file:' || !existsSync(fileURLToPath(script))) return undefined
	let made: Promise<{ worker: { ref(): void; unref(): void }; builder: NavigationBuilder }> | undefined
	let pending = 0
	return async (build) => {
		made ??= import('node:worker_threads').then(({ Worker }) => {
			const worker = new Worker(script)
			return { worker, builder: navigationWorker(worker as never) }
		})
		const { worker, builder } = await made
		// it keeps the process alive while it builds, and not after
		if (pending++ === 0) worker.ref()
		try {
			return await builder(build)
		} finally {
			if (--pending === 0) worker.unref()
		}
	}
}
