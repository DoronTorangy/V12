import { type Component, lazy } from 'solid-js'
import type { EditorAppProps } from './EditorApp'

/**
 * The map editor's component, its code loaded as it is first drawn: what the app's editor scenes, `openEditor` and
 * `@v12-engine/editor` all give, so that a page which imports anything else of the editor (`loadMap`,
 * `openInEditor`) does not load all of it at start. A component that is imported as it is anywhere would be.
 * `EditorApp.preload()` fetches it ahead of time
 *
 * @beta
 */
export const EditorApp: Component<EditorAppProps> & { preload: () => Promise<unknown> } = lazy(() =>
	import('./EditorApp').then((m) => ({ default: m.EditorApp }))
)
