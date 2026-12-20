/**
 * The map editor of the game, a scene of the app (Map editor on the start screen, or `/?editor`) that `appScenes` makes
 * (`src/main.ts`) with the editor's `editorScene`: it opens on the game's first map, as a file of the project that Save
 * writes back, and Play here tries it in the page's own game. What is set here is the editor's own: what a game adds to
 * it (`extensions`, made with `defineEditorExtension` of `@v12-engine/editor`), another map to open on (`startMap`,
 * `startFile`)
 */
import type { AppEditorScene } from '@v12-engine/client/app'
import '@v12-engine/editor/styles.css'

// what the app's scenes say of it (its id, the game, the map it starts on, Play here's scene), and the game's own after.
// The editor fetched as it first opens: the start screen carries none of it
export const editor = (scene: AppEditorScene) => import('@v12-engine/editor').then(({ editorScene }) => editorScene({ ...scene }))
