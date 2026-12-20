import type { EditorClient } from './EditorClient'
import { KeptValues } from './kept'

/*
 * Which folds of the panels the user left open or folded (EDF7, as Unity and VS Code remember a section): by the fold's
 * title, kept in this browser per game under `editor-folds:<game>`, written a moment after a change like a panel's state.
 * The panels' folds (`createFold`) start as they were left
 */

/**
 * The folds' memory of an editor: what the user left open (`true`) or folded (`false`) by the fold's title
 *
 * @internal
 */
export function foldMemory(editor: Pick<EditorClient, 'game' | 'runtime'>) {
	const kept = KeptValues.of(`editor-folds:${editor.game}`, editor.runtime.storage)
	return {
		get: (title: string): boolean | undefined => {
			const was = kept.values[title]
			return typeof was === 'boolean' ? was : undefined
		},
		set: (title: string, open: boolean): void => kept.set(title, open)
	}
}
