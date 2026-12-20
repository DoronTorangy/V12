import { sceneRef } from '@v12-engine/client/app'
import { captureKind, editorScene } from '@v12-engine/editor/scene'
import { checkSandboxMap } from './sandboxMap'
import { editorGuide } from './editorGuide'
import { meleeLoaded } from './melee'

/**
 * The map editor on melee: its maps played and tried in the scenes of the same ids. The editor (and its stage on the
 * renderer) is fetched as it opens: `@v12-engine/editor/scene` names none of it
 */
export const mapEditor = editorScene({
	id: 'editor',
	name: 'Map editor',
	game: meleeLoaded,
	play: sceneRef('map'),
	sandbox: sceneRef('dev'),
	sandboxCheck: (map) => checkSandboxMap(map).error,
	guide: editorGuide,
	kinds: [captureKind]
})
