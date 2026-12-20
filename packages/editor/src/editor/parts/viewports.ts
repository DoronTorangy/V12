/**
 * The panels' views (`panel.viewport`): a look at the editor's map on a canvas of the panel's, drawn every so many frames
 * while its panel shows and the graphics preset allows. Drawn by the stage (`lite/viewports.ts`: a side view of the
 * world put straight on the panel's canvas)
 */
import type { LiteViewports } from '#editor/lite/viewports'

/**
 * How a panel's view is made (`panel.viewport`): a look at the editor's map from over its middle
 *
 * @beta
 */
export interface PanelViewportOptions {
	/** Pixels for each CSS pixel of the canvas: the window's when left out, at most 2 */
	scale?: number
	/** Drawn once every so many frames of the editor's: every frame when left out */
	every?: number
	/** Drawn at the editor's low graphics preset too: not when left out, where the view holds its last picture */
	always?: boolean
	/** Pixels across at most: 1024 when left out */
	maxWidth?: number
}

/**
 * A panel's view, as made (`panel.viewport`): its canvas, whether it draws now, and what takes it away sooner than the
 * panel's closing
 *
 * @beta
 */
export interface PanelViewport {
	/** The canvas the view is drawn on */
	readonly canvas: HTMLCanvasElement
	/** Once it is made */
	readonly ready: Promise<void>
	/** Whether it is drawn now: the panel shows, and the graphics preset allows (or the view says `always`) */
	drawing(): boolean
	/** Takes the view away before the panel closes */
	dispose(): void
}

/** The views of the panels (`panel.viewport`), the stage's */
export type EditorViewports = LiteViewports
