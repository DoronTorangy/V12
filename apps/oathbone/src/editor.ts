/** The map editor of the game (`/?editor`), fetched as it first opens */
import type { AppEditorScene } from '@v12-engine/client/app'
import '@v12-engine/editor/styles.css'

export const editor = (scene: AppEditorScene) => import('@v12-engine/editor').then(({ editorScene }) => editorScene({ ...scene }))
