/*
 * What the dev server tells the page (over the socket hot reload uses): a file of the project changed on disk. The
 * plugin sends it (`plugin/gameFileEvents.ts`, the same name); a page without a dev server hears nothing.
 */

/** The event of the plugin: `{ file }` */
const EVENT = 'v12:game-files'

/**
 * Calls `listener` each time the dev server says a file changed. Gives back what stops it, or nothing where there is no
 * dev server to hear it from (a built page, a test)
 *
 * @internal
 */
export function onProjectFilesChanged(listener: () => void): (() => void) | undefined {
	const hot = import.meta.hot
	if (!hot) return undefined
	hot.on(EVENT, listener)
	return () => hot.off?.(EVENT, listener)
}

/** The event of the plugin's scripts (`plugin/runScripts.ts`, the same name): a script's new lines, or its new state */
const RUN_EVENT = 'v12:run'

/**
 * What the dev server says of a script it runs for the Run panel
 *
 * @internal
 */
export interface RunEvent {
	script: string
	state?: 'stopped' | 'running' | 'stopping'
	code?: number | null
	lines?: string[]
}

/**
 * Calls `listener` with what the dev server says of the scripts it runs. Gives back what stops it, or nothing where
 * there is no dev server to hear it from
 *
 * @internal
 */
export function onRunEvent(listener: (event: RunEvent) => void): (() => void) | undefined {
	const hot = import.meta.hot
	if (!hot) return undefined
	hot.on(RUN_EVENT, listener)
	return () => hot.off?.(RUN_EVENT, listener)
}
