import type { MenuChoice } from './types'

/**
 * What a desktop shell says of leaving the game (a project of `--desktop`: its `src/shell.ts`): whether it can, and doing
 * so. The client names no shell: a page in a browser's tab, which cannot close itself, has none or one that says it cannot
 *
 * @beta
 */
export interface AppShell {
	/** Whether the shell can leave the game; the exit button shows only when it can */
	canQuit(): boolean
	/** Leaves the game, closing the window; may return a promise that settles when done */
	quit(): void | Promise<void>
}

/**
 * The start menu's Exit (`appScenes({ menu: { buttons: [exitButton(shell)] } })`): out of the game through the shell,
 * shown only where the shell can do it, so that the same page in a browser has no button that does nothing
 *
 * @public
 */
export function exitButton(shell: AppShell, label = 'Exit'): MenuChoice {
	return { label, shown: () => shell.canQuit(), run: () => void shell.quit() }
}
