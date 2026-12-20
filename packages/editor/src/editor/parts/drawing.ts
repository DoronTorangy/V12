import type { EditorClient } from '#editor/editor/EditorClient'

/** Render ids of camp members start here, so they never meet the ids of objects */
export const CAMP_IDS = 1_000_000

export const CAMP_SLOTS = 32

export const campMember = (renderId: number) =>
	renderId >= CAMP_IDS ? { camp: Math.floor((renderId - CAMP_IDS) / CAMP_SLOTS), index: (renderId - CAMP_IDS) % CAMP_SLOTS } : null

/**
 * A part of what the editor draws, to be drawn again (`EditorDrawing.invalidate`): the scenery, what is heard, the look,
 * the ground, the colours of the cells over it, what stands on the map, or all of it
 */
export type DrawnPart = 'doodads' | 'sounds' | 'look' | 'ground' | 'overlay' | 'things' | 'all'

/**
 * What the drawing part reaches of the editor: these, and nothing else of it
 *
 * @internal
 */
export type DrawingHost = Pick<
	EditorClient,
	| 'assets'
	| 'camera'
	| 'canvas'
	| 'cellLayers'
	| 'changes'
	| 'doc'
	| 'styles'
	| 'editorState'
	| 'engine'
	| 'hidden'
	| 'keys'
	| 'limits'
	| 'lines'
	| 'map'
	| 'options'
	| 'overlays'
	| 'data'
	| 'pack'
	| 'perf'
	| 'playAs'
	| 'played'
	| 'picking'
	| 'redraw'
	| 'say'
	| 'registry'
	| 'runtime'
	| 'scene'
	| 'pin'
	| 'selection'
	| 'sounds'
	| 'tool'
	| 'view'
>

/** What draws the map in the editor's view: the stage's (`lite/LiteEditorDrawing.ts`) */
export type EditorDrawing = import('#editor/lite/LiteEditorDrawing').LiteEditorDrawing
