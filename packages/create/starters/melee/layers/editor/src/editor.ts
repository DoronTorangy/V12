/**
 * The map editor of the game, a scene of the app (Map editor on the start screen, or `/?editor`) that `appScenes` makes
 * (`src/main.ts`): it opens on the Bay, as a file of the project that Save writes back, and Play here tries it in the
 * page's own game. What is set here is the editor's own: what melee checks of a map and says of its players are its
 * rules' (`src/melee/maps.ts`, `meleeEditor`); the capture points of the engine's pack, which melee turns on, are placed
 * as things of their kind
 */
import type { AppEditorScene } from '@v12-engine/client/app'
import '@v12-engine/editor/styles.css'

// fetched as it first opens: the start screen carries none of it
export const editor = (scene: AppEditorScene) =>
	import('@v12-engine/editor').then(({ captureKind, editorScene }) => editorScene({ ...scene, kinds: [captureKind] }))
