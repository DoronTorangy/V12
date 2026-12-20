import type { GameTestHandle, TestHandles } from '@v12-engine/client/testing'
import type { EditorClient } from './EditorClient'
import type { ModelStage } from './ModelStage'
import type { HudPreview } from './hudPreview'
import type { FloatPreview } from './floatPreview'

/**
 * What a browser test reaches of the editor (`EditorTestHandles.editor`): the members the specs ask for, by name, and
 * the game played in it. What a spec looks at inside the editor (its parts kept out of its published types) is the
 * spec's own to name, against the editor's source
 * @beta
 */
export type EditorTestHandle = Pick<
	EditorClient,
	| 'addGroundLayer'
	| 'addTheme'
	| 'animationFiles'
	| 'applyEnvironment'
	| 'askReplace'
	| 'brushPresets'
	| 'camera'
	| 'campaign'
	| 'changed'
	| 'checks'
	| 'cinematics'
	| 'clipboard'
	| 'contextMenus'
	| 'debugView'
	| 'debugViewShown'
	| 'detail'
	| 'dock'
	| 'edit'
	| 'doc'
	| 'editorState'
	| 'engine'
	| 'extensions'
	| 'file'
	| 'files'
	| 'groundFromTexture'
	| 'history'
	| 'importFiles'
	| 'inspectModel'
	| 'inspectModelOf'
	| 'inspecting'
	| 'inspector'
	| 'keys'
	| 'kinds'
	| 'logs'
	| 'framing'
	| 'map'
	| 'mapFiles'
	| 'modelAnatomy'
	| 'newMap'
	| 'objectives'
	| 'overview'
	| 'code'
	| 'data'
	| 'run'
	| 'changes'
	| 'open'
	| 'modelBytes'
	| 'openAssets'
	| 'overlays'
	| 'pack'
	| 'paintCells'
	| 'panels'
	| 'perf'
	| 'pin'
	| 'pingHere'
	| 'playRevealed'
	| 'playState'
	| 'playing'
	| 'plays'
	| 'prefabFiles'
	| 'prefs'
	| 'previewPicture'
	| 'problems'
	| 'redo'
	| 'registry'
	| 'removeTheme'
	| 'rules'
	| 'languages'
	| 'save'
	| 'say'
	| 'scene'
	| 'screen'
	| 'search'
	| 'selectTargets'
	| 'selection'
	| 'setName'
	| 'setPrefs'
	| 'setTool'
	| 'shared'
	| 'shell'
	| 'sounds'
	| 'statistics'
	| 'styles'
	| 'templates'
	| 'versions'
	| 'viewPicture'
	| 'status'
	| 'statusInfo'
	| 'takeFile'
	| 'tiles'
	| 'toggleOverlay'
	| 'tool'
	| 'transformSelection'
	| 'undo'
	| 'view'
	| 'world'
> & {
	/** The game played in the editor (Play here), as its tests reach it */
	readonly played: GameTestHandle | undefined
}

/** The editor as its browser tests reach it: itself, its inside the handle names included */
export const editorTestHandle = (editor: EditorClient): EditorTestHandle => editor as unknown as EditorTestHandle

/**
 * What a page with the editor shows its browser tests (`window.__v12`): the game's (`TestHandles`), the editor,
 * and the stages its panels draw on, each while it is on the page
 * @beta
 */
export interface EditorTestHandles extends TestHandles {
	/** The editor as its browser tests reach it */
	editor: EditorTestHandle
	/** The Model view's stage (the Inspector's Model view) */
	modelStage: ModelStage
	/** The Assets panel's stage: the model picked, in its details */
	assetStage: ModelStage
	/** The stage the Split dialog draws on */
	splitStage: ModelStage
	/** The Effects panel's stage */
	fxStage: ModelStage
	/** The Animation panel's stage: the model previewed on */
	animationStage: ModelStage
	/** The unit HUD panel's stage, and the HUD drawn on it */
	hudStage: ModelStage
	/** The HUD drawn on the unit HUD panel's stage */
	hudPreview: HudPreview
	/** The Floats panel's stage, and the words fired on it */
	floatsStage: ModelStage
	/** The words fired on the Floats panel's stage */
	floatsPreview: FloatPreview
}
