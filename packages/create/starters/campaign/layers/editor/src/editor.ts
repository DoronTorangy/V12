/**
 * The map editor of the game, a scene of the app (Map editor on the start screen, or `/?editor`) that `appScenes` makes
 * (`src/main.ts`) with the editor's `editorScene`: it opens on the first mission's map, as a file of the project that
 * Save writes back, and Play here tries a map with its mission's rules in the page's own game. What is set here is the
 * editor's own: what the campaign adds to it (`src/campaign-editor.ts`), as one extension
 */
import type { AppEditorScene } from '@v12-engine/client/app'
import '@v12-engine/editor/styles.css'

// fetched as it first opens, with what the campaign adds to it: the start screen carries none of it
export const editor = async (scene: AppEditorScene) => {
	const [{ editorScene }, { campaignEditor }] = await Promise.all([import('@v12-engine/editor'), import('./campaign-editor')])
	return editorScene({
		...scene,
		// what the campaign adds to its editor (src/campaign-editor.ts): the Waves panel, its icon, the search's entries
		extensions: [campaignEditor]
	})
}
