/**
 * The example's page with no network (S59): a Vite plugin that, once the page is built, writes its service worker
 * (`sw.js`) with the list of every file of the build in it. The worker itself is `offline.worker.js`, beside this;
 * the page registers it (`src/offline.ts`).
 *
 * The example's own, not the library's: which files a game keeps, and when it takes a new version, are a game's to
 * say. A game copies the three files and changes what it wants
 */
import { createHash } from 'node:crypto'
import { readdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import type { Plugin } from 'vite'

/** The worker's name in the build: at its top, so that everything the app serves is in its reach */
export const WORKER_FILE = 'sw.js'

export interface OfflineOptions {
	/** Files of the build the worker does not keep, by their path from the build's folder (`models/big.glb`) */
	leaveOut?: (path: string) => boolean
}

/** Every file under a folder, by its path from it, with `/` whatever the system */
const filesIn = (folder: string, under = ''): string[] =>
	readdirSync(join(folder, under), { withFileTypes: true }).flatMap((entry) =>
		entry.isDirectory() ? filesIn(folder, `${under}${entry.name}/`) : [`${under}${entry.name}`]
	)

/**
 * The files of a build a worker keeps, each with a hash of what is in it: all of them but the worker itself, what a
 * system leaves behind (`.DS_Store`), source maps, and what the game leaves out
 */
export function buildFiles(folder: string, options: OfflineOptions = {}): Record<string, string> {
	const files: Record<string, string> = {}
	for (const path of filesIn(folder).sort()) {
		if (path === WORKER_FILE || /(^|\/)\./.test(path) || path.endsWith('.map') || options.leaveOut?.(path)) continue
		files[path] = createHash('sha256')
			.update(readFileSync(join(folder, path)))
			.digest('hex')
			.slice(0, 16)
	}
	return files
}

/** The version of a list of files: the same build is the same version, and any file changed is another */
export const versionOf = (files: Record<string, string>): string => createHash('sha256').update(JSON.stringify(files)).digest('hex').slice(0, 12)

/** The worker as it is served: the list, its version, and the code that keeps and answers */
export function workerSource(files: Record<string, string>): string {
	const worker = readFileSync(new URL('./offline.worker.js', import.meta.url), 'utf8')
	return `const VERSION = ${JSON.stringify(versionOf(files))}\nconst FILES = ${JSON.stringify(files)}\n${worker}`
}

/** Writes the worker into a build of the page (not into the server's, which is code alone) */
export function offline(options: OfflineOptions = {}): Plugin {
	let folder = ''
	let page = true
	return {
		name: 'example:offline',
		apply: 'build',
		configResolved(config) {
			folder = resolve(config.root, config.build.outDir)
			page = !config.build.ssr
		},
		closeBundle() {
			if (page) writeFileSync(join(folder, WORKER_FILE), workerSource(buildFiles(folder, options)))
		}
	}
}
