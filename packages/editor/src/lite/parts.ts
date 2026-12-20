/**
 * What the map editor is drawn with (`@v12-engine/render`), as far as the editor's own files know of it: types alone,
 * so that what names them fetches nothing. `EditorApp` makes the stage on its canvas (`createEditorStage`, fetched
 * with `#editor/lite/index`), and `EditorClient` takes from it each part that draws: what draws the map, what picks on
 * it, the handles on the selection, the panels' views, the models' pictures. What is not drawn yet does nothing and
 * says so once (`EditorLiteStage.notYet`).
 */
import type { LitePanelLines } from './panelLines'
import type { Assets, ClientRuntime, ModelDef } from '@v12-engine/client'
import type { LiteScreenPass, LiteTransitionPass } from '@v12-engine/client/lite-views'
import type { LiteModelStage } from './modelStage'
import type { LitePerf } from './perf'
import type { EngineFace } from './engineFace'
import type { DrawingHost, EditorDrawing } from '#editor/editor/parts/drawing'
import type { EditorPicking, PickingHost } from '#editor/editor/parts/picking'
import type { EditorViewports } from '#editor/editor/parts/viewports'
import type { SelectionGizmo } from '#editor/editor/tools/gizmo'
import type { ToolHost } from '#editor/editor/tools/types'
import type { EditorClient } from '#editor/editor/EditorClient'
import type { CameraPathLook } from '#editor/editor/cinematicPathMeshes'
import type { CameraPathShape } from '#editor/editor/cinematicPaths'

/**
 * How a picture of the view is taken (`EditorLiteStage.capture`)
 *
 * @beta
 */
export interface ViewCaptureOptions {
	/** Of the canvas's pixels: 1, 2 or 4 times them (what is asked is rounded to one of these). 1 when left out */
	scale?: number
	/** The picture's type: `image/png` when left out */
	type?: string
}

/**
 * A picture of the view: a data URL and its size in pixels
 *
 * @beta
 */
export interface ViewCapture {
	/** The picture, as a data URL */
	data: string
	/** Its width in pixels */
	width: number
	/** Its height in pixels */
	height: number
}

/**
 * What a stage is made on
 *
 * @beta
 */
export interface EditorStageOptions {
	/** The canvas the map is drawn on */
	canvas: HTMLCanvasElement
	/** What the app runs with: where the ground's textures are made, what the editor keeps */
	runtime: ClientRuntime
	/** The side of the sun's shadow map the renderer starts with */
	shadowMapSize?: number
}

/**
 * The editor's stage: the loop and the clock under an engine's names, and what makes each
 * part of the editor that draws
 *
 * @beta
 */
export interface EditorLiteStage {
	/** The loop, the clock and the canvas's size, as the editor asks them of an engine (`runRenderLoop`, `getDeltaTime`, `resize`…) */
	readonly engine: EngineFace
	/** @internal What draws the map (`EditorDrawing`'s twin) */
	drawing(host: DrawingHost): EditorDrawing
	/** @internal Between the screen and the map (`EditorPicking`'s twin) */
	picking(host: PickingHost): EditorPicking
	/** The handles on the selection (`SelectionGizmo`'s twin) */
	gizmo(host: ToolHost): SelectionGizmo
	/** The frame's times and counts for the Metrics panel */
	perf(): LitePerf
	/** The panels' views of the map and of scenes of their own */
	viewports(editor: EditorClient): EditorViewports
	/** What draws a model's picture for Content (`ModelPictures`' `draw`): a WebP, or nothing where it could not be drawn */
	pictures(editor: Pick<EditorClient, 'assets'>): (model: ModelDef) => Promise<Blob | undefined>
	/** A picture of the view as it is drawn, at a scale of its pixels, as a data URL (`captureView`'s) */
	capture(options?: ViewCaptureOptions): Promise<ViewCapture>
	/**
	 * A stage of a panel's own (a model on its stage, with its orbit, lights, lines and bones) is not on this path yet:
	 * said once, and written on the panel's canvas. True, for who asks before making one
	 */
	noStage(canvas: HTMLCanvasElement, what: string): true
	/**
	 * A panel's model stage on its canvas (`ModelStage`'s twin, `modelStage.ts`): a side view of the editor's renderer
	 * drawn onto it. `effects`: its effects made with it, for a panel that plays them from the first
	 */
	modelStage(canvas: HTMLCanvasElement, assets: Assets, options?: { onDemand?: boolean; wheel?: 'zooms' | 'scrolls too'; physicsUrl?: string; effects?: boolean }): Promise<LiteModelStage>
	/**
	 * A cinematic's screen (bars, fades, colours, videos) and its transitions between shots in the preview, drawn by the
	 * renderer's stages after the picture (the lite client's `LiteScreenPass`, `LiteTransitionPass`)
	 */
	cinematicPasses(timers: unknown, heightAt: (x: number, z: number) => number, process?: unknown): { screen: LiteScreenPass; transitions: LiteTransitionPass }
	/** @internal The camera's paths of a cinematic drawn in the view (`CameraPathMeshes`' twin): `onFrame` runs it before each frame */
	cameraPaths(onFrame: (run: () => void) => () => void): { update(paths: readonly CameraPathShape[], look: CameraPathLook): void; dispose(): void }
	/**
	 * What a panel draws into the view (`panel.draw`): lines of a stream of its own, said once as it is made and drawn
	 * each frame while it shows (`panelLines.ts`); `onFrame` runs it before each frame
	 */
	panelLines(name: string, onTop: boolean, onFrame: (run: () => void) => () => void): LitePanelLines
	/** A picture of the world from a camera standing at a place and looking at another, as a JPEG's data URL */
	shot(camera: { position: [number, number, number]; target: [number, number, number]; fov: number; roll: number }, width: number, height: number): Promise<string>
	/** A part that is not on this path yet, under a name: what `known` has, and nothing done for the rest (said once) */
	part<T>(what: string, known?: object): T
	/** Says once, in the status line and the Console, that something is not on this path yet */
	notYet(what: string): void
	/** What was said to be missing so far, in the order it was reached */
	readonly missing: readonly string[]
	/** Frees the renderer: after the editor's parts are taken apart */
	dispose(): void
}

