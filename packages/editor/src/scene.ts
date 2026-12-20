/**
 * `@v12-engine/editor/scene`: the map editor as a scene of an app (`editorScene`), alone. What an app's scene of the
 * editor imports: the rest of `@v12-engine/editor` (the parts a game builds panels and tools with, the model stages)
 * is much, and in a dev server an entry fetches everything it names; this names little, and the editor fetches its
 * stage (`#editor/lite/index`) as it opens. The dev server's plugin has a module that defines extensions hand its new
 * versions on through it too (`hotExtensions`)
 */
export { editorScene, type EditorSceneDef } from './ui/editorScene'
/** What a module of extensions hands its new versions to, as the dev server's plugin has it (`HOT_ACCEPT`) */
export { hotExtensions } from './editor/extensions'
/** The capture points of the engine's pack as a kind of thing on the map (`EditorSetup.kinds`): what an app's scene of the editor names */
export { captureKind } from './editor/captureKind'
