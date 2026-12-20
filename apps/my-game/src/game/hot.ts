/*
 * Hot reload of the missions (T43), in the dev server only. A unit's, an ability's, a look's file saved while a game
 * runs is taken in place (`hotRules`, `hotView`). A mission's own code (its listeners, timers, sequences, brains, hooks) is
 * not: a running world keeps what it was made with. So a mission's file saved while it runs loads the page again,
 * straight into that mission, played afresh with the new code: the mission is remembered for the page that loads
 * (`sessionStorage`), which opens it in Free play (`resumeMission`, read by `main.ts`)
 */

const KEY = 'warden.hot.mission'

/** The mission played last in this page, by its map's file: set as a mission starts */
let running: string | undefined

/** Says which mission is being played: what a page loaded again for a change of its code opens */
export const playing = (map: string) => {
	running = map
}

/** The missions' code as the page has it now, as words: their starts and what each lists of its own */
let code: string | undefined
/** Whether a new version of the missions changed any of their code, since the rules last took one */
let changed = false

/**
 * The missions as they are now, said by `missions/index.ts` each time it is evaluated (the first time, and as a file
 * of theirs is saved): whether their code changed from the version before is kept for `missionChanged`. This module,
 * which no save changes, keeps it between versions
 */
export function missionsAre(...parts: unknown[]): void {
	let now: string
	try {
		now = JSON.stringify(parts, (_key, value) => (typeof value === 'function' ? String(value) : value))
	} catch {
		// what cannot be said in words (a part that holds itself) is taken as changed: the page loads again
		now = String(Math.random())
	}
	if (code !== undefined && now !== code) changed = true
	code = now
}

/**
 * Whether the rules' new version came with a mission's code changed, which a running world does not take: where it
 * did, the mission played is remembered and the page loads again, saying why. True where the page loads again
 */
export function missionChanged(hot: { invalidate(message?: string): void } | undefined): boolean {
	if (!hot || !changed) return false
	changed = false
	try {
		if (running) sessionStorage.setItem(KEY, running)
	} catch {
		// no storage: the page loads again at its start
	}
	hot.invalidate(
		`A mission's code changed${running ? ` (${running} is played again with it)` : ''}: a running world keeps its listeners, timers and sequences as it began`
	)
	return true
}

/** The mission a page loaded again for a change of its code opens, once: none where the page was loaded otherwise */
export function resumeMission(): string | undefined {
	try {
		const map = sessionStorage.getItem(KEY) ?? undefined
		sessionStorage.removeItem(KEY)
		return map
	} catch {
		return undefined
	}
}
