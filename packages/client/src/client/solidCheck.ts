import { createSignal } from 'solid-js'
import type { Logger } from '@v12-engine/engine'
import { isDev } from './dev'

/**
 * One Solid on a page. Two copies of Solid break reactivity silently: a component of the one reads a signal of the
 * other and never updates, with no error anywhere. The client's Vite plugin keeps a project's bundle to one copy
 * (`resolve.dedupe`), npm keeps a project with `solid-js` of its own to one for a compatible range, and this is the
 * check at run time while the page is developed: the first of the client's modules to run claims the page with the
 * Solid it was built against (the identity of one of its functions, which no other copy shares), and `launch` says so
 * once, with the fix, when what it runs is not the one that claimed. Nothing in a built page: the check is the
 * developer's
 */

/** Where the page's Solid is noted: the client's `createSignal`, whose identity another copy of Solid never has */
const TOKEN = '__v12Solid'

type Claimed = { [TOKEN]?: unknown }

/**
 * The client's Solid noted on the page, where nothing has claimed it yet
 *
 * @internal
 */
export function claimSolid(): void {
	if (!isDev() || typeof window === 'undefined') return
	const page = window as unknown as Claimed
	page[TOKEN] ??= createSignal
}

let told = false

/**
 * Whether the Solid this code runs is the one the page claimed (`claimSolid`): says so in the log once when it is not,
 * with the fix. True where nothing says otherwise (an app not being developed, `dev`: a built page; no window)
 *
 * @internal
 */
export function checkSolid(log: Logger, dev = isDev()): boolean {
	if (!dev || typeof window === 'undefined') return true
	const page = window as unknown as Claimed
	const claimed = page[TOKEN]
	if (claimed === undefined) {
		page[TOKEN] = createSignal
		return true
	}
	if (claimed === createSignal) return true
	if (!told) {
		told = true
		log.warn(
			'client',
			"Two copies of Solid are on this page: the HUD runs one and the page another, and a signal of the one never moves a component of the other. Keep one: `npm ls solid-js` shows the copies; a project needs `solid-js@^1.9` at most once, and the client's Vite plugin (`assetsPackage`) resolves one for the bundle"
		)
	}
	return false
}

/** For tests: forgets that the mismatch was told, and what the page claimed */
export function resetSolidCheck(): void {
	told = false
	if (typeof window !== 'undefined') delete (window as unknown as Claimed)[TOKEN]
}
