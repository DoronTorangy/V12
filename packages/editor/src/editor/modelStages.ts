/**
 * A panel's model stage: a side view of the editor's renderer drawn onto the panel's canvas
 * (`EditorLiteStage.modelStage`, `lite/modelStage.ts`). The eight panels with a stage make it here, and resize it, and
 * project onto it
 */
import type { Assets } from '@v12-engine/client'
import type { ProjectTo } from '@v12-engine/client/internal'
import type { EditorLiteStage } from '#editor/lite/parts'
import type { ModelStage } from './ModelStage'

/**
 * What a stage is made for: the editor's stage of our own where there is one, its files and its runtime
 *
 * @beta
 */
export interface StageOwner {
	/** The editor's stage: a side view of it is the panel's stage */
	readonly stage: EditorLiteStage
	/** The files the stage draws with */
	readonly assets: Assets
}

/**
 * A panel's stage, and what draws it at its canvas's new size
 *
 * @beta
 */
export interface MadeStage {
	/** The stage itself */
	stage: ModelStage
	/** The canvas changed size: the picture follows */
	resize(): void
}

/**
 * How a panel's stage is drawn: `ModelStage`'s options, and its effects made with it
 *
 * @beta
 */
export interface StageMaking {
	/** Drawn when something changed only: a panel that stays open costs nothing while still. Every frame where left out */
	onDemand?: boolean
	/** What the wheel over the view does: `zooms` only, or `scrolls too` the panel under it (where left out) */
	wheel?: 'zooms' | 'scrolls too'
	/** The effects made with the stage (the Effects panel): read as it is made */
	effects?: boolean
}

/**
 * Makes a panel's stage on its canvas; nothing (and nothing kept) where the panel went while it was made (`gone`)
 *
 * @internal
 */
export async function makeModelStage(owner: StageOwner, canvas: HTMLCanvasElement, options: StageMaking, gone: () => boolean = () => false): Promise<MadeStage | undefined> {
	const stage = await owner.stage.modelStage(canvas, owner.assets, options)
	// (its effects read before the panel plays one)
	if (options.effects) await (stage as unknown as { effectsReady(): Promise<unknown> }).effectsReady()
	if (gone()) {
		stage.dispose()
		return undefined
	}
	return { stage, resize: () => stage.invalidate() }
}

/**
 * Where a point of a stage's world is on its canvas, in CSS pixels: what the HUD's and the words' previews are drawn
 * over it with
 *
 * @internal
 */
export function projectionOf(made: MadeStage, _canvas: HTMLCanvasElement): ProjectTo {
	const stage = made.stage as unknown as { projectTo(x: number, y: number, z: number, to: { x: number; y: number }): boolean }
	return (x, y, z, to) => stage.projectTo(x, y, z, to)
}
